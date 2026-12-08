import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useConsultingHours } from "@/hooks/useAdminDashboard";
import { useMemo } from "react";

function parseTimeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function ConsultingHours() {
  const { data: sessions, isLoading } = useConsultingHours();

  const consultants = useMemo(() => {
    if (!sessions) return [];
    const grouped: Record<string, { name: string; totalMinutes: number; sessionCount: number }> = {};
    for (const s of sessions) {
      const id = s.consultant_id;
      if (!grouped[id]) {
        grouped[id] = { name: s.consultant?.full_name || "Sem nome", totalMinutes: 0, sessionCount: 0 };
      }
      const startMin = parseTimeToMinutes(s.start_time);
      const endMin = parseTimeToMinutes(s.end_time);
      const duration = endMin > startMin ? endMin - startMin : 0;
      grouped[id].totalMinutes += duration;
      grouped[id].sessionCount++;
    }
    return Object.values(grouped)
      .map((c) => ({
        ...c,
        totalHours: c.totalMinutes / 60,
        avgMinutes: c.sessionCount > 0 ? Math.round(c.totalMinutes / c.sessionCount) : 0,
      }))
      .sort((a, b) => b.totalHours - a.totalHours);
  }, [sessions]);

  const maxHours = Math.max(...consultants.map((c) => c.totalHours), 1);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Horas de Consultoria</CardTitle>
        <p className="text-xs text-muted-foreground">Total de horas e duração média das sessões concluídas</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[160px] w-full" />
        ) : consultants.length === 0 ? (
          <p className="text-base text-muted-foreground text-center py-6">Nenhuma sessão concluída</p>
        ) : (
          <div className="space-y-3">
            {consultants.map((c) => (
              <div key={c.name}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-base font-medium">{c.name}</span>
                  <span className="text-base text-muted-foreground">
                    {c.sessionCount} sessões · {c.avgMinutes}min média
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-5 bg-muted/50 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-[#93000E]"
                      style={{ width: `${Math.max((c.totalHours / maxHours) * 100, 8)}%` }}
                    />
                  </div>
                  <span className="text-base font-semibold tabular-nums w-12 text-right">
                    {c.totalHours.toFixed(1)}h
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
