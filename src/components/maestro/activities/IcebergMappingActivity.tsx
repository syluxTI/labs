import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Target, Anchor } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  IcebergMappingInput,
  IcebergMappingOutput,
  IcebergElementInput,
} from '@/integrations/supabase/maestro-types';
import icebergImage from '@/assets/iceberg.webp';

const ACTIVITY_KEY = 'bloco-2-iceberg-mapping';

interface ElementMeta {
  title: string;
  prompt: string;
  placeholder: string;
}

const ELEMENTS: ElementMeta[] = [
  { title: 'Propósito',           prompt: 'Por que sua empresa existe além do lucro?',
    placeholder: 'Ex.: Existimos para tirar o empresário de empresa do escuro da gestão — dar clareza de decisão.' },
  { title: 'Visão',               prompt: 'Onde você quer chegar em 5–10 anos?',
    placeholder: 'Ex.: Ser a consultoria brasileira referência em transformação digital para empresas de serviços até 2035.' },
  { title: 'Missão',              prompt: 'O que faz, para quem e como?',
    placeholder: 'Ex.: Ajudamos empresas brasileiras a dobrar a taxa de conversão através de diagnóstico + playbook executável.' },
  { title: 'Valores',             prompt: 'Quais 3-5 princípios guiam cada decisão?',
    placeholder: 'Ex.: Transparência radical · resultado sobre entregável · cliente antes do volume.' },
  { title: 'Posicionamento',      prompt: 'Qual espaço único você ocupa na mente do cliente?',
    placeholder: 'Ex.: Para empresários de serviços que querem escalar sem perder qualidade — o atalho prático entre operação e estratégia.' },
  { title: 'Personalidade',       prompt: 'Se a marca fosse uma pessoa, quem seria?',
    placeholder: 'Ex.: Direta, madura, exigente mas empática, orientada a dados, sem jargão corporativo.' },
  { title: 'Tom de voz',          prompt: 'Como a marca fala e escreve?',
    placeholder: 'Ex.: Próximo, em 1ª pessoa do plural, frases curtas, evita anglicismos, exemplos práticos.' },
  { title: 'História da marca',   prompt: 'Qual a narrativa que conecta?',
    placeholder: 'Ex.: Comecei em 2018 após ver 3 empresas boas fecharem por falta de método — provamos em 60 clientes que dava para virar o jogo.' },
  { title: 'Experiência de marca',prompt: 'Como cada ponto de contato reforça a marca?',
    placeholder: 'Ex.: 1º contato por WhatsApp respondido em 15 min · onboarding com vídeo personalizado · NPS mensal.' },
];

// Indices into ELEMENTS (0-based). Top = most outward expression;
// bottom tier = deepest core. Each tier renders as a right-aligned stack
// of cards so the iceberg photograph remains visible on the left.
const TIERS: ReadonlyArray<{
  label: string;
  hint: string;
  indices: number[];
}> = [
  {
    label: 'Superfície',
    hint: 'como a marca se expressa',
    indices: [8, 7, 6, 5], // Experiência, História, Tom de voz, Personalidade
  },
  {
    label: 'Articulação',
    hint: 'o que ela reivindica',
    indices: [4, 3, 2], // Posicionamento, Valores, Missão
  },
  {
    label: 'Núcleo',
    hint: 'por que ela existe',
    indices: [1, 0], // Visão, Propósito
  },
];

type State = IcebergElementInput[];

function emptyState(): State {
  return ELEMENTS.map(() => ({ defined: false, description: '' }));
}

