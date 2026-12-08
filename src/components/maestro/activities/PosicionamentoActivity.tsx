import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Check, ClipboardCopy, Crosshair } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { PosicionamentoInput, PosicionamentoOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-4-posicionamento';

interface FieldMeta {
  key: keyof PosicionamentoInput;
  label: string;
  prefix: string;
  question: string;
  placeholder: string;
}

const FIELDS: FieldMeta[] = [
  {
    key: 'para',
    label: 'Para…',
    prefix: 'Para',
    question: 'Qual público-alvo?',
    placeholder: 'Ex.: donos de empresas brasileiras de serviços, R$ 50k–500k/mês, que dependem de indicação.',
  },
  {
    key: 'que_precisa_de',
    label: 'Que precisa de…',
    prefix: 'que precisa de',
    question: 'Qual necessidade central?',
    placeholder: 'Ex.: dobrar a taxa de conversão de leads sem depender de contratar mais vendedores.',
  },
  {
    key: 'categoria',
    label: '[Sua marca] é…',
    prefix: '[sua marca] é',
    question: 'Qual a categoria em que você se coloca?',
    placeholder: 'Ex.: uma consultoria-prática de gestão comercial.',
  },
  {
    key: 'beneficio',
    label: 'Que oferece…',
    prefix: 'que oferece',
    question: 'Qual o benefício diferenciado?',
    placeholder: 'Ex.: um playbook de 90 dias com execução semanal medida em tempo real.',
  },
  {
    key: 'diferente_de',
    label: 'Diferente de…',
    prefix: 'diferente de',
    question: 'De quais concorrentes e por que se distancia?',
    placeholder: 'Ex.: consultorias tradicionais (que entregam slides) e cursos genéricos (que não acompanham).',
  },
  {
    key: 'porque',
    label: 'Porque…',
    prefix: 'porque',
    question: 'Qual a razão concreta para acreditar?',
    placeholder: 'Ex.: combinamos frameworks validados em 60+ empresas com mentoria 1:1 semanal.',
  },
];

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

export function PosicionamentoActivity() {
  const [values, setValues] = useState<PosicionamentoInput>({
    para: '', que_precisa_de: '', categoria: '', beneficio: '', diferente_de: '', porque: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<PosicionamentoInput, PosicionamentoOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-posicionamento', target: scoped.target },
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
      setValues({ para: '', que_precisa_de: '', categoria: '', beneficio: '', diferente_de: '', porque: '' });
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

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Crosshair className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Declaração de Posicionamento
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Preencha os 6 componentes do framework. O Maestro vai integrar tudo em uma declaração
              única no formato: <span className="font-semibold">Para [X] / que precisa de [Y] / [marca]
              é [Z] / que oferece [W] / diferente de [V] / porque [U]</span>.
            </p>

            <div className="space-y-4">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <label className="block">
                    <span className="inline-block rounded bg-muted/60 text-muted-foreground text-sm font-bold uppercase tracking-widest px-1.5 py-0.5 mr-2">
                      {f.label}
                    </span>
                    <span className="text-sm font-medium text-foreground">{f.question}</span>
                  </label>
                  <Textarea
                    value={values[f.key]}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    rows={2}
                    disabled={activity.isSubmitting}
                    className="resize-none bg-background"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {FIELDS.filter((f) => values[f.key].trim().length >= 5).length}/6 componentes preenchidos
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
                Não foi possível gerar a declaração. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            {current.output?.declaracao && (
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Sua declaração de posicionamento
                </p>
                <CopyButton text={current.output.declaracao} />
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/30 px-6 py-5">
                <p className="text-base font-medium text-foreground leading-relaxed">
                  {current.output.declaracao}
                </p>
              </div>
            </div>
            )}

            {current.output?.explanation && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Como o Maestro chegou nisso
                </p>
                <div className="rounded-lg border border-border bg-card px-4 py-3">
                  <ResponseMarkdown>{current.output.explanation}</ResponseMarkdown>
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
                      <span className="inline-block rounded bg-muted/60 text-muted-foreground text-sm font-bold uppercase tracking-widest px-1.5 py-0.5 shrink-0 min-w-[130px] text-center">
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
