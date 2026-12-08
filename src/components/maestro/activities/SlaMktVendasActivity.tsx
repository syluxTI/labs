import { useState } from 'react';
import { Sparkles, Loader2, FileText, Check, ClipboardCopy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { SlaMktVendasInput, SlaMktVendasOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-7-sla-mkt-vendas';

function CopyBtn({ text }: { text: string }) {
  const [c, setC] = useState(false);
  return <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 1800); } catch { /* noop */ } }} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary">{c ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ClipboardCopy className="w-3.5 h-3.5" />}{c ? 'Copiado' : 'Copiar'}</button>;
}

function buildDoc(o: SlaMktVendasOutput): string {
  return [
    '# SLA — Marketing ↔ Vendas',
    '',
    '## Definições',
    '',
    `**MQL:** ${o?.definicao_mql}`,
    '',
    `**SQL:** ${o?.definicao_sql}`,
    '',
    '## SLAs',
    '',
    `- **Tempo de resposta:** ${o?.sla_tempo_resposta}`,
    `- **Retorno do marketing:** ${o?.sla_taxa_retorno}`,
    '',
    '## Rotina de alinhamento',
    '',
    o?.rotina_alinhamento,
    '',
    '## Política de escalation',
    '',
    o?.escalation_policy,
    '',
    '## Leitura e próximos passos',
    '',
    o?.narrative,
  ].join('\n');
}

export function SlaMktVendasActivity() {
  const [v, setV] = useState<SlaMktVendasInput>({ volume_leads_mes: 0, criterio_mql_atual: '', criterio_sql_atual: '', tempo_resposta_atual: '', atrito_atual: '' });
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<SlaMktVendasInput, SlaMktVendasOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-sla-mkt-vendas', target: scoped.target },
  );
  const can = v.criterio_mql_atual.trim().length >= 3 && v.atrito_atual.trim().length >= 5;
  const current = showNew ? null : activity.latest;

  const submit = async () => { if (!can) return; try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <FileText className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">SLA Marketing ↔ Vendas</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">O Maestro devolve um SLA pronto para os dois times: definição de MQL/SQL, tempos de resposta, rituais de alinhamento, política de escalation e um documento em markdown pronto para compartilhar.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5"><label className="text-sm font-medium">Volume de leads / mês</label><Input type="number" min={0} value={v.volume_leads_mes || ''} onChange={(e) => setV({ ...v, volume_leads_mes: Number(e.target.value) || 0 })} /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">Tempo de resposta atual</label><Input value={v.tempo_resposta_atual} onChange={(e) => setV({ ...v, tempo_resposta_atual: e.target.value })} placeholder="Ex.: 4-6 horas, no próximo dia útil…" /></div>
              <div className="space-y-1.5 md:col-span-2"><label className="text-sm font-medium">Critério atual de MQL</label><Textarea rows={2} value={v.criterio_mql_atual} onChange={(e) => setV({ ...v, criterio_mql_atual: e.target.value })} placeholder="Como o marketing passa um lead para vendas hoje?" /></div>
              <div className="space-y-1.5 md:col-span-2"><label className="text-sm font-medium">Critério atual de SQL</label><Textarea rows={2} value={v.criterio_sql_atual} onChange={(e) => setV({ ...v, criterio_sql_atual: e.target.value })} placeholder="Quando um lead vira oportunidade real?" /></div>
              <div className="space-y-1.5 md:col-span-2"><label className="text-sm font-medium">Atrito principal entre os times</label><Textarea rows={2} value={v.atrito_atual} onChange={(e) => setV({ ...v, atrito_atual: e.target.value })} placeholder="Ex.: Vendas reclama de qualidade, mkt reclama de follow-up…" /></div>
            </div>
            <div className="flex justify-end"><Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Montando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4"><p className="text-xs font-bold uppercase tracking-widest text-primary mb-1">MQL</p><p className="text-sm">{current.output?.definicao_mql}</p></div>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4"><p className="text-xs font-bold uppercase tracking-widest text-primary mb-1">SQL</p><p className="text-sm">{current.output?.definicao_sql}</p></div>
              <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">SLA — Tempo de resposta</p><p className="text-sm">{current.output?.sla_tempo_resposta}</p></div>
              <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">SLA — Retorno MKT</p><p className="text-sm">{current.output?.sla_taxa_retorno}</p></div>
              <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">Rotina de alinhamento</p><p className="text-sm">{current.output?.rotina_alinhamento}</p></div>
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/[0.04] p-4"><p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-1">Escalation</p><p className="text-sm">{current.output?.escalation_policy}</p></div>
            </div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura + implementação</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div></div>
            {(() => { const doc = buildDoc(current.output); return (
            <div>
              <div className="flex items-center justify-between mb-2"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Documento completo (compartilhar com os times)</p><CopyBtn text={doc} /></div>
              <div className="rounded-lg border border-border bg-card px-4 py-3 max-h-[400px] overflow-auto"><ResponseMarkdown>{doc}</ResponseMarkdown></div>
            </div>
            ); })()}
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
