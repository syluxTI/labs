import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Calculator, TrendingUp, Wallet, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import type {
  CacLtvFaixa,
  CacLtvInput,
  CacLtvOutput,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-8-cac-ltv';

const FAIXA_OPTIONS: { value: CacLtvFaixa; label: string; tone: string }[] = [
  { value: 'lt1',    label: '< 1 : 1 — quebra cedo',          tone: 'bg-primary/10 text-primary border-primary/40' },
  { value: '1to3',   label: '1 : 1 até 3 : 1 — margem apertada', tone: 'bg-[#EF8219]/15 text-[#EF8219] border-[#EF8219]/40' },
  { value: '3plus',  label: '3 : 1 ou mais — saudável',       tone: 'bg-[#8BBF4A]/15 text-[#8BBF4A] border-[#8BBF4A]/40' },
  { value: '5plus',  label: '5 : 1 ou mais — excelente',      tone: 'bg-[#8BBF4A]/20 text-[#8BBF4A] border-[#8BBF4A]/60' },
];

const FAIXA_BY_VALUE: Record<CacLtvFaixa, (typeof FAIXA_OPTIONS)[number]> =
  FAIXA_OPTIONS.reduce((acc, opt) => ({ ...acc, [opt.value]: opt }), {} as Record<CacLtvFaixa, (typeof FAIXA_OPTIONS)[number]>);

function emptyState(): CacLtvInput {
  return {
    investimento_mkt_vendas: 0,
    novos_clientes: 0,
    ticket_medio: 0,
    frequencia_compra_anual: 0,
    duracao_relacionamento_anos: 0,
  };
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatRatio(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  return `${value.toFixed(2).replace('.', ',')} : 1`;
}

interface LiveMath {
  cac: number;
  ltv: number;
  razao_ltv_cac: number;
}

function liveMath(input: CacLtvInput): LiveMath {
  const cac = input.novos_clientes > 0 ? input.investimento_mkt_vendas / input.novos_clientes : 0;
  const ltv = input.ticket_medio * input.frequencia_compra_anual * input.duracao_relacionamento_anos;
  const razao = cac > 0 ? ltv / cac : 0;
  return { cac, ltv, razao_ltv_cac: razao };
}

export function CacLtvActivity() {
  const [state, setState] = useState<CacLtvInput>(emptyState);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<CacLtvInput, CacLtvOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-cac-ltv', target: scoped.target },
  );

  const current = showNew ? null : activity.latest;

  const live = useMemo(() => liveMath(state), [state]);

  const canSubmit =
    state.investimento_mkt_vendas > 0 &&
    state.novos_clientes > 0 &&
    state.ticket_medio > 0 &&
    state.frequencia_compra_anual > 0 &&
    state.duracao_relacionamento_anos > 0;

  const setNum = (key: keyof CacLtvInput, value: string) => {
    const n = Number(value);
    setState((prev) => ({ ...prev, [key]: Number.isFinite(n) && n >= 0 ? n : 0 }));
  };

  // Keys that are always allowed regardless of mode (control + navigation).
  const ALWAYS_ALLOWED = new Set([
    'Backspace', 'Delete', 'Tab', 'Enter', 'Escape',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'Home', 'End', 'PageUp', 'PageDown',
  ]);

  const blockNonNumericKey = (
    e: React.KeyboardEvent<HTMLInputElement>,
    allowDecimal: boolean,
  ) => {
    // Allow Ctrl/Cmd combos (copy/paste/select-all) and the navigation keys.
    if (e.ctrlKey || e.metaKey || ALWAYS_ALLOWED.has(e.key)) return;
    // Single-char keys: only digits, and the decimal separator when allowed.
    if (e.key.length === 1) {
      const isDigit = e.key >= '0' && e.key <= '9';
      const isDecimal = allowDecimal && (e.key === '.' || e.key === ',');
      if (!isDigit && !isDecimal) e.preventDefault();
    }
  };

  const blockNonNumericPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    allowDecimal: boolean,
  ) => {
    const text = e.clipboardData.getData('text');
    const valid = allowDecimal
      ? /^\d+([.,]\d+)?$/.test(text.trim())
      : /^\d+$/.test(text.trim());
    if (!valid) e.preventDefault();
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
        <Calculator className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Calcule seus indicadores reais — CAC, LTV e razão LTV : CAC
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Preencha os números do último mês. O Maestro calcula CAC, LTV e a razão LTV : CAC,
              posiciona seu negócio na faixa correta da tabela e registra a implicação prática
              para a operação.
            </p>

            {/* ───── CAC ───── */}
            <div className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-primary" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                    CAC — Custo de Aquisição de Clientes
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Investimento ÷ Novos clientes no período
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Investimento em marketing + vendas no último mês (R$)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    inputMode="decimal"
                    value={state.investimento_mkt_vendas || ''}
                    onChange={(e) => setNum('investimento_mkt_vendas', e.target.value)}
                    onKeyDown={(e) => blockNonNumericKey(e, true)}
                    onPaste={(e) => blockNonNumericPaste(e, true)}
                    placeholder="Ex.: 50000"
                    disabled={activity.isSubmitting}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Novos clientes adquiridos no último mês
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={state.novos_clientes || ''}
                    onChange={(e) => setNum('novos_clientes', e.target.value)}
                    onKeyDown={(e) => blockNonNumericKey(e, false)}
                    onPaste={(e) => blockNonNumericPaste(e, false)}
                    placeholder="Ex.: 25"
                    disabled={activity.isSubmitting}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-border/60 bg-card px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  CAC
                </span>
                <span className="text-lg font-black text-foreground">
                  {live.cac > 0 ? formatBRL(live.cac) : '—'}
                </span>
              </div>
            </div>

            {/* ───── LTV ───── */}
            <div className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                    LTV — Lifetime Value
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Ticket médio × Frequência anual × Duração do relacionamento
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Ticket médio por venda (R$)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    inputMode="decimal"
                    value={state.ticket_medio || ''}
                    onChange={(e) => setNum('ticket_medio', e.target.value)}
                    onKeyDown={(e) => blockNonNumericKey(e, true)}
                    onPaste={(e) => blockNonNumericPaste(e, true)}
                    placeholder="Ex.: 500"
                    disabled={activity.isSubmitting}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Frequência de compra anual
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={0.1}
                    inputMode="decimal"
                    value={state.frequencia_compra_anual || ''}
                    onChange={(e) => setNum('frequencia_compra_anual', e.target.value)}
                    onKeyDown={(e) => blockNonNumericKey(e, true)}
                    onPaste={(e) => blockNonNumericPaste(e, true)}
                    placeholder="Ex.: 12"
                    disabled={activity.isSubmitting}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Duração média (anos)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={0.1}
                    inputMode="decimal"
                    value={state.duracao_relacionamento_anos || ''}
                    onChange={(e) => setNum('duracao_relacionamento_anos', e.target.value)}
                    onKeyDown={(e) => blockNonNumericKey(e, true)}
                    onPaste={(e) => blockNonNumericPaste(e, true)}
                    placeholder="Ex.: 3"
                    disabled={activity.isSubmitting}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-border/60 bg-card px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  LTV
                </span>
                <span className="text-lg font-black text-foreground">
                  {live.ltv > 0 ? formatBRL(live.ltv) : '—'}
                </span>
              </div>

              <div className="rounded-lg border-2 border-primary/50 bg-primary/[0.04] px-4 py-3 flex items-center justify-between">
                <div>
                  <span className="block text-xs font-bold uppercase tracking-[0.18em] text-primary">
                    Razão LTV : CAC
                  </span>
                  <span className="block text-[11px] text-muted-foreground mt-0.5">
                    O Maestro IA vai classificar a faixa e escrever a implicação prática.
                  </span>
                </div>
                <span className="text-lg font-black text-foreground">
                  {formatRatio(live.razao_ltv_cac)}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={submit}
                disabled={!canSubmit || activity.isSubmitting}
                className="gap-2"
              >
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
          const faixa = o.faixa ? FAIXA_BY_VALUE[o.faixa] : null;
          return (
            <div className="space-y-5">
              {o.alerta && (
                <div className="rounded-lg border-2 border-primary bg-primary/[0.05] p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-black uppercase tracking-widest text-primary mb-1">Alerta</p>
                    <p className="text-sm text-foreground leading-relaxed">{o.alerta}</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">CAC</p>
                  <p className="mt-1 text-2xl font-black text-foreground">{formatBRL(o.cac)}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                    {formatBRL(o.investimento_mkt_vendas)} ÷ {o.novos_clientes} clientes
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">LTV</p>
                  <p className="mt-1 text-2xl font-black text-foreground">{formatBRL(o.ltv)}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                    {formatBRL(o.ticket_medio)} × {o.frequencia_compra_anual}/ano × {o.duracao_relacionamento_anos} anos
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Razão LTV : CAC</p>
                  <p className="mt-1 text-2xl font-black text-foreground">{formatRatio(o.razao_ltv_cac)}</p>
                  {faixa && (
                    <span className={`mt-2 inline-block text-[10px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded-full border ${faixa.tone}`}>
                      {faixa.label}
                    </span>
                  )}
                </div>
              </div>

              {o.payback_meses > 0 && (
                <div className="rounded-lg border border-border/60 bg-card px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">Payback estimado do CAC</span>
                  <span className="text-sm font-bold text-foreground">{o.payback_meses.toFixed(1).replace('.', ',')} meses</span>
                </div>
              )}

              {o.diagnostico_estrategico && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-primary" />
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Diagnóstico estratégico</p>
                  </div>
                  <ResponseMarkdown>{o.diagnostico_estrategico}</ResponseMarkdown>
                </div>
              )}

              {o.prioridades_acao?.length > 0 && (
                <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Prioridades de ação — próximo trimestre</p>
                  <ol className="space-y-2">
                    {o.prioridades_acao?.map((p, i) => (
                      <li key={i} className="flex gap-3 items-start">
                        <span className="shrink-0 w-6 h-6 rounded-md bg-primary text-primary-foreground text-xs font-black grid place-items-center">{i + 1}</span>
                        <p className="text-sm text-foreground/90 leading-relaxed">{p}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="rounded-xl border border-border/60 bg-card px-5 py-4 space-y-1">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Implicação prática (do aluno)</p>
                <p className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">{o.implicacao_pratica || '—'}</p>
              </div>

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
