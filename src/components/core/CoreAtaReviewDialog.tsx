import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CoreAtaEditor } from "@/components/core/CoreAtaEditor";

interface CoreAtaReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ataId: string;
  engagementId: string | undefined;
}

/**
 * Modal de revisão/edição de uma Ata Quinzenal — abre na aba Atas da empresa
 * sem tirar o consultor/CS da página. Reusa o `CoreAtaEditor`; Aprovar fecha o
 * modal e a lista de atas se atualiza sozinha (invalidação nos hooks).
 */
export function CoreAtaReviewDialog({
  open,
  onOpenChange,
  ataId,
  engagementId,
}: CoreAtaReviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="sr-only">
          <DialogTitle>Revisar ata</DialogTitle>
        </DialogHeader>
        <CoreAtaEditor
          ataId={ataId}
          engagementId={engagementId}
          onApproved={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
