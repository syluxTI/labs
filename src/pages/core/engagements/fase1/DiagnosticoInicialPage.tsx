import { Link, useParams } from "react-router-dom";
import { useMemo } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useCoreMeetings } from "@/hooks/core/useCoreMeetings";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  Banknote,
  Briefcase,
  ClipboardList,
  Cog,
  Gauge,
  LayoutGrid,
  MessagesSquare,
  TrendingUp,
  Users,
} from "lucide-react";
import { FasesToolsCard } from "@/components/core/FasesToolsCard";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import {
  CoreEmptyState,
  CorePanel,
  CoreSectionHeader,
} from "@/components/core/ui/CorePanel";
import { Chip, Meter } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import {
  PILAR_LABELS,
  type Pilar,
  averageMaturity,
  type MaturityScore,
} from "@/lib/core-methodology";
import { CHECKLIST_MATURIDADE } from "@/data/core/checklist-maturidade";
import { cn } from "@/lib/utils";

type Sistema = "receita" | "operacao" | "pessoas" | "gestao" | "financeiro";

interface SistemaBloco {
  id: Sistema;
  label: string;
  description: string;
  icon: typeof TrendingUp;
}

const SISTEMAS: SistemaBloco[] = [
  {
    id: "receita",
    label: "Receita",
    description: "Como o dinheiro entra: aquisição, conversão, ticket, previsibilidade.",
    icon: TrendingUp,
  },
  {
    id: "operacao",
    label: "Operação",
    description: "Como a entrega é executada: processos, padrão, qualidade, eficiência.",
    icon: Cog,
  },
  {
    id: "pessoas",
    label: "Pessoas",
    description: "Quem faz acontecer: estrutura, responsabilidades, cultura, capacidade.",
    icon: Users,
  },
  {
    id: "gestao",
    label: "Gestão",
    description: "Como o negócio é controlado: indicadores, rotina, governança.",
    icon: Briefcase,
  },
  {
    id: "financeiro",
    label: "Financeiro",
    description: "Saúde financeira: caixa, margem, custo, planejamento.",
    icon: Banknote,
  },
];

type StatusVisual = "baixo" | "medio" | "alto" | "vazio";

function classifyScore(avg: number, answered: number): StatusVisual {
  if (answered === 0) return "vazio";
  if (avg < 2.5) return "baixo";
  if (avg < 4) return "medio";
  return "alto";
}

const STATUS_STYLES: Record<
  StatusVisual,
  { label: string; tone: Tone; color: string; border: string }
> = {
  baixo: {
    label: "Baixo",
    tone: "red",
    color: "text-red-400",
    border: "border-destructive/30",
  },
  medio: {
    label: "Médio",
    tone: "amber",
    color: "text-amber-300",
    border: "border-amber-500/30",
  },
  alto: {
    label: "Alto",
    tone: "green",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
  },
  vazio: {
    label: "Sem dados",
    tone: "neutral",
    color: "text-muted-foreground",
    border: "border-border",
  },
};

interface ChecklistAnswer {
  score: MaturityScore | null;
  hasEvidence: boolean;
  justification: string;
}
interface ChecklistContent {
  answers: Record<string, ChecklistAnswer>;
  pilarJustifications?: Partial<Record<Pilar, string>>;
}

/**
 * Fase 1 — Diagnóstico Inicial.
 *
 * View-only synthesis of the business in 5 systems (Receita, Operação,
 * Pessoas, Gestão, Financeiro). Reads from the Checklist de Maturidade and
 * presents per-system maturity in a color-coded visual (low/medium/high)
 * — the entrypoint for Fase 2 (Diagnóstico Estrutural).
 *
 * Financeiro is derived from Gestão's financial-control affirmations
 * (gestao-1, gestao-3) since the canonical model uses 4 pillars but the
 * Imersão view exposes 5 systems.
 */
