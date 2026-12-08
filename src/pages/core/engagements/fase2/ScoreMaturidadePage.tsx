import { useParams } from "react-router-dom";
import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import { useParticipants } from "@/hooks/core/useParticipants";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from "recharts";
import {
  AlertTriangle,
  BarChart3,
  Radar as RadarIcon,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import {
  CoreEmptyState,
  CorePanel,
  CoreSectionHeader,
} from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { cn } from "@/lib/utils";
import {
  PILARES,
  PILAR_LABELS,
  averageMaturity,
  type MaturityScore,
  type Pilar,
} from "@/lib/core-methodology";
import { CHECKLIST_MATURIDADE } from "@/data/core/checklist-maturidade";
import {
  useMatrizDecisao,
  useSubcriterioScores,
} from "@/hooks/core/useMatrizDecisao";
import { MatrizDiagnosticoPanel } from "@/components/core/diagnostico/MatrizDiagnosticoPanel";
import { parseMatrizJustificativa } from "@/lib/core/matriz-justificativa";
import { AgendarDevolutivaCard } from "@/components/core/diagnostico/AgendarDevolutivaCard";
import { DiagnosticoPdfEmbedCard } from "@/components/core/diagnostico/DiagnosticoPdfEmbedCard";
import { useDiagnosticoDocumento } from "@/hooks/core/useDiagnosticoDocumento";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useCoreRole } from "@/hooks/core/useCoreRole";

interface ChecklistAnswer {
  score: MaturityScore | null;
  hasEvidence: boolean;
  justification: string;
}
interface ChecklistContent {
  answers: Record<string, ChecklistAnswer>;
  /** Per-leader answers, keyed by user_id. */
  leaderAnswers?: Record<string, Record<string, ChecklistAnswer>>;
}

/**
 * Fase 2 — Score de Maturidade.
 *
 * Reads the signed Checklist de Maturidade and renders the 4 canonical pilares
 * as radar + bar charts on a 0–5 scale. This is the visual entrypoint for the
 * Diagnóstico Estrutural and the input the consultor uses to decide which
 * pilar enters the priority matrix in Fase 3.
 */
export default function ScoreMaturidadePage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  return <ScoreMaturidadeBody engagementId={engagementId} />;
}

/**
 * Corpo da tela, route-free — usado pela página (rota própria) e pela aba
 * "Score de Maturidade" do painel da fase no console.
 */
