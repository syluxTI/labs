import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ChurnDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "churn" | "reactivate";
  companyName: string;
  loading?: boolean;
  /** reason só é preenchido no modo churn */
  onConfirm: (reason?: string) => void;
}

export function ChurnDialog({
  open,
  onOpenChange,
  mode,
  companyName,
  loading,
  onConfirm,
}: ChurnDialogProps) {
  const [reason, setReason] = useState("");

  const isChurn = mode === "churn";

  const handleConfirm = () => {
    onConfirm(isChurn ? reason.trim() || undefined : undefined);
  };

  // Limpa o motivo ao fechar para não vazar entre aberturas.
  const handleOpenChange = (next: boolean) => {
    if (!next) setReason("");
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isChurn ? "Registrar churn?" : "Reativar acesso?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isChurn ? (
              <>
                Isso marca <strong>{companyName}</strong> como churned e{" "}
                <strong>revoga o acesso ao Vanguard</strong> de todos os usuários
                da empresa imediatamente. A ação pode ser revertida depois pelo
                botão "Reativar acesso".
              </>
            ) : (
              <>
                Isso reativa <strong>{companyName}</strong> e{" "}
                <strong>restaura o acesso ao Vanguard</strong> de todos os
                usuários da empresa.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {isChurn && (
          <div className="space-y-2">
            <Label htmlFor="churn-reason">Motivo (opcional)</Label>
            <Textarea
              id="churn-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: cliente cancelou o contrato, inadimplência, etc."
              rows={3}
            />
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={loading}
            className={cn(
              isChurn &&
                "bg-red-600 hover:bg-red-700 focus-visible:ring-red-600",
            )}
          >
            {loading
              ? "Processando..."
              : isChurn
                ? "Confirmar churn"
                : "Reativar acesso"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
