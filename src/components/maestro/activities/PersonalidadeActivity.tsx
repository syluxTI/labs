import { useMemo, useState, type KeyboardEvent } from 'react';
import { Sparkles, Loader2, X, User, Check, ClipboardCopy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { PersonalidadeInput, PersonalidadeOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-5-personalidade';

interface GroupMeta {
  key: keyof PersonalidadeInput;
  label: string;
  description: string;
  placeholder: string;
  quota: number;
  /** Tailwind classes for chip background. */
  chipBg: string;
  chipText: string;
}

const GROUPS: GroupMeta[] = [
  {
    key: 'adjetivos_e',
    label: 'Adjetivos que minha marca É',
    description: '5 adjetivos que descrevem o que a marca é hoje.',
    placeholder: 'Ex.: direta, madura, confiável…',
    quota: 5,
    chipBg: 'bg-emerald-100 dark:bg-emerald-950/40',
    chipText: 'text-emerald-800 dark:text-emerald-100',
  },
  {
    key: 'adjetivos_nunca_e',
    label: 'Adjetivos que minha marca NUNCA é',
    description: '5 adjetivos que a marca rejeita — ajuda a definir por contraste.',
    placeholder: 'Ex.: corporativa, vaga, arrogante…',
    quota: 5,
    chipBg: 'bg-destructive/10',
    chipText: 'text-destructive',
  },
  {
    key: 'palavras_sempre',
    label: '3 palavras que minha marca USA sempre',
    description: 'Vocabulário recorrente que fortalece a identidade verbal.',
    placeholder: 'Ex.: método, previsibilidade, resultado…',
    quota: 3,
    chipBg: 'bg-muted/60',
    chipText: 'text-foreground',
  },
  {
    key: 'palavras_nunca',
    label: '3 palavras que minha marca NUNCA usa',
    description: 'Termos proibidos (buzzwords, anglicismos, clichês).',
    placeholder: 'Ex.: sinergia, disruptivo, empoderar…',
    quota: 3,
    chipBg: 'bg-muted',
    chipText: 'text-foreground/70',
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

function ChipGroup({
  meta,
  values,
  draft,
  setDraft,
  onAdd,
  onRemove,
  onKeyDown,
  disabled,
}: {
  meta: GroupMeta;
  values: string[];
  draft: string;
  setDraft: (s: string) => void;
  onAdd: () => void;
  onRemove: (v: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  disabled?: boolean;
}) {
  const full = values.length >= meta.quota;
  return (
    <div className="space-y-1.5">
      <label className="block">
        <span className="text-sm font-semibold text-foreground">{meta.label}</span>
        <span className={`ml-2 text-sm font-medium ${full ? 'text-emerald-600' : 'text-muted-foreground'}`}>
          {values.length}/{meta.quota}
        </span>
      </label>
      <p className="text-sm text-foreground/60 leading-snug">{meta.description}</p>
      <div className="flex flex-wrap gap-2 items-center rounded-lg border border-border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-primary">
        {values.map((v) => (
          <span
            key={v}
            className={`inline-flex items-center gap-1 rounded-full ${meta.chipBg} ${meta.chipText} text-sm font-medium px-2.5 py-1`}
          >
            {v}
            <button
              type="button"
              onClick={() => onRemove(v)}
              className="hover:opacity-70"
              aria-label={`Remover ${v}`}
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        {!full && (
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => draft && onAdd()}
            placeholder={values.length ? 'Adicionar…' : meta.placeholder}
            disabled={disabled}
            className="flex-1 min-w-[160px] border-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0 h-auto py-0.5 text-sm"
          />
        )}
      </div>
    </div>
  );
}

export function PersonalidadeActivity() {
  const [lists, setLists] = useState<PersonalidadeInput>({
    adjetivos_e: [],
    adjetivos_nunca_e: [],
    palavras_sempre: [],
    palavras_nunca: [],
  });
  const [drafts, setDrafts] = useState<Record<keyof PersonalidadeInput, string>>({
    adjetivos_e: '',
    adjetivos_nunca_e: '',
    palavras_sempre: '',
    palavras_nunca: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<PersonalidadeInput, PersonalidadeOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-personalidade', target: scoped.target },
  );

  const allFilled = useMemo(
    () => GROUPS.every((g) => lists[g.key].length === g.quota),
    [lists],
  );

  const current = showNew ? null : activity.latest;

  const addItem = (key: keyof PersonalidadeInput) => {
    const raw = drafts[key].trim().replace(/,$/, '').trim();
    if (!raw || raw.length > 60) return;
    const group = GROUPS.find((g) => g.key === key)!;
    if (lists[key].includes(raw) || lists[key].length >= group.quota) return;
    setLists((p) => ({ ...p, [key]: [...p[key], raw] }));
    setDrafts((p) => ({ ...p, [key]: '' }));
  };

  const removeItem = (key: keyof PersonalidadeInput, item: string) => {
    setLists((p) => ({ ...p, [key]: p[key].filter((x) => x !== item) }));
  };

  const onKeyDown = (key: keyof PersonalidadeInput) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addItem(key);
    } else if (e.key === 'Backspace' && drafts[key] === '' && lists[key].length > 0) {
      setLists((p) => ({ ...p, [key]: p[key].slice(0, -1) }));
    }
  };

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync(lists);
      setLists({ adjetivos_e: [], adjetivos_nunca_e: [], palavras_sempre: [], palavras_nunca: [] });
      setDrafts({ adjetivos_e: '', adjetivos_nunca_e: '', palavras_sempre: '', palavras_nunca: '' });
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
        <User className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Personalidade da Marca
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Preencha as 4 listas abaixo. O Maestro vai escrever um parágrafo de síntese que descreve a
              personalidade da sua marca como se ela fosse uma pessoa. Pressione Enter ou vírgula
              para adicionar cada item.
            </p>

            <div className="space-y-5">
              {GROUPS.map((g) => (
                <ChipGroup
                  key={g.key}
                  meta={g}
                  values={lists[g.key]}
                  draft={drafts[g.key]}
                  setDraft={(s) => setDrafts((p) => ({ ...p, [g.key]: s }))}
                  onAdd={() => addItem(g.key)}
                  onRemove={(v) => removeItem(g.key, v)}
                  onKeyDown={onKeyDown(g.key)}
                  disabled={activity.isSubmitting}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {GROUPS.reduce((sum, g) => sum + lists[g.key].length, 0)}/16 itens preenchidos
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
                Não foi possível gerar a síntese. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Síntese da personalidade
                </p>
                <CopyButton text={current.output?.synthesis} />
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/30 px-6 py-5">
                <ResponseMarkdown>{current.output?.synthesis}</ResponseMarkdown>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Suas listas
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {GROUPS.map((g) => (
                  <div key={g.key} className="rounded-md border border-border bg-card px-3 py-2.5">
                    <p className="text-sm font-bold uppercase tracking-widest text-primary mb-2">
                      {g.label}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {current.input?.[g.key]?.map((item) => (
                        <span
                          key={item}
                          className={`inline-flex rounded-full ${g.chipBg} ${g.chipText} text-sm font-medium px-2 py-0.5`}
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
