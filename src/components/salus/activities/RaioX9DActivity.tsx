import { useMemo, useState } from 'react';
import { Sparkles, Loader2, CheckCircle2, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSalusActivitySubmission } from '@/hooks/salus/useSalusActivitySubmission';
import { ResponseMarkdown } from '@/components/maestro/activities/shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  RaioX9DInput,
  RaioX9DOutput,
  RaioX9DTier,
} from '@/integrations/supabase/salus-types';

const ACTIVITY_KEY = 'd1-b2-raio-x-360';

type Pillar = 'empresa' | 'empresario';

interface Dimension {
  title: string;
  question: string;
  pillar: Pillar;
}

// Order is contract: scores[] sent to the edge function follows this order
// (mirrored in supabase/functions/salus-activity-raio-x-9d/index.ts).
const RAIOX_9D_DIMENSIONS: Dimension[] = [
  { pillar: 'empresa',    title: 'Marketing',       question: 'Visibilidade, marca e atração de leads.' },
  { pillar: 'empresa',    title: 'Vendas',          question: 'Conversão, ticket médio e ciclo de venda.' },
  { pillar: 'empresa',    title: 'Pessoas',         question: 'Cultura, retenção e qualidade de contratação.' },
  { pillar: 'empresa',    title: 'Finanças',        question: 'Margem, fluxo, previsibilidade e lucro.' },
  { pillar: 'empresa',    title: 'Processos',       question: 'Padronização, automação e qualidade de entrega.' },
  { pillar: 'empresario', title: 'Negócio (dono)',  question: 'Clareza estratégica, capacidade de decidir, energia para liderar.' },
  { pillar: 'empresario', title: 'Saúde',           question: 'Energia física, marcadores clínicos, qualidade do sono.' },
  { pillar: 'empresario', title: 'Família',         question: 'Presença real, qualidade de relação, alinhamento sobre o futuro.' },
  { pillar: 'empresario', title: 'Propósito',       question: 'Porquê o que você faz importa para você (não para os outros).' },
];

interface TierInfo {
  tier: RaioX9DTier;
  label: string;
  circleBg: string;
  barBg: string;
  accentText: string;
}

const TIERS: TierInfo[] = [
  {
    tier: 'fundacao',
    label: 'Fundação a construir',
    circleBg: 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/50 shadow-rose-500/30',
    barBg: 'bg-rose-500',
    accentText: 'text-rose-400',
  },
  {
    tier: 'base_gaps',
    label: 'Base presente, gaps críticos',
    circleBg: 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/60 shadow-amber-500/30',
    barBg: 'bg-amber-500',
    accentText: 'text-amber-400',
  },
  {
    tier: 'em_desenvolvimento',
    label: 'Em desenvolvimento',
    circleBg: 'bg-gradient-to-br from-sky-400 to-blue-600 border-sky-300/60 shadow-sky-500/30',
    barBg: 'bg-sky-500',
    accentText: 'text-sky-400',
  },
  {
    tier: 'consolidado',
    label: 'Consolidado',
    circleBg: 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60 shadow-emerald-500/30',
    barBg: 'bg-emerald-500',
    accentText: 'text-emerald-400',
  },
];

const SCORE_VALUES: number[] = [1, 2, 3, 4, 5];
const SCORE_HINTS: Record<number, string> = {
  1: 'Muito ruim',
  2: 'Frágil',
  3: 'Em construção',
  4: 'Consistente',
  5: 'Excelente',
};

const PILLAR_LABELS: Record<Pillar, { title: string; subtitle: string }> = {
  empresa:    { title: 'Pilar Empresa',    subtitle: '5 dimensões — onde mora a operação' },
  empresario: { title: 'Pilar Empresário', subtitle: '4 dimensões — onde mora o dono' },
};

