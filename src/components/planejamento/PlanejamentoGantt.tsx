import { cn } from "@/lib/utils";
import type { FaseImplementacao } from "@/types/implementation-timeline";
import { type PlanningProgress, isKpiCompleted } from "@/hooks/usePlanejamento";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const BAR_COLOR = "bg-[#B71C1C]";
const BAR_COLOR_LIGHT = "bg-[#B71C1C]/20";

interface Props {
  fases: FaseImplementacao[];
  progress: PlanningProgress;
}

export function PlanejamentoGantt({ fases, progress }: Props) {
  const totalOkrs = fases.length;
  const okrLabels = Array.from({ length: totalOkrs }, (_, i) => `KR${i + 1}`);

  // Reverse so KR1 is at the bottom
  const reversedFases = [...fases].reverse();

  return (
    <TooltipProvider>
      <div className="w-full rounded-lg border border-border bg-card p-4">
        {/* KR headers */}
        <div
          className="grid gap-0"
          style={{ gridTemplateColumns: `repeat(${totalOkrs}, 1fr)` }}
        >
          {fases.map((fase, i) => (
            <div
              key={i}
              className="text-center pb-2"
            >
              <div className="text-xs text-muted-foreground font-medium">
                KR{i + 1}
              </div>
              <div className="text-[10px] text-muted-foreground/70">
                {fase.periodo}
              </div>
            </div>
          ))}
        </div>

        {/* Phase bars — bottom to top (reversed) */}
        <div className="relative space-y-2">
          {reversedFases.map((fase) => {
            const i = fase.fase - 1;
            const leftPct = (i / totalOkrs) * 100;
            const widthPct = (1 / totalOkrs) * 100;

            const actions = progress[String(i)] || [];
            const totalActions = fase.execucoes.length;
            const doneActions = actions.filter((entry) => isKpiCompleted(entry)).length;
            const phasePct =
              totalActions > 0
                ? Math.round((doneActions / totalActions) * 100)
                : 0;
            return (
              <Tooltip key={fase.fase}>
                <TooltipTrigger asChild>
                  <div className="relative h-8 cursor-pointer">
                    {/* Grid lines */}
                    {okrLabels.map((_, gi) => (
                      <div
                        key={gi}
                        className="absolute top-0 h-full border-l border-border/40"
                        style={{ left: `${(gi / totalOkrs) * 100}%` }}
                      />
                    ))}
                    {/* Background bar */}
                    <div
                      className={cn(
                        "absolute top-1 h-6 rounded",
                        BAR_COLOR_LIGHT
                      )}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    />
                    {/* Progress fill */}
                    <div
                      className={cn(
                        "absolute top-1 h-6 rounded transition-all duration-500",
                        BAR_COLOR
                      )}
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct * (phasePct / 100)}%`,
                      }}
                    />
                    {/* Label */}
                    <div
                      className="absolute top-1 h-6 flex items-center px-2 text-[11px] font-medium text-white truncate pointer-events-none"
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    >
                      <span className="truncate drop-shadow-sm">
                        {fase.nome}
                      </span>
                      {phasePct > 0 && (
                        <span className="ml-auto text-[10px] opacity-90 shrink-0">
                          {phasePct}%
                        </span>
                      )}
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="font-medium text-xs">
                    KR{fase.fase} — {fase.nome}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {doneActions}/{totalActions} ações concluídas ({phasePct}%)
                  </p>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </div>
    </TooltipProvider>
  );
}
