import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, LogOut, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { MatchLogo } from "@/components/match/branding/MatchLogo";
import { markMatchPwaPasswordReturn } from "@/lib/match-pwa-return";
import { useNatalAtivo } from "@/components/natal/useNatalAtivo";
import { CeuNoturno } from "@/components/natal/CeuNoturno";
import { EnfeitesMatch } from "@/components/natal/EnfeitesMatch";
import { PAINEL_NATAL_MATCH, TEXTO_NATAL } from "@/components/natal/tema";
import { PrimaryButton, inputClass, Field } from "../components/ui";
import { comVolta, destinoDaQuery } from "../lib/voltar";

// Login com a conta BRL Labs (mesmo Supabase Auth), com a cara do Match.

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar.";
  if (m.includes("banned")) return "Este acesso está desativado. Fale com a equipe BRL.";
  if (m.includes("rate") || m.includes("too many")) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
  if (m.includes("fetch") || m.includes("network")) return "Sem conexão. Verifique sua internet.";
  return "Não foi possível entrar. Tente de novo.";
}

function AuthLayout({ children, natal = false }: { children: React.ReactNode; natal?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-h-[100dvh] flex-col px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(40px,env(safe-area-inset-top))]",
        natal ? "relative overflow-hidden" : "bg-white",
      )}
    >
      {natal && <CeuNoturno />}
      <div className="relative z-10 mx-auto flex w-full max-w-sm flex-1 flex-col">
        <div className="mb-10 mt-6 flex justify-center">
          <MatchLogo
            variant={natal ? "dark" : "light"}
            size={52}
            className={cn(natal && "drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)]")}
          />
        </div>
        {children}
      </div>
    </div>
  );
}

