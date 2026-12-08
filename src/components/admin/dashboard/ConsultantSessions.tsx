import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useConsultantSessions } from "@/hooks/useAdminDashboard";
import { useMemo } from "react";

export default function ConsultantSessions() {
  const { data: sessions, isLoading } = useConsultantSessions();

  const consultants = useMemo(() => {
    if (!sessions) return [];
    const grouped: Record<string, { name: string; completed: number; scheduled: number; cancelled: number; total: number }> = {};
    for (const s of sessions) {
      const id = s.consultant_id;
      if (!grouped[id]) {
        grouped[id] = { name: s.consultant?.full_name || "Sem nome", completed: 0, scheduled: 0, cancelled: 0, total: 0 };
      }
      grouped[id].total++;
      if (s.status === "completed") grouped[id].completed++;
      else if (s.status === "cancelled") grouped[id].cancelled++;
      else grouped[id].scheduled++;
    }
    return Object.values(grouped).sort((a, b) => b.total - a.total);
  }, [sessions]);

  const maxTotal = Math.max(...consultants.map((c) => c.total), 1);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Sessões por Consultor</CardTitle>
        <p className="text-xs text-muted-foreground">Sessões concluídas, agendadas e canceladas por consultor</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[160px] w-full" />
        ) : consultants.length === 0 ? (
          <p className="text-base text-muted-foreground text-center py-6">Nenhuma sessão registrada</p>
        ) : (
          <div className="space-y-3">
            {consultants.map((c) => {
              const completionRate = c.total > 0 ? Math.round((c.completed / c.total) * 100) : 0;
              return (
                <div key={c.name}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-base font-medium">{c.name}</span>
                    <span className="text-base text-muted-foreground">{completionRate}% concluídas</span>
                  </div>
                  <div className="flex h-5 rounded-full overflow-hidden bg-muted/50">
                    {c.completed > 0 && (
                      <div className="bg-emerald-500 transition-all" style={{ width: `${(c.completed / maxTotal) * 100}%` }} />
                    )}
                    {c.scheduled > 0 && (
                      <div className="bg-blue-500 transition-all" style={{ width: `${(c.scheduled / maxTotal) * 100}%` }} />
                    )}
                    {c.cancelled > 0 && (
                      <div className="bg-red-400 transition-all" style={{ width: `${(c.cancelled / maxTotal) * 100}%` }} />
                    )}
                  </div>
                  <div className="flex gap-3 mt-0.5 text-sm text-muted-foreground">
                    <span>{c.completed} realizadas</span>
                    <span>{c.scheduled} agendadas</span>
                    {c.cancelled > 0 && <span>{c.cancelled} canceladas</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
