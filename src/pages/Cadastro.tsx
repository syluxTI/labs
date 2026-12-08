import { useState } from "react";
import { useNavigate, Link, Navigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { captureError } from "@/lib/sentry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { FormErrorBoundary } from "@/components/shared/FormErrorBoundary";
import { PasswordStrengthMeter, usePasswordCheck } from "@/components/ui/password-strength";
import { passwordSchema, PASSWORD_MIN_LENGTH } from "@/lib/password";
import { toast } from "sonner";
import {
  User,
  Mail,
  Phone,
  Lock,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import { cn } from "@/lib/utils";
import brlLabsLogoBranca from "@/assets/brl-labs-logo-branca.png";
import { useNatalAtivo } from "@/components/natal/useNatalAtivo";
import { CeuNoturno } from "@/components/natal/CeuNoturno";
import { EnfeitesCadastro } from "@/components/natal/EnfeitesCadastro";
import { CARD_NATAL, TEXTO_NATAL } from "@/components/natal/tema";

// Página pública de cadastro do USUÁRIO (BRL-310). Cria só a conta
// (shared.profiles via register-company sem o bloco company) — a empresa é
// cadastrada depois do login, em /selecionar-empresa ("Adicionar empresa" /
// "Não tem empresa?", ambos via create_my_company).
//
// Obrigatórios: nome completo, e-mail, contato (telefone), senha
// (+confirmação) e aceite da Política de Privacidade.

function formatWhatsApp(value: string): string {
  const n = value.replace(/\D/g, "");
  if (n.length <= 10) {
    return n.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  }
  return n.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2").slice(0, 15);
}

// ─── Schema (obrigatórios alinhados com o backend register-company) ───────────
const cadastroSchema = z.object({
  nome: z.string().min(2, "Mínimo 2 caracteres").max(200, "Máximo 200 caracteres").trim(),
  email: z.string().email("E-mail inválido").max(255, "E-mail muito longo"),
  whatsapp: z.string().min(10, "Contato inválido"),
  senha: passwordSchema(),
  confirmarSenha: z.string(),
  aceiteTermos: z.boolean().refine((v) => v === true, {
    message: "É preciso aceitar a Política de Privacidade",
  }),
}).refine((d) => d.senha === d.confirmarSenha, {
  message: "As senhas não coincidem",
  path: ["confirmarSenha"],
});

type CadastroFormData = z.infer<typeof cadastroSchema>;

const EMPTY_DEFAULTS: CadastroFormData = {
  nome: "", email: "", whatsapp: "", senha: "", confirmarSenha: "",
  aceiteTermos: false,
};

// ─── Componente ───────────────────────────────────────────────────────────────
const Cadastro = () => {
  const navigate = useNavigate();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const natal = useNatalAtivo();
  const [showSenha, setShowSenha] = useState(false);
  const [showConfirmarSenha, setShowConfirmarSenha] = useState(false);

  // Código de indicação BRL Match (?ref=ABC) — mesma mecânica que existia no
  // /login: vale por 30 dias via localStorage, consumido no sucesso.
  const [refCode] = useState<string | null>(() => {
    const fromUrl = searchParams.get("ref");
    if (fromUrl) {
      try {
        localStorage.setItem(
          "match-referral-code",
          JSON.stringify({ code: fromUrl, savedAt: Date.now() }),
        );
      } catch { /* ignore */ }
      return fromUrl;
    }
    try {
      const raw = localStorage.getItem("match-referral-code");
      if (raw) {
        const parsed = JSON.parse(raw) as { code: string; savedAt: number };
        if (Date.now() - parsed.savedAt < 30 * 24 * 60 * 60 * 1000) return parsed.code;
        localStorage.removeItem("match-referral-code");
      }
    } catch { /* ignore */ }
    return null;
  });

  const form = useForm<CadastroFormData>({
    resolver: zodResolver(cadastroSchema),
    defaultValues: EMPTY_DEFAULTS,
  });
  const isLoading = form.formState.isSubmitting;

  const senha = form.watch("senha");
  const passwordCheck = usePasswordCheck(senha, {
    email: form.watch("email"),
    name: form.watch("nome"),
  });

  if (isAuthenticated && !authLoading) {
    return <Navigate to="/produtos" replace />;
  }

  const handleCadastro = async (data: CadastroFormData) => {
    try {
      const { data: json, error } = await supabase.functions.invoke("register-company", {
        body: {
          contact: {
            full_name: data.nome,
            email: data.email,
            phone: data.whatsapp.replace(/\D/g, ""),
            password: data.senha,
            accepted_terms: data.aceiteTermos === true,
          },
          referral_code: refCode ?? undefined,
        },
      });

      if (error || json?.error) {
        let description = json?.error || "Tente novamente mais tarde.";
        if (!json?.error && error) {
          try {
            const body = await (error as any).context?.json?.();
            if (body?.error) description = body.error;
          } catch { /* use default */ }
        }
        captureError(error || new Error(json?.error), {
          source: "Cadastro",
          operation: "cadastro",
          extra: { email: data.email, errorMessage: description },
        });
        toast.error("Erro no cadastro", { description });
        return;
      }

      try {
        localStorage.removeItem("match-referral-code");
      } catch { /* ignore */ }

      toast.success("Conta criada com sucesso!", {
        description: "Faça login para continuar. Quem veio por convite já encontra a empresa pronta; senão, você a cadastra na próxima etapa.",
        duration: 8000,
      });
      navigate("/login");
    } catch (error: any) {
      captureError(error, {
        source: "Cadastro",
        operation: "cadastro",
        extra: { email: data.email },
      });
      toast.error("Erro no cadastro", {
        description: "Não foi possível conectar ao servidor. Tente novamente.",
      });
    }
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
      <div className="relative z-10 w-full max-w-xl py-8">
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
        {natal && <EnfeitesCadastro />}
        <Card
          className={cn(
            "border-border/50 shadow-xl [&_input]:caret-[#EF8219] [&_input]:focus-visible:ring-[#EF8219] [&_input]:focus-visible:border-[#EF8219]",
            natal && CARD_NATAL,
          )}
          style={{ ["--ring" as any]: "354 100% 29%" }}
        >
          <CardHeader className={cn("pb-4", natal && "pt-14")}>
            <CardTitle className="text-lg">Crie sua conta</CardTitle>
          </CardHeader>
          <CardContent>
            <FormErrorBoundary>
              {refCode && (
                <div className="mb-4 rounded-md border border-brl-primary/30 bg-brl-primary/5 px-3 py-2 text-sm">
                  <p className="font-medium">Cadastro via indicação BRL Match</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Código: <span className="font-mono">{refCode}</span>
                  </p>
                </div>
              )}
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleCadastro)} className="space-y-6">

                  {/* ── Seus dados ── */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                      <User className="h-4 w-4" />
                      Seus dados
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <FormField
                        control={form.control}
                        name="nome"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nome Completo *</FormLabel>
                            <div className="relative">
                              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <FormControl>
                                <Input className="pl-10" placeholder="João Silva" {...field} />
                              </FormControl>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>E-mail *</FormLabel>
                            <div className="relative">
                              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <FormControl>
                                <Input className="pl-10" type="email" placeholder="joao@empresa.com" {...field} />
                              </FormControl>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="whatsapp"
                        render={({ field }) => (
                          <FormItem className="md:col-span-2">
                            <FormLabel>Contato *</FormLabel>
                            <div className="relative">
                              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <FormControl>
                                <Input
                                  className="pl-10"
                                  placeholder="(11) 99999-9999"
                                  {...field}
                                  onChange={(e) => field.onChange(formatWhatsApp(e.target.value))}
                                />
                              </FormControl>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  {/* ── Senha ── */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                      <Lock className="h-4 w-4" />
                      Senha de Acesso
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <FormField
                        control={form.control}
                        name="senha"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Senha *</FormLabel>
                            <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <FormControl>
                                <Input className="pl-10 pr-10" type={showSenha ? "text" : "password"} placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`} autoComplete="new-password" {...field} />
                              </FormControl>
                              <button type="button" onClick={() => setShowSenha(!showSenha)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                                {showSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="confirmarSenha"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Confirmar Senha *</FormLabel>
                            <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <FormControl>
                                <Input className="pl-10 pr-10" type={showConfirmarSenha ? "text" : "password"} placeholder="••••••••" {...field} />
                              </FormControl>
                              <button type="button" onClick={() => setShowConfirmarSenha(!showConfirmarSenha)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                                {showConfirmarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <PasswordStrengthMeter
                      password={senha}
                      check={passwordCheck}
                      email={form.watch("email")}
                      name={form.watch("nome")}
                    />
                  </div>

                  {/* ── Aceite ── */}
                  <FormField
                    control={form.control}
                    name="aceiteTermos"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-start gap-2">
                          <FormControl>
                            <Checkbox
                              id="aceite-termos"
                              checked={field.value === true}
                              onCheckedChange={(v) => field.onChange(v === true)}
                            />
                          </FormControl>
                          <label
                            htmlFor="aceite-termos"
                            className="text-sm text-muted-foreground cursor-pointer select-none leading-snug"
                          >
                            Li e aceito a{" "}
                            <Link to="/privacy" target="_blank" className="underline hover:text-primary">
                              Política de Privacidade
                            </Link>{" "}
                            *
                          </label>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Senha vazada só é conhecida após a consulta ao HIBP, que o
                      schema (síncrono) não alcança — daí o gate extra aqui. */}
                  <Button type="submit" className="w-full bg-[#EF8219] hover:bg-[#EF8219]/90 text-white" disabled={isLoading || (!!senha && !passwordCheck.valid)}>
                    <span className="pointer-events-none inline-flex items-center gap-2">
                      {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{isLoading ? "Criando conta..." : "Criar conta"}</span>
                    </span>
                  </Button>

                  <p className="text-center text-sm text-muted-foreground">
                    Já tem conta?{" "}
                    <Link to="/login" className="text-[#EF8219] hover:underline font-medium">
                      Entrar
                    </Link>
                  </p>
                </form>
              </Form>
            </FormErrorBoundary>
          </CardContent>
        </Card>
        </div>

        <div className={cn("text-center text-xs mt-4 space-y-1", natal ? TEXTO_NATAL : "text-muted-foreground")}>
          <p>Sistema Integrado de Gestão Empresarial</p>
          <p>Brl Educação - 2026</p>
          <p>
            <Link to="/privacy" className={cn("hover:underline", natal ? TEXTO_NATAL : "text-muted-foreground")}>
              Política de Privacidade
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Cadastro;
