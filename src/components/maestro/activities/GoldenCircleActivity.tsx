import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Target, Check, ClipboardCopy, CircleDot } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  GoldenCircleInput,
  GoldenCircleOutput,
  MissionInput, MissionOutput,
  VisionInput, VisionOutput,
  ValuesInput, ValuesOutput,
} from '@/integrations/supabase/maestro-types';
import { SkeletonLines } from '@/components/shared/Skeletons';

const ACTIVITY_KEY = 'bloco-3-golden-circle';

type Layer = 'por_que' | 'como' | 'o_que';

interface LayerMeta {
  key: Layer;
  label: string;
  short: string;
  question: string;
  placeholder: string;
  /** Tailwind classes for ring + chip + accent bar. */
  ringClass: string;
  chipClass: string;
  textClass: string;
  accentBarClass: string;
  borderClass: string;
  softBgClass: string;
}

const LAYERS: LayerMeta[] = [
  {
    key: 'por_que',
    label: 'Por quê',
    short: 'POR QUÊ',
    question: 'Qual a crença que move o negócio além de vender?',
    placeholder: 'Ex.: Acreditamos que empresários com método mudam a realidade de suas famílias e comunidades.',
    ringClass: 'ring-rose-500',
    chipClass: 'bg-rose-500 text-white',
    textClass: 'text-rose-400',
    accentBarClass: 'bg-rose-500',
    borderClass: 'border-rose-500/40',
    softBgClass: 'bg-rose-500/[0.04]',
  },
  {
    key: 'como',
    label: 'Como',
    short: 'COMO',
    question: 'Qual o método ou diferencial único de entrega?',
    placeholder: 'Ex.: Através de diagnóstico prático + playbook executável de 90 dias com acompanhamento semanal.',
    ringClass: 'ring-amber-500',
    chipClass: 'bg-amber-500 text-white',
    textClass: 'text-amber-400',
    accentBarClass: 'bg-amber-500',
    borderClass: 'border-amber-500/40',
    softBgClass: 'bg-amber-500/[0.04]',
  },
  {
    key: 'o_que',
    label: 'O quê',
    short: 'O QUÊ',
    question: 'O que a empresa vende/entrega na ponta?',
    placeholder: 'Ex.: Formações em gestão comercial para donos de empresas brasileiras de serviços.',
    ringClass: 'ring-sky-500',
    chipClass: 'bg-sky-500 text-white',
    textClass: 'text-sky-400',
    accentBarClass: 'bg-sky-500',
    borderClass: 'border-sky-500/40',
    softBgClass: 'bg-sky-500/[0.04]',
  },
];

const LAYER_ORDER: Layer[] = ['por_que', 'como', 'o_que'];
function layerNumber(layer: Layer): number {
  return LAYER_ORDER.indexOf(layer) + 1;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* noop */ }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
      {copied ? 'Copiado' : 'Copiar'}
    </button>
  );
}

/**
 * Clean concentric-rings diagram. Each ring shows only its label (POR QUÊ /
 * COMO / O QUÊ) with a small number (1 / 2 / 3) that matches the numbered
 * cards below — no user text inside, so nothing gets cramped or truncated.
 */
function GoldenCircleVisual() {
  return (
    <div
      className="relative w-full max-w-[320px] mx-auto aspect-square"
      aria-hidden="true"
    >
      {/* Outer — O QUÊ (3) */}
      <div className="absolute inset-0 rounded-full border-[3px] border-sky-500/70 flex items-start justify-center pt-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-sky-500 text-[11px] font-black text-white">
            3
          </span>
          <span className="text-sm font-black uppercase tracking-[0.2em] text-sky-400">
            O QUÊ
          </span>
        </div>
      </div>
      {/* Middle — COMO (2) */}
      <div className="absolute inset-[14%] rounded-full border-[3px] border-amber-500/70 flex items-start justify-center pt-5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-[11px] font-black text-white">
            2
          </span>
          <span className="text-sm font-black uppercase tracking-[0.2em] text-amber-400">
            COMO
          </span>
        </div>
      </div>
      {/* Center — POR QUÊ (1) */}
      <div className="absolute inset-[32%] rounded-full border-[3px] border-rose-500 bg-rose-500/10 flex flex-col items-center justify-center gap-1.5">
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-500 text-[13px] font-black text-white shadow-md">
          1
        </span>
        <span className="text-sm font-black uppercase tracking-[0.2em] text-rose-400">
          POR QUÊ
        </span>
      </div>
    </div>
  );
}

