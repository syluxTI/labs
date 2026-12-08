import { useMemo, useState } from 'react';
import { Sparkles, Loader2, UserCircle2, Check, ClipboardCopy, MessageSquare, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import type {
  PersonaInput,
  PersonaOutput,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-8-persona';

interface FieldDef {
  key: keyof PersonaInput;
  label: string;
  hint: string;
  placeholder: string;
  rows?: number;
  maxLength?: number;
}

const FIELDS: FieldDef[] = [
  {
    key: 'nome_idade_contexto',
    label: 'Nome fictício + idade + cargo (B2B) ou contexto de vida (B2C)',
    hint: '1 cliente real, recente, que você conhece',
    placeholder: 'Ex.: Marina, 42, dona de clínica odontológica',
    maxLength: 150,
  },
  {
    key: 'maior_dor',
    label: 'Maior dor relacionada ao que você resolve',
    hint: 'use as palavras dela, não as suas',
    placeholder: '"Eu não consigo prever quanto vou faturar mês que vem…"',
    rows: 3,
    maxLength: 600,
  },
  {
    key: 'ja_tentou',
    label: 'O que ela já tentou para resolver — e por que não funcionou',
    hint: 'soluções anteriores + motivo da falha',
    placeholder: 'Ex.: contratou consultor genérico — método não se aplicava à realidade dela.',
    rows: 3,
    maxLength: 800,
  },
  {
    key: 'frase_exata',
    label: 'Frase exata que ela diria sobre o que precisa',
    hint: 'reproduza literalmente como ela falaria',
    placeholder: '"Eu preciso de…"',
    rows: 2,
    maxLength: 400,
  },
  {
    key: 'palavras_usadas',
    label: 'Palavras que ela usa para descrever o problema',
    hint: 'termos literais — anote do jeito que ela fala',
    placeholder: 'Ex.: "tô apagando incêndio", "vou no feeling", "preciso de previsibilidade"',
    maxLength: 400,
  },
  {
    key: 'gatilho_decisao',
    label: 'Gatilho de decisão',
    hint: 'qual evento faz ela finalmente agir?',
    placeholder: 'Ex.: perdeu o terceiro mês consecutivo de meta — abriu mão de orgulho e foi pedir ajuda.',
    rows: 3,
    maxLength: 600,
  },
];

function emptyState(): PersonaInput {
  return FIELDS.reduce(
    (acc, f) => ({ ...acc, [f.key]: '' }),
    {} as PersonaInput,
  );
}

function countFilled(state: PersonaInput): number {
  return FIELDS.reduce((n, f) => (state[f.key].trim().length >= 3 ? n + 1 : n), 0);
}

function buildDoc(o: PersonaOutput): string {
  const lines: string[] = ['# Persona Principal', ''];
  for (const f of FIELDS) {
    lines.push(`## ${f.label}`, `_${f.hint}_`, '', o?.[f.key]?.trim() || '—', '');
  }
  return lines.join('\n').trim();
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* noop */
        }
      }}
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
      {copied ? 'Copiado' : 'Copiar documento'}
    </button>
  );
}

export function PersonaActivity() {
  const [state, setState] = useState<PersonaInput>(emptyState);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<PersonaInput, PersonaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-persona', target: scoped.target },
  );

  const current = showNew ? null : activity.latest;
  const filled = useMemo(() => countFilled(state), [state]);
  const canSubmit = filled === FIELDS.length;

  const set = (key: keyof PersonaInput, value: string) =>
    setState((p) => ({ ...p, [key]: value }));

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync(state);
      setShowNew(false);
    } catch {
      /* noop */
    }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse">
        <div className="h-5 w-60 bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <UserCircle2 className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Construa a persona principal do seu negócio
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Pense em 1 cliente real, recente, que você conhece. Preencha os 6 campos a seguir
              usando a linguagem da própria pessoa — o objetivo é capturar como ela pensa, fala e
              decide, não como você descreveria o problema dela.
            </p>

            <div className="space-y-4">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground flex flex-wrap items-baseline gap-x-2">
                    {f.label}
                    <span className="text-xs font-normal text-muted-foreground">({f.hint})</span>
                  </label>
                  {f.rows ? (
                    <Textarea
                      value={state[f.key]}
                      onChange={(e) => set(f.key, e.target.value)}
                      placeholder={f.placeholder}
                      rows={f.rows}
                      maxLength={f.maxLength}
                      disabled={activity.isSubmitting}
                      className="resize-none bg-background text-sm"
                    />
                  ) : (
                    <Input
                      value={state[f.key]}
                      onChange={(e) => set(f.key, e.target.value)}
                      placeholder={f.placeholder}
                      maxLength={f.maxLength}
                      disabled={activity.isSubmitting}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {filled}/{FIELDS.length} campos preenchidos
              </span>
              <Button
                onClick={submit}
                disabled={!canSubmit || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sintetizando com IA…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Sintetizar com Maestro IA
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {current && current.output && (() => {
          const o = current.output;
          const doc = buildDoc(o);
          return (
            <div className="space-y-5">
              {o.sintese_persona && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <UserCircle2 className="w-4 h-4 text-primary" />
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Síntese da persona</p>
                  </div>
                  <ResponseMarkdown>{o.sintese_persona}</ResponseMarkdown>
                </div>
              )}

              {o.vocabulario_chave?.length > 0 && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Vocabulário-chave para copy</p>
                  <div className="flex flex-wrap gap-2">
                    {o.vocabulario_chave.map((v, i) => (
                      <span key={i} className="text-xs font-medium px-2.5 py-1 rounded-full border border-primary/40 bg-primary/10 text-primary">
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {o.ganchos_mensagem?.length > 0 && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-primary" />
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Ganchos de mensagem</p>
                  </div>
                  <ol className="space-y-2">
                    {o.ganchos_mensagem.map((g, i) => (
                      <li key={i} className="flex gap-3 items-start">
                        <span className="shrink-0 w-6 h-6 rounded-md bg-primary text-primary-foreground text-xs font-black grid place-items-center">{i + 1}</span>
                        <p className="text-sm text-foreground/90 leading-relaxed">{g}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {o.gaps_identificados?.length > 0 && (
                <div className="rounded-xl border border-[#EF8219]/40 bg-[#EF8219]/[0.05] px-5 py-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#EF8219]" />
                    <p className="text-xs font-bold uppercase tracking-widest text-[#EF8219]">Gaps identificados — revisite para fortalecer</p>
                  </div>
                  <ul className="space-y-1">
                    {o.gaps_identificados.map((g, i) => (
                      <li key={i} className="text-sm text-foreground/90 leading-relaxed">• {g}</li>
                    ))}
                  </ul>
                </div>
              )}

              <details className="rounded-xl border border-border/60 bg-card px-5 py-4">
                <summary className="text-xs font-bold uppercase tracking-widest text-muted-foreground cursor-pointer">
                  Ver respostas originais
                </summary>
                <dl className="mt-3 space-y-3">
                  {FIELDS.map((f) => (
                    <div key={f.key} className="space-y-0.5">
                      <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{f.label}</dt>
                      <dd className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">{o[f.key] || '—'}</dd>
                    </div>
                  ))}
                </dl>
              </details>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  Copie o documento para usar em copies, scripts e briefings de campanha.
                </p>
                <CopyBtn text={doc} />
              </div>

              <AdminRedoButton
                onRedo={() => {
                  setShowNew(true);
                  setState(emptyState());
                }}
                disabled={activity.isSubmitting}
                retriesLeft={activity.retriesLeft}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
}
