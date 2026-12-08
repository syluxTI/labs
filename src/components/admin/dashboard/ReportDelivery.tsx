import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminReportDelivery } from "@/hooks/useAdminDashboard";
import { CheckCircle2, Clock, FileText } from "lucide-react";
import { useMemo } from "react";

type SessionStatus = "published" | "draft" | "pending";

function getSessionStatus(session: {
  reports_published_at: string | null;
  ai_report_status: string | null;
  executive_report_status: string | null;
  implementation_timeline_status: string | null;
}): SessionStatus {
  if (session.reports_published_at) return "published";
  if (
    session.ai_report_status === "approved" &&
    session.executive_report_status === "approved" &&
    session.implementation_timeline_status === "approved"
  )
    return "published";
  if (
    session.ai_report_status === "draft" ||
    session.executive_report_status === "draft" ||
    session.implementation_timeline_status === "draft"
  )
    return "draft";
  return "pending";
}

const STATUS_CONFIG = [
  {
    key: "published" as const,
    label: "Publicados",
    icon: CheckCircle2,
    color: "#10b981",
    barColor: "bg-emerald-500",
    textColor: "text-emerald-600",
  },
  {
    key: "draft" as const,
    label: "Em revisão",
    icon: FileText,
    color: "#3b82f6",
    barColor: "bg-blue-500",
    textColor: "text-blue-600",
  },
  {
    key: "pending" as const,
    label: "Pendentes",
    icon: Clock,
    color: "#9ca3af",
    barColor: "bg-muted-foreground/40",
    textColor: "text-muted-foreground",
  },
];

export default function ReportDelivery() {
  const { data: sessions, isLoading } = useAdminReportDelivery();

  const stats = useMemo(() => {
    if (!sessions || sessions.length === 0) return null;

    const counts: Record<SessionStatus, number> = {
      published: 0,
      draft: 0,
      pending: 0,
    };

    const pendingSessions: Array<{ name: string; status: string }> = [];

    for (const s of sessions) {
      const status = getSessionStatus(s);
      counts[status]++;
      if (status !== "published") {
        const missing: string[] = [];
        if (s.ai_report_status !== "approved") missing.push("Devolutiva");
        if (s.executive_report_status !== "approved") missing.push("Executivo");
        if (s.implementation_timeline_status !== "approved") missing.push("Timeline");
        pendingSessions.push({
          name: s.company?.name || "Empresa",
          status: missing.join(", "),
        });
      }
    }

    return {
      total: sessions.length,
      counts,
      pendingSessions,
    };
  }, [sessions]);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Entregas</CardTitle>
          {stats && (
            <span className="text-sm text-muted-foreground">
              {stats.total} sessões
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Status dos relatórios: Devolutiva, Executivo e Timeline</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[120px] w-full" />
        ) : !stats ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            Nenhum relatório iniciado
          </p>
        ) : (
          <div className="space-y-3">
            {/* Stacked bar */}
            <div className="flex h-4 rounded-full overflow-hidden bg-muted/50">
              {STATUS_CONFIG.map((cfg) => {
                const pct =
                  stats.total > 0
                    ? (stats.counts[cfg.key] / stats.total) * 100
                    : 0;
                if (pct === 0) return null;
                return (
                  <div
                    key={cfg.key}
                    className={`${cfg.barColor} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                  />
                );
              })}
            </div>

            {/* Legend with counts */}
            <div className="flex gap-4">
              {STATUS_CONFIG.map((cfg) => {
                const Icon = cfg.icon;
                return (
                  <div key={cfg.key} className="flex items-center gap-1.5">
                    <Icon className={`w-3.5 h-3.5 ${cfg.textColor}`} />
                    <span className="text-sm">
                      <span className="font-semibold">{stats.counts[cfg.key]}</span>{" "}
                      <span className="text-muted-foreground">{cfg.label}</span>
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Pending sessions list */}
            {stats.pendingSessions.length > 0 && (
              <div className="border-t pt-2 space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Aguardando aprovação
                </p>
                <div className="max-h-[160px] overflow-y-auto space-y-1.5">
                  {stats.pendingSessions.map((s, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <span className="text-sm truncate">{s.name}</span>
                      <span className="text-xs text-muted-foreground shrink-0 ml-2">
                        {s.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
