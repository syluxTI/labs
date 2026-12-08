import { useState } from 'react';
import { Sparkles, Loader2, BarChart3, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatBRL } from '@/lib/utils';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { RaioXPipelineInput, RaioXPipelineOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'ia-bloco-5-raio-x-pipeline';

const STAGES: Array<{ k: keyof Pick<RaioXPipelineInput, 'novo_lead' | 'contato_feito' | 'proposta_enviada' | 'negociacao' | 'fechamento'>; l: string }> = [
  { k: 'novo_lead', l: 'Novo Lead' },
  { k: 'contato_feito', l: 'Contato Feito' },
  { k: 'proposta_enviada', l: 'Proposta Enviada' },
  { k: 'negociacao', l: 'Negociação' },
  { k: 'fechamento', l: 'Fechamento' },
];

export function RaioXPipelineActivity() {
  const [v, setV] = useState<RaioXPipelineInput>({ novo_lead: 0, contato_feito: 0, proposta_enviada: 0, negociacao: 0, fechamento: 0, parados_7_dias: 0, ticket_medio: 0, taxa_fechamento: 0, crm_atual: '' });
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<RaioXPipelineInput, RaioXPipelineOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-raio-x-pipeline', target: scoped.target },
  );
  const can = v.ticket_medio > 0 && v.crm_atual.trim().length > 0;
  const current = showNew ? null : activity.latest;

  const submit = async () => { if (!can) return; try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <BarChart3 className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Raio-X do Pipeline</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Informe a distribuição do seu pipeline. O Maestro calcula leads em risco, receita potencial travada, etapa de maior vazamento e a próxima automação recomendada.</p>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leads por etapa</p>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                {STAGES.map((s) => (
                  <div key={s.k} className="space-y-1"><label className="text-xs font-medium">{s.l}</label><Input type="number" min={0} value={(v[s.k] as number) || ''} onChange={(e) => setV({ ...v, [s.k]: Number(e.target.value) || 0 })} /></div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1.5"><label className="text-sm font-medium">Parados há &gt;7 dias</label><Input type="number" min={0} value={v.parados_7_dias || ''} onChange={(e) => setV({ ...v, parados_7_dias: Number(e.target.value) || 0 })} /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Ticket médio (R$)</label><Input type="number" min={0} value={v.ticket_medio || ''} onChange={(e) => setV({ ...v, ticket_medio: Number(e.target.value) || 0 })} /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Taxa de fechamento (%)</label><Input type="number" min={0} max={100} value={v.taxa_fechamento || ''} onChange={(e) => setV({ ...v, taxa_fechamento: Number(e.target.value) || 0 })} /></div>
            </div>
            <div className="space-y-1.5"><label className="text-sm font-medium">CRM que você usa hoje</label><Input value={v.crm_atual} onChange={(e) => setV({ ...v, crm_atual: e.target.value })} placeholder="Ex.: Clint, Pipedrive, HubSpot, planilha…" /></div>
            <div className="flex justify-end"><Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/[0.04] p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-rose-400 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />Leads em risco</p><p className="mt-1 text-3xl font-black">{current.output?.leads_em_risco}</p></div>
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/[0.04] p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">Receita travada</p><p className="mt-1 text-3xl font-black">{formatBRL(current.output?.receita_potencial_travada)}</p></div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">Etapa com maior vazamento</p><p className="text-base font-semibold">{current.output?.etapa_maior_vazamento}</p></div>
            <div className="rounded-lg border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5"><p className="text-xs font-bold uppercase tracking-widest text-primary mb-1">Automação recomendada</p><p className="text-sm">{current.output?.acao_automatica_recomendada}</p></div>
            <div className="rounded-lg border border-destructive/30 bg-destructive/[0.06] p-4"><p className="text-xs font-bold uppercase tracking-widest text-destructive mb-1">Alerta de gestão</p><p className="text-sm italic">{current.output?.alerta_gestao}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div></div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