export function ScoreMaturidadeBody({
  engagementId,
}: {
  engagementId: string | undefined;
}) {
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: checklist, isLoading: checklistLoading } = useArtifactByType(
    cycle?.id,
    "checklist_maturidade",
  );
  const { data: participants } = useParticipants(engagementId);
  // CORE diagnostic pipeline (Phases 4-5). Renders above the legacy checklist
  // view; falls back to a friendly empty state when nothing's been computed.
  const { data: matrizRow, isLoading: matrizLoading } = useMatrizDecisao(cycle?.id);
  const { data: justificativaArtifact } = useArtifactByType(
    cycle?.id,
    "matriz_justificativa",
  );
  const justificativa = parseMatrizJustificativa(
    justificativaArtifact?.content,
  );
  const { data: subcriterioScores = [], isLoading: scoresLoading } = useSubcriterioScores(cycle?.id);
  const { isStaff } = useCoreRole();
  const { data: engagement } = useEngagement(engagementId);
  const documento = useDiagnosticoDocumento(cycle?.id);

  const scores = useMemo(() => {
    const content = (checklist?.content as ChecklistContent | undefined) ?? null;
    return PILARES.map((p) => computePilar(p, content?.answers ?? null));
  }, [checklist]);

  /**
   * Per-pilar Dono × Líder confronto. For each pilar covered by an
   * active leader who filled their section, compute that leader's
   * average and the gap vs the dono. A gap >= 1.5 points flags a
   * "gargalo identificado".
   */
  const confronto = useMemo(() => {
    const content = (checklist?.content as ChecklistContent | undefined) ?? null;
    const leaderAnswers = content?.leaderAnswers ?? {};
    const active = (participants ?? []).filter((p) => p.active && p.pilar_responsavel);
    // `pilar_responsavel` é uma LISTA (um líder pode responder por mais de um
    // pilar) — uma linha de confronto por pilar. Tratar a lista como um pilar
    // só fazia `computePilar` não achar a seção e zerar tudo (0/0).
    const pilaresDo = (raw: unknown): Pilar[] =>
      (Array.isArray(raw) ? raw : raw ? [raw] : []).filter(
        (x): x is Pilar => PILARES.includes(x as Pilar),
      );
    return active.flatMap((p) =>
      pilaresDo(p.pilar_responsavel).map((pilar) => ({ p, pilar })),
    ).flatMap(({ p, pilar }) => {
      const map = leaderAnswers[p.user_id];
      if (!map) {
        return [
          {
            pilar,
            user_id: p.user_id,
            name: p.full_name ?? p.email ?? "Líder",
            score: null,
            answered: 0,
            total: countQuestionsForPilar(pilar),
            donoScore: computePilar(pilar, content?.answers ?? null).average,
            donoAnswered: computePilar(pilar, content?.answers ?? null).answered,
            gap: null,
          },
        ];
      }
      const lider = computePilar(pilar, map);
      const dono = computePilar(pilar, content?.answers ?? null);
      const gap =
        lider.answered > 0 && dono.answered > 0
          ? Math.abs(dono.average - lider.average)
          : null;
      return [
        {
          pilar,
          user_id: p.user_id,
          name: p.full_name ?? p.email ?? "Líder",
          score: lider.average,
          answered: lider.answered,
          total: lider.total,
          donoScore: dono.average,
          donoAnswered: dono.answered,
          gap,
        },
      ];
    });
  }, [checklist, participants]);

  const overall = useMemo(() => {
    const valid = scores.filter((s) => s.answered > 0);
    if (valid.length === 0) return 0;
    return valid.reduce((acc, s) => acc + s.average, 0) / valid.length;
  }, [scores]);

  if (cycleLoading || checklistLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  const checklistVazio = scores.every((s) => s.answered === 0);

  const radarData = scores.map((s) => ({
    pilar: PILAR_LABELS[s.pilar],
    score: Number(s.average.toFixed(2)),
    full: 5,
  }));

  const barData = scores.map((s) => ({
    pilar: PILAR_LABELS[s.pilar],
    score: Number(s.average.toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="diagnostico"
        title="Score de Maturidade"
        description="Como está cada pilar da sua empresa numa escala de 0 a 5, ajustada pelas evidências enviadas. É a base para decidir as prioridades do ciclo."
        actions={
          // Sem "Checklist pendente": a cobrança do preenchimento é da
          // Imersão, não desta tela.
          !checklistVazio ? (
            <div className="rounded-xl border border-border bg-card px-4 py-2.5 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Média geral
              </p>
              <p className="text-xl font-semibold tabular-nums text-primary">
                {overall.toFixed(2)}
                <span className="text-sm font-normal text-muted-foreground"> / 5</span>
              </p>
            </div>
          ) : null
        }
      />

      {/* Agendamento da apresentação do Diagnóstico. Fica aqui, colado ao
          relatório, porque é a reunião em que ele é apresentado. O card se
          gerencia sozinho (liberado / bloqueado com o motivo / já agendado). */}
      {engagementId ? (
        <AgendarDevolutivaCard engagementId={engagementId} />
      ) : null}

      {/* O relatório aberto na própria página, com download. Mesma porta do
          card de cima: só aparece depois que o consultor aprova. */}
      {cycle ? (
        <DiagnosticoPdfEmbedCard
          cycleId={cycle.id}
          empresa={engagement?.company_name ?? "Empresa"}
          documento={documento}
        />
      ) : null}

    {/*  <MatrizDiagnosticoPanel
        matriz={matrizRow ?? null}
        scores={subcriterioScores}
        isLoading={matrizLoading || scoresLoading}
        justificativa={justificativa}
        cycleNumber={cycle?.cycle_number ?? null}
      /> /*}

      {/* O Checklist de Maturidade vive na Imersão — esta tela não pede nem
          cobra o preenchimento, só mostra o que já existe. Sem respostas, as
          seções abaixo simplesmente não aparecem. */}
      {!checklistVazio && (
        <>
          <section className="space-y-4">
            <CoreSectionHeader
              icon={BarChart3}
              title="Pontuação por pilar"
              description="Média das respostas do Checklist de Maturidade, de 0 a 5, ajustada pelas evidências enviadas."
            />

            {/* Score cards */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {scores.map((s) => (
                <article
                  key={s.pilar}
                  className="space-y-1 rounded-xl border border-border bg-card p-4 md:p-5"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {PILAR_LABELS[s.pilar]}
                  </p>
                  <p className="text-3xl font-semibold tabular-nums">
                    {s.answered > 0 ? s.average.toFixed(1) : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {s.answered}/{s.total} respondidas
                  </p>
                </article>
              ))}
            </div>

            {/* Visualizations side-by-side */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <CorePanel
                icon={RadarIcon}
                title="Radar de maturidade"
                description="Os 4 pilares lado a lado. Quanto mais para fora, mais maduro."
              >
                <ResponsiveContainer width="100%" height={300}>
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
                      name="Score"
                      dataKey="score"
                      stroke="hsl(var(--primary))"
                      fill="hsl(var(--primary))"
                      fillOpacity={0.35}
                    />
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

              <CorePanel
                icon={BarChart3}
                title="Nota por pilar"
                description="De 0 a 5. A linha tracejada em 3 marca o mínimo de um pilar estruturado."
              >
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="pilar"
                      tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                    />
                    <YAxis
                      domain={[0, 5]}
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    />
                    <Tooltip
                      cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                      contentStyle={{
                        background: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <ReferenceLine y={3} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" />
                    <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                      {barData.map((d, i) => {
                        // Mesmas cores dos tons de status do CORE (vermelho /
                        // âmbar / verde), no tom 500 que lê bem no escuro.
                        const fill =
                          d.score < 2.5
                            ? "#ef4444"
                            : d.score < 4
                              ? "#f59e0b"
                              : "#10b981";
                        return <Cell key={i} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CorePanel>
            </div>
          </section>

          {/* Confronto Dono × Líderes — coração da Fase 2 */}
          <ConfrontoSection rows={confronto} />
        </>
      )}

    </div>
  );
}

interface PilarResult {
  pilar: Pilar;
  average: number;
  answered: number;
  total: number;
}

/**
 * Compute the per-pilar score from any answer map (dono's, a leader's,
 * etc.). The map is the raw `{ [question_id]: ChecklistAnswer }`, not
 * wrapped in `{ answers }`.
 */
function computePilar(
  pilar: Pilar,
  answers: Record<string, ChecklistAnswer> | null,
): PilarResult {
  const section = CHECKLIST_MATURIDADE.find((s) => s.pilar === pilar);
  const ids = section?.affirmations.map((a) => a.id) ?? [];

  const valid = ids
    .map((id) => answers?.[id])
    .filter((a): a is ChecklistAnswer => !!a && a.score !== null)
    .map((a) => ({
      pilar,
      score: a.score as MaturityScore,
      hasEvidence: a.hasEvidence,
    }));

  return {
    pilar,
    average: valid.length > 0 ? averageMaturity(valid) : 0,
    answered: valid.length,
    total: ids.length,
  };
}

function countQuestionsForPilar(pilar: Pilar): number {
  return (
    CHECKLIST_MATURIDADE.find((s) => s.pilar === pilar)?.affirmations.length ?? 0
  );
}

interface ConfrontoRow {
  pilar: Pilar;
  user_id: string;
  name: string;
  score: number | null;
  answered: number;
  total: number;
  donoScore: number;
  donoAnswered: number;
  gap: number | null;
}

const GAP_THRESHOLD = 1.5;

/**
 * "Cruzamento de dados" — the heart of Fase 2. Per-pilar comparison
 * between the dono's perception and each leader's first-hand reality.
 *
 * The discrepancy is the diagnostic. A pilar where the dono says "tudo
 * funciona" (4) and the líder says "no improviso" (2) IS the gargalo,
 * regardless of where the average lands.
 */
function ConfrontoSection({ rows }: { rows: ConfrontoRow[] }) {
  if (rows.length === 0) {
    return (
      <section className="space-y-4">
        <CoreSectionHeader
          icon={ShieldCheck}
          title="Confronto: dono × líderes"
          description="Onde a sua percepção e a dos líderes divergem, há um gargalo a investigar."
        />
        <CoreEmptyState icon={Users} title="Nenhum líder com pilar atribuído ainda">
          O confronto aparece quando os líderes estiverem cadastrados e
          responderem o checklist dos seus pilares.
        </CoreEmptyState>
      </section>
    );
  }

  const gargalos = rows.filter((r) => r.gap !== null && r.gap >= GAP_THRESHOLD);
  const aguardando = rows.filter((r) => r.score === null);

  return (
    <CorePanel
      icon={ShieldCheck}
      title="Confronto: dono × líderes"
      description="Cada linha é um pilar coberto por um líder. Onde a percepção do dono diverge da realidade da operação, há um gargalo a investigar na Priorização."
      bodyClassName="space-y-4"
    >
        {gargalos.length > 0 ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-sm">
            <p className="flex items-center gap-2 text-amber-300 font-medium">
              <AlertTriangle className="h-4 w-4" />
              {gargalos.length} gargalo(s) identificado(s)
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Pilares com diferença ≥ {GAP_THRESHOLD.toFixed(1)} pontos entre
              dono e líder.
            </p>
          </div>
        ) : null}

        <div className="space-y-3">
          {rows.map((r) => (
            <ConfrontoRowCard key={`${r.pilar}-${r.user_id}`} row={r} />
          ))}
        </div>

        {aguardando.length > 0 ? (
          <p className="text-[11px] text-muted-foreground italic">
            {aguardando.length} líder(es) ainda não preencheram o checklist
            do próprio pilar.
          </p>
        ) : null}
    </CorePanel>
  );
}

function ConfrontoRowCard({ row }: { row: ConfrontoRow }) {
  const pendingLeader = row.score === null;
  const flagged = row.gap !== null && row.gap >= GAP_THRESHOLD;

  return (
    <div
      className={cn(
        "rounded-lg border p-3 space-y-2.5",
        flagged ? "border-amber-500/30 bg-amber-500/[0.06]" : "border-border bg-muted/20",
      )}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-medium flex items-center gap-2">
            {PILAR_LABELS[row.pilar]}
            {flagged ? <Chip tone="amber">Gargalo</Chip> : null}
          </p>
          <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
            <User className="h-3 w-3" /> {row.name}
          </p>
        </div>
        <div className="text-right text-xs">
          {row.gap !== null ? (
            <span
              className={cn(
                "font-medium",
                flagged ? "text-amber-300" : "text-muted-foreground",
              )}
            >
              Δ {row.gap.toFixed(2)}
            </span>
          ) : pendingLeader ? (
            <span className="text-muted-foreground italic">
              Aguardando líder
            </span>
          ) : (
            <span className="text-muted-foreground italic">
              Aguardando dono
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <ScoreBar
          label="Dono"
          score={row.donoScore}
          answered={row.donoAnswered}
          total={countQuestionsForPilar(row.pilar)}
          tone="primary"
        />
        <ScoreBar
          label="Líder"
          score={row.score ?? 0}
          answered={row.answered}
          total={row.total}
          tone={flagged ? "amber" : "muted"}
          empty={pendingLeader}
        />
      </div>
    </div>
  );
}

function ScoreBar({
  label,
  score,
  answered,
  total,
  tone,
  empty,
}: {
  label: string;
  score: number;
  answered: number;
  total: number;
  tone: "primary" | "muted" | "amber";
  empty?: boolean;
}) {
  const pct = score > 0 ? (score / 5) * 100 : 0;
  const color =
    tone === "primary"
      ? "[&>div]:bg-primary"
      : tone === "amber"
        ? "[&>div]:bg-amber-500"
        : "[&>div]:bg-muted-foreground/60";
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <span className="text-sm tabular-nums font-medium">
          {empty ? "—" : score.toFixed(1)}
          <span className="text-[11px] text-muted-foreground"> / 5</span>
        </span>
      </div>
      <Progress value={empty ? 0 : pct} className={cn("h-1.5", color)} />
      <p className="text-[10px] text-muted-foreground">
        {empty ? "Sem resposta" : `${answered}/${total} respondidas`}
      </p>
    </div>
  );
}

