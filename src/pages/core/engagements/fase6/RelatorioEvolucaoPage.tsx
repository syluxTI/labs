import { useParams } from "react-router-dom";
import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useKpiMeasurements,
  groupByKpi,
} from "@/hooks/core/useKpiMeasurements";
import {
  usePlanProgress,
  summarizeProgress,
} from "@/hooks/core/usePlanProgress";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Activity,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  Gauge,
  Minus,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel, CoreSectionHeader } from "@/components/core/ui/CorePanel";
import { Chip, Meter } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { cn } from "@/lib/utils";
import {
  PILARES,
  PILAR_LABELS,
  EXECUCAO_META,
  EXECUCAO_PISO,
  type Pilar,
} from "@/lib/core-methodology";

interface OkrContent {
  pilar: Pilar;
  objetivo: string;
  krs: Array<{
    id: string;
    text: string;
    baseline?: string;
    target?: string;
    deadline?: string;
  }>;
}

/**
 * Execução Guiada (Controle) — Relatório de Evolução.
 *
 * Three layers of read-out, in one screen:
 *   1. Resultado por KR  — for every KR in the active OKRs, show baseline →
 *      latest measurement → target with a tendência indicator.
 *   2. Resultado por KPI — for every KPI with measurements, show first vs.
 *      last value + status.
 *   3. Status geral      — % execution per pilar, # KRs on track, control
 *      cadence (atas).
 */
