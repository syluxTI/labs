import { useParams } from "react-router-dom";
import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useArtifacts,
} from "@/hooks/core/useArtifacts";
import {
  useKpiMeasurements,
  groupByKpi,
} from "@/hooks/core/useKpiMeasurements";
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
  Gauge,
  Minus,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  PILARES,
  PILAR_LABELS,
  averageMaturity,
  type MaturityScore,
  type Pilar,
} from "@/lib/core-methodology";
import { CHECKLIST_MATURIDADE } from "@/data/core/checklist-maturidade";

interface ChecklistAnswer {
  score: MaturityScore | null;
  hasEvidence: boolean;
}
interface ChecklistContent {
  answers: Record<string, ChecklistAnswer>;
}

interface OkrContent {
  pilar: Pilar;
  objetivo: string;
  krs: Array<{ id: string; text: string; baseline?: string; target?: string }>;
}

/**
 * Fase 6 — Comparativo Final.
 *
 * Side-by-side antes vs. depois:
 *   - Maturidade por sistema (Checklist inicial vs. Checklist final)
 *   - Evolução por KPI (primeira × última medição) com Δ absoluto
 *   - Evolução por KR (baseline → atual → meta)
 */
export default function ComparativoFinalPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: checklistInitial } = useArtifactByType(
    cycle?.id,
    "checklist_maturidade",
  );
  const { data: checklistFinal } = useArtifactByType(
    cycle?.id,
    "checklist_maturidade_final",
  );
  const { data: measurements } = useKpiMeasurements(cycle?.id);
  const { data: okrs } = useArtifacts(cycle?.id, { artifact_type: "okr" });

  const compareScores = useMemo(() => {
    const before = (checklistInitial?.content as ChecklistContent | undefined) ?? null;
    const after = (checklistFinal?.content as ChecklistContent | undefined) ?? null;
    return PILARES.map((p) => ({
      pilar: p,
      antes: averageForPilar(p, before),
      depois: averageForPilar(p, after),
    }));
  }, [checklistInitial, checklistFinal]);

  const kpiCompare = useMemo(() => {
    const buckets = groupByKpi(measurements ?? []);
    return Object.entries(buckets).map(([name, list]) => {
      const sorted = [...list].sort(
        (a, b) =>
          new Date(a.measured_at).getTime() -
          new Date(b.measured_at).getTime(),
      );
      const first = sorted[0];
      const last = sorted.at(-1);
      return {
        name,
        pilar: last?.pilar as Pilar,
        unit: last?.unit ?? "",
        first: first?.value ?? null,
        last: last?.value ?? null,
        target: last?.target_value ?? null,
        delta: last && first ? last.value - first.value : 0,
      };
    });
  }, [measurements]);

  const krCompare = useMemo(() => {
    const out: Array<{
      pilar: Pilar;
      kr: string;
      baseline: string;
      target: string;
      atual: number | null;
      unit: string;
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
        const last = matched.at(-1);
        out.push({
          pilar,
          kr: kr.text,
          baseline: kr.baseline ?? "",
          target: kr.target ?? "",
          atual: last?.value ?? null,
          unit: last?.unit ?? "",
        });
      }
    }
    return out;
  }, [okrs, measurements]);

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  const hasFinal = !!checklistFinal;
  const overallBefore = averageOf(compareScores.map((s) => s.antes));
  const overallAfter = averageOf(compareScores.map((s) => s.depois));

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="consolidacao"
        back={{
          to: `/core/engagements/${engagementId}/consolidacao`,
          label: "Consolidação",
        }}
        title="Comparativo Final"
        description="O antes e depois do ciclo: maturidade por pilar e a evolução de cada indicador e resultado-chave."
        actions={
          !hasFinal ? (
            <Chip tone="amber">Reaplicação do Checklist pendente</Chip>
          ) : (
            <div className="rounded-xl border border-border bg-card px-4 py-2.5 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Maturidade
              </p>
              <p className="text-xl font-semibold tabular-nums">
                <span className="text-muted-foreground">{overallBefore.toFixed(1)}</span>
                <span className="text-muted-foreground/60"> → </span>
                <span className="text-primary">{overallAfter.toFixed(1)}</span>
                <span className="text-sm font-normal text-muted-foreground"> / 5</span>
              </p>
            </div>
          )
        }
      />

      {/* Maturidade por sistema */}
      <CorePanel
        icon={Gauge}
        title="Maturidade por pilar (antes × depois)"
        description="Nota de 0 a 5 ajustada pelas evidências, calculada a partir do Checklist."
        bodyClassName="px-0"
      >
        <div className="overflow-x-auto px-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pilar</TableHead>
                <TableHead className="text-right">Antes</TableHead>
                <TableHead className="text-right">Depois</TableHead>
                <TableHead className="text-right">Δ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {compareScores.map((s) => {
                const delta = s.depois - s.antes;
                return (
                  <TableRow key={s.pilar}>
                    <TableCell className="text-sm font-medium">
                      {PILAR_LABELS[s.pilar]}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {s.antes > 0 ? s.antes.toFixed(2) : "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {s.depois > 0 ? s.depois.toFixed(2) : "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      <DeltaPill delta={delta} unit="" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CorePanel>

      {/* Evolução por KPI */}
      <CorePanel
        icon={Activity}
        title="Evolução por indicador (KPI)"
        description="Primeira e última medição registradas no ciclo."
        bodyClassName="px-0"
      >
        <div className="overflow-x-auto px-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>KPI</TableHead>
                <TableHead>Pilar</TableHead>
                <TableHead className="text-right">Inicial</TableHead>
                <TableHead className="text-right">Final</TableHead>
                <TableHead className="text-right">Meta</TableHead>
                <TableHead className="text-right">Δ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {kpiCompare.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center text-sm text-muted-foreground py-8"
                  >
                    Nenhuma medição de KPI registrada.
                  </TableCell>
                </TableRow>
              ) : (
                kpiCompare.map((r) => (
                  <TableRow key={r.name}>
                    <TableCell className="text-sm font-medium">{r.name}</TableCell>
                    <TableCell className="text-xs">
                      {r.pilar ? PILAR_LABELS[r.pilar] : "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {r.first ?? "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {r.last ?? "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {r.target ?? "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      <DeltaPill delta={r.delta} unit={r.unit} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CorePanel>

      {/* Evolução por KR */}
      <CorePanel
        icon={Target}
        title="Evolução por resultado-chave (KR)"
        description="Ponto de partida, última medição e meta de cada resultado-chave do ciclo."
        bodyClassName="px-0"
      >
        <div className="overflow-x-auto px-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pilar</TableHead>
                <TableHead>KR</TableHead>
                <TableHead className="text-right">Baseline</TableHead>
                <TableHead className="text-right">Atual</TableHead>
                <TableHead className="text-right">Meta</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {krCompare.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center text-sm text-muted-foreground py-8"
                  >
                    Nenhum OKR definido no ciclo.
                  </TableCell>
                </TableRow>
              ) : (
                krCompare.map((r, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-xs">
                      <Chip tone="neutral">{PILAR_LABELS[r.pilar]}</Chip>
                    </TableCell>
                    <TableCell className="text-sm max-w-[320px]">
                      {r.kr}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {r.baseline || "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {r.atual !== null
                        ? `${r.atual}${r.unit ? " " + r.unit : ""}`
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {r.target || "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CorePanel>
    </div>
  );
}

function DeltaPill({ delta, unit }: { delta: number; unit: string }) {
  if (delta === 0)
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Minus className="h-3 w-3" />
      </span>
    );
  if (delta > 0)
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums text-emerald-400">
        <TrendingUp className="h-3 w-3" />+{delta.toFixed(2)}
        {unit ? " " + unit : ""}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums text-red-400">
      <TrendingDown className="h-3 w-3" />
      {delta.toFixed(2)}
      {unit ? " " + unit : ""}
    </span>
  );
}

function averageForPilar(
  pilar: Pilar,
  content: ChecklistContent | null,
): number {
  if (!content) return 0;
  const section = CHECKLIST_MATURIDADE.find((s) => s.pilar === pilar);
  const ids = section?.affirmations.map((a) => a.id) ?? [];
  const valid = ids
    .map((id) => content.answers?.[id])
    .filter((a): a is ChecklistAnswer => !!a && a.score !== null)
    .map((a) => ({
      pilar,
      score: a.score as MaturityScore,
      hasEvidence: a.hasEvidence,
    }));
  return valid.length > 0 ? averageMaturity(valid) : 0;
}

function averageOf(values: number[]): number {
  const valid = values.filter((v) => v > 0);
  if (valid.length === 0) return 0;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}
