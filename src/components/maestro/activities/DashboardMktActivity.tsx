import { useState } from 'react';
import { Sparkles, Loader2, LineChart, AlertTriangle, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
  DashboardMktInput,
  DashboardMktOutput,
  DashboardEsforco,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-7-dashboard';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'empresa', label: 'Nome da empresa', placeholder: 'Ex: Acme Ltda', source: PROFILE_SOURCE },
  { field: 'ticket_medio', label: 'Ticket médio (R$)', placeholder: 'Ex: 4800', source: PROFILE_SOURCE },
];

const INITIAL: DashboardMktInput = {
  empresa: '',
  leads_ultimos_30_dias: 0,
  custo_total: 0,
  conversao_lead_venda: 0,
  ticket_medio: 0,
  principais_canais: '',
  principal_gargalo_percebido: '',
};

const CTR_STYLE: Record<DashboardMktOutput['ctr_estimado'], { bg: string; label: string }> = {
  saudavel: { bg: 'bg-[#8BBF4A]', label: 'Saudável' },
  atencao: { bg: 'bg-[#EF8219]', label: 'Atenção' },
  critico: { bg: 'bg-primary', label: 'Crítico' },
};

const ESFORCO_STYLE: Record<DashboardEsforco, { pill: string; label: string }> = {
  baixo:  { pill: 'bg-[#8BBF4A]/15 text-[#8BBF4A] border-[#8BBF4A]/40',  label: 'Baixo' },
  medio:  { pill: 'bg-[#EF8219]/15 text-[#EF8219] border-[#EF8219]/40',  label: 'Médio' },
  alto:   { pill: 'bg-primary/10 text-primary border-primary/40',         label: 'Alto' },
};

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value);
}

