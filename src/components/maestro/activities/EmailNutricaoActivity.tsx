import { useState } from 'react';
import { Sparkles, Loader2, Mail, Check, ClipboardCopy, ImageIcon, Clock, BarChart3 } from 'lucide-react';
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
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { MissingPrereqsPanel } from './shared/MissingPrereqsPanel';
import type {
  EmailNutricaoInput,
  EmailNutricaoOutput,
  EmailTom,
  EmailObjetivo,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-5-email-nutricao';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'empresa', label: 'Nome da empresa', placeholder: 'Ex: Acme Ltda', source: PROFILE_SOURCE },
  { field: 'produto', label: 'Produto / serviço', placeholder: 'Ex: Consultoria de marketing para clínicas', source: PROFILE_SOURCE },
  { field: 'publico', label: 'Público-alvo', placeholder: 'Ex: Pequenas empresas no setor de tecnologia', source: POSICIONAMENTO_SOURCE },
];

const TONS: Array<{ v: EmailTom; l: string }> = [
  { v: 'consultivo', l: 'Consultivo' },
  { v: 'provocador', l: 'Provocador' },
  { v: 'empatico', l: 'Empático' },
  { v: 'direto', l: 'Direto' },
];

const OBJETIVOS: Array<{ v: EmailObjetivo; l: string }> = [
  { v: 'vender', l: 'Vender' },
  { v: 'aquecer', l: 'Aquecer' },
  { v: 'educar', l: 'Educar' },
  { v: 'reativar', l: 'Reativar' },
];

const INITIAL: EmailNutricaoInput = {
  empresa: '',
  produto: '',
  publico: '',
  tom_de_voz: 'consultivo',
  objetivo_da_sequencia: 'vender',
  oferta_final: '',
};

function CopyBtn({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [c, setC] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => { try { await navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 1800); } catch { /* noop */ } }}
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary"
    >
      {c ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
      {c ? 'Copiado' : label}
    </button>
  );
}

export function EmailNutricaoActivity() {
  const [v, setV] = useState<EmailNutricaoInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<EmailNutricaoInput, EmailNutricaoOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mkt-email-nutricao', target: scoped.target },
  );

  // empresa, produto, publico resolved server-side.
  const can = v.oferta_final.trim().length >= 10;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!can) return;
    try { await activity.submitAsync(v); setV(INITIAL); setShowNew(false); } catch { /* noop */ }
  };

  const { missing: preFlightMissing } = useActivityMissingPrereqs(PREREQS);
  const errorPrereqs = activity.error?.missingPrereqs ?? [];
  const prereqsToShow = errorPrereqs.length > 0 ? errorPrereqs : preFlightMissing;
  const hasMissingPrereqs = prereqsToShow.length > 0;
  const prereqMessage =
    errorPrereqs.length > 0
      ? activity.error?.message ?? ''
      : 'Para gerar essa sequência com qualidade, complete os pontos abaixo antes de enviar.';

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Mail className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Sequência de Emails de Nutrição</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{ empresa: v.empresa, produto: v.produto, publico: v.publico }}
            onInlineChange={(field, value) =>
              setV({ ...v, [field]: value } as EmailNutricaoInput)
            }
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              O Maestro monta 5 emails no seu tom de voz, cada um com assunto, preview, corpo pronto
              em markdown, CTA e horário de envio — além de um prompt de banner e métricas a acompanhar.
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium">Tom de voz</label>
                <div className="flex flex-wrap gap-1.5">
                  {TONS.map((t) => {
                    const sel = v.tom_de_voz === t.v;
                    return (
                      <button key={t.v} type="button" onClick={() => setV({ ...v, tom_de_voz: t.v })}
                        className={`inline-flex items-center px-3 h-8 rounded-full border text-sm font-semibold ${sel ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-primary/60'}`}>
                        {t.l}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Objetivo da sequência</label>
                <div className="flex flex-wrap gap-1.5">
                  {OBJETIVOS.map((o) => {
                    const sel = v.objetivo_da_sequencia === o.v;
                    return (
                      <button key={o.v} type="button" onClick={() => setV({ ...v, objetivo_da_sequencia: o.v })}
                        className={`inline-flex items-center px-3 h-8 rounded-full border text-sm font-semibold ${sel ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-primary/60'}`}>
                        {o.l}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Oferta final da sequência</label>
              <Textarea rows={2} value={v.oferta_final} onChange={(e) => setV({ ...v, oferta_final: e.target.value })} placeholder="Ex.: Consultoria de 90 dias por R$ 12.000, com 14 dias de garantia e diagnóstico gratuito de entrada." disabled={activity.isSubmitting} className="resize-none" />
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (<><Loader2 className="w-4 h-4 animate-spin" />Escrevendo 5 emails…</>) : (<><Sparkles className="w-4 h-4" />Enviar ao Maestro</>)}
              </Button>
            </div>
          </>
        )}

        {current && (
          <div className="space-y-6">
            {/* Timing */}
            <div className="rounded-xl border border-border/60 bg-card p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-primary" />
                Timing recomendado
              </p>
              <div className="flex flex-wrap gap-1.5">
                {current.output?.timing_recomendado?.map((t, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/25 text-primary px-3 py-1 text-xs font-semibold">
                    Email {i + 1} · {t}
                  </span>
                ))}
              </div>
            </div>

            {/* 5 emails */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">5 emails prontos</p>
              <ol className="space-y-3">
                {current.output?.emails?.map((em) => (
                  <li key={em.numero} className="rounded-xl border border-border/60 bg-card overflow-hidden">
                    <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border/40">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 w-7 h-7 rounded-lg bg-primary text-primary-foreground text-sm font-black grid place-items-center">{em.numero}</span>
                        <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground truncate">{em.horario_envio_sugerido}</span>
                      </div>
                      <CopyBtn text={`Assunto: ${em.assunto}\nPreview: ${em.preview}\n\n${em.corpo_markdown}\n\nCTA: ${em.cta}`} />
                    </header>
                    <div className="px-4 py-3 space-y-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Assunto</p>
                        <p className="text-sm font-bold text-foreground">{em.assunto}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Preview</p>
                        <p className="text-sm text-foreground/80 italic">{em.preview}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Corpo</p>
                        <div className="rounded-md border border-border bg-muted/30 dark:bg-muted/15 px-3 py-2 text-sm leading-relaxed text-foreground/90">
                          <ResponseMarkdown>{em.corpo_markdown}</ResponseMarkdown>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border/40">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/25 text-primary text-xs font-semibold px-2.5 py-0.5">
                          CTA: {em.cta}
                        </span>
                        <span className="text-xs text-muted-foreground italic">{em.objetivo_do_email}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Banner prompt */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5" />
                Prompt de banner (1200×600)
              </p>
              <div className="rounded-xl border border-border/60 bg-muted/30 dark:bg-muted/15 px-4 py-3 relative">
                <div className="absolute top-2 right-2">
                  <CopyBtn text={current.output?.banner_prompt} />
                </div>
                <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap pr-20">
                  {current.output?.banner_prompt}
                </p>
              </div>
            </div>

            {/* Métricas */}
            <div className="rounded-xl border border-border/60 bg-card p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <BarChart3 className="w-3.5 h-3.5 text-primary" />
                Métricas a acompanhar
              </p>
              <ul className="space-y-1">
                {current.output?.metricas_acompanhar?.map((m, i) => (
                  <li key={i} className="text-sm flex items-start gap-2">
                    <span className="mt-[7px] shrink-0 h-1.5 w-1.5 rounded-full bg-primary" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
