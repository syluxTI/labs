import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useAdminPendingAlerts, useAdminUpcomingSessions } from "@/hooks/useAdminDashboard";
import {
  AlertCircle,
  Clock,
  UserX,
  CalendarX,
  Calendar,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useMemo } from "react";

function getSessionLabel(type: string | null, kr: number | null): string {
  if (type === "devolutiva") return "Devolutiva";
  if (type === "reuniao_final" || type === "final") return "Reunião Final";
  if (kr) return `KR ${kr}`;
  return "Sessão";
}

interface ActionItem {
  id: string;
  icon: React.ElementType;
  iconColor: string;
  text: string;
  detail: string;
  type: "alert" | "session";
  onClick?: () => void;
}

export default function ActionsList() {
  const navigate = useNavigate();
  const { data: alerts, isLoading: alertsLoading } = useAdminPendingAlerts();
  const { data: sessions, isLoading: sessionsLoading } = useAdminUpcomingSessions();

  const isLoading = alertsLoading || sessionsLoading;

  const items = useMemo(() => {
    const result: ActionItem[] = [];

    if (alerts) {
      for (const c of alerts.pendingRegistrations) {
        result.push({
          id: `reg-${c.id}`,
          icon: AlertCircle,
          iconColor: "bg-amber-500/20 text-amber-600",
          text: c.name,
          detail: "Cadastro pendente",
          type: "alert",
          onClick: () => navigate("/hub#cadastros"),
        });
      }
      for (const d of alerts.stuckDiagnostics) {
        result.push({
          id: `diag-${d.id}`,
          icon: Clock,
          iconColor: "bg-red-500/20 text-red-600",
          text: (d.company as any)?.name || "Empresa",
          detail: "Insight 360° travado (+7 dias)",
          type: "alert",
        });
      }
      for (const c of alerts.unassignedCompanies.slice(0, 3)) {
        result.push({
          id: `unassign-${c.id}`,
          icon: UserX,
          iconColor: "bg-purple-500/20 text-purple-600",
          text: c.name,
          detail: "Sem consultor",
          type: "alert",
          onClick: () => navigate(`/vanguard/empresas/${c.id}`),
        });
      }
      for (const t of alerts.overdueTasks) {
        result.push({
          id: `task-${t.id}`,
          icon: CalendarX,
          iconColor: "bg-orange-500/20 text-orange-600",
          text: t.title,
          detail: (t.company as any)?.name || "",
          type: "alert",
        });
      }
    }

    if (sessions) {
      for (const s of sessions) {
        result.push({
          id: `session-${s.id}`,
          icon: Calendar,
          iconColor: "bg-blue-500/20 text-blue-600",
          text: s.company?.name || "Empresa",
          detail: `${format(parseISO(s.session_date), "dd/MM", { locale: ptBR })} ${s.start_time?.slice(0, 5)} · ${getSessionLabel(s.session_type, s.kr_number)}${s.consultant?.full_name ? ` · ${s.consultant.full_name}` : ""}`,
          type: "session",
        });
      }
    }

    return result;
  }, [alerts, sessions, navigate]);

  const alertCount = items.filter((i) => i.type === "alert").length;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Ações & Sessões</CardTitle>
          {!isLoading && alertCount > 0 && (
            <Badge variant="destructive" className="text-sm">
              {alertCount} alertas
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Alertas pendentes e próximas sessões agendadas</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            Nenhuma ação pendente
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[320px] overflow-y-auto">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-2.5 p-2 rounded-lg hover:bg-muted/50 transition-colors ${item.onClick ? "cursor-pointer" : ""}`}
                  onClick={item.onClick}
                >
                  <div className={`p-1.5 rounded-md shrink-0 ${item.iconColor}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium truncate">{item.text}</p>
                    <p className="text-sm text-muted-foreground truncate">
                      {item.detail}
                    </p>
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
