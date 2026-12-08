import { useState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { impersonateUser } from "@/lib/impersonation";

export interface ImpersonateTarget {
  id: string;
  name: string;
  email: string | null;
}

/**
 * Confirmação de "Acessar como cliente" para um usuário específico (BRL-248).
 * Diferente do ImpersonateClientButton (que parte de uma empresa e resolve os
 * logins dela), aqui o alvo já é a própria conta — usado na aba Evento do Hub,
 * onde as contas (Pulso/Atlas/Maestro) normalmente não têm empresa vinculada.
 */
export function ImpersonateUserDialog({
  target,
  onOpenChange,
  returnPath,
  returnLabel,
  dialogClassName,
}: {
  target: ImpersonateTarget | null;
  onOpenChange: (open: boolean) => void;
  returnPath?: string;
  returnLabel?: string;
  /** Tema do portal (ex.: "core-theme dark" no Hub) — o Dialog renderiza no body, fora do shell. */
  dialogClassName?: string;
}) {
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (!target) return;
    setSubmitting(true);
    try {
      // Hard-redirects into the client portal on success.
      await impersonateUser({
        userId: target.id,
        clientLabel: target.name,
        returnPath,
        returnLabel,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível acessar a conta.");
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className={dialogClassName}>
        <DialogHeader>
          <DialogTitle>Acessar como cliente</DialogTitle>
          <DialogDescription>
            Você vai entrar no sistema como este cliente para ver exatamente o que
            ele vê. Use o botão "{returnLabel ?? "Voltar ao Admin"}" para retornar à sua conta.
          </DialogDescription>
        </DialogHeader>

        {target && (
          <div className="flex flex-col rounded-md border p-3">
            <span className="text-sm font-medium">{target.name}</span>
            {target.email && (
              <span className="text-xs text-muted-foreground">{target.email}</span>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={submitting} className="gap-2">
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            Acessar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
