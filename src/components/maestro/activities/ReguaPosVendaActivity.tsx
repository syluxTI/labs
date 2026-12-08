import { useState } from 'react';
import { Sparkles, Loader2, MessageSquare, Phone, Mail, Building, Smartphone, HeartHandshake, Check, ClipboardCopy } from 'lucide-react';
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
import type { ReguaPosVendaInput, ReguaPosVendaOutput } from '@/integrations/supabase/maestro-types';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { MissingPrereqsPanel } from './shared/MissingPrereqsPanel';

const ACTIVITY_KEY = 'vendas-bloco-8-regua-pos-venda';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'produto', label: 'Produto / serviço', placeholder: 'Ex: Consultoria de marketing para clínicas', source: PROFILE_SOURCE },
  { field: 'ticket_medio', label: 'Ticket médio (R$)', placeholder: 'Ex: 4800', source: PROFILE_SOURCE },
];

const OBJETIVOS: Array<{ key: ReguaPosVendaInput['objetivo']; label: string }> = [
  { key: 'reducao_churn', label: 'Reduzir churn' },
  { key: 'upsell', label: 'Upsell' },
  { key: 'indicacao', label: 'Indicação' },
  { key: 'satisfacao', label: 'Satisfação' },
];
const CANAL_ICON: Record<ReguaPosVendaOutput['passos'][number]['canal'], typeof MessageSquare> = {
  whatsapp: MessageSquare,
  email: Mail,
  ligacao: Phone,
  presencial: Building,
  sms: Smartphone,
};

function CopyLine({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* noop */ } }} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
      {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <ClipboardCopy className="w-3 h-3" />}
      {copied ? 'Copiado' : 'Copiar'}
    </button>
  );
}

const INITIAL: ReguaPosVendaInput = {
  produto: '', ticket_medio: 0, ciclo_cliente_meses: 12, touchpoints_atuais: '', nps_atual: null, objetivo: 'satisfacao',
};

export function ReguaPosVendaActivity() {
  const [v, setV] = useState<ReguaPosVendaInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ReguaPosVendaInput, ReguaPosVendaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-regua-pos-venda', target: scoped.target },
  );

  // produto + ticket_medio are resolved server-side from past submissions.
  const canSubmit = v.touchpoints_atuais.trim().length >= 10;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ }
  };

  const { missing: preFlightMissing } = useActivityMissingPrereqs(PREREQS);
  const errorPrereqs = activity.error?.missingPrereqs ?? [];
  const prereqsToShow = errorPrereqs.length > 0 ? errorPrereqs : preFlightMissing;
  const hasMissingPrereqs = prereqsToShow.length > 0;
  const prereqMessage =
    errorPrereqs.length > 0
      ? activity.error?.message ?? ''
      : 'Para gerar essa régua com qualidade, complete os pontos abaixo antes de enviar.';

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <HeartHandshake className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Régua de Pós-Venda</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{ produto: v.produto, ticket_medio: String(v.ticket_medio || '') }}
            onInlineChange={(field, value) => {
              if (field === 'ticket_medio') setV({ ...v, ticket_medio: Number(value) || 0 });
              else setV({ ...v, [field]: value } as ReguaPosVendaInput);
            }}
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Descreva como é o relacionamento pós-compra hoje. O Maestro refina uma régua pronta para implementar, com canal, momento e mensagem prontos para copiar — reaproveitando o produto e ticket médio que você já contou antes.</p>
            <div className="space-y-1.5"><label className="text-sm font-medium">Objetivo principal</label>
              <div className="flex flex-wrap gap-1.5">{OBJETIVOS.map((o) => (
                <button key={o.key} type="button" onClick={() => setV({ ...v, objetivo: o.key })} className={`inline-flex items-center px-3 h-9 rounded-full border text-xs font-semibold ${v.objetivo === o.key ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70'}`}>{o.label}</button>
              ))}</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5"><label className="text-sm font-medium">Ciclo do cliente (meses)</label><Input type="number" min={1} value={v.ciclo_cliente_meses || ''} onChange={(e) => setV({ ...v, ciclo_cliente_meses: Number(e.target.value) || 12 })} /></div>
              <div className="space-y-1.5"><label className="text-sm font-medium">NPS atual (0-100)</label><Input type="number" min={0} max={100} value={v.nps_atual ?? ''} onChange={(e) => setV({ ...v, nps_atual: e.target.value ? Number(e.target.value) : null })} placeholder="opcional" /></div>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Como é a régua hoje?</label>
              <Textarea rows={3} value={v.touchpoints_atuais} onChange={(e) => setV({ ...v, touchpoints_atuais: e.target.value })} placeholder="Ex.: Depois da compra mandamos um email de boas-vindas e uma pesquisa de satisfação 30 dias depois, só isso." />
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Montando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Régua refinada</p>
              <ol className="relative border-l-2 border-border/60 ml-2 space-y-4">
                {current.output?.passos?.map((p, i) => {
                  const Icon = CANAL_ICON[p.canal] ?? MessageSquare;
                  return (
                    <li key={i} className="pl-5 relative">
                      <span className="absolute -left-[11px] top-1 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-black flex items-center justify-center">{i + 1}</span>
                      <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold uppercase tracking-widest text-primary">{p.momento}</span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground"><Icon className="w-3 h-3" />{p.canal}</span>
                        </div>
                        <p className="text-sm font-medium">{p.acao}</p>
                        <div className="rounded-md bg-background border border-border/60 px-3 py-2 flex items-start justify-between gap-3">
                          <p className="text-sm text-foreground/85 whitespace-pre-wrap flex-1">{p.mensagem_exemplo}</p>
                          <CopyLine text={p.mensagem_exemplo} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-2">KPIs para acompanhar</p>
                <ul className="space-y-1.5">{current.output?.kpis?.map((k, i) => <li key={i} className="text-sm text-foreground/85 flex gap-2"><span className="text-emerald-500">✓</span>{k}</li>)}</ul>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">Riscos</p>
                <ul className="space-y-1.5">{current.output?.riscos?.map((r, i) => <li key={i} className="text-sm text-foreground/85 flex gap-2"><span className="text-amber-500">⚠</span>{r}</li>)}</ul>
              </div>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
