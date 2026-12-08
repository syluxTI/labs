import { useState } from 'react';
import {
  Sparkles,
  Loader2,
  Wrench,
  Zap,
  TrendingUp,
  AlertTriangle,
  Check,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { AdminRedoButton } from './shared/AdminRedoButton';

const ACTIVITY_KEY = 'vendas-bloco-6-stack-tecnologia';

type CategoryId = 'registro' | 'automacao' | 'analise';
type MaturityLevel = 'inicial' | 'intermediario' | 'em_escala' | 'maduro';

interface Question {
  id: string;
  category: CategoryId;
  label: string;
  recommendation: string;
}

interface CategoryDef {
  id: CategoryId;
  label: string;
  subtitle: string;
  Icon: typeof Wrench;
}

interface StackInput extends Record<string, unknown> {
  answers: Record<string, boolean>;
}

interface Gap {
  category: CategoryId;
  question: string;
  recommendation: string;
}

interface StackOutput {
  scores: Record<CategoryId, number>;
  total: number;
  maturity: { level: MaturityLevel; label: string };
  priorityCategory: CategoryId;
  gaps: Gap[];
}

const QUESTIONS: Question[] = [
  {
    id: 'crm_centraliza',
    category: 'registro',
    label: 'Existe um CRM que centraliza todos os leads e oportunidades?',
    recommendation: 'Implemente um CRM (Pipedrive, HubSpot, RD Station) — sem ele, não há pipeline previsível.',
  },
  {
    id: 'pipeline_estagios',
    category: 'registro',
    label: 'O pipeline tem etapas claras, com responsável e prazo em cada uma?',
    recommendation: 'Desenhe o pipeline com 5-7 etapas nomeadas, responsável e SLA máximo por etapa.',
  },
  {
    id: 'time_atualiza_crm',
    category: 'registro',
    label: 'O time registra cada interação no CRM diariamente?',
    recommendation: 'Crie uma rotina diária de 15 min para atualizar o CRM + meta semanal de atividades por vendedor.',
  },
  {
    id: 'resposta_rapida',
    category: 'automacao',
    label: 'Leads novos recebem resposta automática em até 30 minutos?',
    recommendation: 'Configure chatbot ou resposta automática de WhatsApp (UazAPI, ManyChat) para cobrir 100% dos novos leads.',
  },
  {
    id: 'agendamento_automatico',
    category: 'automacao',
    label: 'Tem agendamento automático integrado à agenda do time?',
    recommendation: 'Adote Calendly ou Cal.com — eliminar o vai-e-vem de horários reduz perda por fricção significativamente.',
  },
  {
    id: 'followup_automatico',
    category: 'automacao',
    label: 'Follow-ups pós-proposta disparam automaticamente?',
    recommendation: 'Monte uma régua de follow-up automatizada (D+1, D+3, D+7) via e-mail ou WhatsApp.',
  },
  {
    id: 'dashboard_funil',
    category: 'analise',
    label: 'Tem dashboard atualizado de conversão por etapa do funil?',
    recommendation: 'Monte um dashboard simples (Sheets ou o próprio CRM) com conversão por etapa — revise semanalmente.',
  },
  {
    id: 'sabe_gargalo',
    category: 'analise',
    label: 'Sabe, em números, qual etapa do funil mais perde leads?',
    recommendation: 'Levante o % de conversão de cada etapa e circule o maior gap — aí está sua ação #1.',
  },
  {
    id: 'ia_analise',
    category: 'analise',
    label: 'Usa IA para analisar perdas, forecast ou priorização de oportunidades?',
    recommendation: 'Cole seus dados de pipeline no Claude/ChatGPT e peça forecast + top 3 ações. Leva 10 minutos.',
  },
];

const CATEGORIES: CategoryDef[] = [
  {
    id: 'registro',
    label: 'Registro & CRM',
    subtitle: 'Como leads e oportunidades ficam organizados',
    Icon: Wrench,
  },
  {
    id: 'automacao',
    label: 'Automação & Atendimento',
    subtitle: 'Como o time responde e conduz o processo',
    Icon: Zap,
  },
  {
    id: 'analise',
    label: 'Análise & Decisão',
    subtitle: 'Como você enxerga o funil e prioriza',
    Icon: TrendingUp,
  },
];

const QUESTIONS_PER_CATEGORY = 3;

const MATURITY_TONE: Record<MaturityLevel, string> = {
  inicial: 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/50',
  intermediario: 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/60',
  em_escala: 'bg-gradient-to-br from-sky-400 to-blue-600 border-sky-300/60',
  maduro: 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60',
};

const INITIAL_ANSWERS: Record<string, boolean> = Object.fromEntries(
  QUESTIONS.map((q) => [q.id, false]),
);

function computeResult(input: StackInput): StackOutput {
  const scores: Record<CategoryId, number> = { registro: 0, automacao: 0, analise: 0 };
  const gaps: Gap[] = [];

  for (const q of QUESTIONS) {
    if (input.answers[q.id] === true) {
      scores[q.category] += 1;
    } else {
      gaps.push({
        category: q.category,
        question: q.label,
        recommendation: q.recommendation,
      });
    }
  }

  const total = scores.registro + scores.automacao + scores.analise;

  let maturity: StackOutput['maturity'];
  if (total <= 2) maturity = { level: 'inicial', label: 'Estágio Inicial' };
  else if (total <= 5) maturity = { level: 'intermediario', label: 'Estágio Intermediário' };
  else if (total <= 7) maturity = { level: 'em_escala', label: 'Em Escala' };
  else maturity = { level: 'maduro', label: 'Stack Maduro' };

  // Priority = category with lowest score. Tiebreaker favors the more
  // foundational category (registro → automação → análise).
  const order: CategoryId[] = ['registro', 'automacao', 'analise'];
  let priorityCategory: CategoryId = order[0];
  let minScore = Number.POSITIVE_INFINITY;
  for (const c of order) {
    if (scores[c] < minScore) {
      minScore = scores[c];
      priorityCategory = c;
    }
  }

  return { scores, total, maturity, priorityCategory, gaps };
}

function getCategoryDef(id: CategoryId): CategoryDef {
  const c = CATEGORIES.find((cat) => cat.id === id);
  if (!c) throw new Error(`Unknown category ${id}`);
  return c;
}

export function StackTecnologiaActivity() {
  const [answers, setAnswers] = useState<Record<string, boolean>>(INITIAL_ANSWERS);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<StackInput, StackOutput>(ACTIVITY_KEY, { compute: computeResult,
    day: 4,
    bloco_id: 6, target: scoped.target });
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    try {
      await activity.submitAsync({ answers });
      setShowNew(false);
    } catch {
      /* noop */
    }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse">
        <div className="h-5 w-60 bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Wrench className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Meu Stack de Tecnologia
        </p>
      </div>

      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Responda Sim ou Não para cada ponto do seu stack comercial. Em seguida,
              você recebe a sua maturidade em 3 dimensões (Registro, Automação,
              Análise), a dimensão que mais precisa de atenção e um plano de ação
              específico para cada lacuna.
            </p>

            <div className="space-y-4">
              {CATEGORIES.map((cat) => {
                const Icon = cat.Icon;
                const catQuestions = QUESTIONS.filter((q) => q.category === cat.id);
                return (
                  <section
                    key={cat.id}
                    className="rounded-xl border border-border/60 bg-muted/30 overflow-hidden"
                  >
                    <header className="flex items-center gap-3 px-4 py-3 border-b border-border/60 bg-card/60">
                      <span className="w-8 h-8 shrink-0 rounded-lg bg-primary/15 text-primary grid place-items-center">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-foreground leading-tight">
                          {cat.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          {cat.subtitle}
                        </p>
                      </div>
                    </header>
                    <div className="p-3 space-y-2">
                      {catQuestions.map((q) => {
                        const val = answers[q.id];
                        return (
                          <div
                            key={q.id}
                            className="rounded-lg border border-border bg-card px-4 py-3 flex items-center gap-3"
                          >
                            <p className="flex-1 text-sm leading-snug">{q.label}</p>
                            <div className="flex gap-1.5 shrink-0">
                              {[
                                { v: true, l: 'Sim' },
                                { v: false, l: 'Não' },
                              ].map((o) => {
                                const sel = val === o.v;
                                return (
                                  <button
                                    key={String(o.v)}
                                    type="button"
                                    onClick={() =>
                                      setAnswers((prev) => ({ ...prev, [q.id]: o.v }))
                                    }
                                    className={`w-14 h-8 rounded-md border text-xs font-semibold transition-colors ${
                                      sel
                                        ? 'bg-primary text-primary-foreground border-primary'
                                        : 'bg-background border-border text-foreground/70 hover:border-primary/60 hover:text-primary'
                                    }`}
                                  >
                                    {o.l}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            <div className="flex justify-end">
              <Button
                onClick={submit}
                disabled={activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analisando…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {current && (
          <div className="space-y-5">
            {/* Maturity hero badge */}
            <div
              className={`rounded-2xl border-2 p-6 text-center text-white shadow-lg ${
                MATURITY_TONE[current.output?.maturity?.level]
              }`}
            >
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Stack Comercial
              </p>
              <h3 className="mt-1 text-3xl md:text-4xl font-black tracking-tight">
                {current.output?.maturity?.label}
              </h3>
              <p className="mt-2 text-sm opacity-90">
                Score {current.output?.total}/{QUESTIONS.length}
              </p>
            </div>

            {/* Per-category score cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CATEGORIES.map((cat) => {
                const Icon = cat.Icon;
                const score = current.output?.scores?.[cat.id];
                const isPriority = current.output?.priorityCategory === cat.id;
                const pct = Math.round((score / QUESTIONS_PER_CATEGORY) * 100);
                return (
                  <article
                    key={cat.id}
                    className={`rounded-xl border bg-card p-4 flex flex-col gap-3 ${
                      isPriority
                        ? 'border-primary shadow-md ring-1 ring-primary/30'
                        : 'border-border/60'
                    }`}
                  >
                    <header className="flex items-start gap-3">
                      <span
                        className={`w-9 h-9 shrink-0 rounded-lg grid place-items-center ${
                          isPriority
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-foreground leading-tight">
                          {cat.label}
                        </p>
                        {isPriority && (
                          <span className="mt-0.5 inline-block text-[10px] font-black uppercase tracking-widest text-primary">
                            Prioridade
                          </span>
                        )}
                      </div>
                    </header>
                    <div>
                      <div className="flex items-baseline justify-between mb-1.5">
                        <span className="text-2xl font-black text-foreground leading-none">
                          {score}
                          <span className="text-sm text-muted-foreground font-semibold">
                            /{QUESTIONS_PER_CATEGORY}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground font-semibold">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isPriority ? 'bg-primary' : 'bg-primary/50'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Gaps + recommendations */}
            {current.output?.gaps?.length > 0 ? (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                  Lacunas críticas ({current.output?.gaps?.length}) — comece por aqui
                </p>
                <ul className="space-y-2">
                  {[...current.output.gaps]
                    .sort((a, b) => {
                      const isA = a.category === current.output.priorityCategory ? 0 : 1;
                      const isB = b.category === current.output.priorityCategory ? 0 : 1;
                      return isA - isB;
                    })
                    .map((g, i) => {
                      const cat = getCategoryDef(g.category);
                      const Icon = cat.Icon;
                      const isPriority = g.category === current.output.priorityCategory;
                      return (
                        <li
                          key={i}
                          className={`rounded-xl border px-4 py-3 bg-card ${
                            isPriority
                              ? 'border-primary/40 bg-primary/[0.03]'
                              : 'border-border/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="w-5 h-5 rounded-md bg-primary/15 text-primary grid place-items-center">
                              <Icon className="w-3 h-3" />
                            </span>
                            <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                              {cat.label}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-foreground leading-snug mb-1.5">
                            {g.question}
                          </p>
                          <p className="text-sm text-foreground/85 leading-relaxed flex gap-2">
                            <ArrowRight className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
                            <span>{g.recommendation}</span>
                          </p>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/[0.06] px-4 py-4 flex items-start gap-3">
                <span className="w-8 h-8 shrink-0 rounded-lg bg-emerald-500 text-white grid place-items-center">
                  <Check className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Stack completo — parabéns!
                  </p>
                  <p className="text-sm text-foreground/85 leading-relaxed mt-0.5">
                    Seu stack cobre as três dimensões. Foco agora em performance:
                    revise métricas mensalmente e busque otimizações incrementais.
                  </p>
                </div>
              </div>
            )}
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
