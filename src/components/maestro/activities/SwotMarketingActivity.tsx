import { useEffect, useState } from 'react';
import {
  Sparkles,
  Loader2,
  Grid,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Compass,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { useMaestroProfileContext } from '@/hooks/maestro/useMaestroProfileContext';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { ChipInput } from './shared/ChipInput';
import type { SwotInput, SwotOutput, SwotQuadrant } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-3-swot';
const MIN_CONTEXT_LEN = 10;
const MIN_ITEM_LEN = 3;
const MAX_ITEM_LEN = 200;
const MAX_ITEMS_PER_QUADRANT = 10;

interface QuadrantDef {
  key: SwotQuadrant;
  label: string;
  sublabel: string;
  hint: string;
  example: string;
  Icon: LucideIcon;
  inputTone: string;
  headerBg: string;
  headerText: string;
  headerSub: string;
  dot: string;
}

const QUADRANT_TONE = {
  inputTone: 'bg-muted border-border',
  headerBg: 'bg-muted',
  headerText: 'text-foreground',
  headerSub: 'text-foreground/70',
  dot: 'bg-foreground',
};

const QUADRANTS: QuadrantDef[] = [
  {
    key: 'forcas',
    label: 'Forças',
    sublabel: 'Interno +',
    hint: 'O que você faz melhor que a concorrência.',
    example: 'Ex.: equipe técnica sênior',
    Icon: TrendingUp,
    ...QUADRANT_TONE,
  },
  {
    key: 'fraquezas',
    label: 'Fraquezas',
    sublabel: 'Interno −',
    hint: 'Gaps internos que atrapalham resultados.',
    example: 'Ex.: onboarding manual e lento',
    Icon: TrendingDown,
    ...QUADRANT_TONE,
  },
  {
    key: 'oportunidades',
    label: 'Oportunidades',
    sublabel: 'Externo +',
    hint: 'Tendências de mercado que podem te favorecer.',
    example: 'Ex.: LGPD aumentou a demanda',
    Icon: Compass,
    ...QUADRANT_TONE,
  },
  {
    key: 'ameacas',
    label: 'Ameaças',
    sublabel: 'Externo −',
    hint: 'Riscos externos que podem te impactar.',
    example: 'Ex.: novos concorrentes low-cost',
    Icon: ShieldAlert,
    ...QUADRANT_TONE,
  },
];

function emptyInput(): SwotInput {
  return { contexto: '', forcas: [], fraquezas: [], oportunidades: [], ameacas: [] };
}

// Legacy submissions stored each quadrant as a string; accept both shapes at render time.
function asList(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string');
  if (typeof v === 'string') return v.split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
  return [];
}

export function SwotMarketingActivity() {
  const [values, setValues] = useState<SwotInput>(emptyInput);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<SwotInput, SwotOutput>(ACTIVITY_KEY, { functionName: 'maestro-activity-mkt-swot', target: scoped.target });

  // Pre-fill the "Contexto do negócio" input from the user's profile —
  // company name, segment, and main product — so they don't retype data
  // they already entered at enrollment / editar-dados. If the user has
  // already typed something we don't override.
  const { data: profile } = useMaestroProfileContext();
  useEffect(() => {
    if (!profile) return;
    setValues((current) => {
      if (current.contexto.trim()) return current;
      const parts = [profile.empresa, profile.nicho, profile.produto].filter((p) => p && p.trim());
      if (parts.length === 0) return current;
      return { ...current, contexto: parts.join(' — ') };
    });
  }, [profile]);

  const contextoLen = values.contexto.trim().length;
  const contextoValid = contextoLen >= MIN_CONTEXT_LEN;
  const canSubmit = contextoValid && QUADRANTS.every((q) => values[q.key].length >= 1);
  const missingQuadrants = QUADRANTS.filter((q) => values[q.key].length === 0).map((q) => q.label);
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync(values);
      setValues(emptyInput());
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border">
        <Grid className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Atividade — SWOT aplicada ao Marketing</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground leading-relaxed">
              Preencha os 4 quadrantes + contexto do negócio. Adicione <span className="font-semibold">1 item por vez</span> pressionando Enter ou vírgula — cada entrada vira uma mini card. O Maestro analisa cada quadrante e gera 5 metas SMART de marketing para os próximos 6 meses.
            </p>

            <div className="rounded-lg border border-border bg-muted px-4 py-3">
              <p className="text-sm font-semibold text-foreground mb-1">Requisitos mínimos</p>
              <ul className="text-sm text-muted-foreground space-y-0.5 list-disc pl-5">
                <li>
                  Contexto: <span className="font-medium text-foreground">pelo menos {MIN_CONTEXT_LEN} caracteres</span>
                </li>
                <li>
                  Cada quadrante: <span className="font-medium text-foreground">no mínimo 1 item</span> (até {MAX_ITEMS_PER_QUADRANT})
                </li>
                <li>
                  Cada item: entre <span className="font-medium text-foreground">{MIN_ITEM_LEN} e {MAX_ITEM_LEN} caracteres</span>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Contexto do negócio</label>
              <Input
                value={values.contexto}
                onChange={(e) => setValues((p) => ({ ...p, contexto: e.target.value }))}
                placeholder="Ex.: Consultoria de gestão comercial para empresas de serviços, 5 anos de mercado…"
                disabled={activity.isSubmitting}
                className="bg-background"
              />
              <p className={`text-sm font-bold ${contextoValid ? 'text-muted-foreground' : 'text-destructive'}`}>
                Mínimo {MIN_CONTEXT_LEN} caracteres. {contextoLen}/{MIN_CONTEXT_LEN}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {QUADRANTS.map((q) => {
                const Icon = q.Icon;
                return (
                  <div key={q.key} className={`rounded-lg border px-4 py-3 ${q.inputTone}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="w-4 h-4 text-foreground" />
                      <p className="font-semibold text-sm text-foreground">{q.label}</p>
                      <span className="ml-auto text-sm font-medium text-muted-foreground">{q.sublabel}</span>
                    </div>
                    <p className="text-sm font-bold text-foreground mb-2">{q.hint}</p>
                    <ChipInput
                      values={values[q.key]}
                      onChange={(next) => setValues((p) => ({ ...p, [q.key]: next }))}
                      placeholder="Adicionar outro…"
                      emptyPlaceholder={q.example}
                      disabled={activity.isSubmitting}
                      maxItems={MAX_ITEMS_PER_QUADRANT}
                      maxItemLength={MAX_ITEM_LEN}
                      minItemLength={MIN_ITEM_LEN}
                    />
                    <p className={`text-sm font-bold mt-1 ${values[q.key].length === 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                      Enter ou vírgula para adicionar · {MIN_ITEM_LEN}–{MAX_ITEM_LEN} caracteres por item ·{' '}
                      {values[q.key].length}/{MAX_ITEMS_PER_QUADRANT}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="text-sm text-muted-foreground">
                {canSubmit ? (
                  <span>Tudo pronto — revise e envie ao Maestro.</span>
                ) : (
                  <span className="text-destructive">
                    Falta:{' '}
                    {[
                      !contextoValid && `contexto (${contextoLen}/${MIN_CONTEXT_LEN})`,
                      missingQuadrants.length > 0 && `${missingQuadrants.join(', ')}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Gerando metas…</>
                ) : (
                  <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>
                )}
              </Button>
            </div>
            {activity.error && (
              <p className="text-sm text-destructive">Não foi possível gerar a análise. Tente novamente.</p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-6">
            {/* Header */}
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-primary">Sua SWOT</p>
              <p className="text-sm text-muted-foreground mt-0.5">
                Quadrantes que você preencheu, com a análise item-a-item do Maestro.
              </p>
            </div>

            {/* Overall critique callout */}
            {current.output?.input_critique?.overall && (
              <div className="flex items-start gap-3 rounded-lg border border-border border-l-4 border-l-primary bg-muted px-4 py-3">
                <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-primary mb-0.5">Maestro analisou seu input</p>
                  <p className="text-sm text-foreground leading-relaxed">
                    {current.output?.input_critique?.overall}
                  </p>
                </div>
              </div>
            )}

            {/* 2x2 SWOT matrix */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {QUADRANTS.map((q) => {
                const Icon = q.Icon;
                const items = asList((current.input as Record<string, unknown>)?.[q.key]);
                const issuesForQ =
                  current.output?.input_critique?.issues?.filter((i) => i.quadrante === q.key) ?? [];
                const issueByItem = new Map(issuesForQ.map((i) => [i.item.toLowerCase(), i]));
                const quadrantAnalysis = current.output?.input_critique?.quadrants?.[q.key]?.trim();
                return (
                  <div
                    key={q.key}
                    className="rounded-xl overflow-hidden border border-border bg-card shadow-sm flex flex-col"
                  >
                    <div className={`flex items-center gap-2 px-4 py-2.5 ${q.headerBg} ${q.headerText}`}>
                      <Icon className="w-4 h-4 shrink-0" />
                      <p className="font-bold text-sm uppercase tracking-wider flex-1">{q.label}</p>
                      <span className={`text-sm font-medium ${q.headerSub}`}>{q.sublabel}</span>
                      <span className="inline-flex items-center justify-center min-w-[1.5rem] h-6 rounded-full bg-white text-foreground text-sm font-bold px-2">
                        {items.length}
                      </span>
                    </div>
                    {quadrantAnalysis && (
                      <div className="px-4 py-2.5 border-b border-border bg-muted">
                        <p className="text-sm text-foreground leading-relaxed">
                          <span className="font-semibold text-primary">Análise: </span>
                          {quadrantAnalysis}
                        </p>
                      </div>
                    )}
                    <div className="flex-1 px-4 py-3">
                      {items.length === 0 ? (
                        <p className="text-sm text-muted-foreground italic">(vazio)</p>
                      ) : (
                        <ul className="space-y-3">
                          {items.map((it, i) => {
                            const issue = issueByItem.get(it.toLowerCase());
                            return (
                              <li key={i}>
                                <div className="flex items-start gap-2.5">
                                  <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${q.dot}`} />
                                  <p className="flex-1 text-sm text-foreground leading-relaxed">
                                    {it}
                                  </p>
                                  {issue && (
                                    <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                                  )}
                                </div>
                                {issue && (
                                  <div className="mt-1.5 ml-4 rounded-md border border-neutral-500 bg-neutral-400 px-3 py-2 space-y-1">
                                    <p className="text-sm font-medium text-black leading-relaxed">
                                      {issue.problema}
                                    </p>
                                    {issue.sugestao && (
                                      <p className="text-sm text-black leading-relaxed">
                                        <span className="font-medium text-black">Sugestão:</span>{' '}
                                        {issue.sugestao}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Narrative */}
            {current.output?.narrative && (
              <div className="rounded-lg border border-border bg-card px-4 py-3">
                <ResponseMarkdown>{current.output.narrative}</ResponseMarkdown>
              </div>
            )}

            {/* SMART goals */}
            {current.output?.smart_goals?.length > 0 && (
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">5 Metas SMART</p>
              <ol className="space-y-3">
                {current.output?.smart_goals?.map((g, i) => (
                  <li key={i} className="rounded-lg border border-border bg-muted px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">
                        {i + 1}
                      </span>
                      <h5 className="font-bold text-sm text-foreground">{g.titulo}</h5>
                    </div>
                    <dl className="text-sm text-foreground space-y-1 pl-9">
                      <div><dt className="inline font-semibold">Specific: </dt><dd className="inline">{g.specific}</dd></div>
                      <div><dt className="inline font-semibold">Measurable: </dt><dd className="inline">{g.measurable}</dd></div>
                      <div><dt className="inline font-semibold">Attainable: </dt><dd className="inline">{g.attainable}</dd></div>
                      <div><dt className="inline font-semibold">Relevant: </dt><dd className="inline">{g.relevant}</dd></div>
                      <div><dt className="inline font-semibold">Timely: </dt><dd className="inline">{g.timely}</dd></div>
                    </dl>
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
