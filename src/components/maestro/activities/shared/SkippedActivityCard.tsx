import { Ban, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { capstonesFor, CAPSTONE_LABELS } from '@/lib/maestro/activity-dependencies';

// BRL-340: o que o cliente vê no lugar do exercício depois de marcar
// "não possuo esses dados".
//
// Segue o padrão do SkippedGoogleSummary (ZmotActivity): borda tracejada, tom
// apagado, consequência escrita por extenso e o desfazer sempre à mão. O card
// FICA visível — sumir com o exercício sem deixar rastro faria o cliente achar
// que perdeu conteúdo.

export function SkippedActivityCard({
  activityKey,
  onUndo,
  isPending,
}: {
  activityKey: string;
  onUndo: () => void;
  isPending: boolean;
}) {
  const capstones = capstonesFor(activityKey);

  return (
    <div className="m-6 rounded-lg border-2 border-dashed border-border bg-muted/20 px-4 py-3 space-y-3">
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
          <Ban className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Atividade pulada
          </p>
          <p className="font-semibold text-foreground leading-tight">
            Você marcou que não possui esses dados
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {capstones.length > 0 ? (
              <>
                {capstones.length === 2
                  ? 'Seu Playbook e seu Planejamento vão'
                  : `Seu ${CAPSTONE_LABELS[capstones[0]]} vai`}{' '}
                registrar esses dados como{' '}
                <strong className="text-foreground">não informados</strong> — nada vai ser
                inventado no lugar. Se conseguir os dados depois, é só desfazer e responder.
              </>
            ) : (
              <>
                Nada foi inventado no lugar. Se conseguir os dados depois, é só desfazer e
                responder.
              </>
            )}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onUndo}
          disabled={isPending}
          className="text-xs h-7 shrink-0"
        >
          {isPending && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
          Tenho esses dados
        </Button>
      </div>
    </div>
  );
}
