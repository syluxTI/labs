import { useMemo, useState } from 'react';
import { Sparkles, Loader2, BookOpenCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  PlaybookDiagnosticoInput,
  PlaybookDiagnosticoOutput,
  PlaybookStatus,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-9-playbook-diagnostico';

const SECTIONS = [
  'ICP documentado',
  'Processo comercial / fases do funil',
  'Critérios de qualificação de lead',
  'Scripts de abordagem por canal',
  'Banco de objeções + respostas',
  'Régua de follow-up pós-proposta',
  'Modelo de proposta comercial',
  'Pipeline / CRM atualizado',
  'Metas e indicadores (individuais + time)',
  'Régua de pós-venda',
  'Onboarding de novos vendedores',
  'Políticas de desconto e negociação',
];

const STATUS_TONE: Record<PlaybookStatus, string> = {
  existe: 'bg-emerald-500 text-white border-emerald-400',
  parcial: 'bg-amber-500 text-white border-amber-400',
  nao_existe: 'bg-rose-500 text-white border-rose-400',
};
const STATUS_LABEL: Record<PlaybookStatus, string> = {
  existe: 'E', parcial: 'P', nao_existe: 'N',
};
const NIVEL_TONE: Record<PlaybookDiagnosticoOutput['nivel'], string> = {
  inexistente: 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/50',
  rascunho: 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/60',
  funcional: 'bg-gradient-to-br from-sky-400 to-blue-600 border-sky-300/60',
  vivo: 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60',
};

export function PlaybookDiagnosticoActivity() {
  const [items, setItems] = useState(SECTIONS.map((s) => ({ section: s, status: null as PlaybookStatus | null })));
  const [observacoes, setObservacoes] = useState('');
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<PlaybookDiagnosticoInput, PlaybookDiagnosticoOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-playbook-diagnostico', target: scoped.target },
  );

  const answered = useMemo(() => items.filter((i) => i.status !== null).length, [items]);
  const canSubmit = answered === items.length;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync({ items: items.map((i) => ({ section: i.section, status: i.status as PlaybookStatus })), observacoes: observacoes.trim() });
      setShowNew(false);
    } catch { /* noop */ }
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <BookOpenCheck className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Diagnóstico de Playbook</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Para cada seção, marque <strong>E</strong> (existe e está documentado), <strong>P</strong> (parcial, tem alguma coisa mas não organizado) ou <strong>N</strong> (não existe).
            </p>
            <div className="space-y-2">
              {items.map((it, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-2.5">
                  <p className="flex-1 text-sm">{it.section}</p>
                  <div className="flex gap-1.5 shrink-0">
                    {(['existe', 'parcial', 'nao_existe'] as PlaybookStatus[]).map((s) => (
                      <button key={s} type="button" onClick={() => setItems((p) => p.map((x, j) => j === i ? { ...x, status: s } : x))}
                        className={`w-9 h-9 rounded-md border-2 text-sm font-black transition-all ${it.status === s ? STATUS_TONE[s] + ' scale-110' : 'bg-background border-border text-muted-foreground hover:border-primary/50'}`}>
                        {STATUS_LABEL[s]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Observações (opcional)</label>
              <Textarea rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Contexto que ajude o Maestro a priorizar os próximos passos." />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{answered}/{items.length} seções marcadas</span>
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
              <div className="flex items-stretch">
                <div className="w-1.5 shrink-0 bg-primary" />
                <div className="flex-1 p-6 flex items-center gap-5 flex-col sm:flex-row">
                  <div className={`inline-flex flex-col items-center justify-center w-24 h-24 rounded-full border-2 text-white shadow-lg ${NIVEL_TONE[current.output?.nivel]}`}>
                    <span className="text-3xl font-black leading-none">{current.output?.score}</span>
                    <span className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-90">de 100</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Nível</p>
                    <h4 className="text-xl font-bold">{current.output?.nivel_label}</h4>
                  </div>
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-2">Gaps críticos</p>
              <ul className="space-y-1.5">
                {current.output?.gaps_criticos?.map((g, i) => <li key={i} className="rounded-md bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm">{g}</li>)}
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Próximos passos (30-60 dias)</p>
              <ol className="space-y-2">
                {current.output?.proximos_passos?.map((s, i) => (
                  <li key={i} className="rounded-lg border border-primary/25 bg-primary/5 px-4 py-3 flex gap-3">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold shrink-0">{i + 1}</span>
                    <p className="text-sm">{s}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura do Maestro</p>
              <div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
