import { useMemo, useState, type KeyboardEvent } from 'react';
import { Sparkles, Loader2, X, Shield, Check, ClipboardCopy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { ValuesInput, ValuesOutput, ValueItem } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-3-valores';

function emptyValue(): ValueItem {
  return { title: '', comportamento_gerado: '', violacao_detectada: '' };
}

function isValueFilled(v: ValueItem): boolean {
  return v.title.trim().length > 0 &&
    v.comportamento_gerado.trim().length >= 5 &&
    v.violacao_detectada.trim().length >= 5;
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

export function ValuesActivity() {
  const [valores, setValores] = useState<ValueItem[]>([emptyValue(), emptyValue(), emptyValue()]);
  const [palavrasChave, setPalavrasChave] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState('');
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ValuesInput, ValuesOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-valores', target: scoped.target },
  );

  const allFilled = useMemo(() => valores.every(isValueFilled), [valores]);

  const current = showNew ? null : activity.latest;

  const updateValor = (i: number, patch: Partial<ValueItem>) => {
    setValores((prev) => {
      const next = [...prev];
      next[i] = { ...next[i], ...patch };
      return next;
    });
  };

  const addKeyword = (raw: string) => {
    const k = raw.trim().replace(/,$/, '').trim();
    if (!k || palavrasChave.includes(k) || palavrasChave.length >= 12 || k.length > 40) return;
    setPalavrasChave([...palavrasChave, k]);
    setKeywordDraft('');
  };

  const removeKeyword = (k: string) => {
    setPalavrasChave(palavrasChave.filter((x) => x !== k));
  };

  const handleKeywordKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addKeyword(keywordDraft);
    } else if (e.key === 'Backspace' && keywordDraft === '' && palavrasChave.length > 0) {
      setPalavrasChave(palavrasChave.slice(0, -1));
    }
  };

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync({ valores, palavras_chave: palavrasChave });
      setValores([emptyValue(), emptyValue(), emptyValue()]);
      setPalavrasChave([]);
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
        <Shield className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Escreva seus Valores
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Defina 3 valores inegociáveis. Para cada um, escreva o
              <span className="font-semibold"> comportamento gerado</span> (como aparece no dia a dia)
              e o <span className="font-semibold">sinal de violação</span> (o que revela que o valor foi
              quebrado). O Maestro vai refinar cada um para ficar mais acionável.
            </p>

            {/* Palavras-chave */}
            <div>
              <label className="block mb-2">
                <span className="inline-block rounded bg-muted/60 text-muted-foreground text-sm font-bold uppercase tracking-widest px-1.5 py-0.5 mr-2">
                  Palavras-chave
                </span>
                <span className="text-sm font-medium text-foreground">
                  Adjetivos que você quer que permeiem a cultura
                </span>
              </label>
              <div className="flex flex-wrap gap-2 items-center rounded-lg border border-border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-primary">
                {palavrasChave.map((k) => (
                  <span
                    key={k}
                    className="inline-flex items-center gap-1 rounded-full bg-muted/60 text-muted-foreground text-sm font-medium px-2.5 py-1"
                  >
                    {k}
                    <button
                      type="button"
                      onClick={() => removeKeyword(k)}
                      className="hover:text-destructive"
                      aria-label={`Remover ${k}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <Input
                  value={keywordDraft}
                  onChange={(e) => setKeywordDraft(e.target.value)}
                  onKeyDown={handleKeywordKey}
                  onBlur={() => keywordDraft && addKeyword(keywordDraft)}
                  placeholder={palavrasChave.length ? 'Adicionar outra…' : 'Ex.: transparência, velocidade, precisão'}
                  disabled={activity.isSubmitting}
                  className="flex-1 min-w-[180px] border-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0 h-auto py-0.5 text-sm"
                />
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Pressione Enter ou vírgula para adicionar. Máx 12.
              </p>
            </div>

            {/* 3 Valores */}
            <div className="space-y-4">
              {valores.map((v, i) => (
                <div key={i} className="rounded-lg border border-border bg-card px-4 py-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0">
                      {i + 1}
                    </span>
                    <Input
                      value={v.title}
                      onChange={(e) => updateValor(i, { title: e.target.value })}
                      placeholder={`Ex.: ${['Honestidade', 'Excelência', 'Pertencimento'][i]}`}
                      disabled={activity.isSubmitting}
                      className="flex-1 text-sm font-semibold"
                    />
                  </div>
                  <div className="pl-10 space-y-3">
                    <div className="space-y-1.5">
                      <label className="block text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        Comportamento gerado
                      </label>
                      <Textarea
                        value={v.comportamento_gerado}
                        onChange={(e) => updateValor(i, { comportamento_gerado: e.target.value })}
                        placeholder={`Ex.: ${['Falamos o que o cliente precisa ouvir, mesmo que seja difícil.', 'Entregamos além do contratado quando há oportunidade.', 'Cada cliente e colaborador se sente parte de algo maior.'][i]}`}
                        rows={2}
                        disabled={activity.isSubmitting}
                        className="resize-none text-sm bg-background"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        Como violá-lo seria detectado
                      </label>
                      <Textarea
                        value={v.violacao_detectada}
                        onChange={(e) => updateValor(i, { violacao_detectada: e.target.value })}
                        placeholder={`Ex.: ${['Vendedor omite riscos para fechar mais rápido.', 'Serviço entregue no mínimo aceitável para cumprir prazo.', 'Pós-venda frio e transacional, sem relação humana.'][i]}`}
                        rows={2}
                        disabled={activity.isSubmitting}
                        className="resize-none text-sm bg-background"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {valores.filter(isValueFilled).length}/3 valores completos
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!allFilled || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Refinando…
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
                Não foi possível refinar os valores. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Seus valores refinados pelo Maestro
                </p>
                <CopyButton
                  text={(current.output?.refined_valores ?? [])
                    .map((v) => `${v.title}\n  Comportamento: ${v.comportamento_gerado}\n  Violação: ${v.violacao_detectada}`)
                    .join('\n\n')}
                />
              </div>
              <div className="space-y-3">
                {current.output?.refined_valores?.map((v, i) => {
                  const original = current.input?.valores?.[i];
                  const note = current.output?.refinement_notes?.[i]?.trim();
                  return (
                    <div
                      key={i}
                      className="rounded-lg border border-border/60 bg-muted/30 overflow-hidden"
                    >
                      <div className="bg-muted/50 border-b border-border/60 px-4 py-2 flex items-center gap-3">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-muted text-foreground text-sm font-bold shrink-0">
                          {i + 1}
                        </span>
                        <h5 className="font-bold text-foreground">{v.title}</h5>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-border">
                        <div className="bg-background px-4 py-3 space-y-2">
                          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">
                            Comportamento gerado
                          </p>
                          <p className="text-sm text-foreground leading-relaxed">{v.comportamento_gerado}</p>
                          {original && original.comportamento_gerado !== v.comportamento_gerado && (
                            <p className="text-sm text-muted-foreground italic line-through">
                              Original: {original.comportamento_gerado}
                            </p>
                          )}
                        </div>
                        <div className="bg-background px-4 py-3 space-y-2">
                          <p className="text-sm font-semibold uppercase tracking-widest text-destructive">
                            Sinal de violação
                          </p>
                          <p className="text-sm text-foreground leading-relaxed">{v.violacao_detectada}</p>
                          {original && original.violacao_detectada !== v.violacao_detectada && (
                            <p className="text-sm text-muted-foreground italic line-through">
                              Original: {original.violacao_detectada}
                            </p>
                          )}
                        </div>
                      </div>
                      {note && (
                        <div className="bg-primary/5 border-t border-border/60 px-4 py-2.5 flex items-start gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                          <p className="text-sm text-foreground/80 leading-relaxed">
                            <span className="font-semibold text-primary">Por que refinamos:</span>{' '}
                            {note}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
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

            {current.input?.palavras_chave?.length > 0 && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Palavras-chave usadas
                </p>
                <div className="flex flex-wrap gap-2">
                  {current.input?.palavras_chave?.map((k) => (
                    <span
                      key={k}
                      className="inline-flex rounded-full bg-muted/60 text-foreground/75 text-sm font-medium px-2.5 py-1"
                    >
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            )}

            
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
