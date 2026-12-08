import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { edgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Mail, CheckCircle2, XCircle } from "lucide-react";
import brlLabsLogo from "@/assets/brl-labs-logo.png";

// Página aberta pelo link enviado ao email ATUAL (request-email-change).
// A confirmação exige o clique no botão — se fosse automática no mount, um
// scanner de link do provedor de email consumiria o token de uso único antes
// do usuário. Não exige login: o token é a credencial (confirm-email-change).
export default function ConfirmarEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [newEmail, setNewEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("confirm-email-change", {
        body: { token },
      });
      if (error) {
        throw new Error(await edgeFunctionErrorMessage(error, "Não foi possível confirmar a troca."));
      }
      if (data?.error) throw new Error(data.error);
      return data as { new_email: string };
    },
    onSuccess: (data) => setNewEmail(data.new_email),
    onError: (error: Error) => setErrorMessage(error.message),
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="w-full border-b border-border/60 bg-background/70 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center px-4 py-4 md:px-8 md:py-5">
          <img src={brlLabsLogo} alt="BRL Labs" className="h-8 w-auto object-contain md:h-10" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-16">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-4 w-4" />
              Troca de email
            </CardTitle>
            <CardDescription>
              {newEmail
                ? "Troca confirmada com sucesso!"
                : "Confirme a alteração do email de acesso da sua conta."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!token && (
              <p className="text-sm text-destructive">
                Link inválido — o endereço está incompleto. Abra o link exatamente como veio no email.
              </p>
            )}

            {token && !newEmail && !errorMessage && (
              <Button
                onClick={() => confirmMutation.mutate()}
                disabled={confirmMutation.isPending}
                className="w-full gap-2"
              >
                {confirmMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Confirmar troca de email
              </Button>
            )}

            {newEmail && (
              <div className="space-y-4">
                <p className="flex items-start gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                  <span>
                    Seu email de acesso agora é <strong>{newEmail}</strong>. Use-o no próximo
                    login — a senha continua a mesma.
                  </span>
                </p>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/login">Ir para o login</Link>
                </Button>
              </div>
            )}

            {errorMessage && (
              <p className="flex items-start gap-2 text-sm text-destructive">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </p>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
