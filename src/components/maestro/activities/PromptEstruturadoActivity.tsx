import { useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  PromptInicialInput,
  PromptInicialOutput,
  PromptEstruturadoInput,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-1-prompt-estruturado';
const BASELINE_KEY = 'bloco-1-prompt-inicial';

type FieldKey = 'papel' | 'contexto' | 'tarefa' | 'formato' | 'restricao';

interface ElementoConfig {
  key: FieldKey;
  label: string;
  placeholder: string;
  /** Tailwind classes for inline chip background + label pill tint. */
  chipBg: string;
  chipText: string;
  labelBg: string;
  /** `r g b` triple fed into `--glow-rgb` to tint the "fill me" pulse in
   *  the chip's own color. */
  glowRgb: string;
}

const ELEMENTOS: ElementoConfig[] = [
  {
    key: 'papel',
    label: 'Papel',
    placeholder: 'quem a IA deve ser…',
    chipBg: 'bg-rose-100 dark:bg-rose-950/40',
    chipText: 'text-rose-900 dark:text-rose-100',
    labelBg: 'bg-rose-500 text-white',
    glowRgb: '244 63 94',
  },
  {
    key: 'contexto',
    label: 'Contexto',
    placeholder: 'seu negócio, cliente, situação…',
    chipBg: 'bg-amber-100 dark:bg-amber-950/40',
    chipText: 'text-amber-900 dark:text-amber-100',
    labelBg: 'bg-amber-500 text-white',
    glowRgb: '245 158 11',
  },
  {
    key: 'tarefa',
    label: 'Tarefa',
    placeholder: 'o que exatamente fazer…',
    chipBg: 'bg-emerald-100 dark:bg-emerald-950/40',
    chipText: 'text-emerald-900 dark:text-emerald-100',
    labelBg: 'bg-emerald-500 text-white',
    glowRgb: '16 185 129',
  },
  {
    key: 'formato',
    label: 'Formato',
    placeholder: 'como você quer receber…',
    chipBg: 'bg-sky-100 dark:bg-sky-950/40',
    chipText: 'text-sky-900 dark:text-sky-100',
    labelBg: 'bg-sky-500 text-white',
    glowRgb: '14 165 233',
  },
  {
    key: 'restricao',
    label: 'Restrição',
    placeholder: 'limites, tom, proibições…',
    chipBg: 'bg-violet-100 dark:bg-violet-950/40',
    chipText: 'text-violet-900 dark:text-violet-100',
    labelBg: 'bg-violet-500 text-white',
    glowRgb: '139 92 246',
  },
];

function ScoreBadge({ score, size = 'lg' }: { score: number; size?: 'lg' | 'md' }) {
  const tone =
    score >= 8
      ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60 shadow-emerald-500/30'
      : score >= 5
        ? 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/60 shadow-amber-500/30'
        : 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/50 shadow-rose-500/30';
  const pad = size === 'lg' ? 'px-4 py-2.5' : 'px-3 py-2';
  const numSize = size === 'lg' ? 'text-4xl' : 'text-2xl';
  const labelSize = size === 'lg' ? 'text-sm' : 'text-sm';
  return (
    <div
      className={`inline-flex items-baseline gap-1.5 rounded-xl border-2 text-white shadow-lg shrink-0 ${pad} ${tone}`}
    >
      <span className={`${numSize} font-black tabular-nums leading-none drop-shadow-sm`}>{score}</span>
      <span className={`${labelSize} font-bold uppercase tracking-[0.2em] opacity-90`}>/ 10</span>
    </div>
  );
}

/**
 * Small uppercase label used inside each Antes/Depois card to mark sections
 * ("O prompt enviado", "Resposta da IA"). Kept identical on both sides so
 * the student can scan horizontally even though heights don't match.
 */
function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-muted-foreground">
      <span className="inline-block h-px w-6 bg-border" />
      {children}
    </p>
  );
}

/**
 * Legacy submissions (made before the edge function started returning a
 * single `improvement` string) still have the per-element `feedback` object.
 * Concatenate the non-empty items into a paragraph so those old rows still
 * render useful copy.
 */
function legacyFeedbackToImprovement(
  feedback: PromptInicialOutput['feedback'],
): string {
  if (!feedback) return '';
  const parts = [
    feedback.papel,
    feedback.contexto,
    feedback.tarefa,
    feedback.formato,
    feedback.restricao,
  ]
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean);
  return parts.join(' ');
}

function BaselineMissing() {
  return (
    <div className="rounded-md border border-dashed border-border/70 px-3 py-4">
      <p className="text-sm text-muted-foreground leading-relaxed">
        Você ainda não fez <strong>Prompt inicial</strong> no Bloco 1.1. Faça-o
        para comparar com o seu novo prompt estruturado.
      </p>
    </div>
  );
}