export function LoginScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const natal = useNatalAtivo();
  // Destino: a tela que a pessoa tentou abrir (state) ou o `?voltar=` de um link
  // de fora (QR code da instalação); sem nenhum, o Descobrir.
  const voltar = destinoDaQuery(location.search);
  const from = (location.state as { from?: string } | null)?.from ?? voltar ?? "/descobrir";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: err } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setLoading(false);
    if (err) {
      setError(translateAuthError(err.message));
      return;
    }
    navigate(from, { replace: true });
  }

  return (
    <AuthLayout natal={natal}>
      <div className="relative">
        {natal && <EnfeitesMatch />}
        <div className={cn(natal && PAINEL_NATAL_MATCH)}>
          <div className={cn(natal && "max-sm:pr-14")}>
            <h1 className={cn("text-2xl font-bold", natal ? "text-white" : "text-[var(--match-grey-shadow)]")}>Entrar</h1>
            <p className={cn("mt-1 text-sm", natal ? "text-white/65" : "text-[var(--match-grey-medium)]")}>
              Use o mesmo e-mail e senha da sua conta BRL Labs.
            </p>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <Field label="E-mail">
              <input
                type="email"
                inputMode="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="voce@empresa.com.br"
              />
            </Field>
            <Field label="Senha">
              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pr-12`}
                />
                <button
                  type="button"
                  aria-label={show ? "Esconder senha" : "Mostrar senha"}
                  onClick={() => setShow((s) => !s)}
                  className={cn(
                    "absolute inset-y-0 right-0 flex w-12 items-center justify-center",
                    natal ? "text-white/60" : "text-[var(--match-grey-medium)]",
                  )}
                >
                  {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </Field>

            {error ? (
              <p
                role="alert"
                className={cn(
                  "rounded-xl px-4 py-3 text-sm",
                  natal ? "bg-red-500/20 text-red-100" : "bg-red-50 text-red-700",
                )}
              >
                {error}
              </p>
            ) : null}

            <PrimaryButton
              type="submit"
              loading={loading}
              className={cn("mt-2", natal && "bg-[var(--match-navy-light)] shadow-lg shadow-black/30 ring-1 ring-white/15")}
            >
              Entrar
            </PrimaryButton>
          </form>

          <Link
            to={comVolta("/esqueci-senha", voltar)}
            className={cn("mt-5 block text-center text-sm font-semibold", natal ? "text-white" : "text-[var(--match-navy)]")}
          >
            Esqueci minha senha
          </Link>
        </div>
      </div>

      <p className={cn("mt-auto pt-10 text-center text-xs", natal ? TEXTO_NATAL : "text-[var(--match-grey-medium)]")}>
        Ainda não usa o BRL Match? Ele faz parte dos programas Vanguard e Iron Business.
        Fale com seu consultor BRL.
      </p>
    </AuthLayout>
  );
}

export function ForgotPasswordScreen() {
  const location = useLocation();
  const voltar = destinoDaQuery(location.search);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    // Mesmo link de sempre (/reset-password, já liberado no Auth); a marca faz
    // a tela de redefinição voltar para o login do app ao terminar.
    markMatchPwaPasswordReturn(voltar);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (err && !/rate|too many/i.test(err.message)) {
      setError("Não foi possível enviar agora. Tente de novo em instantes.");
      return;
    }
    // Não revela se o e-mail existe.
    setSent(true);
  }

  return (
    <AuthLayout>
      {sent ? (
        <div className="text-center">
          <MailCheck className="mx-auto h-12 w-12 text-[var(--match-navy)]" />
          <h1 className="mt-4 text-xl font-bold text-[var(--match-grey-shadow)]">Confira seu e-mail</h1>
          <p className="mt-2 text-sm text-[var(--match-grey-medium)]">
            Se <strong>{email}</strong> estiver cadastrado, você vai receber um link para criar uma nova
            senha. Depois é só voltar aqui e entrar.
          </p>
          <Link to={comVolta("/entrar", voltar)} className="mt-8 block">
            <PrimaryButton variant="outline">Voltar para o login</PrimaryButton>
          </Link>
        </div>
      ) : (
        <>
          <h1 className="text-2xl font-bold text-[var(--match-grey-shadow)]">Esqueci minha senha</h1>
          <p className="mt-1 text-sm text-[var(--match-grey-medium)]">
            Informe o e-mail da sua conta BRL Labs. Vamos mandar um link para você criar uma nova senha.
          </p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            <Field label="E-mail">
              <input
                type="email"
                inputMode="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </Field>
            {error ? (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            ) : null}
            <PrimaryButton type="submit" loading={loading}>
              Enviar link
            </PrimaryButton>
          </form>
          <Link to={comVolta("/entrar", voltar)} className="mt-5 block text-center text-sm font-semibold text-[var(--match-navy)]">
            Voltar para o login
          </Link>
        </>
      )}
    </AuthLayout>
  );
}

async function signOut() {
  await supabase.auth.signOut().catch(() => {});
  window.location.assign("/m/entrar");
}

export function NoAccessScreen() {
  return (
    <AuthLayout>
      <div className="text-center">
        <div
          className="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
          style={{ background: "var(--match-accent-soft)", color: "var(--match-navy)" }}
        >
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-[var(--match-grey-shadow)]">
          Sua empresa ainda não tem o BRL Match
        </h1>
        <p className="mt-2 text-sm text-[var(--match-grey-medium)]">
          O BRL Match faz parte dos programas Vanguard e Iron Business. Fale com seu consultor ou com o
          time de Sucesso do Cliente da BRL para liberar o acesso da sua empresa.
        </p>
      </div>
      <div className="mt-auto pt-10">
        <PrimaryButton variant="outline" onClick={signOut}>
          <LogOut className="h-5 w-5" /> Entrar com outra conta
        </PrimaryButton>
      </div>
    </AuthLayout>
  );
}

export function NoCompanyScreen() {
  return (
    <AuthLayout>
      <div className="text-center">
        <h1 className="text-xl font-bold text-[var(--match-grey-shadow)]">Conta da equipe BRL</h1>
        <p className="mt-2 text-sm text-[var(--match-grey-medium)]">
          O app do Match funciona em nome de uma empresa, e sua conta não está vinculada a nenhuma. Para
          ver o Match como um cliente, use o Modo Cliente no site.
        </p>
      </div>
      <div className="mt-auto space-y-3 pt-10">
        <a href="/match" className="block">
          <PrimaryButton>Abrir o Match no site</PrimaryButton>
        </a>
        <PrimaryButton variant="outline" onClick={signOut}>
          <LogOut className="h-5 w-5" /> Sair
        </PrimaryButton>
      </div>
    </AuthLayout>
  );
}
