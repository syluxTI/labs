import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useKrProgress } from "@/hooks/useAdminDashboard";
import { useMemo } from "react";
import { JOURNEY_STATUS_LABELS, type JourneyStatus } from "@/lib/journey-status";

const KR_PHASES = [
  {
    key: "kr1",
    label: "KR 1",
    color: "#8b5cf6",
    statuses: ["action_plan_kr1_doing", "meeting_kr1_pending_schedule", "meeting_kr1_scheduled"],
  },
  {
    key: "kr2",
    label: "KR 2",
    color: "#3b82f6",
    statuses: ["action_plan_kr2_doing", "meeting_kr2_pending_schedule", "meeting_kr2_scheduled"],
  },
  {
    key: "kr3",
    label: "KR 3",
    color: "#06b6d4",
    statuses: ["action_plan_kr3_doing", "meeting_kr3_pending_schedule", "meeting_kr3_scheduled"],
  },
  {
    key: "kr4",
    label: "KR 4",
    color: "#f59e0b",
    statuses: ["action_plan_kr4_doing", "meeting_kr4_pending_schedule", "meeting_kr4_scheduled"],
  },
  {
    key: "kr5",
    label: "KR 5",
    color: "#ec4899",
    statuses: ["action_plan_kr5_doing", "meeting_kr5_pending_schedule", "meeting_kr5_scheduled"],
  },
  {
    key: "final",
    label: "Final",
    color: "#93000E",
    statuses: ["final_devolutiva", "final_meeting_pending_schedule", "final_meeting_scheduled"],
  },
  {
    key: "concluido",
    label: "Concluído",
    color: "#10b981",
    statuses: ["cycle_completed"],
  },
];

export default function KrProgress() {
  const { data: companies, isLoading } = useKrProgress();

  const phases = useMemo(() => {
    if (!companies) return [];
    return KR_PHASES.map((phase) => ({
      ...phase,
      count: companies.filter((c) => phase.statuses.includes(c.journey_status)).length,
    }));
  }, [companies]);

  const totalInKr = phases.reduce((s, p) => s + p.count, 0);
  const maxCount = Math.max(...phases.map((p) => p.count), 1);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Progresso dos KRs</CardTitle>
          {!isLoading && (
            <span className="text-base text-muted-foreground">{totalInKr} empresas</span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Empresas em cada fase de execução dos KRs</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[160px] w-full" />
        ) : totalInKr === 0 ? (
          <p className="text-base text-muted-foreground text-center py-6">
            Nenhuma empresa em fase de KR
          </p>
        ) : (
          <div className="space-y-2">
            {phases.map((phase) => (
              <div key={phase.key} className="flex items-center gap-3">
                <span className="text-base text-muted-foreground w-20 text-right shrink-0">
                  {phase.label}
                </span>
                <div className="flex-1 h-5 bg-muted/50 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max((phase.count / maxCount) * 100, phase.count > 0 ? 8 : 0)}%`,
                      backgroundColor: phase.color,
                    }}
                  />
                </div>
                <span className="text-base font-semibold tabular-nums w-8 text-right">
                  {phase.count}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
