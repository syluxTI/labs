import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Lock, Sparkles } from "lucide-react";
import { FormErrorBoundary } from "@/components/shared/FormErrorBoundary";
import { PasswordStrengthMeter, usePasswordCheck } from "@/components/ui/password-strength";
import { checkPasswordLeaked, validatePassword, LEAKED_PASSWORD_MESSAGE, PASSWORD_MIN_LENGTH } from "@/lib/password";
import coreLogo from "@/assets/core-product-logo.png";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  ?? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJscnVmc2FjaWllZml1amVlaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5ODYxNzAsImV4cCI6MjA4NTU2MjE3MH0.D5JzuOrXe1FxJjQjwa41BkcASl-fiGCBqGZBEuSur2A";

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("different from the old password")) return "A nova senha deve ser diferente da senha atual.";
  if (m.includes("password should be at least") || m.includes("password is too short")) return "A senha deve ter no mínimo 8 caracteres.";
  if (m.includes("password is too weak") || m.includes("weak password")) return "Senha muito fraca. Use letras, números e símbolos.";
  if (m.includes("password is known to be weak") || m.includes("compromised")) return "Essa senha aparece em vazamentos conhecidos. Escolha outra.";
  if (m.includes("same as the current") || m.includes("same password")) return "A nova senha deve ser diferente da senha atual.";
  if (m.includes("refresh token") || m.includes("session missing") || m.includes("auth session")) return "Sua sessão de recuperação expirou. Solicite um novo link.";
  if (m.includes("invalid") && m.includes("token")) return "Link de recuperação inválido ou expirado.";
  if (m.includes("expired")) return "Link de recuperação expirado. Solicite um novo.";
  if (m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
  return message;
}

// Mesmo handler robusto de URL do BRL Labs ResetPassword: trata PKCE (?code),
// verifyOtp (?token_hash) e implicit (#access_token).
async function consumeRecoveryUrl(): Promise<{ ok: boolean; reason?: string }> {
  const url = new URL(window.location.href);
  const search = url.searchParams;
  const hash = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : url.hash);

  const code = search.get("code");
  const tokenHash = search.get("token_hash");
  const type = (search.get("type") || hash.get("type")) as "recovery" | null;
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return { ok: false, reason: error.message };
    return { ok: true };
  }

  if (tokenHash) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type ?? "recovery",
    });
    if (error) return { ok: false, reason: error.message };
    return { ok: true };
  }

  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) return { ok: false, reason: error.message };
    return { ok: true };
  }

  return { ok: false, reason: "no-token" };
}

const CoreResetPassword = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const passwordCheck = usePasswordCheck(password);
  const sessionRef = useRef<{ access_token: string; refresh_token: string } | null>(null);

  useEffect(() => {
    let cancelled = false;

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
      const { data: { session: existing } } = await supabase.auth.getSession();
      if (cancelled) return;
      if (existing?.access_token) {
        captureSession(existing as any);
        if (window.location.search || window.location.hash) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        return;
      }

      const result = await consumeRecoveryUrl();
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

      const start = Date.now();
      while (!cancelled && !sessionRef.current && Date.now() - start < 8000) {
        await new Promise((r) => setTimeout(r, 250));
      }
      if (cancelled || sessionRef.current) return;

      setExpired(true);
      setErrorDetail(result.reason && result.reason !== "no-token" ? result.reason : null);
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
        navigate("/login");
      }
    } catch (err) {
      toast({ title: "Erro ao redefinir senha", description: "Falha de conexão. Tente novamente.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    // `core-theme dark`: fonte Sora e os tokens escuros do CORE para o que não
    // tem cor fixa aqui (medidor de força da senha, toasts inline).
    <div className="core-theme dark min-h-screen flex items-center justify-center bg-[#1D1D1B] p-4 text-white">
      {/* Ambient glow CORE — amarelo CORE suave nos cantos */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 -left-32 h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(255,205,1,0.14),transparent_70%)] blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(255,205,1,0.10),transparent_70%)] blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center rounded-2xl bg-white px-6 py-4 shadow-[0_4px_20px_rgba(255,205,1,0.18)] mb-3">
            <img
              src={coreLogo}
              alt="CORE"
              className="h-10 md:h-12 w-auto object-contain"
            />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FFCD01]">
            Programa CORE · BRL Labs
          </p>
        </div>

        <Card className="bg-[#262624] border-[#FFCD01]/20 shadow-[0_8px_30px_rgba(0,0,0,0.35),0_2px_8px_rgba(255,205,1,0.08)] overflow-hidden text-white">
          <div
            className="h-1 w-full"
            style={{
              background:
                "linear-gradient(90deg,#FFCD01,#ffe066,#FFCD01)",
            }}
            aria-hidden
          />
          <CardHeader className="pb-4 pt-6">
            <CardTitle className="text-lg flex items-center gap-2 text-white">
              <Sparkles className="h-4 w-4 text-[#FFCD01]" />
              Defina sua senha
            </CardTitle>
            <CardDescription className="text-white/60">
              {expired
                ? "Link inválido"
                : ready
                  ? "Crie uma senha segura pra acessar o CORE."
                  : "Verificando link de recuperação..."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormErrorBoundary>
              {expired && (
                <div className="space-y-4 text-center py-4">
                  <p className="text-sm text-red-400">
                    Link de recuperação expirado ou inválido.
                  </p>
                  {errorDetail && (
                    <p className="text-xs text-white/50">
                      Detalhe: {errorDetail}
                    </p>
                  )}
                  <Button
                    variant="outline"
                    className="w-full border-[#FFCD01]/40 text-[#FFCD01] bg-transparent hover:bg-[#FFCD01]/10 hover:text-[#FFCD01]"
                    onClick={() => navigate("/forgot-password")}
                  >
                    Solicitar novo link
                  </Button>
                </div>
              )}

              {!expired && !ready && (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-[#FFCD01]" />
                </div>
              )}

              {!expired && ready && (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-white/80">
                      Nova senha
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
                      <Input
                        id="password"
                        type="password"
                        placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
                        className="pl-10 bg-[#1D1D1B] border-white/10 text-white placeholder:text-white/30 focus-visible:ring-[#FFCD01]/40 focus-visible:border-[#FFCD01]/40"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={loading}
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore
                      />
                    </div>
                  </div>
                  <PasswordStrengthMeter password={password} check={passwordCheck} />
                  <div className="space-y-2">
                    <Label htmlFor="confirm-password" className="text-white/80">
                      Confirmar nova senha
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
                      <Input
                        id="confirm-password"
                        type="password"
                        placeholder="••••••••"
                        className="pl-10 bg-[#1D1D1B] border-white/10 text-white placeholder:text-white/30 focus-visible:ring-[#FFCD01]/40 focus-visible:border-[#FFCD01]/40"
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
                    className="w-full bg-[#FFCD01] hover:bg-[#e6b800] text-[#1D1D1B] font-semibold"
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

        <p className="text-center text-[11px] text-white/50 mt-6">
          BRL Labs · Consultoria empresarial
        </p>
      </div>
    </div>
  );
};

export default CoreResetPassword;
