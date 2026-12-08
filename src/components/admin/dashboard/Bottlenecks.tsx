import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useBottlenecks } from "@/hooks/useAdminDashboard";
import { AlertTriangle } from "lucide-react";
import { getStatusLabel } from "@/lib/journey-status";
import { useMemo } from "react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

const GROUP_COLORS = [
  { bg: "bg-red-50 dark:bg-red-950/30", border: "border-red-200 dark:border-red-800", icon: "text-red-500", badge: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300" },
  { bg: "bg-amber-50 dark:bg-amber-950/30", border: "border-amber-200 dark:border-amber-800", icon: "text-amber-500", badge: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300" },
  { bg: "bg-orange-50 dark:bg-orange-950/30", border: "border-orange-200 dark:border-orange-800", icon: "text-orange-500", badge: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300" },
  { bg: "bg-purple-50 dark:bg-purple-950/30", border: "border-purple-200 dark:border-purple-800", icon: "text-purple-500", badge: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300" },
  { bg: "bg-blue-50 dark:bg-blue-950/30", border: "border-blue-200 dark:border-blue-800", icon: "text-blue-500", badge: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300" },
  { bg: "bg-cyan-50 dark:bg-cyan-950/30", border: "border-cyan-200 dark:border-cyan-800", icon: "text-cyan-500", badge: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-300" },
  { bg: "bg-pink-50 dark:bg-pink-950/30", border: "border-pink-200 dark:border-pink-800", icon: "text-pink-500", badge: "bg-pink-100 text-pink-700 dark:bg-pink-900 dark:text-pink-300" },
];

export default function Bottlenecks() {
  const { data, isLoading } = useBottlenecks();

  const stuckByStatus = useMemo(() => {
    if (!data?.stuckCompanies) return [];
    const grouped: Record<string, Array<{ name: string; days: string }>> = {};
    for (const c of data.stuckCompanies) {
      const status = c.journey_status;
      if (!grouped[status]) grouped[status] = [];
      grouped[status].push({
        name: c.name,
        days: formatDistanceToNow(parseISO(c.updated_at), { locale: ptBR }),
      });
    }
    return Object.entries(grouped)
      .map(([status, companies]) => ({ status, label: getStatusLabel(status), companies }))
      .sort((a, b) => b.companies.length - a.companies.length);
  }, [data?.stuckCompanies]);

  const totalStuck = data?.stuckCompanies.length || 0;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Gargalos</CardTitle>
          {!isLoading && totalStuck > 0 && (
            <Badge variant="destructive" className="text-sm">
              {totalStuck} empresas travadas
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Empresas sem mudança de status há mais de 5 dias</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[160px] w-full" />
        ) : (
          <div className="flex flex-col h-[300px] min-h-0">
            <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-2 shrink-0">
              Empresas travadas (+5 dias)
            </p>
            {stuckByStatus.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center flex-1">Nenhuma empresa travada</p>
            ) : (
              <div className="space-y-3 flex-1 min-h-0 overflow-y-auto">
                {stuckByStatus.map((group, i) => {
                  const colors = GROUP_COLORS[i % GROUP_COLORS.length];
                  return (
                    <div
                      key={group.status}
                      className={`rounded-lg border p-3 ${colors.bg} ${colors.border}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <AlertTriangle className={`w-4 h-4 ${colors.icon}`} />
                        <span className="text-base font-semibold">{group.label}</span>
                        <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${colors.badge}`}>
                          {group.companies.length}
                        </span>
                      </div>
                      {group.companies.map((c) => (
                        <div key={c.name} className="flex items-center justify-between ml-6 py-0.5">
                          <span className="text-base truncate">{c.name}</span>
                          <span className="text-sm text-muted-foreground shrink-0 ml-2">
                            há {c.days}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
