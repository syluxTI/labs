import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Calculator, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { ImpactoBrandingInput, ImpactoBrandingOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-9-impacto-branding';

interface FieldMeta {
  key: keyof Omit<ImpactoBrandingInput, 'nicho'>;
  label: string;
  suffix?: string;
  prefix?: string;
  placeholder?: string;
  hint?: string;
}

// nicho + ticket_medio are resolved server-side from past submissions.
const FIELDS: FieldMeta[] = [
  { key: 'cac',                 label: 'CAC — Custo por Aquisição',   prefix: 'R$', placeholder: '450', hint: 'Custo total para conquistar 1 cliente novo.' },
  { key: 'conversao_percent',   label: 'Taxa de conversão',             suffix: '%',  placeholder: '10',   hint: 'Lead → cliente.' },
  { key: 'ciclo_venda_dias',    label: 'Ciclo de venda',                suffix: 'dias', placeholder: '30', hint: 'Tempo médio do 1º contato ao fechamento.' },
  { key: 'indicacao_percent',   label: '% Clientes por indicação',      suffix: '%',  placeholder: '20',   hint: 'Dos novos clientes, quantos vêm por indicação.' },
  { key: 'ltv_12m',             label: 'LTV em 12 meses',               prefix: 'R$', placeholder: '12000', hint: 'Valor total gasto por cliente no 1º ano.' },
  { key: 'novos_clientes_mes',  label: 'Novos clientes por mês',        placeholder: '10', hint: 'Média atual.' },
];

function BRL(n: number): string {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

function MetricDelta({ current, ideal, suffix = '', prefix = '', invert = false }: { current: number; ideal: number; suffix?: string; prefix?: string; invert?: boolean }) {
  const diff = ideal - current;
  const improved = invert ? diff < 0 : diff > 0;
  const color = improved ? 'text-emerald-600' : diff === 0 ? 'text-muted-foreground' : 'text-destructive';
  const arrow = improved ? '↑' : diff === 0 ? '–' : '↓';
  return (
    <span className={`text-sm font-semibold ${color}`}>
      {arrow} {prefix}{Math.abs(diff).toLocaleString('pt-BR')}{suffix}
    </span>
  );
}

const EMPTY_VALUES = (): Record<string, string> => Object.fromEntries(FIELDS.map((f) => [f.key, '']));

export function ImpactoBrandingActivity() {
  const [values, setValues] = useState<Record<string, string>>(EMPTY_VALUES);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ImpactoBrandingInput, ImpactoBrandingOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-impacto-branding', target: scoped.target },
  );

  // nicho + ticket_medio are resolved server-side from past submissions.
  const canSubmit = useMemo(() => {
    return FIELDS.every((f) => {
      const n = Number(values[f.key]);
      return Number.isFinite(n) && n > 0;
    });
  }, [values]);

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const payload = {
      nicho: '',
      cac: Number(values.cac),
      ticket_medio: 0,
      conversao_percent: Number(values.conversao_percent),
      ciclo_venda_dias: Number(values.ciclo_venda_dias),
      indicacao_percent: Number(values.indicacao_percent),
      ltv_12m: Number(values.ltv_12m),
      novos_clientes_mes: Number(values.novos_clientes_mes),
    };
    try {
      await activity.submitAsync(payload);
      setValues(EMPTY_VALUES());
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Calculator className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Calculadora de Impacto de Branding
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Informe suas métricas atuais. O Maestro reaproveita o nicho e o ticket médio que você já
              contou antes, sugere um cenário ideal alcançável em 6 meses com investimento em
              branding — e mostra o <span className="font-semibold">impacto anual no faturamento</span> que isso representaria.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1">
                  <label className="text-sm font-medium text-foreground">{f.label}</label>
                  <div className="flex items-stretch rounded-md border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary">
                    {f.prefix && <span className="px-2 flex items-center text-sm text-muted-foreground bg-muted/50">{f.prefix}</span>}
                    <Input
                      type="number"
                      value={values[f.key] ?? ''}
                      onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      disabled={activity.isSubmitting}
                      className="border-0 rounded-none shadow-none focus-visible:ring-0 h-9"
                    />
                    {f.suffix && <span className="px-2 flex items-center text-sm text-muted-foreground bg-muted/50">{f.suffix}</span>}
                  </div>
                  {f.hint && <p className="text-sm text-muted-foreground italic">{f.hint}</p>}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {canSubmit ? 'Tudo pronto' : 'Preencha todas as métricas'}
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!canSubmit || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calculando impacto…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                )}
              </Button>
            </div>
            {activity.error && <p className="text-sm text-destructive">Não foi possível calcular. Tente novamente.</p>}
          </>
        )}

        {current && (
          <div className="space-y-5">
            {/* Faturamento hero */}
            {current.output && (
            <div className="rounded-2xl border-2 border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/30 px-6 py-5">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                <p className="text-sm font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
                  Impacto anual potencial
                </p>
              </div>
              <p className="text-3xl font-bold text-foreground mb-1">
                {current.output.impacto_anual > 0 ? '+ ' : ''}{BRL(current.output.impacto_anual)}
              </p>
              <p className="text-sm text-foreground/70">
                {BRL(current.output.faturamento_mensal_atual)}/mês atual →{' '}
                {BRL(current.output.faturamento_mensal_ideal)}/mês no cenário ideal · × 12 meses
              </p>
            </div>
            )}

            {/* Métricas atual vs ideal */}
            {current.output?.ideal && (
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Atual vs. Ideal em 6 meses
              </p>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/50 text-sm uppercase tracking-wide">
                      <th className="px-3 py-2 text-left">Métrica</th>
                      <th className="px-3 py-2 text-right">Atual</th>
                      <th className="px-3 py-2 text-right">Ideal</th>
                      <th className="px-3 py-2 text-right">Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {([
                      ['cac', 'CAC', 'R$', '', true],
                      ['conversao_percent', 'Conversão', '', '%', false],
                      ['ciclo_venda_dias', 'Ciclo venda', '', ' dias', true],
                      ['indicacao_percent', 'Indicação', '', '%', false],
                      ['ltv_12m', 'LTV 12m', 'R$', '', false],
                    ] as const).map(([key, label, prefix, suffix, invert]) => {
                      const a = (current.input as any)?.[key] as number;
                      const b = (current.output?.ideal as any)?.[key] as number;
                      return (
                        <tr key={key} className="bg-card">
                          <td className="px-3 py-2 text-foreground font-medium">{label}</td>
                          <td className="px-3 py-2 text-right text-foreground/80 tabular-nums">
                            {prefix === 'R$' ? prefix + ' ' + a?.toLocaleString('pt-BR') : a + (suffix ?? '')}
                          </td>
                          <td className="px-3 py-2 text-right text-foreground font-semibold tabular-nums">
                            {prefix === 'R$' ? prefix + ' ' + b?.toLocaleString('pt-BR') : b + (suffix ?? '')}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <MetricDelta current={a} ideal={b} prefix={prefix === 'R$' ? 'R$ ' : ''} suffix={suffix ?? ''} invert={invert} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {current.output?.ideal?.justificativa && (
                <p className="text-sm text-foreground/70 italic mt-2 px-1">
                  <span className="font-semibold not-italic">Justificativa:</span> {current.output?.ideal?.justificativa}
                </p>
              )}
            </div>
            )}

            {current.output?.narrative && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Leitura do Maestro</p>
                <div className="rounded-lg border border-border bg-card px-4 py-3">
                  <ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown>
                </div>
              </div>
            )}

            {current.output?.recomendacoes?.length > 0 && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Recomendações prioritárias</p>
                <ol className="space-y-2">
                  {current.output?.recomendacoes?.map((r, i) => (
                    <li key={i} className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 flex items-start gap-2 text-sm">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">{i + 1}</span>
                      <span className="leading-relaxed text-foreground/85">{r}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
