import { Link } from "react-router-dom";
import { useMemo, type ReactNode } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  LineChart,
  Line,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ReferenceLine,
} from "recharts";
import {
  ArrowRight,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Target,
  TrendingDown,
  TrendingUp,
  Minus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PILAR_LABELS,
  PILAR_DESCRICOES,
  PLANO_EXECUCAO_WEEKS,
  type Pilar,
} from "@/lib/core-methodology";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  usePlanProgress,
  summarizeProgress,
} from "@/hooks/core/usePlanProgress";
import { useKpiMeasurements } from "@/hooks/core/useKpiMeasurements";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import { Meter } from "@/components/core/ui/dense";
import {
  CoreEmptyState,
  CorePanel,
  CoreSectionHeader,
} from "@/components/core/ui/CorePanel";
import {
  alertasDoPlano,
  indicadoresDoCiclo,
  semanaDoCiclo,
  terminoDoCiclo,
  type KpiSnapshot,
} from "@/lib/core/execucao-do-ciclo";
import { cn } from "@/lib/utils";

/**
 * Painel de execução do dashboard do cliente (Fase 5 em diante).
 *
 * O cabeçalho da jornada, o próximo passo e os documentos ficam no
 * `EngagementDetail`; aqui mora só o que é da execução do plano:
 *   1. Ritmo do ciclo — semana X de 16, % executado, término previsto
 *   2. Pilares em foco com a execução de cada um
 *   3. KPIs principais (mini-gráficos)
 *   4. Pontos de atenção (atrasos / bloqueios / KPIs críticos)
 *   5. Tarefas da semana
 *
 * Busca os dados ao vivo e degrada com elegância quando os artefatos ainda
 * não existem.
 */