export function DashboardMktActivity() {
  const [v, setV] = useState<DashboardMktInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<DashboardMktInput, DashboardMktOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mkt-dashboard', target: scoped.target },
  );

  // empresa and ticket_medio are resolved server-side from past submissions —
  // we only collect the current-month funnel numbers here.
  const can =
    v.leads_ultimos_30_dias > 0 &&
    v.custo_total > 0 &&
    v.principais_canais.trim().length >= 3 &&
    v.principal_gargalo_percebido.trim().length >= 10;
  const current = showNew ? null : activity.latest;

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

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <LineChart className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Dashboard de Marketing — Ajustes 7 Dias</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{ empresa: v.empresa, ticket_medio: String(v.ticket_medio || '') }}
            onInlineChange={(field, value) => {
              if (field === 'ticket_medio') setV({ ...v, ticket_medio: Number(value) || 0 });
              else setV({ ...v, [field]: value } as DashboardMktInput);
            }}
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Entre com os últimos 30 dias de marketing. O Maestro calcula CPL, identifica se o
              gargalo percebido está confirmado e devolve 3-5 ajustes prioritários para a
              próxima semana.
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium">Leads — últimos 30 dias</label>
                <Input type="number" min={0} value={v.leads_ultimos_30_dias || ''} onChange={(e) => setV({ ...v, leads_ultimos_30_dias: Number(e.target.value) || 0 })} placeholder="Ex.: 180" disabled={activity.isSubmitting} />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Custo total de marketing (R$)</label>
                <Input type="number" min={0} value={v.custo_total || ''} onChange={(e) => setV({ ...v, custo_total: Number(e.target.value) || 0 })} placeholder="Ex.: 8000" disabled={activity.isSubmitting} />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Conversão lead → venda (%)</label>
                <Input type="number" min={0} max={100} step={0.1} value={v.conversao_lead_venda || ''} onChange={(e) => setV({ ...v, conversao_lead_venda: Number(e.target.value) || 0 })} placeholder="Ex.: 12" disabled={activity.isSubmitting} />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Principais canais (lista curta)</label>
              <Input value={v.principais_canais} onChange={(e) => setV({ ...v, principais_canais: e.target.value })} placeholder="Ex.: Meta Ads + Google Ads + Instagram orgânico" disabled={activity.isSubmitting} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Qual o seu gargalo percebido?</label>
              <Textarea rows={2} value={v.principal_gargalo_percebido} onChange={(e) => setV({ ...v, principal_gargalo_percebido: e.target.value })} placeholder="Ex.: CPL alto e poucos leads qualificados vindo do Google." disabled={activity.isSubmitting} className="resize-none" />
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (<><Loader2 className="w-4 h-4 animate-spin" />Analisando números…</>) : (<><Sparkles className="w-4 h-4" />Enviar ao Maestro</>)}
              </Button>
            </div>
          </>
        )}

        {current && (
          <div className="space-y-6">
            {/* Alerta crítico */}
            {current.output?.alerta_critico && (
              <div className="rounded-lg border-2 border-primary bg-primary/[0.05] p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-primary mb-1">Alerta crítico</p>
                  <p className="text-sm text-foreground leading-relaxed">{current.output?.alerta_critico}</p>
                </div>
              </div>
            )}

            {/* Métricas hero */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-border/60 bg-card p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">CPL atual</p>
                <p className="mt-1 text-2xl font-black text-foreground">{formatBRL(current.output?.cpl_atual)}</p>
                <p className="mt-1 text-[11px] text-muted-foreground leading-snug">{current.output?.cpl_benchmark}</p>
              </div>
              <div className="rounded-xl border border-border/60 bg-card p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Saúde da conversão</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className={`inline-block text-[10px] font-black uppercase tracking-[0.18em] text-white px-2 py-0.5 rounded ${CTR_STYLE[current.output?.ctr_estimado]?.bg}`}>
                    {CTR_STYLE[current.output?.ctr_estimado]?.label}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground leading-snug">Baseada em conversão lead→venda</p>
              </div>
              <div className="rounded-xl border border-border/60 bg-card p-4 md:col-span-1 sm:col-span-3 lg:col-span-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Gargalo confirmado</p>
                <p className="mt-1 text-sm font-semibold text-foreground leading-snug">{current.output?.gargalo_confirmado}</p>
              </div>
            </div>

            {/* Diagnóstico */}
            <div className="rounded-lg border border-border bg-card px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">Diagnóstico</p>
              <ResponseMarkdown>{current.output?.diagnostico}</ResponseMarkdown>
            </div>

            {/* Ajustes 7 dias */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-primary" />
                Ajustes para os próximos 7 dias
              </p>
              <ol className="space-y-2">
                {current.output?.ajustes_7_dias?.map((a, i) => {
                  const style = ESFORCO_STYLE[a.esforco];
                  return (
                    <li key={i} className="rounded-xl border border-border/60 bg-card p-4 flex gap-3 items-start">
                      <span className="shrink-0 w-7 h-7 rounded-lg bg-primary text-primary-foreground text-sm font-black grid place-items-center">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h4 className="text-sm font-bold text-foreground leading-snug">{a.acao}</h4>
                          <span className={`shrink-0 text-[10px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded-full border ${style.pill}`}>
                            {style.label}
                          </span>
                        </div>
                        <p className="text-sm text-foreground/80 leading-snug">
                          <span className="font-semibold text-foreground">Impacto:</span> {a.impacto_esperado}
                        </p>
                        <p className="text-sm text-foreground/80 leading-snug">
                          <span className="font-semibold text-foreground">Quem:</span> {a.quem_executa}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* KPIs semana */}
            <div className="rounded-xl border border-border/60 bg-card p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">KPIs da semana</p>
              <ul className="space-y-1">
                {current.output?.kpis_semana?.map((k, i) => (
                  <li key={i} className="text-sm flex items-start gap-2">
                    <span className="mt-[7px] shrink-0 h-1.5 w-1.5 rounded-full bg-primary" />
                    <span>{k}</span>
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