export function IcebergMappingActivity() {
  const [state, setState] = useState<State>(emptyState);
  const [touched, setTouched] = useState<boolean[]>(() => Array(ELEMENTS.length).fill(false));
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<IcebergMappingInput, IcebergMappingOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-iceberg-mapping', target: scoped.target },
  );

  const definedCount = useMemo(
    () => state.filter((e) => e.defined).length,
    [state],
  );

  const allAnswered = useMemo(() => touched.every(Boolean), [touched]);

  const canSubmit = useMemo(() => {
    // Every element must be explicitly answered (Sim/Não clicked) so a pristine
    // form can't be submitted, and every defined entry needs a non-trivial
    // description. A deliberate all-"Não" answer is valid.
    return allAnswered && state.every((e) => !e.defined || e.description.trim().length >= 10);
  }, [allAnswered, state]);

  const current = showNew ? null : activity.latest;

  const handleToggle = (i: number, defined: boolean) => {
    setState((prev) => {
      const next = [...prev];
      next[i] = { ...next[i], defined, description: defined ? next[i].description : '' };
      return next;
    });
    setTouched((prev) => {
      if (prev[i]) return prev;
      const next = [...prev];
      next[i] = true;
      return next;
    });
  };

  const handleDescription = (i: number, description: string) => {
    setState((prev) => {
      const next = [...prev];
      next[i] = { ...next[i], description };
      return next;
    });
  };

  const handleSubmit = async () => {
    try {
      await activity.submitAsync({ elements: state });
      setState(emptyState());
      setTouched(Array(ELEMENTS.length).fill(false));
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
        <Anchor className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Mapeamento do Iceberg — 80% Invisível
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Abaixo estão os 9 fundamentos que ficam <span className="font-semibold">abaixo da superfície</span>.
              Para cada um, responda se já está <span className="font-semibold">definido</span> na sua marca.
              Se sim, descreva em uma frase o estado atual — isso permite ao Maestro avaliar a qualidade, não só a presença.
              O que você deixar em branco é prioridade.
            </p>

            {/* Iceberg scene: the real iceberg photograph sits behind the
                tiers with a gradient overlay so cards stay readable. The
                cards stack on the right at content width — image stays
                visible on the left as the visual anchor. */}
            <div className="relative rounded-xl overflow-hidden isolate">
              <img
                src={icebergImage}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none -z-10"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-gradient-to-r from-sky-950/10 via-sky-950/35 to-sky-950/70 dark:from-sky-950/20 dark:via-sky-950/50 dark:to-sky-950/80"
              />

              {/* Tiers — right-aligned column, content-sized */}
              <div className="relative ml-auto w-full sm:max-w-md lg:max-w-lg space-y-5 py-4 px-3 sm:px-4">
                {TIERS.map((tier, tierIdx) => (
                <div key={tierIdx}>
                  <div className="flex items-baseline justify-between mb-2 px-1">
                    <span className="text-sm font-bold uppercase tracking-widest text-foreground/70">
                      {tier.label}
                    </span>
                    <span className="text-sm italic text-muted-foreground">
                      {tier.hint}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {tier.indices.map((i) => {
                      const el = ELEMENTS[i];
                      const entry = state[i];
                      return (
                        <div
                          key={i}
                          className={`rounded-lg border transition-colors ${
                            entry.defined
                              ? 'border-foreground/30 bg-muted/40'
                              : 'border-border bg-card'
                          }`}
                        >
                          <div className="flex items-start gap-3 px-4 py-3">
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0 mt-0.5">
                              {i + 1}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-sm text-foreground">{el.title}</p>
                              <p className="text-sm text-foreground/65 mt-0.5 leading-relaxed">{el.prompt}</p>
                            </div>
                            <div className="flex gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggle(i, true)}
                                disabled={activity.isSubmitting}
                                className={`px-3 h-8 rounded-md border text-sm font-semibold transition-colors ${
                                  entry.defined
                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                    : 'bg-background border-border text-foreground/70 hover:border-emerald-400'
                                }`}
                              >
                                Sim
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggle(i, false)}
                                disabled={activity.isSubmitting}
                                className={`px-3 h-8 rounded-md border text-sm font-semibold transition-colors ${
                                  !entry.defined
                                    ? 'bg-muted-foreground/80 border-muted-foreground/80 text-white'
                                    : 'bg-background border-border text-foreground/70 hover:border-muted-foreground/60'
                                }`}
                              >
                                Não
                              </button>
                            </div>
                          </div>
                          {entry.defined && (
                            <div className="px-4 pb-3 pl-14">
                              <Textarea
                                value={entry.description}
                                onChange={(e) => handleDescription(i, e.target.value)}
                                placeholder={el.placeholder}
                                rows={2}
                                disabled={activity.isSubmitting}
                                className="resize-none bg-background text-sm"
                              />
                              {entry.description.trim().length > 0 && entry.description.trim().length < 10 && (
                                <p className="text-sm text-amber-600 mt-1">
                                  Descreva em pelo menos uma frase completa.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {definedCount}/9 elementos marcados como definidos
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!canSubmit || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analisando com Maestro…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                )}
              </Button>
            </div>
            {!canSubmit && (
              <p className="text-sm text-amber-600">
                {!allAnswered
                  ? `Responda Sim ou Não para todos os 9 elementos (${touched.filter(Boolean).length}/9 respondidos).`
                  : 'Descreva com pelo menos uma frase cada elemento marcado como definido.'}
              </p>
            )}
            {activity.error && (
              <p className="text-sm text-destructive">
                Não foi possível processar o mapeamento. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-6">
            {current.output && (
            <div className="rounded-lg border border-border/60 bg-muted/30 px-6 py-5">
              <div className="flex items-center gap-5 flex-col sm:flex-row">
                <div className="inline-flex flex-col items-center justify-center w-24 h-24 rounded-full border-4 border-primary text-primary shrink-0">
                  <span className="text-3xl font-bold leading-none">
                    {current.output.defined_count}
                  </span>
                  <span className="text-sm font-semibold uppercase tracking-widest mt-1 opacity-70">
                    de {current.output.total}
                  </span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold uppercase tracking-widest text-primary mb-1">
                    Ponto de partida
                  </p>
                  <p className="text-base font-semibold text-foreground leading-snug">
                    {current.output.starting_point}
                  </p>
                </div>
              </div>
            </div>
            )}

            {current.output?.narrative && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Leitura do Maestro
                </p>
                <div className="rounded-lg border border-border bg-card px-4 py-3">
                  <ResponseMarkdown>{current.output.narrative}</ResponseMarkdown>
                </div>
              </div>
            )}

            {current.output?.priority_actions && current.output.priority_actions.length > 0 && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Próximos passos prioritários
                </p>
                <ol className="space-y-3">
                  {current.output.priority_actions.map((action, i) => (
                    <li key={i} className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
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
                          <p className="text-sm text-foreground/80 leading-relaxed">{action.description}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Seu inventário
              </p>

              <div className="relative rounded-xl overflow-hidden isolate">
                <img
                  src={icebergImage}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none -z-10"
                />
                {/* Stronger right-side darkening so the card column reads
                    cleanly against the iceberg in the results view. */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 bg-gradient-to-r from-sky-950/20 via-sky-950/60 to-sky-950/90 dark:from-sky-950/30 dark:via-sky-950/75 dark:to-sky-950/95"
                />

                <div className="relative ml-auto w-full sm:max-w-md lg:max-w-lg space-y-4 py-4 px-3 sm:px-4">
                  {TIERS.map((tier, tierIdx) => (
                  <div key={tierIdx}>
                    <div className="flex items-baseline justify-between mb-1.5 px-1">
                      <span className="text-sm font-bold uppercase tracking-widest text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                        {tier.label}
                      </span>
                      <span className="text-sm italic text-sky-100/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                        {tier.hint}
                      </span>
                    </div>
                    <ul className="space-y-1.5">
                      {tier.indices.map((i) => {
                        const el = ELEMENTS[i];
                        const entry = current.input?.elements?.[i];
                        const feedback = current.output?.element_feedback?.[i]?.note;
                        const defined = !!entry?.defined;
                        return (
                          <li
                            key={i}
                            className={`rounded-md px-3 py-2.5 text-sm border shadow-sm ${
                              defined
                                ? 'bg-card border-[#8BBF4A]/40'
                                : 'bg-card border-border'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="flex-1 min-w-0 truncate">
                                <span className="text-foreground/60 mr-2">{i + 1}.</span>
                                <span className="font-semibold text-foreground">{el.title}</span>
                              </span>
                              <span
                                className={`text-[11px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded-full shrink-0 border ${
                                  defined
                                    ? 'bg-[#8BBF4A]/60 text-[#8BBF4A] border-[#8BBF4A]'
                                    : 'bg-muted/60 text-muted-foreground border-border'
                                }`}
                              >
                                {defined ? 'Definido' : 'Em branco'}
                              </span>
                            </div>
                            {defined && entry.description && (
                              <p className="text-sm text-white mt-1.5 pl-5 leading-relaxed italic">
                                “{entry.description}”
                              </p>
                            )}
                            {feedback && (
                              <p className="text-sm text-white mt-1.5 pl-5 leading-relaxed font-bold">
                                {feedback}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
                </div>
              </div>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
