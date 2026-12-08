/**
 * Contas do painel de execução (Fase 5 em diante): em que semana do plano o
 * ciclo está, o que pede atenção e quais indicadores mostrar.
 *
 * Funções puras — o painel do staff (`CoreDashboardOverview`) e o Mapa do
 * CORE do cliente (`components/core/cliente`) leem daqui, cada um com o seu
 * texto e o seu desenho, para que os dois nunca discordem nos números.
 */
import { addWeeks, differenceInWeeks } from "date-fns";
import type { KpiMeasurement } from "@/hooks/core/useKpiMeasurements";
import type { PlanActionProgress } from "@/hooks/core/usePlanProgress";
import { PLANO_EXECUCAO_WEEKS, type Pilar } from "@/lib/core-methodology";

/** Semana do plano (1…total) em que `hoje` cai; null sem data de início. */
export function semanaDoCiclo(
  inicio: Date | null,
  hoje: Date = new Date(),
  total: number = PLANO_EXECUCAO_WEEKS,
): number | null {
  if (!inicio) return null;
  return Math.min(Math.max(differenceInWeeks(hoje, inicio) + 1, 1), total);
}

/** Fim previsto do plano: início + total de semanas. */
export function terminoDoCiclo(
  inicio: Date | null,
  total: number = PLANO_EXECUCAO_WEEKS,
): Date | null {
  return inicio ? addWeeks(inicio, total) : null;
}

export interface AlertaDoPlano {
  tipo: "bloqueadas" | "atrasadas" | "kpis_criticos";
  severidade: "critica" | "atencao";
  quantidade: number;
}

/**
 * O que pede uma decisão agora, do mais grave ao mais leve:
 *   - tarefas bloqueadas;
 *   - tarefas de semanas que já passaram e não terminaram (concluídas,
 *     canceladas e recusadas pelo cliente não estão "atrasadas" — saíram do
 *     caminho);
 *   - KPIs com alguma medição em estado crítico (contados por nome).
 */
export function alertasDoPlano({
  linhas,
  semanaAtual,
  medicoes,
}: {
  linhas: readonly Pick<PlanActionProgress, "status" | "week_number">[];
  semanaAtual: number | null;
  medicoes: readonly Pick<KpiMeasurement, "kpi_name" | "status">[];
}): AlertaDoPlano[] {
  const out: AlertaDoPlano[] = [];

  const bloqueadas = linhas.filter((r) => r.status === "blocked").length;
  if (bloqueadas > 0) {
    out.push({ tipo: "bloqueadas", severidade: "critica", quantidade: bloqueadas });
  }

  if (semanaAtual) {
    const fora = new Set(["done", "cancelled", "refused"]);
    const atrasadas = linhas.filter(
      (r) => r.week_number < semanaAtual && !fora.has(r.status),
    ).length;
    if (atrasadas > 0) {
      out.push({ tipo: "atrasadas", severidade: "atencao", quantidade: atrasadas });
    }
  }

  const criticos = new Set(
    medicoes.filter((m) => m.status === "critical").map((m) => m.kpi_name),
  ).size;
  if (criticos > 0) {
    out.push({ tipo: "kpis_criticos", severidade: "critica", quantidade: criticos });
  }

  return out;
}

export interface KpiSnapshot {
  name: string;
  pilar: Pilar | null;
  unit: string;
  current: number | null;
  target: number | null;
  baseline: number | null;
  delta: number;
  direction: "up" | "down" | "flat";
  status: "on_track" | "attention" | "critical";
  series: Array<{ x: string; y: number }>;
}

interface OkrComKrs {
  pilar?: string | null;
  content: unknown;
}

/**
 * Os indicadores do ciclo, um por KPI: valor atual, meta, variação desde a
 * primeira medição e a série para o mini-gráfico. Os ligados a um KR do OKR
 * vêm primeiro; depois, os com mais medições.
 */
export function indicadoresDoCiclo(
  medicoes: readonly KpiMeasurement[],
  okrs: readonly OkrComKrs[] = [],
  limite = 4,
): KpiSnapshot[] {
  const nomesDeKr = new Set<string>();
  for (const okr of okrs) {
    const c = (okr.content ?? {}) as { pilar?: string; krs?: Array<{ text?: string }> };
    if (!(okr.pilar ?? c.pilar)) continue;
    for (const kr of c.krs ?? []) {
      if (kr.text) nomesDeKr.add(kr.text.toLowerCase());
    }
  }

  const porKpi = new Map<string, KpiMeasurement[]>();
  for (const m of medicoes) {
    const lista = porKpi.get(m.kpi_name) ?? [];
    lista.push(m);
    porKpi.set(m.kpi_name, lista);
  }

  const itens: KpiSnapshot[] = [...porKpi.entries()].map(([name, lista]) => {
    const ordenada = [...lista].sort(
      (a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime(),
    );
    const primeira = ordenada[0];
    const ultima = ordenada.at(-1);
    const delta = ultima && primeira ? ultima.value - primeira.value : 0;
    return {
      name,
      pilar: (ultima?.pilar as Pilar) ?? null,
      unit: ultima?.unit ?? "",
      baseline: primeira?.value ?? null,
      current: ultima?.value ?? null,
      target: ultima?.target_value ?? null,
      delta,
      direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
      status: (ultima?.status as KpiSnapshot["status"]) ?? "on_track",
      series: ordenada.map((m) => ({ x: m.measured_at, y: Number(m.value) })),
    };
  });

  itens.sort((a, b) => {
    const aKr = nomesDeKr.has(a.name.toLowerCase()) ? 1 : 0;
    const bKr = nomesDeKr.has(b.name.toLowerCase()) ? 1 : 0;
    if (aKr !== bKr) return bKr - aKr;
    return b.series.length - a.series.length;
  });

  return itens.slice(0, limite);
}