export function RaioX9DActivity() {
  const [scores, setScores] = useState<Record<number, number | null>>(
    Object.fromEntries(RAIOX_9D_DIMENSIONS.map((_, i) => [i, null])),
  );
  const [showNew, setShowNew] = useState(false);

  const activity = useSalusActivitySubmission<RaioX9DInput, RaioX9DOutput>(
    ACTIVITY_KEY,
    { functionName: 'salus-activity-raio-x-9d' },
  );

  const answeredCount = useMemo(
    () => Object.values(scores).filter((v): v is number => v !== null).length,
    [scores],
  );
  const allAnswered = answeredCount === RAIOX_9D_DIMENSIONS.length;

  const runningTotal = useMemo(
    () => Object.values(scores).reduce<number>((sum, v) => sum + (v ?? 0), 0),
    [scores],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allAnswered) return;
    try {
      const ordered = RAIOX_9D_DIMENSIONS.map((_, i) => scores[i] as number);
      await activity.submitAsync({ scores: ordered });
      setScores(Object.fromEntries(RAIOX_9D_DIMENSIONS.map((_, i) => [i, null])));
      setShowNew(false);
    } catch {
      // surfaced via activity.error
    }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Sparkles className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Raio-X 360° — diagnóstico em 9 dimensões
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Atribua nota de <span className="font-semibold">1 (muito ruim)</span> a{' '}
              <span className="font-semibold">5 (excelente)</span> em cada dimensão. Seja honesto —
              a área crítica do trimestre sai daqui.
            </p>

            {(['empresa', 'empresario'] as Pillar[]).map((pillar) => {
              const indices = RAIOX_9D_DIMENSIONS
                .map((d, i) => ({ d, i }))
                .filter(({ d }) => d.pillar === pillar);
              const meta = PILLAR_LABELS[pillar];
              return (
                <div key={pillar} className="space-y-3">
                  <div className="flex items-baseline justify-between gap-3 px-1">
                    <div>
                      <p className="text-sm font-bold uppercase tracking-wider text-foreground">
                        {meta.title}
                      </p>
                      <p className="text-sm text-muted-foreground">{meta.subtitle}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {indices.map(({ d, i }) => (
                      <div
                        key={i}
                        className="rounded-lg border border-border bg-card px-4 py-3 sm:flex sm:items-center sm:gap-4"
                      >
                        <div className="flex items-start gap-3 sm:flex-1 sm:min-w-0">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0">
                            {i + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground leading-tight">
                              {d.title}
                            </p>
                            <p className="text-sm text-foreground/65 mt-0.5 leading-relaxed">
                              {d.question}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-1.5 mt-3 sm:mt-0 shrink-0">
                          {SCORE_VALUES.map((v) => {
                            const selected = scores[i] === v;
                            return (
                              <button
                                key={v}
                                type="button"
                                onClick={() => setScores((p) => ({ ...p, [i]: v }))}
                                disabled={activity.isSubmitting}
                                title={SCORE_HINTS[v]}
                                className={`w-9 h-9 rounded-md border text-sm font-semibold transition-all ${
                                  selected
                                    ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                                    : 'bg-background border-border text-foreground/70 hover:border-foreground/30 hover:text-foreground'
                                }`}
                              >
                                {v}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {answeredCount}/{RAIOX_9D_DIMENSIONS.length} dimensões respondidas
                {answeredCount > 0 && ` · soma parcial ${runningTotal}`}
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!allAnswered || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analisando com Pulso…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Ver meu diagnóstico
                  </>
                )}
              </Button>
            </div>
            {activity.error && (
              <p className="text-sm text-destructive">
                Não foi possível salvar seu diagnóstico. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (() => {
          const tier = TIERS.find((t) => t.tier === current.output?.tier);
          return (
            <div className="space-y-5">
              <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
                <div className="flex items-stretch">
                  <div className={`w-1.5 shrink-0 ${tier?.barBg ?? 'bg-primary'}`} aria-hidden="true" />
                  <div className="flex-1 p-6">
                    <div className="flex items-center gap-5 flex-col sm:flex-row">
                      <div
                        className={`inline-flex flex-col items-center justify-center w-28 h-28 rounded-full border-2 text-white shadow-lg shrink-0 ${tier?.circleBg ?? ''}`}
                      >
                        <span className="text-4xl font-black tabular-nums leading-none drop-shadow-sm">
                          {current.output?.total}
                        </span>
                        <span className="text-xs font-bold uppercase tracking-[0.2em] mt-1 opacity-90">
                          de 45
                        </span>
                      </div>
                      <div className="flex-1">
                        <p className={`text-sm font-bold uppercase tracking-widest mb-1 ${tier?.accentText ?? 'text-primary'}`}>
                          Resultado
                        </p>
                        <h4 className="text-xl font-bold text-foreground mb-2">
                          {current.output?.tier_label}
                        </h4>
                        <p className="text-sm text-foreground/80 leading-relaxed">
                          {current.output?.tier_description}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {current.output?.narrative && (
                <div>
                  <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                    Leitura do Pulso
                  </p>
                  <div className="rounded-lg border border-border bg-card px-4 py-3">
                    <ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown>
                  </div>
                </div>
              )}

              {current.output?.priority_actions && current.output?.priority_actions.length > 0 && (
                <div>
                  <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                    Próximos passos prioritários
                  </p>
                  <ol className="space-y-3">
                    {current.output?.priority_actions?.map((action, i) => (
                      <li
                        key={i}
                        className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3"
                      >
                        <div className="flex items-start gap-3">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">
                            {i + 1}
                          </span>
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h5 className="font-semibold text-sm text-foreground">{action.title}</h5>
                              {action.addresses && action.addresses.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-sm font-semibold uppercase tracking-wider text-primary">
                                  <Target className="w-3 h-3" />
                                  {action.addresses.map((n) => `#${n}`).join(' · ')}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-foreground/80 leading-relaxed">
                              {action.description}
                            </p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Suas notas por dimensão
                </p>
                <ul className="space-y-1.5">
                  {RAIOX_9D_DIMENSIONS.map((dim, i) => {
                    const v = current.input?.scores?.[i] ?? 0;
                    const weak = v <= 2;
                    return (
                      <li
                        key={i}
                        className={`flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${
                          weak ? 'bg-destructive/5 border border-destructive/20' : 'bg-muted/40'
                        }`}
                      >
                        <span className="flex-1 min-w-0 truncate">
                          <span className="text-foreground/60 mr-2">{i + 1}.</span>
                          <span className="font-medium">{dim.title}</span>
                          <span className="text-muted-foreground ml-2 text-xs uppercase tracking-wider">
                            {dim.pillar === 'empresa' ? 'empresa' : 'empresário'}
                          </span>
                        </span>
                        <span className={`font-bold text-sm tabular-nums ${weak ? 'text-destructive' : 'text-foreground'}`}>
                          {v}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
                  Dimensões com nota <span className="font-semibold">1 ou 2</span> estão
                  destacadas — são a área crítica do trimestre.
                </p>
              </div>

              <AdminRedoButton
                onRedo={() => setShowNew(true)}
                disabled={activity.isSubmitting}
                retriesLeft={activity.retriesLeft}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
}
