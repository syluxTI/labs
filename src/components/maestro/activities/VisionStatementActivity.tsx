import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Check, ClipboardCopy, Telescope } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { VisionInput, VisionOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-3-visao';

interface FieldMeta {
  key: keyof VisionInput;
  label: string;
  question: string;
  placeholder: string;
}

const FIELDS: FieldMeta[] = [
  {
    key: 'onde_estara',
    label: 'Onde estará',
    question: 'Posição, geografia ou segmento que você quer ocupar',
    placeholder: 'Ex.: Consultoria brasileira referência para empresas de serviços no Sudeste.',
  },
  {
    key: 'fazendo_o_que',
    label: 'Fazendo o que',
    question: 'Qual oferta/escopo estará executando',
    placeholder: 'Ex.: Entregando transformação comercial ponta a ponta: diagnóstico, playbook e execução.',
  },
  {
    key: 'para_quantas_pessoas',
    label: 'Para quantas pessoas',
    question: 'Escala concreta — clientes, empresas, pessoas impactadas',
    placeholder: 'Ex.: Atendendo 2.000 empresas ativas e impactando 15.000 empresários por ano.',
  },
  {
    key: 'ate_quando',
    label: 'Até quando',
    question: 'Horizonte temporal — ano ou prazo explícito',
    placeholder: 'Ex.: Até o final de 2030.',
  },
];

const QUALITIES = [
  { label: 'Inspiradora', description: 'Motiva o time e o mercado — tem ambição que dá orgulho contar.' },
  { label: 'Específica',  description: 'Orienta decisões — você sabe se está perto ou longe dela.' },
  { label: 'Temporal',    description: 'Tem horizonte — um ano ou prazo que gera urgência real.' },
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

export function VisionStatementActivity() {
  const [values, setValues] = useState<VisionInput>({
    onde_estara: '',
    fazendo_o_que: '',
    para_quantas_pessoas: '',
    ate_quando: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<VisionInput, VisionOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-vision', target: scoped.target },
  );

  const allFilled = useMemo(
    () => FIELDS.every((f) => values[f.key].trim().length >= 3),
    [values],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync(values);
      setValues({ onde_estara: '', fazendo_o_que: '', para_quantas_pessoas: '', ate_quando: '' });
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
        <Telescope className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Escreva sua Visão
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {QUALITIES.map((q) => (
                <div key={q.label} className="rounded-lg border border-border/60 bg-background px-3 py-2">
                  <p className="text-sm font-bold uppercase tracking-widest text-primary mb-0.5">
                    {q.label}
                  </p>
                  <p className="text-sm text-foreground/75 leading-snug">{q.description}</p>
                </div>
              ))}
            </div>

            <p className="text-sm text-foreground/80 leading-relaxed">
              Responda aos 4 componentes abaixo pensando em 5–10 anos. O Maestro vai sintetizar uma
              frase única, ambiciosa mas crível, com métrica e prazo claros.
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
                {FIELDS.filter((f) => values[f.key].trim().length >= 3).length}/4 componentes preenchidos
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
                Não foi possível gerar a visão. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Sua visão
                </p>
                <CopyButton text={current.output?.vision_statement} />
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/30 px-6 py-5">
                <p className="text-lg font-semibold text-foreground leading-relaxed">
                  {current.output?.vision_statement}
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
                      <span className="inline-block rounded bg-muted/60 text-muted-foreground text-sm font-bold uppercase tracking-widest px-1.5 py-0.5 shrink-0 min-w-[96px] text-center">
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
