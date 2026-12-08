import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Mail, ArrowLeft, CheckCircle2 } from "lucide-react";
import { FormErrorBoundary } from "@/components/shared/FormErrorBoundary";
import brlLabsLogo from "@/assets/brl-labs-logo.png";

const ForgotPassword = () => {
  const { resetPasswordForEmail } = useAuth();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const trimmed = email.trim().toLowerCase();

    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setError("Informe um e-mail válido.");
      setLoading(false);
      return;
    }

    // Check if the email is registered (uses security definer RPC — bypasses RLS)
    const { data: exists } = await supabase.rpc("check_email_registered", {
      input_email: trimmed,
    });

    if (!exists) {
      setError("Usuário não encontrado na nossa base de dados, você já realizou o cadastro?");
      setLoading(false);
      return;
    }

    const { error } = await resetPasswordForEmail(trimmed);
    if (error) {
      setError(error.message);
    } else {
      setSent(true);
    }
    setLoading(false);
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
            <CardTitle className="text-lg">Recuperar senha</CardTitle>
            <CardDescription>
              {sent
                ? "Link de recuperação enviado!"
                : "Informe seu e-mail para receber o link de recuperação"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormErrorBoundary>
              <div hidden={!sent} className="space-y-4">
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                  <CheckCircle2 className="h-12 w-12 text-green-500" />
                  <p className="text-sm text-muted-foreground">
                    Enviamos um link de recuperação para <strong>{email}</strong>. Verifique sua caixa de entrada e spam.
                  </p>
                </div>
                <Link to="/login">
                  <Button variant="outline" className="w-full">
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Voltar ao login
                  </Button>
                </Link>
              </div>
              <form hidden={sent} onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                    data-lpignore="true"
                    data-1p-ignore
                  />
                </div>
                <p className="text-sm text-destructive" hidden={!error}>{error}</p>
                <Button type="submit" className="w-full" disabled={loading}>
                  <span className="pointer-events-none inline-flex items-center gap-2">
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                    <span>{loading ? "Enviando..." : "Enviar link de recuperação"}</span>
                  </span>
                </Button>
                <Link to="/login" className="block">
                  <Button variant="ghost" className="w-full text-muted-foreground">
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Voltar ao login
                  </Button>
                </Link>
              </form>
            </FormErrorBoundary>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ForgotPassword;