export default function DiagnosticoInicialPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: engagement } = useEngagement(engagementId);
  const { data: checklist, isLoading: checklistLoading } = useArtifactByType(
    cycle?.id,
    "checklist_maturidade",
  );
  const { data: meetings } = useCoreMeetings(cycle?.id, "entrevista_dono");
  const scheduledDono = useMemo(() => {
    return (meetings ?? []).find((m) => m.status === "scheduled" || m.status === "confirmed") ?? null;
  }, [meetings]);

  const sistemas = useMemo(() => {
    const content = (checklist?.content as ChecklistContent | undefined) ?? null;
    return SISTEMAS.map((s) => computeSistema(s, content));
  }, [checklist]);

  const overall = useMemo(() => {
    const valid = sistemas.filter((s) => s.answered > 0);
    if (valid.length === 0) return 0;
    return valid.reduce((acc, s) => acc + s.average, 0) / valid.length;
  }, [sistemas]);

  if (cycleLoading || checklistLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  const respondidasTotal = sistemas.reduce((acc, s) => acc + s.answered, 0);
  const totalAfirmacoes = sistemas.reduce((acc, s) => acc + s.total, 0);
  const checklistVazio = respondidasTotal === 0;

  const respondidasPct = Math.round(
    (respondidasTotal / Math.max(totalAfirmacoes, 1)) * 100,
  );

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="imersao"
        back={{
          to: `/core/engagements/${engagementId}/imersao`,
          label: "Imersão",
        }}
        title="Diagnóstico Inicial"
        description="Um retrato dos 5 sistemas do seu negócio, calculado a partir do Checklist de Maturidade. É o ponto de partida do Diagnóstico."
        actions={
          !checklistVazio ? (
            <Chip tone="neutral" className="tabular-nums">
              {respondidasTotal}/{totalAfirmacoes} respondidas
            </Chip>
          ) : null
        }
      />

      {checklistVazio ? (
        <CoreEmptyState
          icon={MessagesSquare}
          title={
            scheduledDono
              ? "Entrevista do Dono agendada"
              : "Entrevista do Dono pendente"
          }
          action={
            <Button size="sm" asChild>
              <Link to={`/core/engagements/${engagementId}/imersao`}>
                {scheduledDono ? "Ver detalhes" : "Agendar entrevista"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          }
        >
          {scheduledDono ? (
            <>
              Sua entrevista está marcada para{" "}
              <span className="font-medium text-foreground">
                {format(
                  new Date(`${scheduledDono.session_date}T${scheduledDono.start_time}`),
                  "EEEE, dd 'de' MMMM 'às' HH:mm",
                  { locale: ptBR },
                )}
              </span>
              . Os sistemas e as pontuações aparecem aqui depois da conversa.
            </>
          ) : (
            <>
              O retrato dos 5 sistemas é montado a partir da sua entrevista e
              do Checklist de Maturidade preenchido nela. Escolha um horário
              para começar.
            </>
          )}
        </CoreEmptyState>
      ) : (
        <>
          {/* Quick summary */}
          <CorePanel
            icon={Gauge}
            title="Resumo da realidade"
            description={`${engagement?.company_name ?? "Sua empresa"} · média geral ${overall.toFixed(2)} / 5 nos sistemas avaliados`}
            action={
              <Button variant="outline" size="sm" asChild className="shrink-0">
                <Link to={`/core/engagements/${engagementId}/diagnostico`}>
                  Ver Checklist
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            }
          >
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                <span>Afirmações respondidas</span>
                <span className="font-medium tabular-nums text-foreground">
                  {respondidasPct}%
                </span>
              </div>
              <Meter
                value={respondidasPct}
                max={100}
                label="Afirmações respondidas no Checklist de Maturidade"
                className="h-1.5"
              />
            </div>
          </CorePanel>

          {/* 5 system blocks */}
          <section className="space-y-4">
            <CoreSectionHeader
              icon={LayoutGrid}
              title="Os 5 sistemas do negócio"
              description="Nota de 0 a 5 em cada sistema, com a classificação de baixo, médio ou alto."
            />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {sistemas.map((s) => {
                const style = STATUS_STYLES[s.status];
                const Icon = s.icon;
                return (
                  <article
                    key={s.id}
                    className={cn(
                      "flex flex-col rounded-xl border bg-card p-5",
                      style.border,
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <Icon className="h-4 w-4" />
                        </span>
                        <h3 className="truncate text-base font-semibold">
                          {s.label}
                        </h3>
                      </div>
                      <Chip tone={style.tone}>{style.label}</Chip>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                      {s.description}
                    </p>
                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span
                        className={cn(
                          "text-3xl font-semibold tabular-nums",
                          style.color,
                        )}
                      >
                        {s.answered > 0 ? s.average.toFixed(1) : "—"}
                      </span>
                      <span className="text-xs text-muted-foreground">/ 5</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {s.answered}/{s.total} afirmações respondidas
                    </p>
                    {s.hint ? (
                      <p className="mt-2 text-xs italic text-muted-foreground/90">
                        {s.hint}
                      </p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Ferramentas desta fase */}
      {/* Termo de Alinhamento intencionalmente fora daqui — é gate único
          de entrada e não deve reaparecer no fluxo do dono depois de
          assinado. Staff acessa via URL direta /termo se precisar. */}
      <FasesToolsCard
        items={[
          {
            label: "Entrevistas e Líderes",
            description:
              "Reuniões em Google Meet com dono e líderes. Inclui o checklist de maturidade por pilar.",
            to: `/core/engagements/${engagementId}/imersao`,
            icon: MessagesSquare,
            highlight: true,
          },
        ]}
      />

      {/* Saída */}
      <CorePanel
        icon={ClipboardList}
        title="O que esta etapa entrega"
        description="Esta tela alimenta os entregáveis de saída da Imersão."
      >
        <ul className="space-y-2 text-sm">
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            <span>
              <strong className="font-medium">Diagnóstico inicial estruturado</strong>{" "}
              <span className="text-muted-foreground">
                — visão dos 5 sistemas com classificação visual.
              </span>
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            <span>
              <strong className="font-medium">Mapa de sistemas do negócio</strong>{" "}
              <span className="text-muted-foreground">
                — base para a priorização e a arquitetura da solução.
              </span>
            </span>
          </li>
        </ul>
      </CorePanel>
    </div>
  );
}

interface SistemaResult {
  id: Sistema;
  label: string;
  description: string;
  icon: typeof TrendingUp;
  average: number;
  answered: number;
  total: number;
  status: StatusVisual;
  hint: string | null;
}

function computeSistema(
  block: SistemaBloco,
  content: ChecklistContent | null,
): SistemaResult {
  const answers = content?.answers ?? {};
  const ids = collectAffirmationIds(block.id);

  const valid = ids
    .map((id) => answers[id])
    .filter((a): a is ChecklistAnswer => !!a && a.score !== null)
    .map((a) => ({
      pilar: "gestao" as Pilar, // pilar irrelevant for averageMaturity here
      score: a.score as MaturityScore,
      hasEvidence: a.hasEvidence,
    }));

  const average = valid.length > 0 ? averageMaturity(valid) : 0;
  const status = classifyScore(average, valid.length);

  return {
    ...block,
    average,
    answered: valid.length,
    total: ids.length,
    status,
    hint: hintForBlock(block.id),
  };
}

/**
 * Map each "sistema" to the affirmations it pulls from. The 4 canonical
 * pilares map directly; "financeiro" is derived from Gestão's financial
 * affirmations (DRE/fluxo + tomada de decisão por dado).
 */
function collectAffirmationIds(sistema: Sistema): string[] {
  if (sistema === "financeiro") {
    return ["gestao-1", "gestao-3"];
  }
  const pilarMap: Record<Exclude<Sistema, "financeiro">, Pilar> = {
    receita: "receita",
    operacao: "operacao",
    pessoas: "pessoas",
    gestao: "gestao",
  };
  const pilar = pilarMap[sistema];
  const section = CHECKLIST_MATURIDADE.find((s) => s.pilar === pilar);
  return section?.affirmations.map((a) => a.id) ?? [];
}

function hintForBlock(sistema: Sistema): string | null {
  switch (sistema) {
    case "financeiro":
      return "Derivado de afirmações do bloco Gestão (DRE, decisão por dado).";
    default:
      return null;
  }
}

void PILAR_LABELS;
