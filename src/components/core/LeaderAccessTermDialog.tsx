import { useEffect, useState } from "react";
import { FileCheck2, Loader2, Mail } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

interface LeaderAccessTermDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nome do líder sendo cadastrado, para o texto do termo. */
  leaderName: string;
  /** Chamado ao concordar: só então o líder é cadastrado e o e-mail sai. */
  onConfirm: () => void;
  isPending?: boolean;
}

/**
 * Termo de ciência que o dono aceita antes de cadastrar um líder: o líder terá
 * acesso à Imersão (para incluir documentos) e à Execução Guiada. O botão de
 * envio só habilita com o "concordo" marcado, e o aceite é refeito a cada
 * abertura.
 */
export function LeaderAccessTermDialog({
  open,
  onOpenChange,
  leaderName,
  onConfirm,
  isPending = false,
}: LeaderAccessTermDialogProps) {
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (open) setAgreed(false);
  }, [open]);

  const nome = leaderName.trim() || "o líder";

  return (
    <Dialog open={open} onOpenChange={(v) => !isPending && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4" />
            Termo de ciência
          </DialogTitle>
          <DialogDescription>
            Leia antes de cadastrar {nome} e enviar o e-mail.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-md border bg-muted/40 px-4 py-3 text-sm">
          <p>
            Declaro estar ciente de que{" "}
            <strong className="text-foreground">{nome}</strong>, ao ser
            cadastrado(a) como líder, terá acesso à plataforma CORE da empresa
            nos seguintes módulos:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-foreground">Imersão</strong>: para
              incluir documentos da empresa;
            </li>
            <li>
              <strong className="text-foreground">Execução Guiada</strong>:
              para acompanhar e executar o plano de ação.
            </li>
          </ul>
        </div>

        <label
          htmlFor="leader-access-term-agree"
          className="flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5"
        >
          <Checkbox
            id="leader-access-term-agree"
            checked={agreed}
            disabled={isPending}
            onCheckedChange={(v) => setAgreed(v === true)}
            className="mt-0.5"
          />
          <span className="text-sm">Li e concordo com o termo de ciência.</span>
        </label>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Voltar
          </Button>
          <Button
            type="button"
            disabled={!agreed || isPending}
            onClick={onConfirm}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Mail className="h-4 w-4 mr-2" />
            )}
            Concordar e enviar email
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
