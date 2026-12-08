import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Lock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PasswordStrengthMeter, usePasswordCheck } from "@/components/ui/password-strength";
import {
  checkPasswordLeaked,
  validatePassword,
  LEAKED_PASSWORD_MESSAGE,
  PASSWORD_MIN_LENGTH,
} from "@/lib/password";

/**
 * Card de troca de senha do próprio usuário logado.
 * Mesma política do portal do cliente (pages/Configuracoes.tsx):
 * revalida a senha atual, aplica a política BRL-183 e checa HIBP.
 */
export function AlterarSenhaCard() {
  const { user } = useAuthContext();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const newPasswordCheck = usePasswordCheck(newPassword, { email: user?.email });

  const updatePasswordMutation = useMutation({
    mutationFn: async () => {
      const { valid, errors } = validatePassword(newPassword, { email: user?.email });
      if (!valid) throw new Error(errors[0]);
      if (newPassword !== confirmPassword) throw new Error("As senhas não coincidem");
      if (newPassword === currentPassword) throw new Error("A nova senha deve ser diferente da atual");
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user?.email || "",
        password: currentPassword,
      });
      if (signInError) throw new Error("Senha atual incorreta");
      // Falha em aberto: se o HIBP estiver indisponível, `leaked` vem false e a
      // troca segue — a política estrutural acima é a garantia que não abre mão.
      const { leaked } = await checkPasswordLeaked(newPassword);
      if (leaked) throw new Error(LEAKED_PASSWORD_MESSAGE);
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Senha atualizada com sucesso!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao atualizar senha");
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Lock className="w-4 h-4" />
          Alterar Senha
        </CardTitle>
        <CardDescription>Atualize sua senha de acesso</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="currentPassword">Senha atual</Label>
          <Input
            id="currentPassword"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="newPassword">Nova senha</Label>
          <Input
            id="newPassword"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
            autoComplete="new-password"
          />
          <PasswordStrengthMeter password={newPassword} check={newPasswordCheck} email={user?.email} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirmar nova senha</Label>
          <Input
            id="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repita a nova senha"
            autoComplete="new-password"
          />
        </div>
        <div className="flex justify-end">
          <Button
            onClick={() => updatePasswordMutation.mutate()}
            disabled={
              updatePasswordMutation.isPending ||
              !currentPassword ||
              !newPassword ||
              !confirmPassword ||
              !newPasswordCheck.acceptable
            }
            variant="outline"
            className="gap-2"
          >
            {updatePasswordMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            Alterar Senha
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
