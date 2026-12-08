import { useState } from 'react';
import { Sparkles, Loader2, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { BlueprintAutomacaoInput, BlueprintAutomacaoOutput, BlueprintCanal, BlueprintDor } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'ia-bloco-3-blueprint-automacao';

const CANAIS: Array<{ k: BlueprintCanal; l: string }> = [
  { k: 'whatsapp', l: 'WhatsApp' }, { k: 'instagram', l: 'Instagram' },
  { k: 'site', l: 'Site' }, { k: 'crm', l: 'CRM' }, { k: 'email', l: 'E-mail' },
];
const DORES: Array<{ k: BlueprintDor; l: string }> = [
  { k: 'lead_sem_resposta', l: 'Lead sem resposta' },
  { k: 'follow_up_perdido', l: 'Follow-up perdido' },
  { k: 'vendas_lentas', l: 'Vendas lentas' },
  { k: 'pos_venda_inexistente', l: 'Pós-venda inexistente' },
  { k: 'time_sobrecarregado', l: 'Time sobrecarregado' },
];

export function BlueprintAutomacaoActivity() {
  const [v, setV] = useState<BlueprintAutomacaoInput>({
    leads_mensagens_semana: 0, horas_tarefas_repetitivas: 0, canal_principal: 'whatsapp', maior_dor: 'lead_sem_resposta',
  });
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<BlueprintAutomacaoInput, BlueprintAutomacaoOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-blueprint-automacao', target: scoped.target },
  );
  const can = v.leads_mensagens_semana > 0 && v.horas_tarefas_repetitivas > 0;
  const current = showNew ? null : activity.latest;

  const submit = async () => { if (!can) return; try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Workflow className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Blueprint de Automação</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">O Maestro monta um blueprint com passos ordenados (ferramenta + descrição + impacto esperado), stack recomendada e KPIs para 30 dias.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5"><label className="text-sm font-medium">Leads / mensagens por semana</label><Input type="number" min={0} value={v.leads_mensagens_semana || ''} onChange={(e) => setV({ ...v, leads_mensagens_semana: Number(e.target.value) || 0 })} /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Horas / semana em tarefas repetitivas</label><Input type="number" min={0} value={v.horas_tarefas_repetitivas || ''} onChange={(e) => setV({ ...v, horas_tarefas_repetitivas: Number(e.target.value) || 0 })} /></div>
            </div>
            <div className="space-y-1.5"><label className="text-sm font-medium">Canal principal</label>
              <div className="flex flex-wrap gap-1.5">{CANAIS.map((c) => (
                <button key={c.k} type="button" onClick={() => setV({ ...v, canal_principal: c.k })} className={`inline-flex items-center px-3 h-9 rounded-full border text-xs font-semibold ${v.canal_principal === c.k ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70'}`}>{c.l}</button>
              ))}</div>
            </div>
            <div className="space-y-1.5"><label className="text-sm font-medium">Maior dor hoje</label>
              <div className="flex flex-wrap gap-1.5">{DORES.map((d) => (
                <button key={d.k} type="button" onClick={() => setV({ ...v, maior_dor: d.k })} className={`inline-flex items-center px-3 h-9 rounded-full border text-xs font-semibold ${v.maior_dor === d.k ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70'}`}>{d.l}</button>
              ))}</div>
            </div>
            <div className="flex justify-end"><Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Montando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.08] via-card to-card p-5 text-center"><p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Blueprint</p><h3 className="text-xl md:text-2xl font-black">{current.output?.blueprint_titulo}</h3></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Passos</p>
              <ol className="space-y-3">
                {current.output?.passos?.map((p) => (
                  <li key={p.order} className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                    <div className="flex items-stretch"><div className="w-1 bg-primary shrink-0" />
                      <div className="flex-1 p-4">
                        <div className="flex items-center gap-2 mb-1"><span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold">{p.order}</span><span className="font-semibold text-sm">{p.titulo}</span><span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-foreground/80">{p.ferramenta}</span></div>
                        <p className="text-sm text-foreground/80 ml-8">{p.descricao}</p>
                        <p className="text-xs text-emerald-400 ml-8 mt-1 italic">→ {p.impacto_esperado}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Stack recomendada</p><div className="flex flex-wrap gap-1.5">{current.output?.stack_recomendada?.map((s, i) => <span key={i} className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{s}</span>)}</div></div>
              <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-2">Metas — primeiros 30 dias</p><ul className="space-y-1.5">{current.output?.metas_30_dias?.map((m, i) => <li key={i} className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-sm">{m}</li>)}</ul></div>
            </div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Ordem de implementação</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div></div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
