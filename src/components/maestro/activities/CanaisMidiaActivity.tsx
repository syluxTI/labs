import { useState } from 'react';
import { Sparkles, Loader2, Megaphone, TrendingUp, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import {
  POSICIONAMENTO_SOURCE,
  PROFILE_SOURCE,
  useActivityMissingPrereqs,
  type PrereqSpec,
} from '@/hooks/maestro/useActivityPrereqs';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { MissingPrereqsPanel } from './shared/MissingPrereqsPanel';
import type {
  CanaisMidiaInput,
  CanaisMidiaMetaPrincipal,
  CanaisMidiaOutput,
  CanalPrioridade,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-4-canais-midia';

const METAS: Array<{ v: CanaisMidiaMetaPrincipal; l: string }> = [
  { v: 'leads', l: 'Gerar leads' },
  { v: 'vendas', l: 'Gerar vendas diretas' },
  { v: 'awareness', l: 'Aumentar awareness' },
];

const CANAIS_OPTIONS = ['Instagram', 'Google Ads', 'Meta Ads', 'LinkedIn', 'TikTok', 'Email', 'WhatsApp', 'SEO', 'Parcerias', 'Offline'];

const INITIAL: CanaisMidiaInput = {
  empresa: '',
  publico: '',
  meta_principal: 'leads',
  orcamento_mensal: 0,
  canais_atuais: [],
};

const PREREQS: readonly PrereqSpec[] = [
  { field: 'empresa', label: 'Nome da empresa', placeholder: 'Ex: Acme Ltda', source: PROFILE_SOURCE },
  { field: 'publico', label: 'Público-alvo', placeholder: 'Ex: Pequenas empresas no setor de tecnologia', source: POSICIONAMENTO_SOURCE },
];

const PRIORITY_STYLE: Record<CanalPrioridade, { bar: string; pill: string; label: string }> = {
  alta:  { bar: 'bg-primary',           pill: 'bg-primary text-primary-foreground',                 label: 'Alta' },
  media: { bar: 'bg-[#EF8219]',         pill: 'bg-[#EF8219] text-white',                            label: 'Média' },
  baixa: { bar: 'bg-muted-foreground/50', pill: 'bg-muted-foreground/20 text-foreground',            label: 'Baixa' },
};

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value);
}

