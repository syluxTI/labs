import { Check, CheckCircle2, Loader2, Lock, Route } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CorePanel } from "@/components/core/ui/CorePanel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { Cycle } from "@/hooks/core/useCycles";
import {
  useUpdateEngagement,
  type EngagementWithRelations,
} from "@/hooks/core/useEngagements";
import {
  FASES_ORDEM,
  FASE_LABELS,
  type Fase,
} from "@/lib/core-methodology";
import { faseNumero } from "@/lib/core/journey";
import { cn } from "@/lib/utils";
import type { PhaseState } from "@/hooks/core/useCoreJourneyProgress";

/**
 * Jornada do ciclo + controles de fase do console de engagement (Empresas).
 * Concentra o avançar/voltar fase e o encerramento do ciclo que antes
 * viviam espalhados nas páginas de fase do portal do cliente.
 *
 * Fases que o ciclo ainda não alcançou aparecem com cadeado e explicam o
 * porquê ao serem abertas (`ConsoleFaseGate`) — continuam clicáveis de
 * propósito: o padrão do repo é staff atravessar locks, então aqui o consultor
 * ganha o motivo, não uma porta fechada.
 */
export function ConsoleFaseControls({
  engagement,
  cycle,
  canEdit,
  selectedFase,
  onSelectFase,
  phaseStates,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  canEdit: boolean;
  selectedFase: Fase | null;
  onSelectFase: (f: Fase) => void;
  phaseStates: Record<Fase, PhaseState>;
}) {
  const updateEngagement = useUpdateEngagement();
  const fase = cycle.current_fase as Fase;
  const isCompleted = engagement.status === "completed";

  return (
    <CorePanel
      icon={Route}
      title="Jornada no ciclo"
      description={
        <>
          Ciclo {cycle.cycle_number} · fase atual:{" "}
          <span className="text-foreground">
            {FASE_LABELS[fase] ?? cycle.current_fase}
          </span>
          . Clique numa fase para abri-la e gerenciá-la aqui mesmo.
        </>
      }
      bodyClassName="space-y-4"
    >
      <div className="flex flex-wrap gap-2">
        {FASES_ORDEM.map((f) => {
          const state = phaseStates[f];
          const isSelected = selectedFase === f;
          const isLocked = state === "locked";
          const isCurrent = state === "active";
          return (
            <button
              key={f}
              type="button"
              onClick={() => onSelectFase(f)}
              aria-pressed={isSelected}
              title={
                isLocked
                  ? `Conclua a fase ${FASE_LABELS[fase] ?? cycle.current_fase} para liberar.`
                  : undefined
              }
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border py-1.5 pl-1.5 pr-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary/50 bg-primary/10 text-foreground"
                  : "border-border hover:border-primary/30 hover:bg-muted/60",
                isLocked && !isSelected && "text-muted-foreground",
              )}
            >
              {/* Mesma trilha da sidebar: ✓ concluída · número amarelo na
                  atual · número apagado nas futuras. */}
              <span
                aria-hidden
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums",
                  state === "completed" &&
                    "text-primary ring-1 ring-primary/50",
                  isCurrent && "bg-primary text-primary-foreground",
                  isLocked && "text-muted-foreground/60 ring-1 ring-border",
                )}
              >
                {state === "completed" ? (
                  <Check className="h-3 w-3" strokeWidth={3} />
                ) : (
                  faseNumero(f)
                )}
              </span>
              {FASE_LABELS[f]}
              {isLocked ? (
                <Lock className="h-3 w-3 shrink-0 text-muted-foreground/60" />
              ) : null}
            </button>
          );
        })}
      </div>

      {canEdit && !isCompleted && fase === "consolidacao" ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  disabled={updateEngagement.isPending}
                >
                  {updateEngagement.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                  )}
                  Encerrar ciclo
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Encerrar o ciclo?</AlertDialogTitle>
                  <AlertDialogDescription>
                    O acompanhamento será marcado como concluído. Este é o
                    fechamento formal do ciclo do cliente.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() =>
                      updateEngagement.mutate({
                        id: engagement.id,
                        patch: {
                          status: "completed",
                          completed_at: new Date().toISOString(),
                        },
                      })
                    }
                  >
                    Encerrar ciclo
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        </div>
      ) : null}
    </CorePanel>
  );
}
