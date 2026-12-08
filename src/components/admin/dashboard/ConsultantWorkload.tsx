import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminConsultantWorkload } from "@/hooks/useAdminDashboard";
import { useMemo } from "react";

export default function ConsultantWorkload() {
  const { data: assignments, isLoading } = useAdminConsultantWorkload();

  const chartData = useMemo(() => {
    if (!assignments) return [];
    const seen = new Set<string>();
    const grouped: Record<string, { name: string; count: number }> = {};
    for (const a of assignments) {
      const key = `${a.consultant_id}:${a.company_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const name = a.consultant?.full_name || "Sem nome";
      if (!grouped[a.consultant_id]) {
        grouped[a.consultant_id] = { name, count: 0 };
      }
      grouped[a.consultant_id].count++;
    }
    return Object.values(grouped).sort((a, b) => b.count - a.count);
  }, [assignments]);

  const maxCount = Math.max(...chartData.map((d) => d.count), 1);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Carga por Consultor</CardTitle>
        <p className="text-xs text-muted-foreground">Quantidade de empresas atribuídas a cada consultor</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[140px] w-full" />
        ) : chartData.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            Nenhum consultor atribuído
          </p>
        ) : (
          <div className="space-y-2.5">
            {chartData.map((item) => (
              <div key={item.name} className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground w-32 text-right shrink-0">
                  {item.name}
                </span>
                <div className="flex-1 h-5 bg-muted/50 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-[#93000E]"
                    style={{
                      width: `${Math.max((item.count / maxCount) * 100, 8)}%`,
                    }}
                  />
                </div>
                <span className="text-base font-semibold tabular-nums w-8 text-right">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
