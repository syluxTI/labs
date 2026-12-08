import { Link, useParams } from "react-router-dom";
import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, BarChart3, Compass, Radar as RadarIcon } from "lucide-react";
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";

import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { cn } from "@/lib/utils";
import {
  PILARES,
  PILAR_LABELS,
  averageMaturity,
  suggestCicloMaturidade,
  CICLO_LABELS,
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

/**
 * Fase 6 — Score Final.
 *
 * Aggregates the maturity score per pilar (after the cycle), and computes a
 * single CORE score (média geral). Renders an antes-vs-depois radar so the
 * dono sees the cycle's lift in one image.
 */
export default function ScoreFinalPage() {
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

  const compareScores = useMemo(() => {
    const before = (checklistInitial?.content as ChecklistContent | undefined) ?? null;
    const after = (checklistFinal?.content as ChecklistContent | undefined) ?? null;
    return PILARES.map((p) => ({
      pilar: p,
      label: PILAR_LABELS[p],
      antes: averageForPilar(p, before),
      depois: averageForPilar(p, after),
    }));
  }, [checklistInitial, checklistFinal]);

  const overallBefore = averageOf(compareScores.map((s) => s.antes));
  const overallAfter = averageOf(compareScores.map((s) => s.depois));
  const lift = overallAfter - overallBefore;
  const proximoCiclo =
    overallAfter > 0 ? suggestCicloMaturidade(overallAfter) : null;

  const radarData = compareScores.map((s) => ({
    pilar: s.label,
    Antes: Number(s.antes.toFixed(2)),
    Depois: Number(s.depois.toFixed(2)),
  }));

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  const hasFinal = !!checklistFinal;

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="consolidacao"
        back={{
          to: `/core/engagements/${engagementId}/consolidacao`,
          label: "Consolidação",
        }}
        title="Score Final CORE"
        description="A maturidade consolidada do ciclo: a média geral dos 4 pilares depois da reaplicação do Checklist."
        actions={
          !hasFinal ? (
            <Chip tone="amber">Reaplicação do Checklist pendente</Chip>
          ) : null
        }
      />

      {/* Big numbers */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <article className="rounded-xl border border-border bg-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Score CORE — antes
          </p>
          <p className="mt-2 text-4xl font-semibold tabular-nums">
            {overallBefore > 0 ? overallBefore.toFixed(2) : "—"}
            <span className="text-base font-normal text-muted-foreground"> / 5</span>
          </p>
        </article>
        <article className="relative overflow-hidden rounded-xl border border-primary/35 bg-card p-5">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-primary/10 to-transparent"
          />
          <p className="relative text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
            Score CORE — depois
          </p>
          <p className="relative mt-2 text-4xl font-semibold tabular-nums text-primary">
            {overallAfter > 0 ? overallAfter.toFixed(2) : "—"}
            <span className="text-base font-normal text-muted-foreground"> / 5</span>
          </p>
        </article>
        <article className="rounded-xl border border-border bg-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Evolução do ciclo
          </p>
          <p
            className={cn(
              "mt-2 text-4xl font-semibold tabular-nums",
              lift > 0 ? "text-emerald-400" : lift < 0 ? "text-red-400" : "",
            )}
          >
            {lift > 0 ? "+" : ""}
            {lift.toFixed(2)}
            <span className="text-base font-normal text-muted-foreground"> pontos</span>
          </p>
        </article>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Radar comparativo */}
        <CorePanel
          icon={RadarIcon}
          title="Radar antes × depois"
          description="Maturidade por pilar — quanto mais para fora, mais maduro."
        >
          <ResponsiveContainer width="100%" height={320}>
            <RadarChart data={radarData} outerRadius="68%">
              <PolarGrid stroke="hsl(var(--border))" />
              <PolarAngleAxis
                dataKey="pilar"
                tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 5]}
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              />
              <Radar
                name="Antes"
                dataKey="Antes"
                stroke="hsl(var(--muted-foreground))"
                fill="hsl(var(--muted-foreground))"
                fillOpacity={0.15}
              />
              <Radar
                name="Depois"
                dataKey="Depois"
                stroke="hsl(var(--primary))"
                fill="hsl(var(--primary))"
                fillOpacity={0.4}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </CorePanel>

        {/* Per-pilar evolution rows */}
        <CorePanel
          icon={BarChart3}
          title="Evolução por pilar"
          description="Média ajustada pelas evidências, antes e depois do ciclo."
        >
          <ul className="divide-y divide-border">
            {compareScores.map((s) => {
              const delta = s.depois - s.antes;
              const tone =
                delta > 0
                  ? "text-emerald-400"
                  : delta < 0
                    ? "text-red-400"
                    : "text-muted-foreground";
              return (
                <li
                  key={s.pilar}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-3 py-3 text-sm first:pt-0 last:pb-0"
                >
                  <span className="truncate font-medium">{s.label}</span>
                  <Chip tone="neutral" className="tabular-nums">
                    {s.antes.toFixed(2)}
                  </Chip>
                  <span className="text-muted-foreground" aria-hidden>
                    →
                  </span>
                  <span className="flex items-center gap-2">
                    <Chip tone="yellow" className="tabular-nums">
                      {s.depois.toFixed(2)}
                    </Chip>
                    <span className={cn("text-xs tabular-nums", tone)}>
                      {delta >= 0 ? "+" : ""}
                      {delta.toFixed(2)}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </CorePanel>
      </div>

      {/* Próximo ciclo sugerido */}
      {proximoCiclo ? (
        <CorePanel
          icon={Compass}
          title="Sugestão de próximo ciclo"
          description={`Calculada a partir do Score CORE final (${overallAfter.toFixed(2)} / 5). Use como ponto de partida no Direcionamento.`}
          action={<Chip tone="yellow">{CICLO_LABELS[proximoCiclo]}</Chip>}
        >
          <Button variant="outline" size="sm" asChild>
            <Link to={`/core/engagements/${engagementId}/direcionamento`}>
              Definir Direcionamento <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </CorePanel>
      ) : null}
    </div>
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
