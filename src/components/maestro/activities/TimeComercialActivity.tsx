import { useState } from 'react';
import { Sparkles, Loader2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { TimeComercialInput, TimeComercialOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-5-time-comercial';

export function TimeComercialActivity() {
  const [v, setV] = useState<TimeComercialInput>({
    pessoas_vendas: 1, num_sdr: 0, num_closer: 0, num_pos_venda: 0,
    quem_qualifica: '', quem_fecha: '', quem_pos_venda: '', existe_gestor: false, maior_gargalo: '',
  });
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<TimeComercialInput, TimeComercialOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-time-comercial', target: scoped.target },
  );
  const can = v.quem_qualifica.trim() && v.quem_fecha.trim() && v.maior_gargalo.trim().length >= 5;
  const current = showNew ? null : activity.latest;

  const submit = async () => { if (!can) return; try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Users className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Diagnóstico do Time Comercial</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Como está o time comercial hoje? O Maestro identifica o gargalo principal, função ausente e prioridade imediata de estruturação a partir do tamanho e da composição do seu time.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5"><label className="text-sm font-medium">Pessoas em vendas (total)</label><Input type="number" min={0} value={v.pessoas_vendas || ''} onChange={(e) => setV({ ...v, pessoas_vendas: Number(e.target.value) || 0 })} /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Existe gestor comercial?</label>
                <div className="flex gap-2">{[{ k: true, l: 'Sim' }, { k: false, l: 'Não' }].map((o) => (
                  <button key={String(o.k)} type="button" onClick={() => setV({ ...v, existe_gestor: o.k })}
                    className={`flex-1 h-10 rounded-md border text-sm font-semibold ${v.existe_gestor === o.k ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70'}`}>{o.l}</button>
                ))}</div>
              </div>
            </div>
            <div className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Composição do time</p>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5"><label className="text-xs font-medium">SDR</label><Input type="number" min={0} value={v.num_sdr || ''} onChange={(e) => setV({ ...v, num_sdr: Number(e.target.value) || 0 })} /></div>
                <div className="space-y-1.5"><label className="text-xs font-medium">Closer</label><Input type="number" min={0} value={v.num_closer || ''} onChange={(e) => setV({ ...v, num_closer: Number(e.target.value) || 0 })} /></div>
                <div className="space-y-1.5"><label className="text-xs font-medium">Pós-venda / CS</label><Input type="number" min={0} value={v.num_pos_venda || ''} onChange={(e) => setV({ ...v, num_pos_venda: Number(e.target.value) || 0 })} /></div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5"><label className="text-sm font-medium">Quem qualifica leads?</label><Input value={v.quem_qualifica} onChange={(e) => setV({ ...v, quem_qualifica: e.target.value })} placeholder="Ex.: SDR contratado, o dono, ninguém…" /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Quem fecha vendas?</label><Input value={v.quem_fecha} onChange={(e) => setV({ ...v, quem_fecha: e.target.value })} placeholder="Ex.: Closer / o dono / vendedor sênior" /></div>
              <div className="space-y-1.5 md:col-span-2"><label className="text-sm font-medium">Quem cuida do pós-venda?</label><Input value={v.quem_pos_venda} onChange={(e) => setV({ ...v, quem_pos_venda: e.target.value })} placeholder="Ex.: CS dedicado, vendedor faz também, ninguém…" /></div>
              <div className="space-y-1.5 md:col-span-2"><label className="text-sm font-medium">Maior gargalo atual</label><Textarea rows={2} value={v.maior_gargalo} onChange={(e) => setV({ ...v, maior_gargalo: e.target.value })} placeholder="Ex.: Leads chegam mas ninguém qualifica direito, propostas demoram, CS não existe…" /></div>
            </div>
            <div className="flex justify-end"><Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/[0.04] p-4"><p className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-1">Principal gargalo</p><p className="text-sm">{current.output?.principal_gargalo}</p></div>
            {current.output?.funcao_ausente && <div className="rounded-lg border border-amber-500/40 bg-amber-500/[0.04] p-4"><p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-1">Função ausente</p><p className="text-sm">{current.output?.funcao_ausente}</p></div>}
            <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">Risco operacional</p><p className="text-sm">{current.output?.risco_operacional}</p></div>
            <div className="rounded-lg border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5"><p className="text-xs font-bold uppercase tracking-widest text-primary mb-1">Prioridade imediata</p><p className="text-base">{current.output?.prioridade_imediata}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura do Maestro</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div></div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