/** Summary panel pulling the user's latest Missão / Visão / Valores submissions. */
function IdentidadeSummary() {
  const missao = useActivitySubmission<MissionInput, MissionOutput>(
    'bloco-3-missao', { functionName: 'maestro-activity-mission' },
  );
  const visao = useActivitySubmission<VisionInput, VisionOutput>(
    'bloco-3-visao', { functionName: 'maestro-activity-vision' },
  );
  const valores = useActivitySubmission<ValuesInput, ValuesOutput>(
    'bloco-3-valores', { functionName: 'maestro-activity-valores' },
  );

  const hasAny = missao.latest || visao.latest || valores.latest;
  if (missao.isLoading || visao.isLoading || valores.isLoading) {
    return (
      <div className="mt-2 rounded-2xl border border-border bg-muted/20 px-5 py-4">
        <SkeletonLines lines={3} label="Carregando sua identidade estratégica" />
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-2xl border border-border bg-muted/20 px-5 py-4 space-y-4">
      <div className="flex items-center gap-2">
        <Target className="w-4 h-4 text-muted-foreground" />
        <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
          Sua identidade estratégica
        </p>
      </div>

      {!hasAny && (
        <p className="text-sm text-muted-foreground leading-relaxed">
          Faça as atividades de <span className="font-semibold">Missão</span>,{' '}
          <span className="font-semibold">Visão</span> e{' '}
          <span className="font-semibold">Valores</span> acima para ver sua identidade estratégica consolidada aqui.
        </p>
      )}

      {missao.latest && (
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-primary mb-1">Missão</p>
          <p className="text-sm text-foreground leading-relaxed">{missao.latest.output?.mission_statement}</p>
        </div>
      )}

      {visao.latest && (
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-primary mb-1">Visão</p>
          <p className="text-sm text-foreground leading-relaxed">{visao.latest.output?.vision_statement}</p>
        </div>
      )}

      {valores.latest && valores.latest.output?.refined_valores?.length > 0 && (
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-primary mb-2">Valores</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {valores.latest.output?.refined_valores?.map((v, i) => (
              <div key={i} className="rounded-md border border-border bg-background px-3 py-2">
                <p className="text-sm font-bold text-foreground mb-1">{v.title}</p>
                <p className="text-sm text-foreground/75 leading-snug">{v.comportamento_gerado}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function GoldenCircleActivity() {
  const [values, setValues] = useState<GoldenCircleInput>({
    por_que: '', como: '', o_que: '',
  });
  const [activeLayer, setActiveLayer] = useState<Layer>('por_que');
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<GoldenCircleInput, GoldenCircleOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-golden-circle', target: scoped.target },
  );

  const allFilled = useMemo(
    () => LAYERS.every((l) => values[l.key].trim().length >= 5),
    [values],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync(values);
      setValues({ por_que: '', como: '', o_que: '' });
      setActiveLayer('por_que');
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
    <div className="mb-10 space-y-4">
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
          <CircleDot className="w-4 h-4 text-primary" />
          <p className="text-sm font-bold uppercase tracking-wide text-primary">
            Atividade — Golden Circle
          </p>
        </div>

        <div className="px-6 py-6 space-y-6">
          {!current && (
            <>
              <p className="text-sm text-foreground/80 leading-relaxed">
                Clique em cada camada do Golden Circle (do centro para fora) e preencha. Comece pelo
                <span className="font-semibold"> Por quê</span> — a crença que move tudo. Depois vá para
                Como e O quê. O Maestro vai sintetizar o seu propósito em uma frase única.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,320px)_1fr] gap-6 items-start">
                {/* Interactive concentric rings */}
                <div className="relative w-full max-w-[320px] mx-auto aspect-square select-none">
                  {/* O QUÊ ring */}
                  <button
                    type="button"
                    onClick={() => setActiveLayer('o_que')}
                    disabled={activity.isSubmitting}
                    className={`absolute inset-0 rounded-full border-4 border-sky-400/70 bg-sky-50/40 dark:bg-sky-950/30 flex items-start justify-center pt-5 transition-all ${
                      activeLayer === 'o_que' ? 'ring-4 ring-sky-400/50' : 'hover:border-sky-500'
                    }`}
                    aria-label="Editar O Quê"
                  >
                    <span className="text-sm font-bold uppercase tracking-widest text-sky-600">
                      O QUÊ
                    </span>
                  </button>
                  {/* COMO ring */}
                  <button
                    type="button"
                    onClick={() => setActiveLayer('como')}
                    disabled={activity.isSubmitting}
                    className={`absolute inset-[14%] rounded-full border-4 border-amber-400/70 bg-amber-50/60 dark:bg-amber-950/30 flex items-start justify-center pt-4 transition-all ${
                      activeLayer === 'como' ? 'ring-4 ring-amber-400/50' : 'hover:border-amber-500'
                    }`}
                    aria-label="Editar Como"
                  >
                    <span className="text-sm font-bold uppercase tracking-widest text-amber-600">
                      COMO
                    </span>
                  </button>
                  {/* POR QUÊ center */}
                  <button
                    type="button"
                    onClick={() => setActiveLayer('por_que')}
                    disabled={activity.isSubmitting}
                    className={`absolute inset-[30%] rounded-full border-4 border-rose-500 bg-rose-50 dark:bg-rose-950/50 flex items-center justify-center transition-all ${
                      activeLayer === 'por_que' ? 'ring-4 ring-rose-400/50' : 'hover:border-rose-600'
                    }`}
                    aria-label="Editar Por Quê"
                  >
                    <span className="text-sm font-bold uppercase tracking-widest text-rose-600 text-center px-2">
                      POR QUÊ
                    </span>
                  </button>

                  {/* Small status chips */}
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5 bg-background/80 rounded-full px-2 py-1 border border-border">
                    {LAYERS.map((l) => {
                      const filled = values[l.key].trim().length >= 5;
                      return (
                        <span
                          key={l.key}
                          className={`w-2 h-2 rounded-full ${filled ? l.chipClass.split(' ')[0] : 'bg-muted-foreground/30'}`}
                          title={l.label}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Active layer editor */}
                <div className="space-y-3">
                  {LAYERS.map((l) => {
                    const isActive = activeLayer === l.key;
                    return (
                      <div
                        key={l.key}
                        className={`rounded-lg border transition-all ${
                          isActive ? 'border-foreground/30 bg-muted/40 shadow-sm' : 'border-border bg-card'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveLayer(l.key)}
                          className="w-full flex items-center gap-3 px-4 py-3 text-left"
                        >
                          <span className={`inline-block rounded px-2 py-1 text-sm font-bold uppercase tracking-widest ${l.chipClass}`}>
                            {l.label}
                          </span>
                          <span className="text-sm text-foreground/70 flex-1">{l.question}</span>
                          {values[l.key].trim().length >= 5 && (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          )}
                        </button>
                        {isActive && (
                          <div className="px-4 pb-3">
                            <Textarea
                              autoFocus
                              value={values[l.key]}
                              onChange={(e) => setValues((p) => ({ ...p, [l.key]: e.target.value }))}
                              placeholder={l.placeholder}
                              rows={3}
                              disabled={activity.isSubmitting}
                              className="resize-none bg-background text-sm"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">
                  {LAYERS.filter((l) => values[l.key].trim().length >= 5).length}/3 camadas preenchidas
                </span>
                <Button
                  onClick={handleSubmit}
                  disabled={!allFilled || activity.isSubmitting}
                  className="gap-2"
                >
                  {activity.isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sintetizando…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                  )}
                </Button>
              </div>
              {activity.error && (
                <p className="text-sm text-destructive">
                  Não foi possível gerar o propósito. Tente novamente.
                </p>
              )}
            </>
          )}

          {current && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,320px)_1fr] gap-6 items-start">
                <GoldenCircleVisual />
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                        Seu propósito
                      </p>
                      <CopyButton text={current.output?.proposito_statement} />
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/30 px-5 py-4">
                      <p className="text-base font-semibold text-foreground leading-relaxed">
                        {current.output?.proposito_statement}
                      </p>
                    </div>
                  </div>
                  {current.output?.rationale && (
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                        Como o Maestro chegou nisso
                      </p>
                      <div className="rounded-lg border border-border bg-card px-4 py-3">
                        <ResponseMarkdown>{current.output?.rationale}</ResponseMarkdown>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <p className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  <span className="inline-block h-px w-6 bg-border" />
                  Suas 3 camadas
                </p>
                <ul className="space-y-3">
                  {LAYERS.map((l) => (
                    <li
                      key={l.key}
                      className={`overflow-hidden rounded-xl border ${l.borderClass} ${l.softBgClass}`}
                    >
                      <div className="flex items-stretch">
                        <div className={`w-1.5 shrink-0 ${l.accentBarClass}`} aria-hidden="true" />
                        <div className="flex-1 p-4 space-y-2">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-black shadow-sm ${l.chipClass}`}
                            >
                              {layerNumber(l.key)}
                            </span>
                            <span
                              className={`text-sm font-black uppercase tracking-[0.2em] ${l.textClass}`}
                            >
                              {l.short}
                            </span>
                            <span className="text-sm text-muted-foreground">
                              · {l.question}
                            </span>
                          </div>
                          <p className="text-[15px] text-foreground/90 leading-relaxed whitespace-pre-wrap">
                            {current.input?.[l.key]}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

                                                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
          )}
        </div>
      </div>

      {/* Summary of previous activities in this bloco */}
      <IdentidadeSummary />
    </div>
  );
}
