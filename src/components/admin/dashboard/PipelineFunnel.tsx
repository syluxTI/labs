import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminPipelineData } from "@/hooks/useAdminDashboard";
import { JOURNEY_PHASE_GROUPINGS } from "@/lib/journey-status";
import { useMemo } from "react";

export default function PipelineFunnel() {
  const { data: companies, isLoading } = useAdminPipelineData();

  const chartData = useMemo(() => {
    if (!companies) return [];
    return JOURNEY_PHASE_GROUPINGS.map((phase) => {
      const count = companies.filter((c) =>
        (phase.statuses as readonly string[]).includes(c.journey_status)
      ).length;
      return { label: phase.label, count, color: phase.color };
    });
  }, [companies]);

  const maxCount = Math.max(...chartData.map((d) => d.count), 1);
  const total = chartData.reduce((sum, d) => sum + d.count, 0);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Pipeline por Fase</CardTitle>
          {!isLoading && total > 0 && (
            <span className="text-sm text-muted-foreground">{total} empresas</span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Distribuição das empresas por etapa da jornada</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[140px] w-full" />
        ) : total === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            Nenhuma empresa cadastrada
          </p>
        ) : (
          <div className="space-y-2">
            {chartData.map((phase) => (
              <div key={phase.label} className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground w-24 text-right shrink-0 truncate">
                  {phase.label}
                </span>
                <div className="flex-1 h-5 bg-muted/50 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max((phase.count / maxCount) * 100, phase.count > 0 ? 4 : 0)}%`,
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
