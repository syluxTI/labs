import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Lock, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { FormErrorBoundary } from "@/components/shared/FormErrorBoundary";
import { PasswordStrengthMeter, usePasswordCheck } from "@/components/ui/password-strength";
import { checkPasswordLeaked, validatePassword, LEAKED_PASSWORD_MESSAGE, PASSWORD_MIN_LENGTH } from "@/lib/password";
import { consumeMatchPwaPasswordReturn } from "@/lib/match-pwa-return";
import { parseRecoveryUrl, translateAuthError } from "@/lib/auth-recovery";
import brlLabsLogo from "@/assets/brl-labs-logo.png";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  ?? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJscnVmc2FjaWllZml1amVlaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5ODYxNzAsImV4cCI6MjA4NTU2MjE3MH0.D5JzuOrXe1FxJjQjwa41BkcASl-fiGCBqGZBEuSur2A";

// Consumes whatever recovery credentials are in the URL (see parseRecoveryUrl
// for the shapes). Returns ok=true if a usable session was set.
// "error" means GoTrue already rejected the link before redirecting here —
// surface that immediately instead of waiting for a session that won't come.
async function consumeRecoveryUrl(): Promise<{ ok: boolean; reason?: string; rejected?: boolean }> {
  const parsed = parseRecoveryUrl(window.location.href);

  switch (parsed.kind) {
    case "error":
      return {
        ok: false,
        rejected: true,
        reason: parsed.errorDescription ?? parsed.errorCode ?? "access_denied",
      };
    case "code": {
      const { error } = await supabase.auth.exchangeCodeForSession(parsed.code);
      return error ? { ok: false, reason: error.message } : { ok: true };
    }
    case "token_hash": {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: parsed.tokenHash,
        type: parsed.type,
      });
      return error ? { ok: false, reason: error.message } : { ok: true };
    }
    case "implicit": {
      const { error } = await supabase.auth.setSession({
        access_token: parsed.accessToken,
        refresh_token: parsed.refreshToken,
      });
      return error ? { ok: false, reason: error.message } : { ok: true };
    }
    case "none":
      return { ok: false, reason: "no-token" };
  }
}

// Recovery tokens are single-use, but React 18 StrictMode mounts effects twice
// in dev — two concurrent verifyOtp calls would consume the token and then
// report it "expired". Cache the in-flight consumption per URL so both mounts
// share one verification.
let consumeCache: { href: string; promise: ReturnType<typeof consumeRecoveryUrl> } | null = null;
function consumeRecoveryUrlOnce() {
  if (!consumeCache || consumeCache.href !== window.location.href) {
    consumeCache = { href: window.location.href, promise: consumeRecoveryUrl() };
  }
  return consumeCache.promise;
}

