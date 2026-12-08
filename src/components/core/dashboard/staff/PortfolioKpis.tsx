import {
  Activity,
  CheckCircle2,
  Gauge,
  Hourglass,
  Smile,
  TriangleAlert,
} from "lucide-react";
import KpiCard, { type DeltaDir } from "./KpiCard";
import type { ClientMetrics, WeekBucket } from "@/hooks/core/useCorePortfolio";
import { npsFromCounts } from "@/lib/nps";

const SPARK_WEEKS = 8;
/** Meta de execução do plano (referência exibida nos cards). */
const EXEC_META = 80;

function dir(delta: number): DeltaDir {
  if (delta > 0) return "up";
  if (delta < 0) return "down";
  return "flat";
}
function signed(n: number, suffix = ""): string {
  const s = n > 0 ? `+${n}` : `${n}`;
  return suffix ? `${s} ${suffix}` : s;
}
/** Últimos N pontos numéricos, descartando nulos iniciais. */
function tail(values: (number | null)[]): number[] {
  return values.filter((v): v is number => v !== null).slice(-SPARK_WEEKS);
}

interface Props {
  clients: ClientMetrics[];
  trends: WeekBucket[];
  /** Janela de comparação dos deltas, em dias (7/30/90). */
  periodDays: number;
  /** Mostra sparkline/delta só quando não há filtro de conjunto ativo. */
  showTrends: boolean;
}

/**
 * Faixa de 6 KPIs do portfólio. O valor reflete o conjunto filtrado; o
 * sparkline/delta refletem a tendência do portfólio e só aparecem quando
 * nenhum filtro de conjunto está ativo (senão valor e série divergiriam).
 */
export default function PortfolioKpis({
  clients,
  trends,
  periodDays,
  showTrends,
}: Props) {
  const active = clients.filter((c) => c.status === "active").length;
  const onboarding = clients.filter((c) => c.status === "onboarding").length;
  const completed = clients.filter((c) => c.status === "completed").length;
  const needAttention = clients.filter((c) => c.alerts.length > 0).length;

  // Execução agregada: canceladas saem do denominador (alinha com summarizeProgress).
  const planTotal = clients.reduce((a, c) => a + (c.plan_total - c.plan_cancelled), 0);
  const planDone = clients.reduce((a, c) => a + c.plan_done, 0);
  const execPct = planTotal > 0 ? Math.round((planDone / planTotal) * 100) : null;

  // NPS agregado do conjunto: soma promotores/detratores de todos os clientes
  // (mesma base da série semanal, que agrega as respostas do portfólio).
  const npsPromoters = clients.reduce((a, c) => a + c.nps_promoters, 0);
  const npsDetractors = clients.reduce((a, c) => a + c.nps_detractors, 0);
  const npsResponses = clients.reduce((a, c) => a + c.nps_count, 0);
  const npsAgg = npsFromCounts(npsPromoters, npsDetractors, npsResponses);

  // Comparação por período sobre a série semanal do portfólio.
  const len = trends.length;
  const periodWeeks = Math.min(Math.max(Math.round(periodDays / 7), 1), Math.max(len - 1, 1));
  const last = len > 0 ? trends[len - 1] : null;
  const prev = len > periodWeeks ? trends[len - 1 - periodWeeks] : null;

  const countDelta = (key: "active" | "onboarding" | "completed") =>
    last && prev ? last[key] - prev[key] : null;
  const execDelta =
    last?.executionRate != null && prev?.executionRate != null
      ? Math.round((last.executionRate - prev.executionRate) * 100)
      : null;
  const npsDelta =
    last?.nps != null && prev?.nps != null ? last.nps - prev.nps : null;

  const cards = [
    {
      label: "Clientes ativos",
      value: String(active),
      icon: Activity,
      tone: "text-emerald-400",
      sparkColor: "#10b981",
      spark: trends.map((b) => b.active),
      delta: countDelta("active"),
      deltaFmt: (n: number) => signed(n),
    },
    {
      label: "Em onboarding",
      value: String(onboarding),
      icon: Hourglass,
      tone: "text-sky-400",
      sparkColor: "#0ea5e9",
      spark: trends.map((b) => b.onboarding),
      delta: countDelta("onboarding"),
      deltaFmt: (n: number) => signed(n),
    },
    {
      label: "Encerrados",
      value: String(completed),
      icon: CheckCircle2,
      tone: "text-zinc-400",
      sparkColor: "#a1a1aa",
      spark: trends.map((b) => b.completed),
      delta: countDelta("completed"),
      deltaFmt: (n: number) => signed(n),
    },
    {
      label: "Execução média",
      value: execPct === null ? "—" : `${execPct}%`,
      icon: Gauge,
      tone: "text-violet-400",
      sparkColor: "#8b5cf6",
      spark: trends.map((b) => (b.executionRate === null ? null : Math.round(b.executionRate * 100))),
      delta: execDelta,
      deltaFmt: (n: number) => signed(n, "pp"),
      meta: `meta: ${EXEC_META}%`,
      emptyHint: execPct === null ? "Sem plano ativo" : null,
    },
    {
      label: "NPS",
      value: npsAgg === null ? "—" : String(npsAgg),
      icon: Smile,
      tone: "text-amber-300",
      sparkColor: "#f59e0b",
      spark: trends.map((b) => b.nps),
      delta: npsDelta,
      deltaFmt: (n: number) => signed(n),
      emptyHint: npsAgg === null ? "Sem respostas — coletar NPS" : null,
    },
  ];

  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {cards.map((c) => (
        <KpiCard
          key={c.label}
          label={c.label}
          value={c.value}
          icon={c.icon}
          tone={c.tone}
          sparkColor={c.sparkColor}
          sparkline={showTrends ? tail(c.spark) : null}
          deltaLabel={showTrends && c.delta !== null ? c.deltaFmt(c.delta) : null}
          deltaDir={c.delta !== null ? dir(c.delta) : "flat"}
          meta={"meta" in c ? (c.meta as string) : null}
          emptyHint={showTrends && "emptyHint" in c ? (c.emptyHint as string | null) : null}
        />
      ))}
      <KpiCard
        label="Precisam de atenção"
        value={String(needAttention)}
        icon={TriangleAlert}
        tone="text-muted-foreground"
        highlight={needAttention > 0}
      />
    </section>
  );
}
