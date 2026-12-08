import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Route, AlertTriangle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  JornadaInput,
  JornadaOutput,
  JornadaStage,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-6-jornada-cliente';

interface StageMeta {
  key: JornadaStage;
  label: string;
  hint: string;
  questions: string[];
}

const STAGES: StageMeta[] = [
  {
    key: 'descoberta',
    label: 'Descoberta',
    hint: 'Antes mesmo de o cliente falar com você.',
    questions: [
      'Meu posicionamento está visível em 3+ canais digitais.',
      'Tenho prova social (avaliações/depoimentos) fácil de encontrar.',
      'Quem nunca me conhece entende em 10s o que eu faço.',
      'Aparece algo positivo quando pesquisam meu nome/marca no Google.',
    ],
  },
  {
    key: 'primeiro_contato',
    label: 'Primeiro contato',
    hint: 'Como é a chegada do lead.',
    questions: [
      'Respondo em menos de 15 minutos no horário comercial.',
      'A primeira mensagem acolhe sem forçar venda.',
      'Tenho um roteiro consistente de qualificação.',
      'A experiência do primeiro contato reflete o tom de voz definido.',
    ],
  },
  {
    key: 'durante_compra',
    label: 'Durante a compra',
    hint: 'Avalie a transparência do processo comercial.',
    questions: [
      'O processo de compra/contratação é claro e transparente.',
      'O cliente sabe o próximo passo a cada etapa.',
      'Não há surpresas em taxas, prazos ou condições.',
      'Há confirmação formal documentada após o fechamento.',
    ],
  },
  {
    key: 'entrega',
    label: 'Entrega',
    hint: 'O que o cliente recebe na prática.',
    questions: [
      'Minha equipe entrega o prometido no prazo.',
      'Existe algum elemento de "surpresa positiva" (overdelivery).',
      'A comunicação durante a execução é ativa — não espero o cliente reclamar.',
      'A apresentação da entrega reforça a marca.',
    ],
  },
  {
    key: 'pos_venda',
    label: 'Pós-venda',
    hint: 'Depois da entrega — cultivar ou abandonar?',
    questions: [
      'Tenho ação ativa de contato pós-entrega (pesquisa, check-in, follow-up).',
      'Clientes satisfeitos são naturalmente incentivados a indicar.',
      'Existe estratégia para transformar comprador em cliente recorrente.',
      'Quando há reclamação, o problema é resolvido de forma que o cliente se sinta valorizado.',
      'Coleto e uso feedbacks para melhorar continuamente a experiência.',
    ],
  },
];

const SCORE_VALUES = [1, 2, 3, 4, 5];

// Status colors use the BRL Labs palette (not tailwind's amber/emerald):
//   critico  → brand red   (Maestro primary)
//   atencao  → BRL orange  #EF8219
//   saudavel → BRL green   #8BBF4A
const VERDICT_STYLES: Record<'critico' | 'atencao' | 'saudavel', { label: string; bar: string; badge: string }> = {
  critico:  { label: 'Crítico',  bar: 'bg-primary',        badge: 'text-primary bg-primary/10 border-primary/30' },
  atencao:  { label: 'Atenção',  bar: 'bg-[#EF8219]',      badge: 'text-[#EF8219] bg-[#EF8219]/10 border-[#EF8219]/30' },
  saudavel: { label: 'Saudável', bar: 'bg-[#8BBF4A]',      badge: 'text-[#8BBF4A] bg-[#8BBF4A]/10 border-[#8BBF4A]/30' },
};

