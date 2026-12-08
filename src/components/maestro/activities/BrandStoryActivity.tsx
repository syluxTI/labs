import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Check, ClipboardCopy, BookOpen, Volume2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { BrandStoryInput, BrandStoryOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-5-brand-story';

interface FieldMeta {
  key: keyof BrandStoryInput;
  label: string;
  question: string;
  placeholder: string;
}

const FIELDS: FieldMeta[] = [
  { key: 'origem',        label: '1. A Origem',         question: 'Como e por que o negócio nasceu? Qual o momento de decisão?',
    placeholder: 'Ex.: Em 2018, depois de ver 3 empresas boas fecharem por falta de método…' },
  { key: 'problema',      label: '2. O Problema',       question: 'Qual dor você resolve? Como o cliente sente — não como você vê tecnicamente?',
    placeholder: 'Ex.: Empresários sentem que estão sozinhos, tentando crescer sem bússola…' },
  { key: 'transformacao', label: '3. A Transformação',  question: 'O que o cliente SE TORNA depois de trabalhar com você?',
    placeholder: 'Ex.: Um gestor que toma decisões com clareza, previsibilidade e sem medo…' },
  { key: 'prova',         label: '4. A Prova',          question: 'Resultados, cases, números, depoimentos concretos.',
    placeholder: 'Ex.: 60+ empresas dobraram a conversão em 90 dias. NPS 87. 3 cases documentados…' },
  { key: 'futuro',        label: '5. O Futuro',         question: 'Para onde você leva seus clientes? Que mundo sua marca ajuda a construir?',
    placeholder: 'Ex.: Um ecossistema onde empresas brasileiras competem com previsibilidade e método…' },
];

function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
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
      {copied ? 'Copiado' : label}
    </button>
  );
}

export function BrandStoryActivity() {
  const [values, setValues] = useState<BrandStoryInput>({
    origem: '', problema: '', transformacao: '', prova: '', futuro: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<BrandStoryInput, BrandStoryOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-brand-story', target: scoped.target },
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
      setValues({ origem: '', problema: '', transformacao: '', prova: '', futuro: '' });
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
        <BookOpen className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Brand Story da Marca
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Responda os 5 elementos do Framework de Brand Story. O Maestro vai gerar 3 versões da sua
              história: uma narrativa de 60 segundos, um parágrafo com uma frase de abertura e 3 taglines.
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
                {FIELDS.filter((f) => values[f.key].trim().length >= 5).length}/5 elementos preenchidos
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!allFilled || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Contando sua história…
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
                Não foi possível gerar a Brand Story. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            {/* 60-second narrative */}
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Versão 1 — Narrativa de 60 segundos
                </p>
                <div className="flex items-center gap-3">
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-muted/60 text-muted-foreground/70 text-sm font-semibold px-2 py-0.5 cursor-not-allowed"
                    title="Disponível apenas na versão premium"
                  >
                    <Lock className="w-3 h-3" />
                    <Volume2 className="w-3 h-3" />
                    Áudio premium — em breve
                  </span>
                  <CopyButton text={current.output?.narrative_60s} />
                </div>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/30 px-5 py-4">
                <ResponseMarkdown>{current.output?.narrative_60s}</ResponseMarkdown>
              </div>
            </div>

            {/* Paragraph + frase */}
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Versão 2 — Parágrafo + Frase de abertura
                </p>
                <CopyButton text={`${current.output?.paragraph_plus_frase?.frase}\n\n${current.output?.paragraph_plus_frase?.paragraph}`} />
              </div>
              <div className="rounded-lg border border-border bg-card px-5 py-4 space-y-3">
                <p className="text-base font-bold text-foreground leading-snug">
                  {current.output?.paragraph_plus_frase?.frase}
                </p>
                <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                  {current.output?.paragraph_plus_frase?.paragraph}
                </p>
              </div>
            </div>

            {/* 3 taglines */}
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Versão 3 — 3 Taglines
                </p>
                <CopyButton text={current.output?.taglines?.join('\n')} />
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {current.output?.taglines?.map((t, i) => (
                  <li key={i} className="rounded-lg border border-border/60 bg-background px-4 py-3 text-center">
                    <p className="text-sm font-semibold text-foreground leading-snug">{t}</p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Components */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Seus 5 elementos
              </p>
              <ul className="space-y-2">
                {FIELDS.map((f) => (
                  <li key={f.key} className="rounded-md bg-muted/40 px-3 py-2">
                    <p className="text-sm font-bold uppercase tracking-widest text-primary mb-0.5">
                      {f.label}
                    </p>
                    <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                      {current.input?.[f.key]}
                    </p>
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
