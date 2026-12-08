import { useState } from 'react';
import { Sparkles, Loader2, ShieldCheck, Circle, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import type { GovernancaIaInput, GovernancaIaOutput } from '@/integrations/supabase/maestro-types';
import { AdminRedoButton } from './shared/AdminRedoButton';

const ACTIVITY_KEY = 'ia-bloco-7-governanca-ia';

const OPCOES = [
  'Atendimento inicial', 'Propostas', 'Cobrança recorrente', 'Negociação comercial',
  'Atendimento a clientes premium', 'Reclamações', 'Criação de conteúdo',
  'Decisões estratégicas', 'Pós-venda', 'Suporte técnico',
  'Agendamento', 'FAQ', 'Follow-up pós-proposta', 'Crise de cliente',
];

const TONE: Record<GovernancaIaOutput['classificacoes'][number]['classificacao'], { bg: string; text: string; label: string }> = {
  verde: { bg: 'bg-emerald-500/15 border-emerald-500/40', text: 'text-emerald-400', label: 'Pode automatizar' },
  amarelo: { bg: 'bg-amber-500/15 border-amber-500/40', text: 'text-amber-400', label: 'Humano supervisiona' },
  vermelho: { bg: 'bg-rose-500/15 border-rose-500/40', text: 'text-rose-400', label: 'Não automatizar' },
};

export function GovernancaIaActivity() {
  const [selected, setSelected] = useState<string[]>([]);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<GovernancaIaInput, GovernancaIaOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-governanca-ia', target: scoped.target },
  );
  const can = selected.length >= 3;
  const current = showNew ? null : activity.latest;

  const submit = async () => { if (!can) return; try { await activity.submitAsync({ processos_desejados: selected }); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <ShieldCheck className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Governança de IA</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Marque os processos que você quer automatizar. O Maestro classifica cada um em <span className="text-emerald-400 font-semibold">verde</span> (pode automatizar), <span className="text-amber-400 font-semibold">amarelo</span> (humano supervisiona) ou <span className="text-rose-400 font-semibold">vermelho</span> (não automatizar).</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {OPCOES.map((o) => {
                const checked = selected.includes(o);
                return (
                  <label key={o} className={`group flex items-center gap-2.5 cursor-pointer rounded-lg border px-3 py-2.5 text-sm transition-all ${checked ? 'border-primary/50 bg-primary/10' : 'border-border bg-background hover:border-primary/40'}`}>
                    <input type="checkbox" checked={checked} onChange={() => setSelected((p) => checked ? p.filter((x) => x !== o) : [...p, o])} className="sr-only" />
                    <span className={`shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-md border ${checked ? 'bg-primary border-primary text-primary-foreground' : 'bg-background border-border'}`}>{checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}</span>
                    <span className="flex-1">{o}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{selected.length} processo{selected.length === 1 ? '' : 's'} marcado{selected.length === 1 ? '' : 's'}</span><Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className="space-y-2">
              {current.output?.classificacoes?.map((c, i) => {
                const t = TONE[c.classificacao];
                return (
                  <div key={i} className={`rounded-lg border ${t.bg} p-3 flex items-start gap-3`}>
                    <Circle className={`w-4 h-4 mt-0.5 shrink-0 ${t.text} fill-current`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap"><p className="font-semibold text-sm">{c.processo}</p><span className={`text-[10px] font-bold uppercase tracking-widest ${t.text}`}>{t.label}</span></div>
                      <p className="text-xs text-foreground/80 mt-1">{c.razao}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="rounded-lg border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Regra recomendada</p>
              <p className="text-sm italic leading-relaxed">{current.output?.regra_recomendada}</p>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
