import { useState } from 'react';
import { Sparkles, Loader2, Magnet, Check, ClipboardCopy, Mail, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import type { IscaDigitalInput, IscaDigitalOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-5-isca-digital';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'empresa', label: 'Nome da empresa', placeholder: 'Ex: Acme Ltda', source: PROFILE_SOURCE },
  { field: 'publico', label: 'Público-alvo', placeholder: 'Ex: Pequenas empresas no setor de tecnologia', source: POSICIONAMENTO_SOURCE },
];
const FORMATOS: IscaDigitalInput['formato'][] = ['ebook', 'checklist', 'guia', 'aula', 'quiz', 'diagnostico'];

function Copy({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [c, setC] = useState(false);
  return (
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 1800); } catch { /* noop */ } }} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
      {c ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}{c ? 'Copiado' : label}
    </button>
  );
}

const INITIAL: IscaDigitalInput = { empresa: '', publico: '', problema: '', formato: 'ebook' };

export function IscaDigitalActivity() {
  const [v, setV] = useState<IscaDigitalInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<IscaDigitalInput, IscaDigitalOutput>(ACTIVITY_KEY, { functionName: 'maestro-activity-mkt-isca-digital', target: scoped.target });
  const { isMaestroAdmin } = useMaestroRole();
  // empresa, publico resolved server-side from past submissions.
  const can = v.problema.trim().length >= 10;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!can) return;
    try { await activity.submitAsync(v); setV(INITIAL); setShowNew(false); } catch { /* noop */ }
  };

  // Admin-only: force the missing-prereqs 400 so the inline-fill UI can be
  // verified without clearing real profile data. Server also gates on role.
  const simulateMissingPrereqs = async () => {
    try {
      await activity.submitAsync({
        ...v,
        problema: v.problema.trim() || 'teste de pre-requisitos',
        _test_missing_prereqs: true,
      } as IscaDigitalInput & { _test_missing_prereqs: true });
    } catch { /* surfaced via activity.error */ }
  };

  const { missing: preFlightMissing } = useActivityMissingPrereqs(PREREQS);
  const errorPrereqs = activity.error?.missingPrereqs ?? [];
  const prereqsToShow = errorPrereqs.length > 0 ? errorPrereqs : preFlightMissing;
  const hasMissingPrereqs = prereqsToShow.length > 0;
  const prereqMessage =
    errorPrereqs.length > 0
      ? activity.error?.message ?? ''
      : 'Para gerar essa isca com qualidade, complete os pontos abaixo antes de enviar.';

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Magnet className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Atividade — Isca Digital + Trilha de Nutrição</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{ empresa: v.empresa, publico: v.publico }}
            onInlineChange={(field, value) =>
              setV({ ...v, [field]: value } as IscaDigitalInput)
            }
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Descreva o problema principal que você resolve. O Maestro reaproveita sua empresa e público das atividades anteriores e gera a isca digital completa + os 3 primeiros emails da trilha de nutrição.</p>
            <div className="space-y-1"><label className="text-sm font-medium">Problema principal que você resolve</label><Textarea value={v.problema} onChange={(e) => setV({ ...v, problema: e.target.value })} rows={2} placeholder="Ex.: Empresários dependem de indicação e não conseguem prever o faturamento do mês." disabled={activity.isSubmitting} className="resize-none" /></div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Formato da isca</label>
              <div className="flex flex-wrap gap-1.5">
                {FORMATOS.map((f) => (
                  <button key={f} type="button" onClick={() => setV({ ...v, formato: f })} className={`px-3 h-8 rounded-full border text-sm font-semibold capitalize ${v.formato === f ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-foreground/30'}`}>{f}</button>
                ))}
              </div>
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
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Criando isca…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div className="rounded-lg border border-border/60 bg-muted/30 px-5 py-4">
              <div className="flex items-center justify-between mb-2"><p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Título da isca</p><Copy text={current.output?.titulo} /></div>
              <p className="text-lg font-bold text-foreground">{current.output?.titulo}</p>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Estrutura ({current.output?.estrutura?.length} tópicos)</p>
              <ol className="space-y-1 text-sm pl-5 list-decimal">{current.output?.estrutura?.map((t, i) => <li key={i}>{t}</li>)}</ol>
            </div>
            <div><p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Introdução</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.introducao}</ResponseMarkdown></div></div>
            <div><p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Conclusão + CTA</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.conclusao_cta}</ResponseMarkdown></div></div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Trilha de nutrição — 3 primeiros emails</p>
              <ol className="space-y-3">
                {current.output?.emails?.map((e) => (
                  <li key={e.numero} className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
                    <div className="flex items-center justify-between mb-1"><div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-primary" /><span className="text-sm font-bold uppercase tracking-widest text-primary">Email {e.numero}</span></div><Copy text={`Subject: ${e.subject}\n\n${e.body}\n\n${e.cta}`} label="Copiar email" /></div>
                    <p className="text-sm font-semibold text-foreground">{e.subject}</p>
                    <p className="text-sm italic text-foreground/65 mb-2">{e.preview}</p>
                    <div className="rounded-md bg-background border border-border px-3 py-2"><ResponseMarkdown>{e.body}</ResponseMarkdown></div>
                    <p className="text-sm text-primary font-medium mt-1.5">→ {e.cta}</p>
                  </li>
                ))}
              </ol>
            </div>
                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
