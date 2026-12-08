import { useState } from "react";
import { useNavigate, Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, Eye, EyeOff } from "lucide-react";
import { FormErrorBoundary } from "@/components/shared/FormErrorBoundary";
import { clearCompanyConfirmation } from "@/lib/activeCompany";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import brlLabsLogoBranca from "@/assets/brl-labs-logo-branca.png";
import { cn } from "@/lib/utils";
import { useNatalAtivo } from "@/components/natal/useNatalAtivo";
import { CeuNoturno } from "@/components/natal/CeuNoturno";
import { EnfeitesCard } from "@/components/natal/EnfeitesCard";
import { CARD_NATAL, TEXTO_NATAL } from "@/components/natal/tema";

// Página de LOGIN. O cadastro vive em /cadastro (BRL-310) — links antigos com
// ?ref= (indicação BRL Match) ou ?signup=1 (convite CS) são redirecionados
// para lá preservando o código de indicação.
const Login = () => {
  const navigate = useNavigate();
  const { signInWithEmail, isAuthenticated, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [searchParams] = useSearchParams();
  const natal = useNatalAtivo();

  // Redirecionar se já autenticado. <Navigate> em vez de navigate(): chamar
  // navigate durante o render dispara "Cannot update a component
  // (BrowserRouter) while rendering a different component (Login)".
  if (isAuthenticated && !authLoading) {
    return <Navigate to="/produtos" replace />;
  }

  // Links de cadastro antigos apontavam para /login?ref= ou /login?signup=1.
  const refParam = searchParams.get("ref");
  if (refParam || searchParams.get("signup")) {
    return (
      <Navigate
        to={refParam ? `/cadastro?ref=${encodeURIComponent(refParam)}` : "/cadastro"}
        replace
      />
    );
  }

  // ── Login ──
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    const { error, data } = await signInWithEmail(loginEmail, loginPassword);
    if (error) {
      toast({ title: "Erro ao entrar", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Bem-vindo!", description: "Login realizado com sucesso." });
      // Todo login recomeça pela seleção de empresa (BRL-296): limpa a
      // confirmação de sessão anterior (logout→login na mesma aba) e manda
      // pra tela de seleção — ela mesma repassa pra /produtos quem não tem
      // empresa. Os shells de produto continuam com seus próprios guards.
      if (data?.user?.id) clearCompanyConfirmation(data.user.id);
      navigate("/selecionar-empresa");
    }
    setLoginLoading(false);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "min-h-screen flex items-center justify-center p-4",
        natal ? "relative overflow-hidden" : "bg-gradient-to-br from-background via-background to-muted/20",
      )}
    >
      {natal && <CeuNoturno />}
      <div className="relative z-10 w-full max-w-xl">
        {/* Logo */}
        <div className="text-center mb-8">
          <img
            src={natal ? brlLabsLogoBranca : brlLabsLogo}
            alt="BRL Labs"
            className={cn(
              "h-12 md:h-14 lg:h-[68px] w-auto max-w-[240px] md:max-w-[290px] mx-auto object-contain",
              natal && "drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)]",
            )}
          />
        </div>

        <div className="relative">
          {natal && <EnfeitesCard />}
          <Card
            className={cn(
              "border-border/50 shadow-xl [&_input]:caret-[#EF8219] [&_input]:focus-visible:ring-[#EF8219] [&_input]:focus-visible:border-[#EF8219]",
              natal && CARD_NATAL,
            )}
            style={{ ["--ring" as any]: "354 100% 29%" }}
          >
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Acesse sua conta</CardTitle>
              <CardDescription>Entre com seu e-mail e senha</CardDescription>
            </CardHeader>
            <CardContent>
              <FormErrorBoundary>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">E-mail</Label>
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="seu@email.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      required
                      disabled={loginLoading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Senha</Label>
                    <div className="relative">
                      <Input
                        id="login-password"
                        type={showLoginPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        disabled={loginLoading}
                        autoComplete="current-password"
                        data-lpignore="true"
                        data-1p-ignore
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <Checkbox id="remember-me" />
                      <span className="text-sm text-muted-foreground">Lembrar-me</span>
                    </label>
                    <Link to="/forgot-password" className="text-sm text-muted-foreground hover:text-primary hover:underline">
                      Esqueceu sua senha?
                    </Link>
                  </div>
                  <Button type="submit" className="w-full bg-[#EF8219] hover:bg-[#EF8219]/90 text-white" disabled={loginLoading}>
                    <span className="pointer-events-none inline-flex items-center gap-2">
                      {loginLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                      <span>{loginLoading ? "Entrando..." : "Entrar com E-mail"}</span>
                    </span>
                  </Button>
  
                  <p className="text-center text-sm text-muted-foreground">
                    Não tem conta?{" "}
                    <Link to="/cadastro" className="text-[#EF8219] hover:underline font-medium">
                      Crie sua conta
                    </Link>
                  </p>
                </form>
              </FormErrorBoundary>
            </CardContent>
          </Card>
        </div>
        <div className={cn("text-center text-xs mt-4 space-y-1", natal ? TEXTO_NATAL : "text-muted-foreground")}>
          <p>Brl Educação - 2026</p>
          <p>
            <Link to="/privacy" className={cn("hover:underline", natal ? TEXTO_NATAL : "text-muted-foreground")}>
              Política de Privacidade
            </Link>
          </p>
          <b>Feliz Natal!🎄</b>
        </div>
      </div>
    </div>
  );
};

export default Login;
