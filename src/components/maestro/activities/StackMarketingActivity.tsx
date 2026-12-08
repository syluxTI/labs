import { useState } from 'react';
import { Sparkles, Loader2, Layers, CheckCircle2, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import {
  POSICIONAMENTO_SOURCE,
  PROFILE_SOURCE,
  useActivityMissingPrereqs,
  type PrereqSpec,
} from '@/hooks/maestro/useActivityPrereqs';
import type {
  StackMarketingInput,
  StackMarketingOutput,
  StackFuncao,
  CanalPrioridade,
} from '@/integrations/supabase/maestro-types';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { MissingPrereqsPanel } from './shared/MissingPrereqsPanel';

const ACTIVITY_KEY = 'mkt-bloco-5-stack-marketing';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'empresa', label: 'Nome da empresa', placeholder: 'Ex: Acme Ltda', source: PROFILE_SOURCE },
  { field: 'produto', label: 'Produto / serviço principal', placeholder: 'Ex: Consultoria de marketing para clínicas', source: PROFILE_SOURCE },
  { field: 'publico', label: 'Público-alvo', placeholder: 'Ex: Pequenas empresas no setor de tecnologia', source: POSICIONAMENTO_SOURCE },
  { field: 'ticket_medio', label: 'Ticket médio (R$)', placeholder: 'Ex: 4800', source: PROFILE_SOURCE },
];

const CANAIS = ['Instagram', 'Google Ads', 'Meta Ads', 'LinkedIn', 'TikTok', 'Email', 'WhatsApp', 'SEO', 'Parcerias', 'Offline'];

const INITIAL: StackMarketingInput = {
  empresa: '',
  produto_principal: '',
  ticket_medio: '',
  publico_descrito: '',
  canais_em_uso: [],
  ja_usa_ia: false,
};

const FUNCAO_LABEL: Record<StackFuncao, string> = {
  captacao_lead: 'Captação de Lead',
  isca: 'Isca Digital',
  oferta_direta: 'Oferta Direta',
  automacao: 'Automação',
  crm: 'CRM',
  whatsapp: 'WhatsApp',
};

const PRIORITY_STYLE: Record<CanalPrioridade, { pill: string; label: string }> = {
  alta:  { pill: 'bg-primary text-primary-foreground',   label: 'Alta' },
  media: { pill: 'bg-[#EF8219] text-white',              label: 'Média' },
  baixa: { pill: 'bg-muted-foreground/20 text-foreground', label: 'Baixa' },
};

