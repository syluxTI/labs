import { useMemo, useState } from 'react';
import { Sparkles, Loader2, TrendingDown, Activity, AlertTriangle, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import type {
  ChurnRetencaoInput,
  ChurnRetencaoOutput,
  ChurnModeloNegocio,
  ChurnDiagnostico,
  ChurnTendenciaCohorts,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-8-churn-retencao';

const MODELO_OPTIONS: { value: ChurnModeloNegocio; label: string }[] = [
  { value: 'saas', label: 'SaaS — benchmark < 10% ao ano' },
  { value: 'consultoria', label: 'Consultoria recorrente — benchmark < 20% ao ano' },
  { value: 'b2c', label: 'Assinatura B2C — benchmark < 30% ao ano' },
  { value: 'outro', label: 'Outro modelo' },
];

const DIAGNOSTICO_OPTIONS: { value: ChurnDiagnostico; label: string; tone: string }[] = [
  { value: 'abaixo',    label: 'Abaixo do benchmark — saudável',       tone: 'bg-[#8BBF4A]/15 text-[#8BBF4A] border-[#8BBF4A]/40' },
  { value: 'no_limite', label: 'No limite do benchmark — atenção',     tone: 'bg-[#EF8219]/15 text-[#EF8219] border-[#EF8219]/40' },
  { value: 'acima',     label: 'Acima do benchmark — crítico',         tone: 'bg-primary/10 text-primary border-primary/40' },
];

const DIAGNOSTICO_BY_VALUE: Record<ChurnDiagnostico, (typeof DIAGNOSTICO_OPTIONS)[number]> =
  DIAGNOSTICO_OPTIONS.reduce((acc, o) => ({ ...acc, [o.value]: o }), {} as Record<ChurnDiagnostico, (typeof DIAGNOSTICO_OPTIONS)[number]>);

const TENDENCIA_OPTIONS: { value: ChurnTendenciaCohorts; label: string }[] = [
  { value: 'melhorando', label: 'Melhorando — retenção sobe a cada safra' },
  { value: 'estavel',    label: 'Estável — sem mudança significativa' },
  { value: 'piorando',   label: 'Piorando — retenção cai a cada safra' },
  { value: 'nao_sei',    label: 'Não sei / não medimos' },
];

function emptyState(): ChurnRetencaoInput {
  return {
    modelo_negocio: '' as ChurnModeloNegocio,
    base_ativa_inicio_mes: 0,
    clientes_perdidos_mes: 0,
    diagnostico_vs_benchmark: '' as ChurnDiagnostico,
    tendencia_cohorts: '' as ChurnTendenciaCohorts,
    causa_principal: '',
    acao_prioritaria: '',
    impacto_ltv_estimado_reais: 0,
  };
}

function formatPct(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '—';
  return `${v.toFixed(2).replace('.', ',')}%`;
}

function formatBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
}

interface LiveChurn {
  churn_mensal_pct: number;
  retencao_mensal_pct: number;
  churn_anual_projetado_pct: number;
}

function liveChurn(input: ChurnRetencaoInput): LiveChurn {
  const churnMensal =
    input.base_ativa_inicio_mes > 0
      ? (input.clientes_perdidos_mes / input.base_ativa_inicio_mes) * 100
      : 0;
  const retencaoMensal = churnMensal > 0 ? 100 - churnMensal : 0;
  const churnAnual = churnMensal * 12;
  return {
    churn_mensal_pct: churnMensal,
    retencao_mensal_pct: retencaoMensal,
    churn_anual_projetado_pct: churnAnual,
  };
}

export function ChurnRetencaoActivity() {
  const [state, setState] = useState<ChurnRetencaoInput>(emptyState);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ChurnRetencaoInput, ChurnRetencaoOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-churn-retencao', target: scoped.target },
  );

  const current = showNew ? null : activity.latest;
  const live = useMemo(() => liveChurn(state), [state]);

  const canSubmit =
    !!state.modelo_negocio &&
    state.base_ativa_inicio_mes > 0 &&
    state.clientes_perdidos_mes >= 0 &&
    !!state.diagnostico_vs_benchmark &&
    !!state.tendencia_cohorts &&
    state.causa_principal.trim().length >= 3 &&
    state.acao_prioritaria.trim().length >= 10;

  const setNum = (key: keyof ChurnRetencaoInput, value: string) => {
    const n = Number(value);
    setState((p) => ({ ...p, [key]: Number.isFinite(n) && n >= 0 ? n : 0 }));
  };

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync(state);
      setShowNew(false);
    } catch {
      /* noop */
    }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse">
        <div className="h-5 w-60 bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <TrendingDown className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Calcule seu churn e diagnostique a saúde da base
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Preencha os números do último mês. O Maestro calcula churn mensal, retenção e a
              projeção anual, posiciona o resultado contra o benchmark do seu modelo e registra a
              ação prioritária para o próximo trimestre.
            </p>

            {/* ───── Modelo + base ───── */}
            <div className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" />
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                  Modelo do negócio e base de clientes
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">Modelo do seu negócio</label>
                <Select
                  value={state.modelo_negocio || ''}
                  onValueChange={(v) => setState((p) => ({ ...p, modelo_negocio: v as ChurnModeloNegocio }))}
                  disabled={activity.isSubmitting}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o modelo…" />
                  </SelectTrigger>
                  <SelectContent>
                    {MODELO_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">Base ativa no início do mês</label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    value={state.base_ativa_inicio_mes || ''}
                    onChange={(e) => setNum('base_ativa_inicio_mes', e.target.value)}
                    placeholder="Ex.: 320"
                    disabled={activity.isSubmitting}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">Clientes perdidos no mês</label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    value={state.clientes_perdidos_mes || ''}
                    onChange={(e) => setNum('clientes_perdidos_mes', e.target.value)}
                    placeholder="Ex.: 12"
                    disabled={activity.isSubmitting}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="rounded-lg border border-border/60 bg-card px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">Churn mensal</span>
                  <span className="text-lg font-black text-foreground">{formatPct(live.churn_mensal_pct)}</span>
                </div>
                <div className="rounded-lg border border-border/60 bg-card px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">Retenção mensal</span>
                  <span className="text-lg font-black text-foreground">{formatPct(live.retencao_mensal_pct)}</span>
                </div>
                <div className="rounded-lg border border-border/60 bg-card px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">Churn anual proj.</span>
                  <span className="text-lg font-black text-foreground">{formatPct(live.churn_anual_projetado_pct)}</span>
                </div>
              </div>
            </div>

            {/* ───── Diagnóstico + tendência ───── */}
            <div className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-primary" />
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                  Diagnóstico e tendência
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">Diagnóstico vs. benchmark do seu modelo</label>
                <Select
                  value={state.diagnostico_vs_benchmark || ''}
                  onValueChange={(v) => setState((p) => ({ ...p, diagnostico_vs_benchmark: v as ChurnDiagnostico }))}
                  disabled={activity.isSubmitting}
                >
                  <SelectTrigger><SelectValue placeholder="Selecione o diagnóstico…" /></SelectTrigger>
                  <SelectContent>
                    {DIAGNOSTICO_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">Tendência entre safras (cohorts) nos últimos 3-6 meses</label>
                <Select
                  value={state.tendencia_cohorts || ''}
                  onValueChange={(v) => setState((p) => ({ ...p, tendencia_cohorts: v as ChurnTendenciaCohorts }))}
                  disabled={activity.isSubmitting}
                >
                  <SelectTrigger><SelectValue placeholder="Selecione a tendência…" /></SelectTrigger>
                  <SelectContent>
                    {TENDENCIA_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* ───── Causa + ação + impacto ───── */}
            <div className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                Causa, ação e impacto estimado
              </p>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">Principal causa de cancelamento identificada hoje</label>
                <Input
                  type="text"
                  maxLength={200}
                  value={state.causa_principal}
                  onChange={(e) => setState((p) => ({ ...p, causa_principal: e.target.value }))}
                  placeholder="Ex.: falta de onboarding, preço, concorrência…"
                  disabled={activity.isSubmitting}
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">Ação prioritária para reduzir o churn no próximo trimestre</label>
                <Textarea
                  rows={3}
                  value={state.acao_prioritaria}
                  onChange={(e) => setState((p) => ({ ...p, acao_prioritaria: e.target.value }))}
                  placeholder="O que será feito, por quem, em qual prazo?"
                  maxLength={800}
                  disabled={activity.isSubmitting}
                  className="resize-none bg-background text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Impacto estimado no LTV se o churn cair 1 ponto percentual (R$)
                </label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={state.impacto_ltv_estimado_reais || ''}
                  onChange={(e) => setNum('impacto_ltv_estimado_reais', e.target.value)}
                  placeholder="Ex.: 25000"
                  disabled={activity.isSubmitting}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analisando com IA…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Analisar com Maestro IA
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {current && current.output && (() => {
          const o = current.output;
          const diag = o.diagnostico_vs_benchmark ? DIAGNOSTICO_BY_VALUE[o.diagnostico_vs_benchmark] : null;
          return (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Churn mensal</p>
                  <p className="mt-1 text-2xl font-black text-foreground">{formatPct(o.churn_mensal_pct)}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                    {o.clientes_perdidos_mes} perdidos ÷ {o.base_ativa_inicio_mes} base
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Retenção mensal</p>
                  <p className="mt-1 text-2xl font-black text-foreground">{formatPct(o.retencao_mensal_pct)}</p>
                </div>
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Churn anual proj.</p>
                  <p className="mt-1 text-2xl font-black text-foreground">{formatPct(o.churn_anual_projetado_pct)}</p>
                  {diag && (
                    <span className={`mt-2 inline-block text-[10px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded-full border ${diag.tone}`}>
                      {diag.label}
                    </span>
                  )}
                </div>
              </div>

              {o.analise_retencao && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="w-4 h-4 text-primary" />
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Análise de retenção</p>
                  </div>
                  <ResponseMarkdown>{o.analise_retencao}</ResponseMarkdown>
                </div>
              )}

              {o.tacticas_recomendadas?.length > 0 && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Táticas recomendadas para o seu modelo</p>
                  <ol className="space-y-2">
                    {o.tacticas_recomendadas?.map((t, i) => (
                      <li key={i} className="flex gap-3 items-start">
                        <span className="shrink-0 w-6 h-6 rounded-md bg-primary text-primary-foreground text-xs font-black grid place-items-center">{i + 1}</span>
                        <p className="text-sm text-foreground/90 leading-relaxed">{t}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {o.proxima_metrica && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 flex items-start gap-3">
                  <Target className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Próxima métrica a medir semanalmente</p>
                    <p className="text-sm text-foreground/90 leading-relaxed">{o.proxima_metrica}</p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Causa principal (do aluno)</p>
                <p className="text-sm text-foreground/90 leading-relaxed">{o.causa_principal || '—'}</p>
              </div>

              <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Ação prioritária para o próximo trimestre (do aluno)</p>
                <p className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">{o.acao_prioritaria || '—'}</p>
              </div>

              {o.impacto_ltv_estimado_reais > 0 && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                    Impacto estimado no LTV (1pp de churn ↓)
                  </span>
                  <span className="text-lg font-black text-foreground">{formatBRL(o.impacto_ltv_estimado_reais)}</span>
                </div>
              )}

              <AdminRedoButton
                onRedo={() => {
                  setShowNew(true);
                  setState(emptyState());
                }}
                disabled={activity.isSubmitting}
                retriesLeft={activity.retriesLeft}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
}