/**
 * Joins the 5 user-typed fields into a single flowing sentence. The
 * PAPEL/CONTEXTO/TAREFA/FORMATO/RESTRIÇÃO labels are input scaffolding only
 * — the prompt the student actually "sent" is just what they typed, in order.
 */
function buildNaturalPrompt(input: PromptEstruturadoInput): string {
  return [input?.papel, input?.contexto, input?.tarefa, input?.formato, input?.restricao]
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean)
    .map((p) => (/[.!?]$/.test(p) ? p : `${p}.`))
    .join(' ');
}

export function PromptEstruturadoActivity() {
  const [values, setValues] = useState<Record<FieldKey, string>>({
    papel: '',
    contexto: '',
    tarefa: '',
    formato: '',
    restricao: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<PromptEstruturadoInput, PromptInicialOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-prompt-estruturado', target: scoped.target },
  );
  const baseline = useActivitySubmission<PromptInicialInput, PromptInicialOutput>(
    BASELINE_KEY,
    { functionName: 'maestro-activity-prompt-initial' },
  );

  const allFilled = useMemo(
    () => ELEMENTOS.every((el) => values[el.key].trim().length > 0),
    [values],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync(values);
      setValues({ papel: '', contexto: '', tarefa: '', formato: '', restricao: '' });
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
          Atividade — Anatomia do Prompt Perfeito
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">Agora sim: reescreva usando os 5 elementos</h4>
              <p className="text-sm text-foreground/80 leading-relaxed">
                Refaça a mesma solicitação do exercício anterior, agora aplicando o framework do
                prompt perfeito. Clique em cada destaque colorido da frase abaixo e escreva a sua
                parte. O botão "Enviar" só libera quando os 5 elementos estiverem preenchidos.
              </p>
            </div>

            {/* Shared CSS: placeholder styling for the contentEditable chips
                + the "fill me" glow pulse applied to any empty field. The
                pulse tint is fed per-chip via the `--glow-rgb` CSS variable,
                so each colored element glows in its own hue. */}
            <style>{`
              .prompt-chip-editable:empty::before {
                content: attr(data-placeholder);
                color: currentColor;
                opacity: 0.5;
                font-style: italic;
              }
              .prompt-chip-editable:focus { outline: none; }

              @keyframes promptFieldGlow {
                0%, 100% { box-shadow: 0 0 0 0 rgba(var(--glow-rgb), 0); }
                50%      { box-shadow: 0 0 0 4px rgba(var(--glow-rgb), 0.45); }
              }
              .prompt-field-glow {
                animation: promptFieldGlow 2.2s ease-in-out infinite;
              }
              @media (prefers-reduced-motion: reduce) {
                .prompt-field-glow { animation: none; }
              }
            `}</style>

            {/* Desktop / tablet: chat-style composer with inline flowing chips
                that grow as the user types. The inline-flex chip container
                can't wrap its own label+input pair, so on phones we fall
                back to the stacked card layout below. */}
            <div className="hidden md:block rounded-2xl border border-border bg-card/60 px-5 py-4 leading-9 text-sm">
              {ELEMENTOS.map((el, i) => {
                const isEmpty = !values[el.key].trim();
                return (
                  <span key={el.key} className="mr-1.5">
                    <span
                      style={{ '--glow-rgb': el.glowRgb } as CSSProperties}
                      className={`inline-flex items-baseline gap-1.5 align-baseline rounded-md px-2 py-1 ${el.chipBg} ${el.chipText} ${
                        isEmpty ? 'prompt-field-glow' : ''
                      }`}
                    >
                      <span className={`inline-block rounded px-1.5 py-0.5 text-sm font-bold uppercase tracking-widest ${el.labelBg}`}>
                        {el.label}
                      </span>
                      <span
                        role="textbox"
                        aria-label={el.label}
                        contentEditable={!activity.isSubmitting}
                        suppressContentEditableWarning
                        data-placeholder={el.placeholder}
                        onInput={(e: FormEvent<HTMLSpanElement>) => {
                          const text = (e.currentTarget.textContent ?? '');
                          setValues((p) => ({ ...p, [el.key]: text }));
                        }}
                        onPaste={(e) => {
                          // Strip formatting on paste.
                          e.preventDefault();
                          const text = e.clipboardData.getData('text/plain');
                          document.execCommand('insertText', false, text);
                        }}
                        className="prompt-chip-editable min-w-[3ch] inline-block align-baseline whitespace-pre-wrap break-words"
                      />
                    </span>
                    {i < ELEMENTOS.length - 1 && <span className="text-foreground/30"> </span>}
                  </span>
                );
              })}
            </div>

            {/* Mobile: stacked cards, one per element. Same state, plain
                textareas — wraps cleanly on narrow viewports. */}
            <div className="md:hidden space-y-3">
              {ELEMENTOS.map((el) => {
                const isEmpty = !values[el.key].trim();
                return (
                  <div
                    key={el.key}
                    className={`rounded-xl border border-border ${el.chipBg} px-3 py-3`}
                  >
                    <label className="flex items-center gap-2 mb-2">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-sm font-bold uppercase tracking-widest ${el.labelBg}`}
                      >
                        {el.label}
                      </span>
                      <span className={`text-sm italic ${el.chipText} opacity-70`}>
                        {el.placeholder}
                      </span>
                    </label>
                    <Textarea
                      value={values[el.key]}
                      onChange={(e) =>
                        setValues((p) => ({ ...p, [el.key]: e.target.value }))
                      }
                      rows={2}
                      disabled={activity.isSubmitting}
                      style={{ '--glow-rgb': el.glowRgb } as CSSProperties}
                      className={`resize-none text-sm bg-background ${
                        isEmpty ? 'prompt-field-glow' : ''
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {ELEMENTOS.filter((el) => values[el.key].trim()).length}/5 elementos preenchidos
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!allFilled || activity.isSubmitting}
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
            {activity.error && (
              <p className="text-sm text-destructive">
                Não foi possível processar seu prompt. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-6">
            {/* Two parallel cards — Antes on the left, Depois on the right.
                `items-stretch` on the grid + `h-full` on each article force
                both cards to share the row height so the comparison feels
                balanced even when one side has more content. */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-5 items-stretch">
              {/* ANTES */}
              <article className="flex flex-col h-full rounded-xl border border-border bg-background/40">
                <header className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border/60">
                  <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
                    Antes — prompt livre
                  </p>
                  {baseline.latest ? (
                    <ScoreBadge score={baseline.latest.output?.score} size="md" />
                  ) : (
                    <span className="text-sm text-muted-foreground">sem baseline</span>
                  )}
                </header>
                <div className="flex-1 p-5 space-y-5">
                  <section>
                    <SectionLabel>O prompt enviado</SectionLabel>
                    {baseline.latest ? (
                      <div className="rounded-md bg-muted/60 px-4 py-3 text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
                        {baseline.latest.input?.prompt}
                      </div>
                    ) : (
                      <BaselineMissing />
                    )}
                  </section>

                  <section>
                    <SectionLabel>Resposta da IA</SectionLabel>
                    {baseline.latest ? (
                      <div className="rounded-md border border-border bg-card px-4 py-3">
                        <ResponseMarkdown className="text-sm">
                          {baseline.latest.output?.ai_response}
                        </ResponseMarkdown>
                      </div>
                    ) : (
                      <BaselineMissing />
                    )}
                  </section>
                </div>
              </article>

              {/* DEPOIS */}
              <article className="flex flex-col h-full rounded-xl border border-primary/30 bg-background">
                <header className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-primary/20">
                  <p className="text-sm font-bold uppercase tracking-widest text-primary">
                    Depois — prompt estruturado
                  </p>
                  <ScoreBadge score={current.output?.score} size="md" />
                </header>
                <div className="flex-1 p-5 space-y-5">
                  <section>
                    <SectionLabel>O prompt enviado</SectionLabel>
                    <div className="rounded-md bg-muted/60 px-4 py-3 text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
                      {buildNaturalPrompt(current.input)}
                    </div>
                  </section>

                  <section>
                    <SectionLabel>Resposta da IA</SectionLabel>
                    <div className="rounded-md border border-border bg-card px-4 py-3">
                      <ResponseMarkdown className="text-sm">
                        {current.output?.ai_response}
                      </ResponseMarkdown>
                    </div>
                  </section>
                </div>
              </article>
            </div>

            {/* Improvement feedback — single full-width block for the final prompt.
                Falls back to concatenated legacy `feedback` if the submission
                was made before the edge function started returning `improvement`. */}
            {(() => {
              const improvementText =
                current.output?.improvement?.trim() ||
                legacyFeedbackToImprovement(current.output?.feedback);
              if (!improvementText) return null;
              return (
                <section className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card px-6 py-5">
                  <p className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-primary">
                    <Sparkles className="w-4 h-4" />
                    Como deixar seu prompt ainda melhor
                  </p>
                  <ResponseMarkdown className="text-base leading-relaxed">
                    {improvementText}
                  </ResponseMarkdown>
                </section>
              );
            })()}

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