export function CoreDashboardOverview({
  engagementId,
}: {
  engagementId: string;
}) {
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: planRows } = usePlanProgress(cycle?.id);
  const { data: measurements } = useKpiMeasurements(cycle?.id);
  const { data: okrs } = useArtifacts(cycle?.id, { artifact_type: "okr" });

  // ── Cycle math ────────────────────────────────────────────
  const cycleStart = cycle?.started_at ? new Date(cycle.started_at) : null;
  const currentWeek = semanaDoCiclo(cycleStart);
  const totalWeeks = PLANO_EXECUCAO_WEEKS;
  const cycleEndDate = terminoDoCiclo(cycleStart);

  const pilarPrincipal = (cycle?.pilar_principal as Pilar | null) ?? null;
  const pilarSecundario = (cycle?.pilar_secundario as Pilar | null) ?? null;

  // ── Plan progress ─────────────────────────────────────────
  const allRows = useMemo(() => planRows ?? [], [planRows]);
  const overallSummary = useMemo(() => summarizeProgress(allRows), [allRows]);
  const overallPct = Math.round(overallSummary.execution_rate * 100);

  const summariesByPilar = useMemo(() => {
    const out: Partial<Record<Pilar, ReturnType<typeof summarizeProgress>>> = {};
    if (pilarPrincipal) {
      out[pilarPrincipal] = summarizeProgress(
        allRows.filter((r) => r.pilar === pilarPrincipal),
      );
    }
    if (pilarSecundario) {
      out[pilarSecundario] = summarizeProgress(
        allRows.filter((r) => r.pilar === pilarSecundario),
      );
    }
    return out;
  }, [allRows, pilarPrincipal, pilarSecundario]);

  // Tasks scheduled for the current week
  const thisWeekRows = useMemo(() => {
    if (!currentWeek) return [];
    return allRows
      .filter((r) => r.week_number === currentWeek)
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [allRows, currentWeek]);

  // Critical alerts: blocked / overdue / KPIs critical
  const alerts = useMemo(() => {
    const kanban = `/core/engagements/${engagementId}/kanban`;
    return alertasDoPlano({
      linhas: allRows,
      semanaAtual: currentWeek,
      medicoes: measurements ?? [],
    }).map((a) => {
      const severity = a.severidade === "critica" ? "critical" : "warn";
      switch (a.tipo) {
        case "bloqueadas":
          return {
            id: "blocked",
            severity,
            text: `${a.quantidade} tarefa(s) bloqueada(s)`,
            cta: { to: kanban, label: "Ver no Kanban" },
          };
        case "atrasadas":
          return {
            id: "overdue",
            severity,
            text: `${a.quantidade} tarefa(s) atrasada(s) de semanas anteriores`,
            cta: { to: kanban, label: "Revisar" },
          };
        case "kpis_criticos":
          // Sem CTA: o Controle é conduzido pelo time BRL e está fora do
          // alcance do cliente — aqui o alerta informa, não manda ele
          // resolver.
          return {
            id: "critical-kpis",
            severity,
            text: `${a.quantidade} KPI(s) em estado crítico`,
          };
      }
    }) as Array<{
      id: string;
      severity: "critical" | "warn";
      text: string;
      cta?: { to: string; label: string };
    }>;
  }, [allRows, currentWeek, measurements, engagementId]);

  // KPI cards — os 4 mais relevantes, ligados a KR primeiro.
  const kpiSnapshots = useMemo<KpiSnapshot[]>(
    () => indicadoresDoCiclo(measurements ?? [], okrs ?? []),
    [measurements, okrs],
  );

  if (cycleLoading) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (!cycle) return null;

  return (
    <div className="space-y-8">
      {/* Ritmo do ciclo */}
      <section className="space-y-4">
        <CoreSectionHeader
          icon={CalendarClock}
          title="Execução do plano"
          description="O ritmo das 16 semanas do plano, atualizado a cada tarefa concluída."
          actionTo={`/core/engagements/${engagementId}/kanban`}
          actionLabel="Abrir Kanban"
        />
        <div className="rounded-xl border border-border bg-card p-5 md:p-6">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Semana do ciclo"
              value={
                <>
                  {currentWeek ?? "—"}
                  <span className="text-base font-normal text-muted-foreground">
                    {" "}
                    / {totalWeeks}
                  </span>
                </>
              }
            />
            <Stat
              label="Plano executado"
              value={
                <>
                  <span className="text-primary">{overallPct}</span>
                  <span className="text-base font-normal text-muted-foreground">%</span>
                </>
              }
            />
            <Stat
              label="Tarefas concluídas"
              value={
                <>
                  {overallSummary.done}
                  <span className="text-base font-normal text-muted-foreground">
                    {" "}
                    de {overallSummary.total}
                  </span>
                </>
              }
            />
            <Stat
              label="Término previsto"
              value={
                cycleEndDate
                  ? format(cycleEndDate, "dd MMM", { locale: ptBR })
                  : "—"
              }
              hint={
                cycleStart
                  ? `Início em ${format(cycleStart, "dd 'de' MMM", { locale: ptBR })}`
                  : undefined
              }
            />
          </div>
          {/* 16 semanas em segmentos — passadas cheias, a atual meio-tom. */}
          <div
            className="mt-6 flex gap-1"
            role="img"
            aria-label={`Semana ${currentWeek ?? 0} de ${totalWeeks}`}
          >
            {Array.from({ length: totalWeeks }).map((_, i) => {
              const week = i + 1;
              return (
                <span
                  key={week}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    currentWeek && week < currentWeek && "bg-primary",
                    currentWeek === week && "bg-primary/45",
                    (!currentWeek || week > currentWeek) && "bg-secondary",
                  )}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Pilares em foco */}
      <FocoDoCiclo
        pilarPrincipal={pilarPrincipal}
        pilarSecundario={pilarSecundario}
        summaries={summariesByPilar}
      />

      {/* KPIs principais */}
      <section className="space-y-4">
        <CoreSectionHeader
          icon={TrendingUp}
          title="KPIs principais"
          description="Indicadores monitorados no ciclo. A seta mostra a evolução desde a primeira medição."
        />
        {kpiSnapshots.length === 0 ? (
          <CoreEmptyState>
            Nenhuma medição registrada ainda. Os indicadores aparecem aqui
            assim que forem lançados no Controle.
          </CoreEmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {kpiSnapshots.map((kpi) => (
              <KpiMiniCard key={kpi.name} snapshot={kpi} />
            ))}
          </div>
        )}
      </section>

      {/* Atenção + Tarefas — duas colunas no lg */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CorePanel
          icon={AlertTriangle}
          iconClassName="text-amber-400"
          title="Pontos de atenção"
          description="Atrasos, bloqueios e desvios que pedem uma decisão."
        >
          {alerts.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 text-sm text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Tudo em dia — nada para resolver agora.
            </div>
          ) : (
            <ul className="space-y-2">
              {alerts.map((a) => (
                <li
                  key={a.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border px-4 py-3",
                    a.severity === "critical"
                      ? "border-destructive/30 bg-destructive/[0.06]"
                      : "border-amber-500/30 bg-amber-500/[0.06]",
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        a.severity === "critical" ? "bg-destructive" : "bg-amber-500",
                      )}
                    />
                    <span className="text-sm">{a.text}</span>
                  </div>
                  {a.cta ? (
                    <Button asChild size="sm" variant="ghost" className="shrink-0">
                      <Link to={a.cta.to}>
                        {a.cta.label} <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CorePanel>

        <CorePanel
          icon={CalendarClock}
          iconClassName="text-primary"
          title="Tarefas da semana"
          description={
            currentWeek
              ? `Semana ${currentWeek} · ${thisWeekRows.length} tarefa(s) prevista(s)`
              : "Sem ciclo ativo."
          }
          action={
            <Button asChild size="sm" variant="ghost">
              <Link to={`/core/engagements/${engagementId}/kanban`}>
                Kanban <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          }
        >
          {thisWeekRows.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              Nenhuma tarefa programada para esta semana.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {thisWeekRows.slice(0, 5).map((t) => (
                <li
                  key={t.id}
                  className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium leading-snug">
                      {t.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {PILAR_LABELS[t.pilar as Pilar]}
                      {t.owner_name ? ` · ${t.owner_name}` : ""}
                    </p>
                  </div>
                  <TaskStatusPill status={t.status} />
                </li>
              ))}
              {thisWeekRows.length > 5 ? (
                <li className="pt-2.5 text-xs text-muted-foreground">
                  +{thisWeekRows.length - 5} tarefa(s) a mais nesta semana.
                </li>
              ) : null}
            </ul>
          )}
        </CorePanel>
      </section>
    </div>
  );
}

/**
 * Os (até) dois pilares em que o ciclo concentra energia. Usado no painel de
 * execução (com % executado) e, antes da execução, sozinho no dashboard —
 * assim que a Priorização define os pilares.
 *
 * É um bloco de LEITURA: diz onde a energia do ciclo está e quanto já foi
 * executado, sem botão nem redirecionamento. Mora no Mapa do CORE, a tela do
 * cliente, e as telas que os atalhos abriam (Arquitetura, quadro) estão fora
 * do alcance dele ou já têm porta própria na barra.
 */
export function FocoDoCiclo({
  pilarPrincipal,
  pilarSecundario,
  summaries,
}: {
  pilarPrincipal: Pilar | null;
  pilarSecundario: Pilar | null;
  summaries?: Partial<Record<Pilar, ReturnType<typeof summarizeProgress>>>;
}) {
  if (!pilarPrincipal && !pilarSecundario) return null;
  return (
    <section className="space-y-4">
      <CoreSectionHeader
        icon={Target}
        title="Foco do ciclo"
        description="Por método, no máximo dois pilares por ciclo — é aqui que a energia do time se concentra."
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PilarCard
          variant="primary"
          pilar={pilarPrincipal}
          summary={pilarPrincipal ? summaries?.[pilarPrincipal] : undefined}
        />
        <PilarCard
          variant="secondary"
          pilar={pilarSecundario}
          summary={pilarSecundario ? summaries?.[pilarSecundario] : undefined}
        />
      </div>
    </section>
  );
}

function PilarCard({
  variant,
  pilar,
  summary,
}: {
  variant: "primary" | "secondary";
  pilar: Pilar | null;
  summary: ReturnType<typeof summarizeProgress> | undefined;
}) {
  if (!pilar) {
    return (
      <CoreEmptyState>
        {variant === "primary"
          ? "Pilar principal ainda não definido."
          : "Sem pilar secundário neste ciclo."}
      </CoreEmptyState>
    );
  }
  const rate = summary ? Math.round(summary.execution_rate * 100) : 0;
  return (
    <article
      className={cn(
        "relative flex flex-col overflow-hidden rounded-xl border bg-card p-5",
        variant === "primary" ? "border-primary/35" : "border-border",
      )}
    >
      {variant === "primary" ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-primary/10 to-transparent"
        />
      ) : null}
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p
            className={cn(
              "text-[11px] font-semibold uppercase tracking-[0.12em]",
              variant === "primary" ? "text-primary" : "text-muted-foreground",
            )}
          >
            {variant === "primary" ? "Pilar principal" : "Pilar secundário"}
          </p>
          <h3 className="mt-1 text-xl font-semibold tracking-tight">
            {PILAR_LABELS[pilar]}
          </h3>
        </div>
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
            variant === "primary"
              ? "bg-primary/15 text-primary"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Target className="h-4 w-4" />
        </span>
      </div>
      <p className="relative mt-3 text-sm leading-relaxed text-muted-foreground">
        {PILAR_DESCRICOES[pilar]}
      </p>
      {summary ? (
        <div className="relative mt-4">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs text-muted-foreground">Execução</span>
            <span className="text-sm font-medium tabular-nums">
              {summary.done}/{summary.total}
              <span className="text-muted-foreground"> · {rate}%</span>
            </span>
          </div>
          <Meter
            value={rate}
            max={100}
            tone={variant === "primary" ? "yellow" : "neutral"}
            label={`Execução do pilar ${PILAR_LABELS[pilar]}`}
            className="h-1.5"
          />
        </div>
      ) : null}
    </article>
  );
}

function KpiMiniCard({ snapshot }: { snapshot: KpiSnapshot }) {
  const tone =
    snapshot.status === "on_track"
      ? "text-emerald-400"
      : snapshot.status === "attention"
        ? "text-amber-400"
        : "text-destructive";
  const Icon =
    snapshot.direction === "up"
      ? TrendingUp
      : snapshot.direction === "down"
        ? TrendingDown
        : Minus;

  return (
    <article className="flex flex-col rounded-xl border border-border bg-card p-4">
      {/* O nome quebra linha em vez de cortar: o card cresce para caber. */}
      <p className="break-words text-sm font-medium leading-snug">
        {snapshot.name}
      </p>
      <p className="mt-1 truncate text-[11px] text-muted-foreground">
        {snapshot.pilar ? PILAR_LABELS[snapshot.pilar] : "—"}
        {snapshot.target !== null
          ? ` · meta ${snapshot.target}${snapshot.unit ? ` ${snapshot.unit}` : ""}`
          : ""}
      </p>
      {/* `mt-auto`: com nomes de alturas diferentes na mesma linha da grade,
          o valor e o gráfico ficam alinhados no pé de todos os cards. */}
      <div className="mt-auto flex items-baseline gap-1 pt-3">
        <span className="text-2xl font-semibold tabular-nums">
          {snapshot.current ?? "—"}
        </span>
        {snapshot.unit ? (
          <span className="text-xs text-muted-foreground">{snapshot.unit}</span>
        ) : null}
        <span className={cn("ml-auto flex items-center gap-1 text-xs font-medium", tone)}>
          <Icon className="h-3 w-3" />
          {snapshot.delta !== 0
            ? `${snapshot.delta > 0 ? "+" : ""}${snapshot.delta.toFixed(snapshot.delta % 1 ? 2 : 0)}`
            : "—"}
        </span>
      </div>
      {snapshot.series.length >= 2 ? (
        <div className="-mx-2 mt-2 h-12">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={snapshot.series}
              margin={{ top: 2, right: 4, bottom: 0, left: 4 }}
            >
              <XAxis dataKey="x" hide />
              <YAxis hide domain={["dataMin", "dataMax"]} />
              {snapshot.target !== null ? (
                <ReferenceLine
                  y={snapshot.target}
                  stroke="hsl(var(--primary))"
                  strokeDasharray="3 3"
                  strokeOpacity={0.5}
                />
              ) : null}
              <Line
                type="monotone"
                dataKey="y"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={false}
              />
              <RechartsTooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 8,
                  fontSize: 11,
                  padding: "4px 8px",
                }}
                labelFormatter={(v) =>
                  format(new Date(v as string), "dd MMM", { locale: ptBR })
                }
                formatter={(v: number) => [
                  `${v}${snapshot.unit ? " " + snapshot.unit : ""}`,
                  "valor",
                ]}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-2 py-3 text-center text-[11px] italic text-muted-foreground">
          Aguardando a 2ª medição.
        </p>
      )}
    </article>
  );
}

function TaskStatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    pending: { label: "Backlog", className: "bg-muted text-muted-foreground border-border" },
    in_progress: {
      label: "Esta semana",
      className: "bg-primary/10 text-primary border-primary/25",
    },
    in_review: {
      label: "Em execução",
      className: "bg-blue-500/10 text-blue-300 border-blue-500/25",
    },
    done: {
      label: "Concluído",
      className: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
    },
    blocked: {
      label: "Bloqueada",
      className: "bg-destructive/10 text-destructive border-destructive/30",
    },
    cancelled: { label: "Cancelada", className: "bg-muted text-muted-foreground border-border" },
  };
  const item = map[status] ?? {
    label: status,
    className: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        item.className,
      )}
    >
      {item.label}
    </span>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 text-3xl font-semibold tabular-nums tracking-tight">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
