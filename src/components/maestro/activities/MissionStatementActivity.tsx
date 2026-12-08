import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Check, ClipboardCopy, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { MissionInput, MissionOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-3-missao';

interface FieldMeta {
  key: keyof MissionInput;
  label: string;
  question: string;
  placeholder: string;
  example: string;
}

const FIELDS: FieldMeta[] = [
  {
    key: 'o_que_faz',
    label: 'O que faz',
    question: 'Qual transformação você provoca?',
    placeholder: 'Ex.: Formamos empresários em gestão comercial prática.',
    example: 'Formamos empresários em gestão comercial',
  },
  {
    key: 'para_quem',
    label: 'Para quem',
    question: 'Para qual público específico?',
    placeholder: 'Ex.: Para donos de empresas brasileiras de serviços, R$ 50k-500k/mês.',
    example: 'Para donos de pequenas e médias empresas',
  },
  {
    key: 'como',
    label: 'Como',
    question: 'Qual o diferencial do método?',
    placeholder: 'Ex.: Através de diagnóstico + playbook executável de 90 dias com acompanhamento semanal.',
    example: 'Através de metodologia prática e imersiva',
  },
];

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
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

export function MissionStatementActivity() {
  const [values, setValues] = useState<MissionInput>({
    o_que_faz: '',
    para_quem: '',
    como: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<MissionInput, MissionOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mission', target: scoped.target },
  );

  const allFilled = useMemo(
    () => FIELDS.every((f) => values[f.key].trim().length >= 5),
    [values],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync(values);
      setValues({ o_que_faz: '', para_quem: '', como: '' });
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
        <Compass className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Escreva sua Missão
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Responda aos 3 componentes da missão. O Maestro vai sintetizar em uma frase única e
              explicar as escolhas que fez — use isso como ponto de partida, não como resposta final.
            </p>

            <div className="space-y-4">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <label className="block">
                      <span className="inline-block rounded bg-muted/60 text-muted-foreground text-sm font-bold uppercase tracking-widest px-1.5 py-0.5 mr-2">
                        {f.label}
                      </span>
                      <span className="text-sm font-medium text-foreground">{f.question}</span>
                    </label>
                  </div>
                  <Textarea
                    value={values[f.key]}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    rows={2}
                    disabled={activity.isSubmitting}
                    className="resize-none bg-background"
                  />
                  <p className="text-sm text-muted-foreground italic pl-1">
                    Exemplo referência: {f.example}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {FIELDS.filter((f) => values[f.key].trim().length >= 5).length}/3 componentes preenchidos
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
                Não foi possível gerar a missão. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Sua missão
                </p>
                <CopyButton text={current.output?.mission_statement} />
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/30 px-6 py-5">
                <p className="text-lg font-semibold text-foreground leading-relaxed">
                  {current.output?.mission_statement}
                </p>
              </div>
            </div>

            {current.output?.explanation && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Como o Maestro chegou nisso
                </p>
                <div className="rounded-lg border border-border bg-card px-4 py-3">
                  <ResponseMarkdown>{current.output?.explanation}</ResponseMarkdown>
                </div>
              </div>
            )}

            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Seus componentes
              </p>
              <ul className="space-y-2">
                {FIELDS.map((f) => (
                  <li key={f.key} className="rounded-md bg-muted/40 px-3 py-2">
                    <div className="flex gap-2 items-start">
                      <span className="inline-block rounded bg-muted/60 text-muted-foreground text-sm font-bold uppercase tracking-widest px-1.5 py-0.5 shrink-0 min-w-[72px] text-center">
                        {f.label}
                      </span>
                      <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                        {current.input?.[f.key]}
                      </p>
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
  );
}