export function CanaisMidiaActivity() {
  const [v, setV] = useState<CanaisMidiaInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<CanaisMidiaInput, CanaisMidiaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mkt-canais-midia', target: scoped.target },
  );

  // empresa + publico are pulled from the user's past submissions by the edge
  // function — we don't ask for them again here.
  const can = v.orcamento_mensal > 0;
  const current = showNew ? null : activity.latest;

  const toggleCanal = (c: string) => {
    setV((prev) => ({
      ...prev,
      canais_atuais: prev.canais_atuais.includes(c)
        ? prev.canais_atuais.filter((x) => x !== c)
        : [...prev.canais_atuais, c],
    }));
  };

  const submit = async () => {
    if (!can) return;
    try {
      await activity.submitAsync(v);
      setV(INITIAL);
      setShowNew(false);
    } catch { /* noop */ }
  };

  // Pre-flight: warn the user about missing prereqs the moment the activity
  // mounts, instead of waiting for them to fill the form, hit submit, and
  // see the error. Post-submit error (if present) takes precedence — it
  // reflects the truth after the latest attempt.
  const { missing: preFlightMissing } = useActivityMissingPrereqs(PREREQS);
  const errorPrereqs = activity.error?.missingPrereqs ?? [];
  const prereqsToShow = errorPrereqs.length > 0 ? errorPrereqs : preFlightMissing;
  const hasMissingPrereqs = prereqsToShow.length > 0;
  const prereqMessage =
    errorPrereqs.length > 0
      ? activity.error?.message ?? ''
      : 'Para gerar essa atividade com qualidade, complete os pontos abaixo antes de enviar.';

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Megaphone className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Canais e Mídia de Alcance</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{ empresa: v.empresa, publico: v.publico }}
            onInlineChange={(field, value) =>
              setV({ ...v, [field]: value } as CanaisMidiaInput)
            }
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Diga a meta e o orçamento. O Maestro devolve os canais prioritários,
              como alocar o orçamento, 3 quick wins de 7 dias e os erros a evitar.
            </p>
            <div className="space-y-1">
              <label className="text-sm font-medium">Meta principal</label>
              <div className="flex flex-wrap gap-1.5">
                {METAS.map((m) => {
                  const sel = v.meta_principal === m.v;
                  return (
                    <button
                      key={m.v}
                      type="button"
                      onClick={() => setV({ ...v, meta_principal: m.v })}
                      className={`inline-flex items-center px-3 h-8 rounded-full border text-sm font-semibold ${
                        sel
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background border-border text-foreground/70 hover:border-primary/60'
                      }`}
                    >
                      {m.l}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Orçamento mensal (R$)</label>
              <Input
                type="number"
                min={0}
                value={v.orcamento_mensal || ''}
                onChange={(e) => setV({ ...v, orcamento_mensal: Number(e.target.value) || 0 })}
                placeholder="Ex.: 8000"
                disabled={activity.isSubmitting}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Canais que você já usa hoje</label>
              <div className="flex flex-wrap gap-1.5">
                {CANAIS_OPTIONS.map((c) => {
                  const sel = v.canais_atuais.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleCanal(c)}
                      className={`inline-flex items-center px-3 h-8 rounded-full border text-sm font-semibold ${
                        sel
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background border-border text-foreground/70 hover:border-primary/60'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Analisando canais…</>
                ) : (
                  <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>
                )}
              </Button>
            </div>
          </>
        )}

        {current && (
          <div className="space-y-6">
            {/* Narrative */}
            <div className="rounded-lg border border-border bg-card px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Estratégia sugerida</p>
              <ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown>
            </div>

            {/* Canais recomendados */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Canais recomendados</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {current.output?.canais_recomendados?.map((c, i) => {
                  const style = PRIORITY_STYLE[c.prioridade];
                  return (
                    <article key={i} className="rounded-xl border border-border/60 bg-card overflow-hidden flex flex-col">
                      <div className={`h-1 w-full ${style.bar}`} />
                      <div className="p-4 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-foreground">{c.canal}</h4>
                          <span className={`inline-block text-[10px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded ${style.pill}`}>
                            {style.label}
                          </span>
                        </div>
                        <p className="text-sm text-foreground/80 leading-snug">{c.justificativa}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Alocação de orçamento */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Alocação do orçamento</p>
              <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
                {current.output?.alocacao_orcamento?.map((a, i) => (
                  <div key={i}>
                    <div className="flex items-center justify-between mb-1.5 text-sm">
                      <span className="font-semibold text-foreground">{a.canal}</span>
                      <span className="text-foreground/85">
                        {a.percentual}% · <span className="font-semibold">{formatBRL(a.valor_sugerido)}</span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, a.percentual)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick wins */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <TrendingUp className="w-3.5 h-3.5 text-primary" />
                Quick wins (próximos 7 dias)
              </p>
              <ul className="space-y-1.5">
                {current.output?.quick_wins?.map((q, i) => (
                  <li key={i} className="rounded-md border border-border/60 bg-card px-3 py-2 text-sm flex items-start gap-2">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-black grid place-items-center">{i + 1}</span>
                    <span className="text-foreground/90">{q}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Erros */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-[#EF8219]" />
                Erros a evitar
              </p>
              <ul className="space-y-1.5">
                {current.output?.erros_evitar?.map((e, i) => (
                  <li key={i} className="rounded-md border border-border/60 bg-card px-3 py-2 text-sm flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#EF8219]" />
                    <span className="text-foreground/90">{e}</span>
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
