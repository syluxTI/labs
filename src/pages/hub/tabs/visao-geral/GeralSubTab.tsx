import { Suspense, lazy, useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  Calendar,
  ChevronRight,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAdminPendingAlerts,
  useAdminActivityTimeline,
  useAdminUpcomingSessions,
} from "@/hooks/useAdminDashboard";
import { useAuthContext } from "@/contexts/AuthContext";
import { DashboardWidget } from "../../components/DashboardWidget";
import { KpiCard } from "../../components/KpiCard";
import { useHubDashboard } from "../../hooks/useHubDashboard";

// Segundo (e último) caminho pelo qual o `recharts` entrava no bundle do
// entry — o HubPage é importado de forma eager pelo App.tsx. Lazy aqui,
// com o mesmo skeleton que o próprio gráfico usa enquanto busca os dados.
const ClientGrowthChart = lazy(() =>
  import("../../components/ClientGrowthChart").then((m) => ({
    default: m.ClientGrowthChart,
  })),
);

function formatDateTimeShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function eventTypeLabel(type: string): string {
  const map: Record<string, string> = {
    company_created: "Empresa criada",
    diagnostic_completed: "Diagnóstico concluído",
    diagnostic_started: "Diagnóstico iniciado",
    nps_submitted: "NPS recebido",
    report_published: "Relatório publicado",
    user_created: "Usuário criado",
    onboarding_completed: "Onboarding concluído",
  };
  return map[type] || type.replace(/_/g, " ");
}

