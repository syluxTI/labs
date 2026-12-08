import { useState } from 'react';
import { Sparkles, Loader2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { ProximaContratacaoInput, ProximaContratacaoOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-5-proxima-contratacao';

export function ProximaContratacaoActivity() {
  const [v, setV] = useState<ProximaContratacaoInput>({ cargo_urgente: '', o_que_fara: '', perfil_ideal: '', quando_contratar: '' });
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ProximaContratacaoInput, ProximaContratacaoOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-proxima-contratacao', target: scoped.target },
  );
  const can = Object.values(v).every((x) => x.trim().length >= 3);
  const current = showNew ? null : activity.latest;

  const submit = async () => { if (!can) return; try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <UserPlus className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Plano da Próxima Contratação</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Qual o cargo mais urgente? O Maestro empacota nome da função, missão, responsabilidades, perfil e urgência estratégica — pronto para um job description.</p>
            <div className="space-y-4">
              <div className="space-y-1.5"><label className="text-sm font-medium">Cargo mais urgente</label><Input value={v.cargo_urgente} onChange={(e) => setV({ ...v, cargo_urgente: e.target.value })} placeholder="Ex.: SDR, Closer, Gestor Comercial, CS…" /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">O que essa pessoa vai fazer</label><Textarea rows={3} value={v.o_que_fara} onChange={(e) => setV({ ...v, o_que_fara: e.target.value })} placeholder="Ex.: Qualificar 30 leads/semana, marcar reuniões para o closer, manter CRM atualizado…" /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Perfil comportamental ideal</label><Textarea rows={2} value={v.perfil_ideal} onChange={(e) => setV({ ...v, perfil_ideal: e.target.value })} placeholder="Ex.: Comunicador, disciplinado, curioso, confortável com métricas…" /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Quando contratar</label><Input value={v.quando_contratar} onChange={(e) => setV({ ...v, quando_contratar: e.target.value })} placeholder="Ex.: Próximos 30 dias, próximo trimestre…" /></div>
            </div>
            <div className="flex justify-end"><Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Montando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.08] via-card to-card p-6">
              <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Função</p>
              <h4 className="text-2xl font-black">{current.output?.nome_funcao ?? ''}</h4>
              <p className="mt-2 text-sm text-foreground/85"><span className="font-semibold">Missão:</span> {current.output?.missao_cargo ?? ''}</p>
            </div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Responsabilidades</p><ul className="space-y-1.5">{(current.output?.responsabilidades ?? []).map((r, i) => <li key={i} className="rounded-md bg-muted/30 border border-border/60 px-3 py-2 text-sm flex gap-2"><span className="text-primary">→</span>{r}</li>)}</ul></div>
            <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">Perfil ideal</p><p className="text-sm">{current.output?.perfil_ideal ?? ''}</p></div>
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/[0.04] p-4"><p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-1">Urgência estratégica</p><p className="text-sm">{current.output?.urgencia_estrategica ?? ''}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Próximos passos</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative ?? ''}</ResponseMarkdown></div></div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
