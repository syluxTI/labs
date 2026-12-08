import { useState } from 'react';
import { Sparkles, Loader2, Megaphone, ImageIcon, Check, ClipboardCopy, Beaker } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import {
  POSICIONAMENTO_SOURCE,
  PROFILE_SOURCE,
  useActivityMissingPrereqs,
  type PrereqSpec,
} from '@/hooks/maestro/useActivityPrereqs';
import type {
  IaAnunciosInput,
  IaAnunciosObjetivo,
  IaAnunciosOutput,
  IaAnunciosPlataforma,
  AnuncioAngulo,
} from '@/integrations/supabase/maestro-types';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { MissingPrereqsPanel } from './shared/MissingPrereqsPanel';

const ACTIVITY_KEY = 'mkt-bloco-4-ia-anuncios';

const PREREQS: readonly PrereqSpec[] = [
  { field: 'empresa', label: 'Nome da empresa', placeholder: 'Ex: Acme Ltda', source: PROFILE_SOURCE },
  { field: 'produto', label: 'Produto / serviço', placeholder: 'Ex: Consultoria de marketing para clínicas', source: PROFILE_SOURCE },
  { field: 'publico', label: 'Público-alvo', placeholder: 'Ex: Pequenas empresas no setor de tecnologia', source: POSICIONAMENTO_SOURCE },
];

const OBJETIVOS: Array<{ v: IaAnunciosObjetivo; l: string }> = [
  { v: 'conversao', l: 'Conversão / vendas' },
  { v: 'leads', l: 'Leads' },
  { v: 'trafego', l: 'Tráfego / awareness' },
];

const PLATAFORMAS: Array<{ v: IaAnunciosPlataforma; l: string }> = [
  { v: 'meta', l: 'Meta Ads' },
  { v: 'google', l: 'Google Ads' },
  { v: 'tiktok', l: 'TikTok Ads' },
  { v: 'linkedin', l: 'LinkedIn Ads' },
];

const ANGULO_STYLE: Record<AnuncioAngulo, { pill: string; label: string }> = {
  dor:       { pill: 'bg-primary text-primary-foreground',       label: 'Dor' },
  desejo:    { pill: 'bg-[#8BBF4A] text-white',                  label: 'Desejo' },
  contraste: { pill: 'bg-[#EF8219] text-white',                  label: 'Contraste' },
};

const INITIAL: IaAnunciosInput = {
  empresa: '',
  produto: '',
  publico: '',
  objetivo_campanha: 'leads',
  plataforma: 'meta',
};

function hasValidOutput(o: unknown): o is IaAnunciosOutput {
  if (!o || typeof o !== 'object') return false;
  const x = o as Partial<IaAnunciosOutput>;
  return Array.isArray(x.segmentacao_sugerida)
    && Array.isArray(x.copy_anuncios)
    && Array.isArray(x.testes_ab)
    && Array.isArray(x.kpis_monitorar)
    && typeof x.image_prompt === 'string'
    && typeof x.orcamento_diario_sugerido === 'string';
}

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