export function GeralSubTab() {
  const navigate = useNavigate();
  const { role } = useAuthContext();
  const isAdminOrDirector = role === "admin" || role === "director";
  const { data: hub, isLoading: hubLoading } = useHubDashboard(isAdminOrDirector);
  const { data: alerts, isLoading: alertsLoading } = useAdminPendingAlerts();
  const { data: activity, isLoading: activityLoading } = useAdminActivityTimeline();
  const { data: sessions, isLoading: sessionsLoading } = useAdminUpcomingSessions();

  const alertSections = useMemo(() => {
    if (!alerts) return [];
    return [
      {
        label: "Cadastros pendentes",
        count: alerts.pendingRegistrations.length,
        items: alerts.pendingRegistrations.slice(0, 3).map((r) => r.name),
        cta: () => navigate("/hub#cadastros"),
        accent: "#FFD633",
      },
      {
        label: "Diagnósticos travados",
        count: alerts.stuckDiagnostics.length,
        items: alerts.stuckDiagnostics.slice(0, 3).map((d) => d.company?.name || "—"),
        cta: () => navigate("/admin/respostas"),
        accent: "#E63534",
      },
      {
        label: "Empresas sem consultor",
        count: alerts.unassignedCompanies.length,
        items: alerts.unassignedCompanies.slice(0, 3).map((c) => c.name),
        cta: () => navigate("/admin/carteiras"),
        accent: "#93000E",
      },
      {
        label: "Tarefas atrasadas",
        count: alerts.overdueTasks.length,
        items: alerts.overdueTasks.slice(0, 3).map((t) => `${t.title} — ${t.company?.name ?? "—"}`),
        cta: () => navigate("/consultor/tarefas"),
        accent: "#F59E0B",
      },
    ];
  }, [alerts, navigate]);

  const produtos = [
    { name: "Vanguard", desc: "Diagnóstico de maturidade", color: "#93000E", to: "/admin" },
    { name: "Maestro IA", desc: "Co-piloto com 70+ atividades", color: "#E63534", to: "/maestro" },
    { name: "Core", desc: "Engajamento estruturado", color: "#E6BE29", to: "/core" },
  ];

  return (
    <div className="space-y-5">
      {/* Row 1: KPI fila (regra de 5 segundos) */}
      <DashboardWidget
        id="kpis"
        title="Visão agregada"
        description="Indicadores consolidados de todos os produtos (exceto eventos) · últimos 30 dias"
        wide
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Empresas ativas"
            value={hub?.clientesAtivos.current ?? null}
            change={hub?.clientesAtivos.change ?? null}
            previousValue={hub?.clientesAtivos.previous}
            sparklineData={hub?.clientesAtivos.series}
            accentColor="#FFD633"
            changePeriod="vs mês passado"
            isLoading={hubLoading}
          />
          <KpiCard
            label="Assinaturas Maestro"
            value={hub?.assinaturasMaestro.current ?? null}
            change={hub?.assinaturasMaestro.change ?? null}
            previousValue={hub?.assinaturasMaestro.previous}
            sparklineData={hub?.assinaturasMaestro.series}
            accentColor="#E63534"
            changePeriod="vs mês passado"
            isLoading={hubLoading}
          />
          <KpiCard
            label="NPS"
            value={hub?.nps.current ?? null}
            change={hub?.nps.change ?? null}
            previousValue={hub?.nps.previous}
            sparklineData={hub?.nps.series}
            accentColor="#22C55E"
            changePeriod="vs mês passado"
            isLoading={hubLoading}
          />
          <KpiCard
            label="Reuniões esta semana"
            value={
              hub
                ? `${hub.reunioesSemana.realized}/${hub.reunioesSemana.scheduled}`
                : null
            }
            change={hub?.reunioesSemana.change ?? null}
            previousValue={hub?.reunioesSemana.previous}
            sparklineData={hub?.reunioesSemana.series}
            accentColor="#C0392B"
            changePeriod="vs semana passada"
            isLoading={hubLoading}
            icon={<Calendar className="h-3.5 w-3.5 text-muted-foreground" />}
          />
        </div>
      </DashboardWidget>

      {/* Row 2: gráfico principal */}
      <DashboardWidget
        id="crescimento"
        title="Evolução da base"
        description="Últimos 6 meses · Vanguard e Maestro"
        wide
      >
        <Suspense
          fallback={<Skeleton className="h-[200px] w-full bg-[#242424]" />}
        >
          <ClientGrowthChart />
        </Suspense>
      </DashboardWidget>

      {/* Row 3: alertas + atividade */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DashboardWidget
          id="alertas"
          title="Itens que precisam de atenção"
          description="Ações que dependem de você"
        >
          {alertsLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 w-full bg-muted" />
              ))}
            </div>
          ) : (
            <ul className="space-y-2">
              {alertSections.map((s) => (
                <li key={s.label}>
                  <button
                    type="button"
                    onClick={s.cta}
                    className="group flex w-full items-start gap-2 rounded-md border border-transparent p-2 text-left transition-colors hover:bg-muted/50 hover:border-border"
                    disabled={s.count === 0}
                  >
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 flex-shrink-0"
                      style={{ color: s.count > 0 ? s.accent : "#555" }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[12px] font-medium text-foreground">
                          {s.label}
                        </span>
                        <span
                          className="flex-shrink-0 text-[11px] font-semibold"
                          style={{ color: s.count > 0 ? s.accent : "#555" }}
                        >
                          {s.count}
                        </span>
                      </div>
                      {s.count > 0 && s.items.length > 0 && (
                        <div className="truncate text-[11px] text-muted-foreground">
                          {s.items.join(" · ")}
                        </div>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DashboardWidget>

        <DashboardWidget
          id="atividade"
          title="Atividade recente"
          description="Últimos eventos no sistema"
        >
          {activityLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-10 w-full bg-muted" />
              ))}
            </div>
          ) : !activity || activity.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">Sem eventos recentes.</p>
          ) : (
            <ul className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {activity.slice(0, 5).map((event) => (
                <li
                  key={event.id}
                  className="flex items-start gap-2 rounded-md border border-transparent p-2 hover:bg-muted/50 hover:border-border"
                >
                  <Activity className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[12px] font-medium text-foreground">
                        {event.title || eventTypeLabel(event.event_type)}
                      </span>
                      <span className="flex-shrink-0 text-[10px] text-muted-foreground">
                        {formatDateTimeShort(event.created_at)}
                      </span>
                    </div>
                    {event.company?.name && (
                      <div className="truncate text-[11px] text-muted-foreground">
                        {event.company.name}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DashboardWidget>
      </div>

      {/* Row 4: próximas sessões + atalho de produtos */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DashboardWidget
          id="sessoes"
          title="Próximas sessões"
          description="5 reuniões mais próximas"
        >
          {sessionsLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-10 w-full bg-muted" />
              ))}
            </div>
          ) : !sessions || sessions.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">Nenhuma reunião agendada.</p>
          ) : (
            <ul className="space-y-2">
              {sessions.map((s) => {
                const day = new Date(s.session_date).toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "short",
                });
                return (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 p-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-foreground">
                        {s.company?.name || "Sem empresa"}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {s.consultant?.full_name || "Sem consultor"}
                        {s.session_type ? ` · ${s.session_type}` : ""}
                      </div>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <div className="text-[11px] font-semibold text-primary">{day}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {s.start_time?.slice(0, 5)}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </DashboardWidget>

        <DashboardWidget
          id="produtos"
          title="Acessar produtos"
          description="Atalho rápido para cada plataforma"
        >
          <div className="grid grid-cols-1 gap-2">
            {produtos.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => navigate(p.to)}
                className="group flex items-center gap-4 rounded-md border border-border bg-muted/40 p-3 text-left transition-colors hover:border-primary"
              >
                <div
                  className="h-9 w-1 rounded-full flex-shrink-0"
                  style={{ background: p.color }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-foreground">{p.name}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{p.desc}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-primary" />
              </button>
            ))}
          </div>
        </DashboardWidget>
      </div>
    </div>
  );
}