const ResetPassword = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const passwordCheck = usePasswordCheck(password);
  const sessionRef = useRef<{ access_token: string; refresh_token: string } | null>(null);

  useEffect(() => {
    let cancelled = false;

    // Recovery sessions can lack a usable refresh token. Letting the SDK tick
    // its auto-refresh would fail with "Refresh Token Not Found" and wipe the
    // session while the user is still typing the new password.
    supabase.auth.stopAutoRefresh();

    const captureSession = (session: { access_token: string; refresh_token: string } | null) => {
      if (session?.access_token) {
        sessionRef.current = { access_token: session.access_token, refresh_token: session.refresh_token ?? "" };
        setReady(true);
        setExpired(false);
        setErrorDetail(null);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        captureSession(session as any);
      }
    });

    (async () => {
      // Fast path: SDK may have already exchanged the URL params during init.
      const { data: { session: existing } } = await supabase.auth.getSession();
      if (cancelled) return;
      if (existing?.access_token) {
        captureSession(existing as any);
        // Clean recovery params from URL so a refresh doesn't re-trigger consumption.
        if (window.location.search || window.location.hash) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        return;
      }

      // Slow path: consume the URL ourselves (PKCE / verifyOtp / implicit).
      const result = await consumeRecoveryUrlOnce();
      if (cancelled) return;

      if (result.ok) {
        const { data: { session } } = await supabase.auth.getSession();
        if (cancelled) return;
        captureSession(session as any);
        if (window.location.search || window.location.hash) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        return;
      }

      // GoTrue conclusively rejected the link — either it redirected here with
      // error params (rejected) or our verification call failed. Show the
      // expired state right away instead of spinning.
      if (result.rejected || (result.reason && result.reason !== "no-token")) {
        setExpired(true);
        setErrorDetail(translateAuthError(result.reason ?? ""));
        return;
      }

      // No token in URL and no session — wait a bit in case an event fires late,
      // then give up. 8s tolerates slow networks; the original 2s caused false
      // "expired" toasts on real recovery flows.
      const start = Date.now();
      while (!cancelled && !sessionRef.current && Date.now() - start < 8000) {
        await new Promise((r) => setTimeout(r, 250));
      }
      if (cancelled || sessionRef.current) return;

      setExpired(true);
      setErrorDetail(null);
    })();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      supabase.auth.startAutoRefresh();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast({ title: "Erro", description: "As senhas não coincidem.", variant: "destructive" });
      return;
    }

    const { valid, errors } = validatePassword(password);
    if (!valid) {
      toast({ title: "Erro", description: errors[0], variant: "destructive" });
      return;
    }

    setLoading(true);

    // Confere o vazamento aqui, e não só pelo estado do medidor, porque a
    // consulta é debounced: o usuário pode submeter antes de ela terminar.
    // Falha em aberto — indisponibilidade do HIBP não bloqueia a redefinição.
    const { leaked } = await checkPasswordLeaked(password);
    if (leaked) {
      toast({ title: "Erro", description: LEAKED_PASSWORD_MESSAGE, variant: "destructive" });
      setLoading(false);
      return;
    }

    // Direct PUT to /auth/v1/user — bypasses the SDK so the post-update refresh
    // failure (GoTrue revokes refresh tokens after password change) doesn't get
    // reported as an updateUser error.
    const accessToken = sessionRef.current?.access_token;
    if (!accessToken) {
      toast({ title: "Erro ao redefinir senha", description: "Sua sessão de recuperação expirou. Solicite um novo link.", variant: "destructive" });
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({} as { msg?: string; error_description?: string; message?: string }));
        const msg = data.msg || data.error_description || data.message || `Erro ${response.status}`;
        toast({ title: "Erro ao redefinir senha", description: translateAuthError(msg), variant: "destructive" });
      } else {
        toast({ title: "Senha redefinida!", description: "Sua senha foi alterada com sucesso." });
        await supabase.auth.signOut().catch(() => {});
        // Recuperação pedida pelo PWA do Match: volta para o login do app. É
        // outra entrada (match.html), então carrega a página, não navega no SPA.
        const pwaReturn = consumeMatchPwaPasswordReturn();
        if (pwaReturn) window.location.assign(pwaReturn);
        else navigate("/login");
      }
    } catch (err) {
      toast({ title: "Erro ao redefinir senha", description: "Falha de conexão. Tente novamente.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/20 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img
            src={brlLabsLogo}
            alt="BRL Labs"
            className="h-12 md:h-14 lg:h-[68px] w-auto max-w-[240px] md:max-w-[290px] mx-auto object-contain"
          />
        </div>

        <Card className="border-border/50 shadow-xl">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Definir nova senha</CardTitle>
            <CardDescription>
              {expired
                ? "Link inválido ou expirado"
                : ready
                  ? "Crie uma senha segura para acessar sua conta."
                  : "Verificando link de recuperação..."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormErrorBoundary>
              {expired && (
                <div className="space-y-4 text-center py-4">
                  <p className="text-sm text-destructive">
                    Link de recuperação expirado ou inválido.
                  </p>
                  {errorDetail && (
                    <p className="text-xs text-muted-foreground">
                      Detalhe: {errorDetail}
                    </p>
                  )}
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate("/forgot-password")}
                  >
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Solicitar novo link
                  </Button>
                </div>
              )}

              {!expired && !ready && (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              )}

              {!expired && ready && (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="password">Nova senha</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
                        className="pl-10 pr-10"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={loading}
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        disabled={loading}
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        aria-pressed={showPassword}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <PasswordStrengthMeter password={password} check={passwordCheck} />
                  <div className="space-y-2">
                    <Label htmlFor="confirm-password">Confirmar nova senha</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="confirm-password"
                        type="password"
                        placeholder="••••••••"
                        className="pl-10"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        disabled={loading}
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={loading || !passwordCheck.valid}
                  >
                    <span className="pointer-events-none inline-flex items-center gap-2">
                      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{loading ? "Salvando..." : "Definir senha e entrar"}</span>
                    </span>
                  </Button>
                </form>
              )}
            </FormErrorBoundary>
          </CardContent>
        </Card>

        <p className="text-center text-[11px] text-muted-foreground mt-6">
          BRL Labs · Consultoria empresarial
        </p>
      </div>
    </div>
  );
};

export default ResetPassword;