export function IaAnunciosActivity() {
  const [v, setV] = useState<IaAnunciosInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<IaAnunciosInput, IaAnunciosOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mkt-ia-anuncios', target: scoped.target },
  );

  // empresa, produto, publico are resolved server-side from past submissions —
  // the user only picks the campaign objective and platform here.
  const can = true;
  const latestValid = activity.latest && hasValidOutput(activity.latest.output) ? activity.latest : null;
  const current = showNew ? null : latestValid;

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
      : 'Para gerar essa atividade com qualidade, complete os pontos abaixo antes de enviar.';

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Megaphone className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">IA nos Anúncios — Tráfego Pago</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && hasMissingPrereqs && (
          <MissingPrereqsPanel
            message={prereqMessage}
            prereqs={prereqsToShow}
            inlineValues={{ empresa: v.empresa, produto: v.produto, publico: v.publico }}
            onInlineChange={(field, value) =>
              setV({ ...v, [field]: value } as IaAnunciosInput)
            }
            onRetry={submit}
            isSubmitting={activity.isSubmitting}
          />
        )}
        {!current && !hasMissingPrereqs && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              O Maestro devolve segmentação, 3 variações de copy (dor / desejo / contraste), um
              prompt pronto para gerar a imagem da campanha, 3 testes A/B, KPIs e orçamento
              diário sugerido.
            </p>
            <div className="space-y-1">
              <label className="text-sm font-medium">Objetivo da campanha</label>
              <div className="flex flex-wrap gap-1.5">
                {OBJETIVOS.map((o) => {
                  const sel = v.objetivo_campanha === o.v;
                  return (
                    <button key={o.v} type="button" onClick={() => setV({ ...v, objetivo_campanha: o.v })}
                      className={`inline-flex items-center px-3 h-8 rounded-full border text-sm font-semibold ${sel ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-primary/60'}`}>
                      {o.l}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Plataforma</label>
              <div className="flex flex-wrap gap-1.5">
                {PLATAFORMAS.map((p) => {
                  const sel = v.plataforma === p.v;
                  return (
                    <button key={p.v} type="button" onClick={() => setV({ ...v, plataforma: p.v })}
                      className={`inline-flex items-center px-3 h-8 rounded-full border text-sm font-semibold ${sel ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-primary/60'}`}>
                      {p.l}
                    </button>
                  );
                })}
              </div>
            </div>
            {activity.error && (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {activity.error.message || 'Não foi possível gerar os anúncios. Tente novamente.'}
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Gerando anúncios…</>
                ) : (
                  <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>
                )}
              </Button>
            </div>
          </>
        )}

        {current && (
          <div className="space-y-6">
            {/* Segmentação */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Segmentação sugerida</p>
              <ul className="space-y-1.5">
                {current.output.segmentacao_sugerida.map((s, i) => (
                  <li key={i} className="rounded-md border border-border/60 bg-card px-3 py-2 text-sm flex items-start gap-2">
                    <span className="mt-[7px] shrink-0 h-1.5 w-1.5 rounded-full bg-primary" />
                    <span className="text-foreground/90">{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 3 copies */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">3 variações de copy</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {current.output.copy_anuncios.map((c, i) => {
                  const style = ANGULO_STYLE[c.angulo];
                  return (
                    <article key={i} className="rounded-xl border border-border/60 bg-card p-4 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className={`inline-block text-[10px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded ${style.pill}`}>
                          {style.label}
                        </span>
                        <CopyBtn text={`${c.titulo}\n\n${c.corpo}\n\nCTA: ${c.cta}`} label="Copy" />
                      </div>
                      <h4 className="text-sm font-bold text-foreground leading-snug">{c.titulo}</h4>
                      <p className="text-sm text-foreground/85 leading-relaxed">{c.corpo}</p>
                      <div className="mt-auto pt-2 border-t border-border/40">
                        <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">CTA</p>
                        <p className="text-sm font-semibold text-primary">{c.cta}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Image prompt */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5" />
                Prompt de imagem (pronto para Midjourney / DALL-E / Firefly)
              </p>
              <div className="rounded-xl border border-border/60 bg-muted/30 dark:bg-muted/15 px-4 py-3 relative">
                <div className="absolute top-2 right-2">
                  <CopyBtn text={current.output.image_prompt} />
                </div>
                <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap pr-20">
                  {current.output.image_prompt}
                </p>
              </div>
            </div>

            {/* A/B tests */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <Beaker className="w-3.5 h-3.5 text-primary" />
                Testes A/B sugeridos
              </p>
              <ol className="space-y-1.5">
                {current.output.testes_ab.map((t, i) => (
                  <li key={i} className="rounded-md border border-border/60 bg-card px-3 py-2 text-sm flex items-start gap-2">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-black grid place-items-center">{i + 1}</span>
                    <span className="text-foreground/90">{t}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* KPIs + orçamento */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-border/60 bg-card p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">KPIs a monitorar</p>
                <ul className="space-y-1">
                  {current.output.kpis_monitorar.map((k, i) => (
                    <li key={i} className="text-sm flex items-start gap-2">
                      <span className="mt-[7px] shrink-0 h-1.5 w-1.5 rounded-full bg-primary" />
                      <span>{k}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-primary/40 bg-primary/[0.04] p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Orçamento diário sugerido</p>
                <p className="text-sm leading-relaxed text-foreground">{current.output.orcamento_diario_sugerido}</p>
              </div>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
