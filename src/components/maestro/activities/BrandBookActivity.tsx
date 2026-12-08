import { useState } from 'react';
import { Sparkles, Loader2, BookMarked, Printer, Check, ClipboardCopy, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { BrandBookInput, BrandBookOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-10-brand-book';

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
      {copied ? 'Copiado' : 'Copiar markdown'}
    </button>
  );
}

export function BrandBookActivity() {
  const [values, setValues] = useState<BrandBookInput>({ brand_name: '', observacoes: '' });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<BrandBookInput, BrandBookOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-brand-book', target: scoped.target },
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    try {
      await activity.submitAsync(values);
      setValues({ brand_name: '', observacoes: '' });
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  const handleDownload = () => {
    if (!current?.output?.brand_book_markdown) return;
    const blob = new Blob([current.output.brand_book_markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brand-book-${(current.input?.brand_name || 'marca').replace(/\s+/g, '-').toLowerCase()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
        <BookMarked className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Brand Book Completo
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Gere seu Brand Book consolidando tudo o que você construiu nas atividades anteriores —
              identidade estratégica, personalidade, narrativa, aplicações, o que não fazer. Pronto
              para compartilhar com time, designer, agência e parceiros.
            </p>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Nome da marca</label>
                <Input
                  value={values.brand_name}
                  onChange={(e) => setValues((p) => ({ ...p, brand_name: e.target.value }))}
                  placeholder="Ex.: BRL Educação"
                  disabled={activity.isSubmitting}
                  className="bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Observações (opcional)</label>
                <Textarea
                  value={values.observacoes}
                  onChange={(e) => setValues((p) => ({ ...p, observacoes: e.target.value }))}
                  placeholder="Algum ponto que você quer reforçar ou mudar antes de compilar o Brand Book."
                  rows={2}
                  disabled={activity.isSubmitting}
                  className="resize-none bg-background"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <Button onClick={handleSubmit} disabled={activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Compilando brand book…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                )}
              </Button>
            </div>
            {activity.error && <p className="text-sm text-destructive">Não foi possível gerar. Tente novamente.</p>}
          </>
        )}

        {current && (
          <div className="space-y-5">
            {current.output?.coverage_note && (
              <div className="rounded-md bg-muted/30 border border-border/60 px-4 py-2">
                <p className="text-sm text-foreground/80 leading-relaxed">
                  <span className="font-semibold">Cobertura:</span> {current.output?.coverage_note}
                </p>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Seu Brand Book
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar .md
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir
                  </button>
                  <CopyButton text={current.output?.brand_book_markdown} />
                </div>
              </div>
              <div className="rounded-lg border border-border/60 bg-background px-6 py-5 max-h-[600px] overflow-y-auto">
                <ResponseMarkdown>{current.output?.brand_book_markdown}</ResponseMarkdown>
              </div>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
