import { useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import { useSalusActivitySubmission } from '@/hooks/salus/useSalusActivitySubmission';
import { ResponseMarkdown } from '@/components/maestro/activities/shared/ResponseMarkdown';
import { ChipInput } from '@/components/maestro/activities/shared/ChipInput';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  SalusSwotInput,
  SalusSwotOutput,
  SalusSwotQuadrant,
} from '@/integrations/supabase/salus-types';

const ACTIVITY_KEY = 'd1-b2-swot-area-critica';

const MIN_AREA_LEN = 10;
const MIN_ITEM_LEN = 3;
const MAX_ITEM_LEN = 200;
const MIN_ITEMS_PER_QUADRANT = 3;
const MAX_ITEMS_PER_QUADRANT = 5;

interface QuadrantDef {
  key: SalusSwotQuadrant;
  label: string;
  sublabel: string;
  hint: string;
  example: string;
  Icon: LucideIcon;
}

const QUADRANTS: QuadrantDef[] = [
  {
    key: 'forcas',
    label: 'Forças',
    sublabel: 'Interno +',
    hint: 'O que já funciona DENTRO da área crítica. Concreto, com nome/número/data.',
    example: 'Ex.: limite bancário pré-aprovado de R$ 250k até 12/dez',
    Icon: TrendingUp,
  },
  {
    key: 'fraquezas',
    label: 'Fraquezas',
    sublabel: 'Interno −',
    hint: 'Gaps internos da área crítica que travam o resultado.',
    example: 'Ex.: sem DRE mensal há 3 meses',
    Icon: TrendingDown,
  },
  {
    key: 'oportunidades',
    label: 'Oportunidades',
    sublabel: 'Externo +',
    hint: 'Movimentos externos (mercado, regulação, parceiros) que ajudam a virar.',
    example: 'Ex.: BPO contábil regional cobra 30% menos que o atual',
    Icon: Compass,
  },
  {
    key: 'ameacas',
    label: 'Ameaças',
    sublabel: 'Externo −',
    hint: 'Forças externas que pioram a área crítica se você não agir.',
    example: 'Ex.: inadimplência subiu 4 p.p. no trimestre',
    Icon: ShieldAlert,
  },
];

function emptyInput(): SalusSwotInput {
  return { area_critica: '', forcas: [], fraquezas: [], oportunidades: [], ameacas: [] };
}

function asList(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string');
  if (typeof v === 'string') return v.split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
  return [];
}

