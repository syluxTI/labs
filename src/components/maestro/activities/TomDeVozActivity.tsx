import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Check, ClipboardCopy, Mic, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { TomVozInput, TomVozOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-5-tom-de-voz';

interface DimensionMeta {
  key: keyof TomVozInput;
  left: string;
  right: string;
  hint: string;
}

const DIMENSIONS: DimensionMeta[] = [
  { key: 'formal_informal',   left: 'Formal',   right: 'Informal',     hint: 'Onde sua marca se posiciona em formalidade?' },
  { key: 'tecnico_acessivel', left: 'Técnico',  right: 'Acessível',    hint: 'Jargão especializado ou linguagem do cliente?' },
  { key: 'serio_humorado',    left: 'Sério',    right: 'Bem-humorado', hint: 'Postura profissional ou leveza?' },
  { key: 'direto_narrativo',  left: 'Direto',   right: 'Narrativo',    hint: 'Vai ao ponto ou constrói contexto?' },
  { key: 'distante_proximo',  left: 'Distante', right: 'Próximo',      hint: 'Institucional ou como amigo especialista?' },
];

const SCORE_VALUES = [1, 2, 3, 4, 5];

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
      {copied ? 'Copiado' : 'Copiar guia'}
    </button>
  );
}

export function TomDeVozActivity() {
  const [values, setValues] = useState<Record<string, number | null>>(
    Object.fromEntries(DIMENSIONS.map((d) => [d.key, null])),
  );
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<TomVozInput, TomVozOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-tom-de-voz', target: scoped.target },
  );

  const allAnswered = useMemo(
    () => DIMENSIONS.every((d) => values[d.key] != null),
    [values],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allAnswered) return;
    try {
      await activity.submitAsync(values as unknown as TomVozInput);
      setValues(Object.fromEntries(DIMENSIONS.map((d) => [d.key, null])));
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  const handlePrint = () => window.print();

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
        <Mic className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Tom de Voz da Marca
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Para cada dimensão, escolha onde a marca se posiciona (1 a 5). Não existe resposta certa —
              existe consistência. O Maestro vai gerar um guia pronto de como a marca fala, como
              <span className="font-semibold"> não</span> fala e 3 exemplos prontos.
            </p>

            <div className="space-y-3">
              {DIMENSIONS.map((d, i) => (
                <div key={d.key} className="rounded-lg border border-border bg-card px-4 py-3">
                  <div className="flex items-start gap-3 mb-2.5">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground/60 leading-snug">{d.hint}</p>
                    </div>
                  </div>
                  <div className="pl-10">
                    <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-foreground/70 mb-1.5">
                      <span className="flex-1 text-left">{d.left}</span>
                      <span className="flex-1 text-right">{d.right}</span>
                    </div>
                    <div className="flex gap-1.5">
                      {SCORE_VALUES.map((v) => {
                        const selected = values[d.key] === v;
                        return (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setValues((p) => ({ ...p, [d.key]: v }))}
                            disabled={activity.isSubmitting}
                            className={`flex-1 h-9 rounded-md border text-sm font-semibold transition-all ${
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
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {Object.values(values).filter((v) => v != null).length}/5 dimensões calibradas
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!allAnswered || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Gerando guia…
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
                Não foi possível gerar o guia. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            <div className="rounded-lg border border-border/60 bg-muted/30 px-6 py-5">
              <p className="text-sm font-bold uppercase tracking-widest text-primary mb-1">
                Tom de voz em uma frase
              </p>
              <p className="text-lg font-semibold text-foreground leading-snug">
                {current.output?.one_liner}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Guia de Tom de Voz
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir
                  </button>
                  <CopyButton text={current.output?.tom_de_voz_guide} />
                </div>
              </div>
              <div className="rounded-lg border border-border bg-card px-5 py-4">
                <ResponseMarkdown>{current.output?.tom_de_voz_guide}</ResponseMarkdown>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Suas escolhas
              </p>
              <ul className="space-y-1.5">
                {DIMENSIONS.map((d) => {
                  const v = (current.input as unknown as Record<string, number>)?.[d.key] ?? 0;
                  const leftIntensity = Math.max(0, 5 - v);
                  const rightIntensity = Math.max(0, v - 1);
                  return (
                    <li key={d.key} className="rounded-md bg-muted/40 px-3 py-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className={`font-medium ${leftIntensity > rightIntensity ? 'text-primary' : 'text-foreground/60'}`}>
                          {d.left}
                        </span>
                        <div className="flex-1 mx-3 flex items-center">
                          <div className="h-1 flex-1 rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${((v - 1) / 4) * 100}%` }}
                            />
                          </div>
                        </div>
                        <span className={`font-medium ${rightIntensity > leftIntensity ? 'text-primary' : 'text-foreground/60'}`}>
                          {d.right}
                        </span>
                        <span className="font-bold text-primary tabular-nums min-w-[20px] text-right">
                          {v}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
