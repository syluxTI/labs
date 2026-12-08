import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useConsultorData } from "@/hooks/useConsultorData";
import { useKrPendingValidations } from "@/hooks/useKrPendingValidations";
import { useCorePortfolio, type AlertKind } from "@/hooks/core/useCorePortfolio";
import { FASE_LABELS, type Fase } from "@/lib/core-methodology";
import { JOURNEY_PHASE_GROUPINGS, getStatusLabel } from "@/lib/journey-status";
import { computeNps } from "@/lib/nps";
import { DashboardWidget } from "../components/DashboardWidget";
import { KpiCard } from "../components/KpiCard";
import { CoreSemCsWidget, VanguardSemCsWidget } from "../components/SemCsWidgets";
import {
  Briefcase,
  ClipboardCheck,
  CheckSquare,
  Inbox,
  CalendarDays,
  CalendarClock,
  Video,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronRight,
  Smile,
  HeartPulse,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";

/* ============================ helpers ============================ */

const PENDING_SCHEDULE = new Set<string>([
  "devolutiva_awaiting_schedule",
  "meeting_kr1_pending_schedule",
  "meeting_kr2_pending_schedule",
  "meeting_kr3_pending_schedule",
  "meeting_kr4_pending_schedule",
  "meeting_kr5_pending_schedule",
  "final_meeting_pending_schedule",
]);

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
function isoInDays(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}
function monthStartIso(): string {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), 1).toISOString().slice(0, 10);
}

function sessionTypeLabel(t: string | null): string {
  if (!t) return "Sessão";
  if (t === "diagnostic") return "Diagnóstico";
  if (t === "devolutiva") return "Devolutiva";
  if (t.includes("final")) return "Reunião Final";
  const m = t.match(/kr[_-]?(\d)/i) || t.match(/(\d)/);
  if (m) return `Reunião KR${m[1]}`;
  return t.replace(/_/g, " ");
}

const npsScore = computeNps;