export function JornadaClienteActivity() {
  const [activeStage, setActiveStage] = useState<JornadaStage>('descoberta');
  const [answers, setAnswers] = useState<Record<JornadaStage, (number | null)[]>>(
    Object.fromEntries(STAGES.map((s) => [s.key, Array(s.questions.length).fill(null)])) as Record<JornadaStage, (number | null)[]>,
  );
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<JornadaInput, JornadaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-jornada-cliente', target: scoped.target },
  );

  const stageStatus = useMemo(() => {
    return STAGES.map((s) => {
      const list = answers[s.key];
      const answered = list.filter((v) => v != null).length;
      const avg = answered === list.length
        ? list.reduce<number>((n, v) => n + (v ?? 0), 0) / list.length
        : null;
      return { key: s.key, answered, total: list.length, avg };
    });
  }, [answers]);

  const totalAnswered = stageStatus.reduce((n, s) => n + s.answered, 0);
  const totalQuestions = stageStatus.reduce((n, s) => n + s.total, 0);
  const allAnswered = totalAnswered === totalQuestions;

  const current = showNew ? null : activity.latest;

  const setAnswer = (stage: JornadaStage, i: number, v: number) => {
    setAnswers((prev) => {
      const copy = [...prev[stage]];
      copy[i] = v;
      return { ...prev, [stage]: copy };
    });
  };

  const handleSubmit = async () => {
    if (!allAnswered) return;
    try {
      await activity.submitAsync({
        stages: STAGES.map((s) => ({
          stage: s.key,
          answers: answers[s.key] as number[],
        })),
      });
      setAnswers(
        Object.fromEntries(STAGES.map((s) => [s.key, Array(s.questions.length).fill(null)])) as Record<JornadaStage, (number | null)[]>,
      );
      setActiveStage('descoberta');
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  const stageLabel = (k: JornadaStage) => STAGES.find((s) => s.key === k)?.label ?? k;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Route className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Jornada do Cliente
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Avalie as 5 etapas da jornada de 1 (não existe) a 5 (excelente). O Maestro vai gerar um
              diagnóstico com recomendações priorizadas pela etapa mais fraca.
            </p>

            {/* Stage tabs */}
            <div className="flex flex-wrap gap-2">
              {STAGES.map((s) => {
                const status = stageStatus.find((st) => st.key === s.key)!;
                const done = status.answered === status.total;
                const isActive = activeStage === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setActiveStage(s.key)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold transition-all ${
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : done
                          ? 'bg-[#8BBF4A]/15 text-[#8BBF4A] dark:bg-[#8BBF4A]/20'
                          : 'bg-muted/60 text-foreground/70 hover:bg-muted'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${done ? 'bg-[#8BBF4A]' : 'bg-muted-foreground/40'}`} />
                    {s.label}
                    <span className="text-sm opacity-80">{status.answered}/{status.total}</span>
                  </button>
                );
              })}
            </div>

            {/* Active stage questions */}
            {STAGES.filter((s) => s.key === activeStage).map((s) => (
              <div key={s.key} className="space-y-3">
                <p className="text-sm text-foreground/65 italic">{s.hint}</p>
                {s.questions.map((q, i) => {
                  const val = answers[s.key][i];
                  return (
                    <div key={i} className="rounded-lg border border-border bg-card px-4 py-3">
                      <div className="flex items-start gap-3 mb-2">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <p className="text-sm text-foreground leading-snug">{q}</p>
                      </div>
                      <div className="flex gap-1.5 pl-9">
                        {SCORE_VALUES.map((sv) => {
                          const selected = val === sv;
                          return (
                            <button
                              key={sv}
                              type="button"
                              onClick={() => setAnswer(s.key, i, sv)}
                              disabled={activity.isSubmitting}
                              className={`flex-1 h-8 rounded-md border text-sm font-semibold transition-all ${
                                selected
                                  ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                                  : 'bg-background border-border text-foreground/70 hover:border-foreground/30 hover:text-foreground'
                              }`}
                            >
                              {sv}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

            {(() => {
              // Walk-through navigation:
              //  - Button advances stage-by-stage as the user fills each column.
              //  - Only when EVERY stage is done does the button become "Gerar diagnóstico".
              //  - On a partially-filled column the button is disabled with a hint.
              const activeIdx = STAGES.findIndex((s) => s.key === activeStage);
              const activeStatus = stageStatus[activeIdx];
              const activeStageDone = activeStatus.answered === activeStatus.total;
              const nextStage = activeIdx < STAGES.length - 1 ? STAGES[activeIdx + 1] : null;
              return (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted-foreground">
                    {totalAnswered}/{totalQuestions} respondidas
                  </span>
                  {allAnswered ? (
                    <Button
                      onClick={handleSubmit}
                      disabled={activity.isSubmitting}
                      className="gap-2"
                    >
                      {activity.isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Analisando jornada…
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                      )}
                    </Button>
                  ) : nextStage ? (
                    <Button
                      onClick={() => setActiveStage(nextStage.key)}
                      disabled={!activeStageDone}
                      className="gap-2"
                    >
                      Próximo: {nextStage.label}
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  ) : (
                    // On the last stage but earlier stages are still empty.
                    // Bounce the user back to the first incomplete stage.
                    <Button
                      onClick={() => {
                        const firstIncomplete = stageStatus.find((s) => s.answered < s.total);
                        if (firstIncomplete) setActiveStage(firstIncomplete.key);
                      }}
                      variant="outline"
                      className="gap-2"
                    >
                      Voltar às etapas pendentes
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              );
            })()}
            {activity.error && (
              <p className="text-sm text-destructive">
                Não foi possível gerar o diagnóstico. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            {/* Overall */}
            <div className="rounded-lg border border-border/60 bg-muted/30 px-6 py-5 flex items-center gap-5 flex-col sm:flex-row">
              <div className="inline-flex flex-col items-center justify-center w-24 h-24 rounded-full border-4 border-primary text-primary shrink-0">
                <span className="text-3xl font-bold leading-none">{current.output?.overall_average?.toFixed(1)}</span>
                <span className="text-sm font-semibold uppercase tracking-widest mt-1 opacity-70">de 5</span>
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold uppercase tracking-widest text-primary mb-1">
                  Resumo geral da jornada
                </p>
                <p className="text-sm text-foreground/80 leading-relaxed">
                  Etapa mais fraca: <span className="font-semibold">{stageLabel(current.output?.weakest_stage)}</span> —
                  comece por ela.
                </p>
              </div>
            </div>

            {/* Per-stage bars */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Média por etapa
              </p>
              <ul className="space-y-2">
                {current.output?.stage_results?.map((r) => {
                  const style = VERDICT_STYLES[r.verdict];
                  const pct = ((r.average - 1) / 4) * 100;
                  return (
                    <li key={r.stage} className="rounded-lg border border-border bg-card px-4 py-2.5">
                      <div className="flex items-center justify-between gap-3 mb-1.5">
                        <span className="font-semibold text-sm text-foreground">{stageLabel(r.stage)}</span>
                        <div className="flex items-center gap-2">
                          <span className={`inline-block rounded-full border text-sm font-bold uppercase tracking-widest px-2 py-0.5 ${style.badge}`}>
                            {style.label}
                          </span>
                          <span className="font-bold text-sm tabular-nums min-w-[35px] text-right">
                            {r.average.toFixed(1)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div className={`h-full ${style.bar} rounded-full transition-all`} style={{ width: `${Math.max(0, pct)}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Narrative */}
            {current.output?.narrative && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Leitura do Maestro
                </p>
                <div className="rounded-lg border border-border bg-card px-4 py-3">
                  <ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown>
                </div>
              </div>
            )}

            {/* Recommendations */}
            {current.output?.recommendations?.length > 0 && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Recomendações prioritárias
                </p>
                <ol className="space-y-2">
                  {current.output?.recommendations?.map((r, i) => (
                    <li key={i} className="rounded-lg border border-border/60 bg-muted/30 px-4 py-2.5 flex items-start gap-3">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">
                        {i + 1}
                      </span>
                      <p className="text-sm text-foreground/85 leading-relaxed">{r}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
