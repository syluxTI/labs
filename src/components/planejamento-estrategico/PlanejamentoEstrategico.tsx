import { useState, useMemo, useCallback } from "react";
import { Accordion } from "@/components/ui/accordion";
import { Progress } from "@/components/ui/progress";
import { PlanningGanttChart } from "./PlanningGanttChart";
import { PhaseAccordionItem } from "./PhaseAccordionItem";
import {
  computePhaseStatus,
  computeOverallProgress,
  initializeProgress,
  type PhaseStatus,
} from "@/lib/planning-utils";
import type { ImplementationTimelineData } from "@/types/implementation-timeline";
import type { PlanningProgress } from "@/types/implementation-timeline";
import { CalendarRange, ListChecks } from "lucide-react";

export function PlanejamentoEstrategico({
  timeline,
  savedProgress,
  onProgressChange,
}: {
  timeline: ImplementationTimelineData;
  savedProgress: PlanningProgress | null;
  onProgressChange: (progress: PlanningProgress) => void;
}) {
  const { fases, capa } = timeline;

  // Initialize progress from saved data, aligning with current fases
  const [progress, setProgress] = useState<PlanningProgress>(() =>
    initializeProgress(fases, savedProgress),
  );

  const overallPct = useMemo(() => computeOverallProgress(fases, progress), [fases, progress]);

  const phaseStatuses = useMemo(() => {
    const map: Record<number, PhaseStatus> = {};
    for (const fase of fases) {
      map[fase.fase] = computePhaseStatus(fase, progress);
    }
    return map;
  }, [fases, progress]);

  const handleToggle = useCallback(
    (faseNum: number, execIndex: number) => {
      setProgress((prev) => {
        const key = String(faseNum);
        const arr = [...(prev[key] ?? [])];
        arr[execIndex] = !arr[execIndex];
        const next = { ...prev, [key]: arr };
        onProgressChange(next);
        return next;
      });
    },
    [onProgressChange],
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Planejamento Estratégico</h1>
        <p className="text-muted-foreground mt-1">{capa.subtitulo}</p>
        <p className="text-sm text-muted-foreground mt-1">
          Plano de Execução em {fases.length} Fases — {fases.length > 0 ? fases[fases.length - 1].periodo.replace(/.*?(\d+)$/, (_, n) => `${n} Meses`) : ""}
        </p>
      </div>

      {/* Gantt Chart */}
      <div className="rounded-lg border p-4">
        <div className="flex items-center gap-2 mb-4">
          <CalendarRange className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-semibold">Cronograma de Implementação</h2>
        </div>
        <PlanningGanttChart fases={fases} phaseStatuses={phaseStatuses} />
      </div>

      {/* Overall progress */}
      <div className="rounded-lg border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Progresso Geral</span>
          <span className="text-sm font-bold tabular-nums">{overallPct}%</span>
        </div>
        <Progress value={overallPct} className="h-3" />
      </div>

      {/* Phases accordion */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-primary" />
          <h2 className="text-lg font-semibold">Fases de Implementação</h2>
        </div>

        <Accordion type="multiple" className="space-y-0">
          {fases.map((fase) => (
            <PhaseAccordionItem
              key={fase.fase}
              fase={fase}
              progress={progress[String(fase.fase)] ?? []}
              status={phaseStatuses[fase.fase] ?? "pendente"}
              onToggle={(i) => handleToggle(fase.fase, i)}
            />
          ))}
        </Accordion>
      </div>
    </div>
  );
}
