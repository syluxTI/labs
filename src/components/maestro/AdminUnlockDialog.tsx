import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Unlock, Loader2 } from 'lucide-react';

interface AdminUnlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dayNumber: number;
  moduleId: number;
  moduleTitle: string;
  onUnlock: () => void;
  isUnlocking: boolean;
}

export function AdminUnlockDialog({
  open,
  onOpenChange,
  dayNumber,
  moduleId,
  moduleTitle,
  onUnlock,
  isUnlocking,
}: AdminUnlockDialogProps) {
  const handleUnlock = () => {
    onUnlock();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Unlock className="w-5 h-5 text-primary" />
            Liberar Módulo {dayNumber}.{moduleId}
          </DialogTitle>
          <DialogDescription>
            {moduleTitle}
          </DialogDescription>
        </DialogHeader>

        <p className="text-sm text-muted-foreground">
          Este módulo será liberado para todos os alunos conectados em tempo real.
        </p>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isUnlocking}>
            Cancelar
          </Button>
          <Button onClick={handleUnlock} disabled={isUnlocking}>
            {isUnlocking ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Unlock className="w-4 h-4 mr-2" />
            )}
            Liberar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