export function StackMarketingActivity() {
  const [v, setV] = useState<StackMarketingInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<StackMarketingInput, StackMarketingOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mkt-stack-marketing', target: scoped.target },
  );

  // empresa, produto, ticket, publico resolved server-side from past submissions.
  const can = true;
  const current = showNew ? null : activity.latest;

  const toggleCanal = (c: string) => {
    setV((prev) => ({
      ...prev,
      canais_em_uso: prev.canais_em_uso.includes(c)
        ? prev.canais_em_uso.filter((x) => x !== c)
        : [...prev.canais_em_uso, c],
    }));
  };

  const submit = async () => {
    if (!can) return;
    try { await activity.submitAsync(v); setV(INITIAL); setShowNew(false); } catch { /* noop */ }
  };

  const { missing: preFlightMissing } = useActivityMissingPrereqs(PREREQS);
  const errorPrereqs = activity.error?.missingPrereqs ?? [];
  const prereqsToShow = errorPrereqs.length > 0 ? errorPrereqs : preFlightMissing;
  const hasMissingPrereqs = prereqsToShow.length > 0;
  const prereqMessage =
    errorPrereqs.length > 0
      ? activity.error?.message ?? ''
      : 'Para gerar essa atividade com qualidade, complete os pontos abaixo antes de enviar.';
  // The edge fn maps standardized fields to its own input-key names —
  // produto → produto_principal, publico → publico_descrito. Translate.
  const inlineFieldMap: Record<string, keyof StackMarketingInput> = {
    empresa: 'empresa',
    produto: 'produto_principal',
    publico: 'publico_descrito',
    ticket_medio: 'ticket_medio',
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Layers className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Stack de Marketing — Captação + Oferta Direta</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{
              empresa: v.empresa,
              produto: v.produto_principal,
              publico: v.publico_descrito,
              ticket_medio: v.ticket_medio,
            }}
            onInlineChange={(field, value) => {
              const bodyKey = inlineFieldMap[field] ?? field;
              setV({ ...v, [bodyKey]: value } as StackMarketingInput);
            }}
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              O Maestro mapeia o stack ideal (atual vs recomendado) para captação de leads,
              isca digital, oferta direta, automação, CRM e WhatsApp — com IAs específicas
              que ajudam em cada passo.
            </p>
            <div className="space-y-1">
              <label className="text-sm font-medium">Já usa IA no marketing?</label>
              <div className="flex gap-1.5">
                {[{ v: true, l: 'Sim' }, { v: false, l: 'Não' }].map((o) => {
                  const sel = v.ja_usa_ia === o.v;
                  return (
                    <button key={String(o.v)} type="button" onClick={() => setV({ ...v, ja_usa_ia: o.v })}
                      className={`inline-flex items-center px-3 h-9 rounded-md border text-sm font-semibold ${sel ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-primary/60'}`}>
                      {o.l}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Canais em uso hoje</label>
              <div className="flex flex-wrap gap-1.5">
                {CANAIS.map((c) => {
                  const sel = v.canais_em_uso.includes(c);
                  return (
                    <button key={c} type="button" onClick={() => toggleCanal(c)}
                      className={`inline-flex items-center px-3 h-8 rounded-full border text-sm font-semibold ${sel ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-primary/60'}`}>
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (<><Loader2 className="w-4 h-4 animate-spin" />Montando stack…</>) : (<><Sparkles className="w-4 h-4" />Enviar ao Maestro</>)}
              </Button>
            </div>
          </>
        )}

        {current && (
          <div className="space-y-6">
            {/* Diagnóstico */}
            <div className="rounded-lg border border-border bg-card px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">Diagnóstico atual</p>
              <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">{current.output?.diagnostico_atual}</p>
            </div>

            {/* Stack: Atual vs Ideal */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Stack ideal (atual vs recomendado)</p>
              <div className="space-y-2">
                {current.output?.stack_ideal?.map((s, i) => {
                  const style = PRIORITY_STYLE[s.prioridade];
                  return (
                    <article key={i} className="rounded-xl border border-border/60 bg-card p-4 flex flex-col md:flex-row md:items-start gap-3">
                      <div className="md:w-40 shrink-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Função</p>
                        <p className="text-sm font-bold text-foreground">{FUNCAO_LABEL[s.funcao]}</p>
                        <span className={`mt-1 inline-block text-[10px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded ${style.pill}`}>
                          {style.label}
                        </span>
                      </div>
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-md border border-border/50 bg-muted/30 px-3 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground flex items-center gap-1">
                            {s.ferramenta_atual ? <CheckCircle2 className="w-3 h-3 text-muted-foreground" /> : <Circle className="w-3 h-3 text-muted-foreground" />}
                            Atual
                          </p>
                          <p className="text-sm font-medium text-foreground/80">{s.ferramenta_atual ?? '—'}</p>
                        </div>
                        <div className="rounded-md border border-primary/30 bg-primary/[0.05] px-3 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Recomendado
                          </p>
                          <p className="text-sm font-semibold text-foreground">{s.ferramenta_recomendada}</p>
                        </div>
                        <p className="sm:col-span-2 text-[13px] text-foreground/80 leading-snug">
                          <span className="font-semibold text-foreground">Por quê:</span> {s.porque}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* IAs recomendadas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-border/60 bg-card p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">IAs para Captação</p>
                <ul className="space-y-1">
                  {current.output?.ias_captacao?.map((it, i) => (
                    <li key={i} className="text-sm flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                      <span className="text-foreground/90">{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-border/60 bg-card p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">IAs para Oferta Direta</p>
                <ul className="space-y-1">
                  {current.output?.ias_oferta_direta?.map((it, i) => (
                    <li key={i} className="text-sm flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                      <span className="text-foreground/90">{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Exemplos práticos */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Exemplos práticos</p>
              <ol className="space-y-1.5">
                {current.output?.exemplos_praticos?.map((ex, i) => (
                  <li key={i} className="rounded-md border border-border/60 bg-card px-3 py-2 text-sm flex items-start gap-2">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-black grid place-items-center">{i + 1}</span>
                    <span className="text-foreground/90">{ex}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Primeira ação */}
            <div className="rounded-xl border border-primary/40 bg-primary/[0.04] p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-primary mb-1">Primeira ação (próximos 7 dias)</p>
              <p className="text-base leading-relaxed text-foreground">{current.output?.primeira_acao}</p>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
