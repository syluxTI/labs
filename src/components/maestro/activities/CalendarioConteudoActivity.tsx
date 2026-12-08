import { useMemo, useState } from 'react';
import { Sparkles, Loader2, CalendarDays, Check, ClipboardCopy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import {
  PROFILE_SOURCE,
  useActivityMissingPrereqs,
  type PrereqSpec,
} from '@/hooks/maestro/useActivityPrereqs';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { MissingPrereqsPanel } from './shared/MissingPrereqsPanel';
import type {
  CalendarioInput,
  CalendarioOutput,
  CalendarioPost,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-7-calendario-conteudo';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'empresa', label: 'Nome da empresa', placeholder: 'Ex: Acme Ltda', source: PROFILE_SOURCE },
  { field: 'produto', label: 'Produto / serviço principal', placeholder: 'Ex: Consultoria de marketing para clínicas', source: PROFILE_SOURCE },
];

const INITIAL: CalendarioInput = {
  empresa: '', produto_principal: '', canal: '', frequencia: '',
};

const PILLAR_META: Record<CalendarioPost['pillar'], { label: string; tone: string }> = {
  autoridade: { label: 'Autoridade', tone: 'bg-red-100 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-200 dark:border-red-800' },
  conexao:    { label: 'Conexão',    tone: 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800' },
  oferta:     { label: 'Oferta',     tone: 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800' },
  tendencia:  { label: 'Tendência',  tone: 'bg-sky-100 text-sky-700 border-sky-300 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800' },
};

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
      {copied ? 'Copiado' : 'Copiar calendário'}
    </button>
  );
}

export function CalendarioConteudoActivity() {
  const [values, setValues] = useState<CalendarioInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<CalendarioInput, CalendarioOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-calendario-conteudo', target: scoped.target },
  );

  // empresa + produto_principal are resolved server-side from past submissions.
  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    try {
      await activity.submitAsync(values);
      setValues(INITIAL);
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  const { missing: preFlightMissing } = useActivityMissingPrereqs(PREREQS);
  const errorPrereqs = activity.error?.missingPrereqs ?? [];
  const prereqsToShow = errorPrereqs.length > 0 ? errorPrereqs : preFlightMissing;
  const hasMissingPrereqs = prereqsToShow.length > 0;
  const prereqMessage =
    errorPrereqs.length > 0
      ? activity.error?.message ?? ''
      : 'Para gerar esse calendário com qualidade, complete os pontos abaixo antes de enviar.';

  const posts = current?.output?.posts ?? [];
  const pillarCounts = useMemo(() => {
    if (!posts.length) return null;
    const counts = { autoridade: 0, conexao: 0, oferta: 0, tendencia: 0 };
    for (const p of posts) counts[p.pillar]++;
    return counts;
  }, [posts]);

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
        <CalendarDays className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Calendário de Conteúdo Maestro
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{ empresa: values.empresa, produto: values.produto_principal }}
            onInlineChange={(field, value) => {
              const bodyKey = field === 'produto' ? 'produto_principal' : field;
              setValues((p) => ({ ...p, [bodyKey]: value } as CalendarioInput));
            }}
            onRetry={handleSubmit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              O Maestro reaproveita o que você já contou sobre sua empresa e produto em outras atividades
              e gera um calendário de 30 dias seguindo a matriz{' '}
              <span className="font-semibold">40/30/20/10</span>
              {' '}(Autoridade / Conexão / Oferta / Tendência).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Canal principal (opcional)</label>
                <Input
                  value={values.canal}
                  onChange={(e) => setValues((p) => ({ ...p, canal: e.target.value }))}
                  placeholder="Ex.: Instagram, LinkedIn"
                  disabled={activity.isSubmitting}
                  className="bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Frequência (opcional)</label>
                <Input
                  value={values.frequencia}
                  onChange={(e) => setValues((p) => ({ ...p, frequencia: e.target.value }))}
                  placeholder="Ex.: 3x por semana, diário"
                  disabled={activity.isSubmitting}
                  className="bg-background"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={handleSubmit}
                disabled={activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Planejando 30 dias…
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
                Não foi possível gerar o calendário. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            {current.output?.editorial_note && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Estratégia editorial do mês
                </p>
                <div className="rounded-lg border border-border bg-card px-4 py-3">
                  <ResponseMarkdown>{current.output?.editorial_note}</ResponseMarkdown>
                </div>
              </div>
            )}

            {pillarCounts && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['autoridade', 'conexao', 'oferta', 'tendencia'] as const).map((p) => (
                  <div key={p} className={`rounded-md border px-3 py-2 ${PILLAR_META[p].tone}`}>
                    <p className="text-sm font-bold uppercase tracking-widest opacity-80">{PILLAR_META[p].label}</p>
                    <p className="text-lg font-bold tabular-nums">{pillarCounts[p]} post{pillarCounts[p] === 1 ? '' : 's'}</p>
                  </div>
                ))}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Calendário — {posts.length} posts em 30 dias
                </p>
                <CopyButton
                  text={posts.map((p) => `Dia ${p.day} · ${PILLAR_META[p.pillar].label} · ${p.format}\n${p.title}\nHook: ${p.hook}\nOutline: ${p.outline}\nCTA: ${p.cta}`).join('\n\n')}
                />
              </div>
              <ol className="space-y-2">
                {posts.map((p) => (
                  <li key={p.day} className="rounded-lg border border-border bg-card px-4 py-3">
                    <div className="flex items-center gap-3 mb-2 flex-wrap">
                      <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0">
                        {p.day}
                      </span>
                      <span className={`inline-block rounded-full border text-sm font-bold uppercase tracking-widest px-2 py-0.5 ${PILLAR_META[p.pillar].tone}`}>
                        {PILLAR_META[p.pillar].label}
                      </span>
                      <span className="inline-block rounded-md bg-muted/60 text-foreground/70 text-sm font-semibold uppercase tracking-wider px-2 py-0.5">
                        {p.format}
                      </span>
                    </div>
                    <p className="font-semibold text-sm text-foreground mb-1">{p.title}</p>
                    <p className="text-sm text-foreground/70 italic mb-1.5">
                      <span className="font-semibold not-italic">Gancho:</span> {p.hook}
                    </p>
                    <p className="text-sm text-foreground/85 leading-relaxed mb-1">
                      <span className="font-semibold">Outline:</span> {p.outline}
                    </p>
                    <p className="text-sm text-primary font-medium">→ {p.cta}</p>
                  </li>
                ))}
              </ol>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