function fmtDay(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

/* ============================ entrypoint ============================ */

export function CockpitTab() {
  const { isCS } = useAuthContext();
  return isCS ? <CsCockpit /> : <ConsultantCockpit />;
}

/* ============================ Consultor ============================ */

interface NpsRow {
  company_id: string;
  program_indication: number | null;
  consultoria: number | null;
  created_at: string;
}

function ConsultantCockpit() {
  const { user } = useAuthContext();
  const { companies, sessions, tasks, metrics, updateTaskStatus, isLoading } = useConsultorData();
  const { data: pendingValidations } = useKrPendingValidations();

  const companyName = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of companies) m.set(c.company_id, c.company.trading_name || c.company.name);
    return m;
  }, [companies]);

  const carteiraIds = useMemo(() => companies.map((c) => c.company_id), [companies]);

  const { data: npsRows = [] } = useQuery({
    queryKey: ["consultor-cockpit-nps", carteiraIds],
    queryFn: async (): Promise<NpsRow[]> => {
      if (carteiraIds.length === 0) return [];
      const { data } = await supabase
        .schema("vanguard")
        .from("nps_surveys" as never)
        .select("company_id, program_indication, consultoria, created_at" as never)
        .in("company_id" as never, carteiraIds as never)
        .order("created_at" as never, { ascending: false });
      return (data as unknown as NpsRow[]) ?? [];
    },
    enabled: carteiraIds.length > 0,
  });

  const { data: unread = 0 } = useQuery({
    queryKey: ["consultor-cockpit-unread", user?.id],
    queryFn: async () => {
      if (!user?.id) return 0;
      const { data: linked } = await supabase
        .from("company_team_members")
        .select("company_id")
        .eq("user_id", user.id);
      if (!linked?.length) return 0;
      const ids = linked.map((l) => l.company_id);
      const { count } = await supabase
        .from("chat_messages")
        .select("*", { count: "exact", head: true })
        .in("company_id", ids)
        .eq("product", "vanguard")
        .eq("sender_type", "client")
        .eq("is_read", false);
      return count || 0;
    },
    enabled: !!user?.id,
    refetchInterval: 60000,
  });

  /* -------- métricas -------- */
  const reunioesMes = useMemo(() => {
    const ms = monthStartIso();
    return sessions.filter((s) => s.status === "completed" && s.session_date >= ms).length;
  }, [sessions]);

  const npsMedio = useMemo(
    () => npsScore(npsRows.map((n) => Number(n.program_indication)).filter((v) => !Number.isNaN(v))),
    [npsRows],
  );

  /* -------- caixa de ação -------- */
  const overdueTasks = useMemo(
    () => tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date < todayIso()),
    [tasks],
  );
  const openTasks = useMemo(
    () => tasks.filter((t) => t.status !== "completed" && !(t.due_date && t.due_date < todayIso())),
    [tasks],
  );
  const toSchedule = useMemo(
    () => companies.filter((c) => PENDING_SCHEDULE.has(c.company.journey_status)),
    [companies],
  );
  const validationEntries = useMemo(
    () => Object.entries(pendingValidations?.byCompany ?? {}).filter(([, n]) => (n as number) > 0),
    [pendingValidations],
  );
  const hasActions =
    validationEntries.length > 0 ||
    toSchedule.length > 0 ||
    overdueTasks.length > 0 ||
    openTasks.length > 0 ||
    unread > 0;

  /* -------- agenda -------- */
  const today = todayIso();
  const in7 = isoInDays(7);
  const todaySessions = useMemo(
    () => sessions.filter((s) => s.session_date === today && s.status !== "cancelled"),
    [sessions, today],
  );
  const weekSessions = useMemo(
    () =>
      sessions.filter(
        (s) => s.session_date > today && s.session_date <= in7 && s.status === "scheduled",
      ),
    [sessions, today, in7],
  );

  /* -------- progresso -------- */
  const phaseCounts = useMemo(() => {
    return JOURNEY_PHASE_GROUPINGS.map((phase) => ({
      ...phase,
      count: companies.filter((c) =>
        (phase.statuses as readonly string[]).includes(c.company.journey_status),
      ).length,
    }));
  }, [companies]);
  const carteiraTotal = companies.length;

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <DashboardWidget id="kpis" title="Meu resumo" description="Sua operação · carteira e mês atual" wide>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Empresas na carteira"
            value={metrics.totalCompanies}
            change={null}
            accentColor="#FFD633"
            isLoading={isLoading}
            icon={<Briefcase className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Reuniões no mês"
            value={reunioesMes}
            change={null}
            accentColor="#C0392B"
            isLoading={isLoading}
            icon={<CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Validações pendentes"
            value={pendingValidations?.total ?? 0}
            change={null}
            accentColor="#F59E0B"
            isLoading={isLoading}
            icon={<ClipboardCheck className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="NPS"
            value={npsMedio ?? "—"}
            change={null}
            accentColor="#22C55E"
            isLoading={isLoading}
            icon={<Smile className="h-3.5 w-3.5 text-muted-foreground" />}
          />
        </div>
      </DashboardWidget>

      {/* Ação + Agenda */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DashboardWidget id="acao" title="O que fazer agora" description="Sua fila priorizada">
          {!hasActions ? (
            <div className="flex items-center gap-2 py-6 text-[13px] text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
              Tudo em dia — nenhuma pendência.
            </div>
          ) : (
            <ul className="space-y-2">
              {validationEntries.map(([cid, n]) => (
                <ActionRow
                  key={`val-${cid}`}
                  to="/vanguard/empresas"
                  icon={ClipboardCheck}
                  accent="#F59E0B"
                  title={`${companyName.get(cid) ?? "Empresa"} — validar evidências de KR`}
                  count={n as number}
                />
              ))}
              {toSchedule.map((c) => (
                <ActionRow
                  key={`sch-${c.company_id}`}
                  to={`/vanguard/empresa/${c.company_id}`}
                  icon={CalendarClock}
                  accent="#FFD633"
                  title={`${companyName.get(c.company_id) ?? c.company.name} — ${getStatusLabel(c.company.journey_status)}`}
                />
              ))}
              {overdueTasks.map((t) => (
                <TaskRow
                  key={`ot-${t.id}`}
                  task={t}
                  overdue
                  onComplete={() => updateTaskStatus.mutate({ id: t.id, status: "completed" })}
                  pending={updateTaskStatus.isPending && updateTaskStatus.variables?.id === t.id}
                />
              ))}
              {openTasks.map((t) => (
                <TaskRow
                  key={`t-${t.id}`}
                  task={t}
                  onComplete={() => updateTaskStatus.mutate({ id: t.id, status: "completed" })}
                  pending={updateTaskStatus.isPending && updateTaskStatus.variables?.id === t.id}
                />
              ))}
              {unread > 0 && (
                <ActionRow
                  to="/vanguard/inbox"
                  icon={Inbox}
                  accent="#E63534"
                  title="Mensagens não lidas de clientes"
                  count={unread}
                />
              )}
            </ul>
          )}
        </DashboardWidget>

        <DashboardWidget id="agenda" title="Agenda" description="Hoje e próximos 7 dias">
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Hoje</p>
              {todaySessions.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">Nenhuma reunião hoje.</p>
              ) : (
                <ul className="space-y-2">
                  {todaySessions.map((s) => (
                    <SessionRow key={s.id} session={s} highlight />
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t border-border pt-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Próximos 7 dias
              </p>
              {weekSessions.length === 0 ? (
                <p className="text-[12px] text-muted-foreground">Sem reuniões agendadas.</p>
              ) : (
                <ul className="space-y-2">
                  {weekSessions.slice(0, 6).map((s) => (
                    <SessionRow key={s.id} session={s} />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </DashboardWidget>
      </div>

      {/* Progresso + NPS */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DashboardWidget id="progresso" title="Progresso da carteira" description="Onde cada empresa está na jornada">
          {carteiraTotal === 0 ? (
            <p className="py-4 text-[12px] text-muted-foreground">Sem empresas na carteira.</p>
          ) : (
            <div className="space-y-2.5">
              {phaseCounts.map((p) => (
                <div key={p.key} className="flex items-center gap-4">
                  <span className="w-28 flex-shrink-0 truncate text-[12px] text-muted-foreground">{p.label}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${carteiraTotal ? (p.count / carteiraTotal) * 100 : 0}%`,
                        background: p.color,
                        minWidth: p.count > 0 ? "6px" : 0,
                      }}
                    />
                  </div>
                  <span className="w-6 flex-shrink-0 text-right text-[12px] font-semibold text-foreground">
                    {p.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </DashboardWidget>

        <DashboardWidget id="nps" title="NPS recente" description="Últimas respostas dos seus clientes">
          {npsRows.length === 0 ? (
            <p className="py-4 text-[12px] text-muted-foreground">Nenhuma resposta de NPS ainda.</p>
          ) : (
            <ul className="divide-y divide-[#2E2E2E]">
              {npsRows
                .filter((n) => n.program_indication !== null)
                .slice(0, 6)
                .map((n, i) => {
                  const score = Number(n.program_indication);
                  const klass =
                    score >= 9
                      ? { label: "Promotor", color: "#22C55E" }
                      : score >= 7
                        ? { label: "Neutro", color: "#F59E0B" }
                        : { label: "Detrator", color: "#E63534" };
                  return (
                    <li key={`${n.company_id}-${i}`} className="flex items-center justify-between gap-4 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12px] font-medium text-foreground">
                          {companyName.get(n.company_id) ?? "Empresa"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{fmtDay(n.created_at.slice(0, 10))}</div>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-2">
                        <span className="text-[15px] font-bold" style={{ color: klass.color }}>
                          {score}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ background: `${klass.color}22`, color: klass.color }}
                        >
                          {klass.label}
                        </span>
                      </div>
                    </li>
                  );
                })}
            </ul>
          )}
        </DashboardWidget>
      </div>
    </div>
  );
}

function ActionRow({
  to,
  icon: Icon,
  accent,
  title,
  count,
}: {
  to: string;
  icon: LucideIcon;
  accent: string;
  title: string;
  count?: number;
}) {
  return (
    <li>
      <Link
        to={to}
        className="group flex items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 transition-colors hover:border-primary/50"
      >
        <span
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md"
          style={{ background: `${accent}1F`, color: accent }}
        >
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">{title}</span>
        {typeof count === "number" && (
          <span
            className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold"
            style={{ background: `${accent}22`, color: accent }}
          >
            {count}
          </span>
        )}
        <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

function TaskRow({
  task,
  overdue,
  onComplete,
  pending,
}: {
  task: { id: string; title: string; company: { name: string } };
  overdue?: boolean;
  onComplete: () => void;
  pending: boolean;
}) {
  return (
    <li className="flex items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2.5">
      <span
        className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md"
        style={{
          background: overdue ? "rgba(230,53,52,0.12)" : "rgba(255,214,51,0.10)",
          color: overdue ? "#E63534" : "#FFD633",
        }}
      >
        {overdue ? <AlertTriangle className="h-4 w-4" /> : <CheckSquare className="h-4 w-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] text-foreground">{task.title}</div>
        <div className="truncate text-[11px] text-muted-foreground">
          {task.company.name}
          {overdue ? " · atrasada" : ""}
        </div>
      </div>
      <button
        type="button"
        onClick={onComplete}
        disabled={pending}
        className="flex flex-shrink-0 items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-[#22C55E]/50 hover:text-[#22C55E] disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
        Concluir
      </button>
    </li>
  );
}

function SessionRow({
  session,
  highlight,
}: {
  session: {
    id: string;
    start_time: string;
    session_date: string;
    session_type: string;
    meeting_url: string | null;
    company: { name: string; trading_name: string | null };
  };
  highlight?: boolean;
}) {
  return (
    <li
      className="flex items-center justify-between gap-2 rounded-md border p-2.5"
      style={{
        borderColor: highlight ? "rgba(255,214,51,0.35)" : "#2E2E2E",
        background: "#1C1C1C",
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-medium text-foreground">
          {session.company.trading_name || session.company.name}
        </div>
        <div className="truncate text-[11px] text-muted-foreground">
          {sessionTypeLabel(session.session_type)}
          {!highlight ? ` · ${fmtDay(session.session_date)}` : ""}
        </div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">
        <span className="text-[12px] font-semibold text-primary">{session.start_time?.slice(0, 5)}</span>
        {session.meeting_url && (
          <a
            href={session.meeting_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            <Video className="h-3 w-3" />
            Entrar
          </a>
        )}
      </div>
    </li>
  );
}

/* ============================ CS (cockpit por produto) ============================ */

/** Rótulos PT dos sinais de risco do portfólio CORE (de useCorePortfolio). */
const CORE_ALERT_LABELS: Record<AlertKind, string> = {
  blocked: "Ação bloqueada",
  critical_kpi: "KPI crítico",
  low_nps: "NPS detrator",
  behind_schedule: "Atrasado no plano",
  stalled: "Parado · +14d sem reunião",
};

interface RiskItem {
  key: string;
  to: string;
  company: string;
  reasons: string[];
}

interface UpcomingItem {
  key: string;
  to: string;
  company: string;
  label: string;
  date: string;
  time: string;
  url: string | null;
}

type CsView = "vanguard" | "core";

const CS_TABS: { id: CsView; label: string; color: string }[] = [
  { id: "vanguard", label: "Vanguard", color: "#C0392B" },
  { id: "core", label: "CORE", color: "#E6BE29" },
];

function CsCockpit() {
  const { user } = useAuthContext();
  // Carteira Vanguard da CS (empresas onde é o CS atribuído via company_team_members).
  const { companies, metrics, isLoading } = useConsultorData();
  // Portfólio CORE inteiro (RLS) — recortado para os engagements desta CS.
  const { data: portfolio } = useCorePortfolio();
  const [view, setView] = useState<CsView>("vanguard");

  const coreClients = useMemo(
    () => (portfolio?.clients ?? []).filter((c) => c.cs_user_id === user?.id),
    [portfolio, user?.id],
  );
  // Clientes CORE órfãos (sem CS responsável) — universo inteiro do portfólio,
  // não só a carteira desta CS.
  const coreSemCs = useMemo(
    () => (portfolio?.clients ?? []).filter((c) => !c.cs_user_id),
    [portfolio],
  );

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ["unread-messages-count", user?.id],
    queryFn: async () => {
      if (!user?.id) return 0;
      const { data: linked } = await supabase
        .from("company_team_members")
        .select("company_id")
        .eq("user_id", user.id);
      if (!linked?.length) return 0;
      const companyIds = linked.map((l) => l.company_id);
      const { count } = await supabase
        .from("chat_messages")
        .select("*", { count: "exact", head: true })
        .in("company_id", companyIds)
        .eq("product", "vanguard")
        .eq("sender_type", "client")
        .eq("is_read", false);
      return count || 0;
    },
    enabled: !!user?.id,
    refetchInterval: 30000,
  });

  const { data: pendingCadastros = 0 } = useQuery({
    queryKey: ["pending-cadastros-count-cs"],
    queryFn: async () => {
      const { count } = await supabase
        .from("companies")
        .select("*", { count: "exact", head: true })
        .eq("is_active", false)
        .in("journey_status", ["client_pending_approval"]);
      return count || 0;
    },
    refetchInterval: 60000,
  });

  const today = todayIso();
  const in7 = isoInDays(7);

  /* ===================== Vanguard ===================== */
  const npsMedio = useMemo(
    () =>
      npsScore(
        companies
          .filter((c) => c.npsScore != null)
          .map((c) => Number(c.npsScore))
          .filter((v) => !Number.isNaN(v)),
      ),
    [companies],
  );
  const vanguardRisks = useMemo<RiskItem[]>(
    () =>
      companies.flatMap((c) => {
        const reasons: string[] = [];
        if (PENDING_SCHEDULE.has(c.company.journey_status)) {
          reasons.push(getStatusLabel(c.company.journey_status));
        }
        if (c.devolutivaStatus === "draft") reasons.push("Devolutiva aguardando aprovação");
        if (c.npsScore != null && Number(c.npsScore) < 7) reasons.push("NPS detrator");
        if (reasons.length === 0) return [];
        return [
          {
            key: `v-${c.company_id}`,
            to: `/vanguard/empresa/${c.company_id}`,
            company: c.company.trading_name || c.company.name,
            reasons,
          },
        ];
      }),
    [companies],
  );
  const vanguardUpcoming = useMemo<UpcomingItem[]>(
    () =>
      companies
        .filter(
          (c) =>
            c.nextSession && c.nextSession.session_date >= today && c.nextSession.session_date <= in7,
        )
        .map((c) => ({
          key: `v-${c.company_id}`,
          to: `/vanguard/empresa/${c.company_id}`,
          company: c.company.trading_name || c.company.name,
          label: sessionTypeLabel(c.nextSession!.session_type),
          date: c.nextSession!.session_date,
          time: c.nextSession!.start_time?.slice(0, 5) ?? "",
          url: null,
        }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
    [companies, today, in7],
  );

  /* ===================== CORE ===================== */
  const coreAtivos = useMemo(() => coreClients.filter((c) => c.status === "active").length, [coreClients]);
  const coreNps = useMemo(() => {
    const vals = coreClients.map((c) => c.nps_score).filter((v): v is number => v != null);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }, [coreClients]);
  const coreRisks = useMemo<RiskItem[]>(
    () =>
      coreClients
        .filter((c) => c.alerts.length > 0)
        .map((c) => ({
          key: `c-${c.engagement_id}`,
          to: `/core/empresas/${c.company_id}`,
          company: c.company_name ?? "Empresa",
          reasons: c.alerts.map((a) => CORE_ALERT_LABELS[a]),
        })),
    [coreClients],
  );
  const coreUpcoming = useMemo<UpcomingItem[]>(
    () =>
      coreClients
        .filter((c) => c.next_meeting_at && c.next_meeting_at.slice(0, 10) <= in7)
        .map((c) => ({
          key: `c-${c.engagement_id}`,
          to: `/core/empresas/${c.company_id}`,
          company: c.company_name ?? "Empresa",
          label: "Reunião CORE",
          date: c.next_meeting_at!.slice(0, 10),
          time: c.next_meeting_at!.slice(11, 16),
          url: c.next_meeting_url,
        }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
    [coreClients, in7],
  );
  const coreFases = useMemo(() => {
    const counts = new Map<Fase, number>();
    for (const c of coreClients) {
      if (c.current_fase) counts.set(c.current_fase, (counts.get(c.current_fase) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [coreClients]);

  return (
    <div className="space-y-5">
      {/* Seletor de produto — Vanguard e CORE nunca aparecem misturados */}
      <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
        {CS_TABS.map((t) => {
          const active = view === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setView(t.id)}
              className="rounded-md px-4 py-1.5 text-[13px] font-semibold transition-colors"
              style={active ? { background: `${t.color}22`, color: t.color } : { color: "#9a9a9a" }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {view === "vanguard" ? (
        <div className="space-y-5">
          <DashboardWidget id="cs-vg-kpis" title="Minha carteira · Vanguard" description="Empresas ativas, risco e satisfação" wide>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <KpiCard
                label="Empresas ativas"
                value={metrics.activeCompanies}
                change={null}
                accentColor="#C0392B"
                isLoading={isLoading}
                icon={<Briefcase className="h-3.5 w-3.5 text-muted-foreground" />}
              />
              <KpiCard
                label="Clientes em risco"
                value={vanguardRisks.length}
                change={null}
                accentColor="#E63534"
                isLoading={isLoading}
                highlight={vanguardRisks.length > 0}
                icon={<ShieldAlert className="h-3.5 w-3.5 text-muted-foreground" />}
              />
              <KpiCard
                label="NPS"
                value={npsMedio ?? "—"}
                change={null}
                accentColor="#22C55E"
                isLoading={isLoading}
                icon={<Smile className="h-3.5 w-3.5 text-muted-foreground" />}
              />
            </div>
          </DashboardWidget>

          <VanguardSemCsWidget />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DashboardWidget id="cs-vg-risco" title="Precisa de atenção" description="Empresas Vanguard em risco">
              {vanguardRisks.length === 0 ? (
                <div className="flex items-center gap-2 py-6 text-[13px] text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
                  Carteira saudável — nenhuma empresa em risco.
                </div>
              ) : (
                <ul className="space-y-2">
                  {vanguardRisks.slice(0, 10).map((r) => (
                    <RiskRow key={r.key} item={r} />
                  ))}
                </ul>
              )}
            </DashboardWidget>

            <DashboardWidget id="cs-vg-acao" title="Liberar acesso & inbox" description="Onde você atua diretamente">
              <ul className="space-y-2">
                <ActionRow
                  to="/hub#cadastros"
                  icon={ClipboardCheck}
                  accent="#F59E0B"
                  title="Cadastros aguardando liberação de acesso"
                  count={pendingCadastros}
                />
                <ActionRow
                  to="/vanguard/inbox"
                  icon={Inbox}
                  accent="#E63534"
                  title="Mensagens não lidas de clientes"
                  count={unreadCount}
                />
                {pendingCadastros === 0 && unreadCount === 0 && (
                  <li className="flex items-center gap-2 py-2 text-[13px] text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
                    Nada pendente de liberação ou resposta.
                  </li>
                )}
              </ul>
            </DashboardWidget>
          </div>

          <DashboardWidget id="cs-vg-agenda" title="Próximas reuniões" description="Vanguard · próximos 7 dias">
            {vanguardUpcoming.length === 0 ? (
              <p className="py-4 text-[12px] text-muted-foreground">Sem reuniões Vanguard nos próximos 7 dias.</p>
            ) : (
              <ul className="space-y-2">
                {vanguardUpcoming.slice(0, 8).map((m) => (
                  <UpcomingRow key={m.key} item={m} />
                ))}
              </ul>
            )}
          </DashboardWidget>
        </div>
      ) : (
        <div className="space-y-5">
          <DashboardWidget id="cs-core-kpis" title="Minha carteira · CORE" description="Engajamentos, risco e satisfação" wide>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <KpiCard
                label="Engajamentos ativos"
                value={coreAtivos}
                change={null}
                accentColor="#E6BE29"
                isLoading={isLoading}
                icon={<HeartPulse className="h-3.5 w-3.5 text-muted-foreground" />}
              />
              <KpiCard
                label="Clientes em risco"
                value={coreRisks.length}
                change={null}
                accentColor="#E63534"
                isLoading={isLoading}
                highlight={coreRisks.length > 0}
                icon={<ShieldAlert className="h-3.5 w-3.5 text-muted-foreground" />}
              />
              <KpiCard
                label="NPS"
                value={coreNps ?? "—"}
                change={null}
                accentColor="#22C55E"
                isLoading={isLoading}
                icon={<Smile className="h-3.5 w-3.5 text-muted-foreground" />}
              />
            </div>
          </DashboardWidget>

          <CoreSemCsWidget clients={coreSemCs} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DashboardWidget id="cs-core-risco" title="Precisa de atenção" description="Engajamentos CORE em risco">
              {coreRisks.length === 0 ? (
                <div className="flex items-center gap-2 py-6 text-[13px] text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
                  {coreClients.length === 0
                    ? "Nenhum engajamento CORE na sua carteira."
                    : "Tudo saudável — nenhum engajamento em risco."}
                </div>
              ) : (
                <ul className="space-y-2">
                  {coreRisks.slice(0, 10).map((r) => (
                    <RiskRow key={r.key} item={r} />
                  ))}
                </ul>
              )}
            </DashboardWidget>

            <DashboardWidget id="cs-core-saude" title="Saúde CORE" description="Engajamentos por fase do ciclo">
              {coreClients.length === 0 ? (
                <p className="py-4 text-[12px] text-muted-foreground">Nenhum engajamento CORE na sua carteira.</p>
              ) : (
                <div className="space-y-2.5">
                  {coreFases.map(([fase, count]) => (
                    <div key={fase} className="flex items-center gap-4">
                      <span className="w-28 flex-shrink-0 truncate text-[12px] text-muted-foreground">
                        {FASE_LABELS[fase]}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${coreClients.length ? (count / coreClients.length) * 100 : 0}%`,
                            background: "#E6BE29",
                            minWidth: count > 0 ? "6px" : 0,
                          }}
                        />
                      </div>
                      <span className="w-6 flex-shrink-0 text-right text-[12px] font-semibold text-foreground">
                        {count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </DashboardWidget>
          </div>

          <DashboardWidget id="cs-core-agenda" title="Próximas reuniões" description="CORE · próximos 7 dias">
            {coreUpcoming.length === 0 ? (
              <p className="py-4 text-[12px] text-muted-foreground">Sem reuniões CORE nos próximos 7 dias.</p>
            ) : (
              <ul className="space-y-2">
                {coreUpcoming.slice(0, 8).map((m) => (
                  <UpcomingRow key={m.key} item={m} />
                ))}
              </ul>
            )}
          </DashboardWidget>
        </div>
      )}
    </div>
  );
}

function RiskRow({ item }: { item: RiskItem }) {
  return (
    <li>
      <Link
        to={item.to}
        className="group flex items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 transition-colors hover:border-[#E63534]/50"
      >
        <span
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md"
          style={{ background: "rgba(230,53,52,0.12)", color: "#E63534" }}
        >
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-medium text-foreground">{item.company}</div>
          <div className="truncate text-[11px] text-muted-foreground">{item.reasons.join(" · ")}</div>
        </div>
        <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

function UpcomingRow({ item }: { item: UpcomingItem }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 p-2.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-medium text-foreground">{item.company}</div>
        <div className="truncate text-[11px] text-muted-foreground">
          {item.label} · {fmtDay(item.date)}
        </div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">
        <span className="text-[12px] font-semibold text-primary">{item.time}</span>
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            <Video className="h-3 w-3" />
            Entrar
          </a>
        ) : (
          <Link
            to={item.to}
            className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            Abrir
            <ChevronRight className="h-3 w-3" />
          </Link>
        )}
      </div>
    </li>
  );
}