export function SwotAreaCriticaActivity() {
  const [values, setValues] = useState<SalusSwotInput>(emptyInput);
  const [showNew, setShowNew] = useState(false);

  const activity = useSalusActivitySubmission<SalusSwotInput, SalusSwotOutput>(
    ACTIVITY_KEY,
    { functionName: 'salus-activity-swot-area-critica' },
  );

  const areaLen = values.area_critica.trim().length;
  const areaValid = areaLen >= MIN_AREA_LEN;
  const quadrantsValid = QUADRANTS.every(
    (q) => values[q.key].length >= MIN_ITEMS_PER_QUADRANT,
  );
  const canSubmit = areaValid && quadrantsValid;

  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync(values);
      setValues(emptyInput());
      setShowNew(false);
    } catch {
      // surfaced via activity.error
    }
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
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — SWOT da área crítica
        </p>
      </div>

      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground leading-relaxed">
              Pegue a <span className="font-semibold">dimensão de menor score</span> do seu
              Raio-X (a área crítica do trimestre) e preencha os 4 quadrantes com itens
              concretos — nome, número e data. O Pulso critica cada item e devolve 5 metas
              SMART para atacar essa área nos próximos 90 dias.
            </p>

            <div className="rounded-lg border border-border bg-muted px-4 py-3">
              <p className="text-sm font-semibold text-foreground mb-1">Regra dos quadrantes</p>
              <ul className="text-sm text-muted-foreground space-y-0.5 list-disc pl-5">
                <li>
                  Cada quadrante:{' '}
                  <span className="font-medium text-foreground">
                    {MIN_ITEMS_PER_QUADRANT} a {MAX_ITEMS_PER_QUADRANT} itens
                  </span>{' '}
                  — menos = incompleto, mais = superficial.
                </li>
                <li>
                  Cada item: entre{' '}
                  <span className="font-medium text-foreground">
                    {MIN_ITEM_LEN} e {MAX_ITEM_LEN} caracteres
                  </span>
                  , com nome/número/data sempre que couber.
                </li>
                <li>
                  Área crítica:{' '}
                  <span className="font-medium text-foreground">≥ {MIN_AREA_LEN} caracteres</span>{' '}
                  identificando a dimensão e o porquê.
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Área crítica do trimestre</label>
              <Textarea
                value={values.area_critica}
                onChange={(e) => setValues((p) => ({ ...p, area_critica: e.target.value }))}
                placeholder="Ex.: Finanças — sem DRE mensal há 3 meses, fluxo de caixa estourou em out/nov, decisão de compra paralisada."
                rows={2}
                disabled={activity.isSubmitting}
                className="bg-background text-sm"
              />
              <p
                className={`text-sm font-bold ${areaValid ? 'text-muted-foreground' : 'text-emerald-600'}`}
              >
                Mínimo {MIN_AREA_LEN} caracteres. {areaLen}/{MIN_AREA_LEN}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {QUADRANTS.map((q) => {
                const Icon = q.Icon;
                const count = values[q.key].length;
                const tooFew = count < MIN_ITEMS_PER_QUADRANT;
                return (
                  <div
                    key={q.key}
                    className="rounded-lg border border-border bg-muted px-4 py-3 flex flex-col h-full"
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="w-4 h-4 text-foreground" />
                      <p className="font-semibold text-sm text-foreground">{q.label}</p>
                      <span className="ml-auto text-sm font-medium text-muted-foreground">
                        {q.sublabel}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-foreground mb-2 min-h-[2.75rem] leading-snug">
                      {q.hint}
                    </p>
                    <div className="flex-1">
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
                    </div>
                    <p
                      className={`text-sm font-bold mt-2 ${
                        tooFew ? 'text-emerald-600' : 'text-muted-foreground'
                      }`}
                    >
                      Enter ou vírgula para adicionar · {count}/{MAX_ITEMS_PER_QUADRANT}{' '}
                      {tooFew && `· mínimo ${MIN_ITEMS_PER_QUADRANT}`}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="text-sm text-muted-foreground">
                {canSubmit ? (
                  <span>Tudo pronto — envie ao Pulso.</span>
                ) : (
                  <span className="text-emerald-600">
                    Falta:{' '}
                    {[
                      !areaValid && `área crítica (${areaLen}/${MIN_AREA_LEN})`,
                      ...QUADRANTS.filter((q) => values[q.key].length < MIN_ITEMS_PER_QUADRANT).map(
                        (q) =>
                          `${q.label} (${values[q.key].length}/${MIN_ITEMS_PER_QUADRANT})`,
                      ),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analisando com Pulso…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Enviar ao Pulso
                  </>
                )}
              </Button>
            </div>
            {activity.error && (
              <p className="text-sm text-emerald-600">
                Não foi possível gerar a análise. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-6">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-primary">Sua SWOT</p>
              <p className="text-sm text-muted-foreground mt-0.5">
                Quadrantes que você preencheu, com a análise item-a-item do Pulso.
              </p>
            </div>

            <div className="rounded-lg border border-border bg-muted px-4 py-3">
              <p className="text-sm font-semibold uppercase tracking-wider text-foreground/70 mb-1">
                Área crítica
              </p>
              <p className="text-sm text-foreground/90 whitespace-pre-wrap">
                {current.input?.area_critica}
              </p>
            </div>

            {current.output?.input_critique?.overall && (
              <div className="flex items-start gap-3 rounded-lg border border-border border-l-4 border-l-primary bg-muted px-4 py-3">
                <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-primary mb-0.5">
                    Pulso analisou seu input
                  </p>
                  <p className="text-sm text-foreground leading-relaxed">
                    {current.output?.input_critique?.overall}
                  </p>
                </div>
              </div>
            )}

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
                    <div className="flex items-center gap-2 px-4 py-2.5 bg-muted text-foreground">
                      <Icon className="w-4 h-4 shrink-0" />
                      <p className="font-bold text-sm uppercase tracking-wider flex-1">
                        {q.label}
                      </p>
                      <span className="text-sm font-medium text-foreground/70">{q.sublabel}</span>
                      <span className="inline-flex items-center justify-center min-w-[1.5rem] h-6 rounded-full bg-background text-foreground text-sm font-bold px-2">
                        {items.length}
                      </span>
                    </div>
                    {quadrantAnalysis && (
                      <div className="px-4 py-2.5 border-b border-border bg-muted/60">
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
                                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-foreground shrink-0" />
                                  <p className="flex-1 text-sm text-foreground leading-relaxed">
                                    {it}
                                  </p>
                                  {issue && (
                                    <AlertCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                  )}
                                </div>
                                {issue && (
                                  <div className="mt-1.5 ml-4 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 space-y-1">
                                    <p className="text-sm font-medium text-foreground leading-relaxed">
                                      {issue.problema}
                                    </p>
                                    {issue.sugestao && (
                                      <p className="text-sm text-foreground/85 leading-relaxed">
                                        <span className="font-medium">Sugestão:</span>{' '}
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

            {current.output?.narrative && (
              <div className="rounded-lg border border-border bg-card px-4 py-3">
                <ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown>
              </div>
            )}

            {current.output?.smart_goals?.length > 0 && (
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                5 metas SMART para a área crítica
              </p>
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
                      <div>
                        <dt className="inline font-semibold">Specific: </dt>
                        <dd className="inline">{g.specific}</dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold">Measurable: </dt>
                        <dd className="inline">{g.measurable}</dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold">Attainable: </dt>
                        <dd className="inline">{g.attainable}</dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold">Relevant: </dt>
                        <dd className="inline">{g.relevant}</dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold">Timely: </dt>
                        <dd className="inline">{g.timely}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ol>
            </div>
            )}

            <AdminRedoButton
              onRedo={() => setShowNew(true)}
              disabled={activity.isSubmitting}
              retriesLeft={activity.retriesLeft}
            />
          </div>
        )}
      </div>
    </div>
  );
}