export default function RelatorioEvolucaoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: measurements } = useKpiMeasurements(cycle?.id);
  const { data: rows } = usePlanProgress(cycle?.id);
  const { data: okrs } = useArtifacts(cycle?.id, { artifact_type: "okr" });
  const { data: atas } = useArtifacts(cycle?.id, {
    artifact_type: "ata_quinzenal",
  });

  const pilaresDoCiclo = useMemo<Pilar[]>(() => {
    if (!cycle) return [];
    const list: Pilar[] = [];
    if (cycle.pilar_principal) list.push(cycle.pilar_principal as Pilar);
    if (cycle.pilar_secundario) list.push(cycle.pilar_secundario as Pilar);
    return list;
  }, [cycle]);

  const krRows = useMemo(() => {
    const result: Array<{
      pilar: Pilar;
      objetivo: string;
      kr: string;
      baseline: string;
      target: string;
      deadline: string;
      latest: number | null;
      latestUnit: string | null;
      status: "on_track" | "at_risk" | "off_track" | "no_data";
    }> = [];
    for (const a of okrs ?? []) {
      const c = a.content as Partial<OkrContent>;
      const pilar = (a.pilar as Pilar) ?? c.pilar;
      if (!pilar) continue;
      for (const kr of c.krs ?? []) {
        const matched = (measurements ?? []).filter(
          (m) =>
            m.pilar === pilar &&
            m.kpi_name.toLowerCase() === (kr.text ?? "").toLowerCase(),
        );
        const latest = matched.at(-1);
        result.push({
          pilar,
          objetivo: c.objetivo ?? "",
          kr: kr.text,
          baseline: kr.baseline ?? "",
          target: kr.target ?? "",
          deadline: kr.deadline ?? "",
          latest: latest?.value ?? null,
          latestUnit: latest?.unit ?? null,
          status:
            (latest?.status as "on_track" | "at_risk" | "off_track") ??
            "no_data",
        });
      }
    }
    return result;
  }, [okrs, measurements]);

  const kpiRows = useMemo(() => {
    const buckets = groupByKpi(measurements ?? []);
    return Object.entries(buckets).map(([name, list]) => {
      const sorted = [...list].sort(
        (a, b) =>
          new Date(a.measured_at).getTime() -
          new Date(b.measured_at).getTime(),
      );
      const first = sorted[0];
      const last = sorted.at(-1);
      const delta = last && first ? last.value - first.value : 0;
      return {
        name,
        pilar: last?.pilar as Pilar,
        unit: last?.unit ?? "",
        first: first?.value ?? null,
        last: last?.value ?? null,
        target: last?.target_value ?? null,
        delta,
        status: last?.status ?? "on_track",
        n: sorted.length,
      };
    });
  }, [measurements]);

  const overallByPilar = useMemo(() => {
    const out: Partial<Record<Pilar, ReturnType<typeof summarizeProgress>>> = {};
    for (const p of pilaresDoCiclo) {
      out[p] = summarizeProgress((rows ?? []).filter((r) => r.pilar === p));
    }
    return out;
  }, [rows, pilaresDoCiclo]);

  if (cycleLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="execucao_guiada"
        back={{ to: `/core/engagements/${engagementId}/controle`, label: "Controle" }}
        title="Relatório de Evolução"
        description="A visão consolidada da entrega: resultado por resultado-chave, por indicador e o status geral do ciclo."
        actions={
          <Chip tone="neutral" className="text-[11px] tabular-nums">
            {atas?.length ?? 0} atas registradas
          </Chip>
        }
      />

      {/* STATUS GERAL */}
      {pilaresDoCiclo.some((p) => overallByPilar[p]) ? (
        <section className="space-y-4">
          <CoreSectionHeader
            icon={Gauge}
            title="Status geral"
            description="Quanto do plano já foi executado em cada pilar em foco."
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {pilaresDoCiclo.map((p) => {
              const s = overallByPilar[p];
              if (!s) return null;
              const rate = Math.round(s.execution_rate * 100);
              const tone: Tone =
                s.execution_rate >= EXECUCAO_META
                  ? "green"
                  : s.execution_rate >= EXECUCAO_PISO
                    ? "amber"
                    : "red";
              const color =
                tone === "green"
                  ? "text-emerald-400"
                  : tone === "amber"
                    ? "text-amber-300"
                    : "text-red-400";
              return (
                <article
                  key={p}
                  className="flex flex-col rounded-xl border border-border bg-card p-5"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {PILAR_LABELS[p]} · execução do plano
                  </p>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className={cn("text-3xl font-semibold tabular-nums", color)}>
                      {rate}%
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {s.done}/{s.total} ações concluídas
                    </span>
                  </div>
                  <Meter
                    value={rate}
                    max={100}
                    tone={tone}
                    label={`Execução do pilar ${PILAR_LABELS[p]}`}
                    className="mt-3 h-1.5"
                  />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Chip tone="neutral">{s.pending} pendentes</Chip>
                    <Chip tone="blue">{s.in_progress} em andamento</Chip>
                    {s.blocked > 0 ? (
                      <Chip tone="red">{s.blocked} bloqueadas</Chip>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* RESULTADO POR KR */}
      <CorePanel
        icon={Target}
        title="Resultado por resultado-chave (KR)"
        description="Cada resultado-chave com o ponto de partida, a meta e a medição mais recente."
        bodyClassName="px-0"
      >
          <div className="overflow-x-auto px-5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pilar</TableHead>
                  <TableHead>Objetivo</TableHead>
                  <TableHead>KR</TableHead>
                  <TableHead className="text-right">Baseline</TableHead>
                  <TableHead className="text-right">Atual</TableHead>
                  <TableHead className="text-right">Meta</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {krRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-sm text-muted-foreground py-8"
                    >
                      Nenhum OKR definido ainda — eles vêm da Arquitetura.
                    </TableCell>
                  </TableRow>
                ) : (
                  krRows.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-xs">
                        <Chip tone="neutral">{PILAR_LABELS[r.pilar]}</Chip>
                      </TableCell>
                      <TableCell className="text-xs max-w-[180px] truncate">
                        {r.objetivo || "—"}
                      </TableCell>
                      <TableCell className="text-xs max-w-[260px]">
                        {r.kr}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {r.baseline || "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium">
                        {r.latest !== null
                          ? `${r.latest}${r.latestUnit ? " " + r.latestUnit : ""}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {r.target || "—"}
                      </TableCell>
                      <TableCell>
                        <KrStatus status={r.status} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
      </CorePanel>

      {/* RESULTADO POR KPI */}
      <CorePanel
        icon={Activity}
        title="Resultado por indicador (KPI)"
        description="Primeira e última medição de cada indicador, com a variação no período."
        bodyClassName="px-0"
      >
          <div className="overflow-x-auto px-5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>KPI</TableHead>
                  <TableHead>Pilar</TableHead>
                  <TableHead className="text-right">Inicial</TableHead>
                  <TableHead className="text-right">Atual</TableHead>
                  <TableHead className="text-right">Δ</TableHead>
                  <TableHead className="text-right">Meta</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {kpiRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-sm text-muted-foreground py-8"
                    >
                      Nenhuma medição de KPI registrada ainda.
                    </TableCell>
                  </TableRow>
                ) : (
                  kpiRows.map((r) => (
                    <TableRow key={r.name}>
                      <TableCell className="text-xs font-medium">
                        {r.name}
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.pilar ? PILAR_LABELS[r.pilar] : "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {r.first ?? "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium">
                        {r.last ?? "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        <DeltaIcon delta={r.delta} unit={r.unit} />
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {r.target ?? "—"}
                      </TableCell>
                      <TableCell>
                        <KrStatus status={r.status} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
      </CorePanel>

      <CorePanel
        icon={CalendarClock}
        title="Ritmo de acompanhamento"
        description="O CORE acompanha o ciclo a cada 15 dias. As atas são o registro formal de cada reunião."
      >
        <p className="text-sm">
          <span className="font-semibold tabular-nums">{atas?.length ?? 0}</span>{" "}
          <span className="text-muted-foreground">
            {(atas?.length ?? 0) === 1
              ? "ata quinzenal registrada."
              : "atas quinzenais registradas."}
          </span>
        </p>
      </CorePanel>
    </div>
  );
}

/**
 * Status de um KR/KPI. As medições gravam `on_track | attention | critical`;
 * os rótulos antigos (`at_risk | off_track`) seguem aceitos.
 */
function KrStatus({ status }: { status: string }) {
  if (status === "on_track")
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-emerald-400">
        <CheckCircle2 className="h-3 w-3" /> Em rota
      </span>
    );
  if (status === "at_risk" || status === "attention")
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-amber-300">
        <CircleDashed className="h-3 w-3" /> Em risco
      </span>
    );
  if (status === "off_track" || status === "critical")
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-red-400">
        <CircleDashed className="h-3 w-3" /> Fora da rota
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
      <Minus className="h-3 w-3" /> Sem dado
    </span>
  );
}

function DeltaIcon({ delta, unit }: { delta: number; unit: string }) {
  if (delta === 0)
    return (
      <span className="text-muted-foreground">
        <Minus className="h-3 w-3 inline" />
      </span>
    );
  if (delta > 0)
    return (
      <span className="text-emerald-400">
        <TrendingUp className="h-3 w-3 inline mr-0.5" />+{delta.toFixed(1)}
        {unit ? " " + unit : ""}
      </span>
    );
  return (
    <span className="text-red-400">
      <TrendingDown className="h-3 w-3 inline mr-0.5" />
      {delta.toFixed(1)}
      {unit ? " " + unit : ""}
    </span>
  );
}
