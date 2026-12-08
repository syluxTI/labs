import { useState } from 'react';
import { Sparkles, Loader2, Flame, ShieldCheck, Gift, Check, ClipboardCopy, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import {
  POSICIONAMENTO_SOURCE,
  PROFILE_SOURCE,
  useActivityMissingPrereqs,
  type PrereqSpec,
} from '@/hooks/maestro/useActivityPrereqs';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { MissingPrereqsPanel } from './shared/MissingPrereqsPanel';
import type { OfertaIrresistivelInput, OfertaIrresistivelOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-5-oferta-irresistivel';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'produto', label: 'Produto / serviço', placeholder: 'Ex: Consultoria de marketing para clínicas', source: PROFILE_SOURCE },
  { field: 'publico', label: 'Público-alvo', placeholder: 'Ex: Pequenas empresas no setor de tecnologia', source: POSICIONAMENTO_SOURCE },
  { field: 'dores', label: 'Dor principal do cliente', placeholder: 'Ex: Empresários dependem de indicação e não conseguem prever faturamento', source: PROFILE_SOURCE },
];

function CopyBtn({ text }: { text: string }) {
  const [c, setC] = useState(false);
  return (
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 1800); } catch { /* noop */ } }} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary">
      {c ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
      {c ? 'Copiado' : 'Copiar'}
    </button>
  );
}

export function OfertaIrresistivelActivity() {
  const [v, setV] = useState<OfertaIrresistivelInput>({
    produto: '', publico: '', dor_principal: '', transformacao: '', objecao_frequente: '', preco_atual: '',
  });
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<OfertaIrresistivelInput, OfertaIrresistivelOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-oferta-irresistivel', target: scoped.target },
  );
  const { isMaestroAdmin } = useMaestroRole();

  // produto, publico, dor_principal are resolved server-side from past
  // submissions — only transformacao, objecao_frequente, preco_atual remain.
  const canSubmit =
    v.transformacao.trim().length >= 3 &&
    v.objecao_frequente.trim().length >= 3 &&
    v.preco_atual.trim().length >= 3;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ }
  };

  // Admin-only: force the missing-prereqs 400 so the inline-fill UI can be
  // verified without clearing real profile data. Server also gates on role.
  const simulateMissingPrereqs = async () => {
    try {
      await activity.submitAsync({
        ...v,
        transformacao: v.transformacao.trim() || 'teste',
        objecao_frequente: v.objecao_frequente.trim() || 'teste',
        preco_atual: v.preco_atual.trim() || 'teste',
        _test_missing_prereqs: true,
      } as OfertaIrresistivelInput & { _test_missing_prereqs: true });
    } catch { /* surfaced via activity.error */ }
  };

  const { missing: preFlightMissing } = useActivityMissingPrereqs(PREREQS);
  const errorPrereqs = activity.error?.missingPrereqs ?? [];
  const prereqsToShow = errorPrereqs.length > 0 ? errorPrereqs : preFlightMissing;
  const hasMissingPrereqs = prereqsToShow.length > 0;
  const prereqMessage =
    errorPrereqs.length > 0
      ? activity.error?.message ?? ''
      : 'Para empacotar uma oferta forte, complete os pontos abaixo antes de enviar.';

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Flame className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Oferta Irresistível</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{
              produto: v.produto,
              publico: v.publico,
              dores: v.dor_principal,
              dor_principal: v.dor_principal,
            }}
            onInlineChange={(field, value) => {
              const bodyKey = field === 'dores' ? 'dor_principal' : field;
              setV({ ...v, [bodyKey]: value } as OfertaIrresistivelInput);
            }}
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Preencha os 3 campos abaixo. O Maestro usa o que você já contou em outras atividades (produto, público, dor) e empacota tudo como oferta (headline, value stack, bônus, garantia, ancoragem, CTA e cópia completa pronta para uma página de venda).
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Transformação prometida" value={v.transformacao} onChange={(x) => setV({ ...v, transformacao: x })} placeholder="Onde ele chega depois do seu produto" area />
              <Field label="Objeção frequente" value={v.objecao_frequente} onChange={(x) => setV({ ...v, objecao_frequente: x })} placeholder="Ex.: Não tenho tempo para aplicar" />
              <Field label="Preço atual" value={v.preco_atual} onChange={(x) => setV({ ...v, preco_atual: x })} placeholder="Ex.: R$ 4.800 à vista ou 12x R$ 480" />
            </div>
            <div className="flex justify-end items-center gap-2">
              {isMaestroAdmin && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={simulateMissingPrereqs}
                  disabled={activity.isSubmitting}
                  className="gap-2"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  Simular prereqs faltando (admin)
                </Button>
              )}
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Escrevendo…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/[0.08] via-card to-card p-6 text-center">
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-3">Headline</p>
              <h3 className="text-2xl md:text-3xl font-black tracking-tight leading-tight">{current.output?.headline}</h3>
              <p className="mt-3 text-base text-muted-foreground">{current.output?.sub_headline}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Value stack</p>
              <ul className="space-y-2">
                {(Array.isArray(current.output?.bullets_valor) ? current.output.bullets_valor : []).map((b, i) => (
                  <li key={i} className="rounded-lg border border-border bg-muted/30 px-4 py-3 flex gap-3">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <p className="text-sm">{b}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-2 flex items-center gap-1.5"><Gift className="w-3 h-3" />Bônus</p>
                <ul className="space-y-1.5">{(Array.isArray(current.output?.bonus) ? current.output.bonus : []).map((b, i) => <li key={i} className="rounded-md bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-sm">{b}</li>)}</ul>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-2 flex items-center gap-1.5"><ShieldCheck className="w-3 h-3" />Garantia</p>
                <div className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-sm">{current.output?.garantia}</div>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">Ancoragem de preço</p>
              <p className="text-sm">{current.output?.ancoragem_preco}</p>
            </div>
            <div className="rounded-xl border-2 border-primary bg-primary/10 px-5 py-4 text-center">
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-1">CTA principal</p>
              <p className="text-lg font-bold">{current.output?.cta_principal}</p>
            </div>
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Cópia completa (markdown)</p>
                <CopyBtn text={current.output?.copy_completa} />
              </div>
              <div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.copy_completa}</ResponseMarkdown></div>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, area }: { label: string; value: string; onChange: (x: string) => void; placeholder?: string; area?: boolean }) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      {area
        ? <Textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="resize-none" />
        : <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />}
    </div>
  );
}
