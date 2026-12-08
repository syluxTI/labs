import { Suspense, lazy, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Clock,
  Compass,
  Gauge,
  Minus,
  PieChart,
  RefreshCw,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SkeletonCards, SkeletonLines, SkeletonRows } from '@/components/shared/Skeletons';
import { useMaestroDashboard } from '@/hooks/maestro/useMaestroDashboard';
import {
  DASHBOARD_CENARIOS,
  STALE_AFTER_DAYS,
  buildGainComposition,
  buildLeaks,
  compositionTotal,
  daysSince,
  formatDelta,
  formatMetric,
  formatMoneyShort,
  metricDelta,
  projectScenarios,
  projectionGap,
  type CompositionSegment,
  type MetricSeries,
  type ScenarioPreset,
} from '@/lib/maestro/dashboard';
import { activityHref } from '@/lib/maestro/activity-catalog';
import { Donut, DonutGauge, DonutLegend } from './Donut';
import { DONUT_COLORS, DONUT_REST, type DonutSlice } from './donut-palette';

// O recharts é ~110 kB gzip e o Dashboard é a aba default do Maestro — carregar
// o gráfico junto com a home custaria isso a TODO mundo, inclusive a quem ainda
// não tem base nem alavanca para projetar (nesse caso o cartão mostra o estado
// vazio e o chunk nunca é baixado). As roscas são SVG à mão, custo zero.
const ProjecaoChart = lazy(() =>
  import('./ProjecaoChart').then((m) => ({ default: m.ProjecaoChart })),
);

// Dashboard — a primeira aba do Maestro: "você está aqui, avançou assim, falta
// isto, e a diferença entre seguir e não seguir é esta".
//
// Quatro cartões, em grade de 2 e 3 colunas para caber na dobra:
//
//   1. Estágio (anéis) | Avanço no material (rosca + mini-anéis por manual)
//   2. Onde o dinheiro vaza (rosca) | os números da empresa (cartões)
//   3. Projeção: de onde vem o ganho (rosca) | os dois cenários (linha)
//   4. Próximos passos
//
// Duas regras que a densidade não pode quebrar:
//
//   · Progresso no curso e resultado do negócio NUNCA viram um score único —
//     90% do material com churn piorando é o que um número só esconde.
//   · Rosca/pizza só onde há part-to-whole real (parcelas que somam o inteiro e
//     compartilham a unidade). CAC, churn e ticket não formam inteiro nenhum:
//     continuam cartões de número, com o delta antes→agora ao lado.

type TabTarget = string | number;

const CARD = 'rounded-2xl border border-border bg-card p-4 sm:p-5';

export function DashboardPanel({ onSelectTab }: { onSelectTab?: (tab: TabTarget) => void }) {
  const data = useMaestroDashboard();
  const [cenario, setCenario] = useState<ScenarioPreset>(DASHBOARD_CENARIOS[0]);

  const projection = useMemo(() => {
    if (!data.base || !data.levers.length) return null;
    const churn = data.metrics.find((m) => m.def.id === 'churn_mensal')?.last.value ?? null;
    return projectScenarios({
      base: data.base,
      churnMensalPct: churn,
      levers: data.levers,
      cenario,
    });
  }, [data.base, data.levers, data.metrics, cenario]);

  const gap = projectionGap(data.base, data.levers);
  const leaks = useMemo(() => buildLeaks(data.metrics, data.base), [data.metrics, data.base]);

  // Todo atalho para atividade no Dashboard passa por aqui.
  //
  // `activityHref` devolve /maestro/dia/X/bloco/Y?product=…#activity-<key>. A
  // âncora `#activity-<key>` (emitida pelo ContentRenderer) faz o BlockContent
  // rolar até a atividade — sem o hash o cliente cai no topo do bloco e tem de
  // procurá-la no meio do conteúdo, que é justamente o percurso que estes
  // atalhos existem para encurtar. O `?product=` carrega o escopo do
  // Dashboard, para a atividade abrir apontada ao mesmo negócio medido aqui.
  //
  // Devolve null quando a atividade NÃO está no programa — hoje é o caso de
  // CAC & LTV e Churn & Retenção, cujo bloco 8 de Marketing está comentado em
  // data/maestro/marketing.ts. Quem chama trata o null escondendo o controle:
  // um link que não leva a lugar nenhum é pior que nenhum link.
  const hrefFor = (activityKey: string) => activityHref(activityKey, data.target);

  if (data.isLoading) return <DashboardSkeleton />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <EstagioCard data={data} hrefFor={hrefFor} />
        <ProgressoCard data={data} onSelectTab={onSelectTab} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <VazamentosCard leaks={leaks} hrefFor={hrefFor} />
        <MetricasCard data={data} hrefFor={hrefFor} />
      </div>

      <ProjecaoCard
        projection={projection}
        gap={gap}
        cenario={cenario}
        onCenario={setCenario}
        hrefFor={hrefFor}
      />

      <ProximosPassosCard data={data} onSelectTab={onSelectTab} />
    </div>
  );
}

// ─── 1a. Estágio ───────────────────────────────────────────────────────

function EstagioCard({
  data,
  hrefFor,
}: {
  data: ReturnType<typeof useMaestroDashboard>;
  hrefFor: (key: string) => string | null;
}) {
  const { stages, company } = data;
  const proximoPasso = stages.find((s) => s.nextStep)?.nextStep ?? null;

  return (
    <section className={CARD}>
      <CardHead
        icon={Compass}
        title={company?.name ? `${company.name} hoje` : 'Onde você está'}
        hint="Diagnósticos que você respondeu. Sem nota única: cada eixo anda no seu ritmo."
      />

      {stages.length === 0 ? (
        <EmptyCard
          message="Nenhum diagnóstico respondido ainda."
          actions={[
            { label: 'Maturidade em IA', activityKey: 'ia-bloco-7-maturidade-ia' },
            { label: 'Mapa de Consciência', activityKey: 'vendas-bloco-1-mapa-consciencia' },
            { label: 'Auditoria de Marca', activityKey: 'bloco-2-audit-10-dimensoes' },
          ]}
          hrefFor={hrefFor}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-4">
            {stages.map((stage) => {
              const moved =
                stage.previousValue !== null ? stage.value - stage.previousValue : null;
              return (
                <div key={stage.def.id} className="flex items-center gap-2.5 min-w-0">
                  <DonutGauge
                    ratio={stage.ratio}
                    size={56}
                    thickness={6}
                    centerValue={`${stage.value}`}
                    ariaLabel={`${stage.def.label}: ${stage.value} de ${stage.max}`}
                  />
                  <div className="min-w-0 max-w-[140px]">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                      {stage.def.label}
                    </p>
                    <p className="text-xs font-semibold leading-tight line-clamp-2">
                      {stage.stageLabel}
                    </p>
                    {moved !== null && moved !== 0 && (
                      /* Ícone junto da cor — a direção nunca depende de cor só. */
                      <p
                        className={`mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium ${
                          moved > 0 ? 'text-status-completed' : 'text-destructive'
                        }`}
                      >
                        {moved > 0 ? (
                          <ArrowUp className="w-2.5 h-2.5" />
                        ) : (
                          <ArrowDown className="w-2.5 h-2.5" />
                        )}
                        {Math.abs(moved)} vs. 1ª medição
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {proximoPasso && (
            <p className="mt-4 flex gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs leading-relaxed">
              <Target className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold">Próximo passo: </strong>
                {proximoPasso}
              </span>
            </p>
          )}
        </>
      )}
    </section>
  );
}

// ─── 1b. Avanço no material ────────────────────────────────────────────

function ProgressoCard({
  data,
  onSelectTab,
}: {
  data: ReturnType<typeof useMaestroDashboard>;
  onSelectTab?: (tab: TabTarget) => void;
}) {
  const { progress } = data;
  const pending = Math.max(0, progress.total - progress.done - progress.skipped);
  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  // Part-to-whole legítimo: as três parcelas somam o total de atividades.
  // Concluídas usam a cor da marca (é um indicador de progresso, não uma
  // categoria), e as outras duas são neutros de lightness bem diferente.
  const slices: DonutSlice[] = [
    { id: 'done', label: 'Concluídas', value: progress.done, color: 'hsl(var(--primary))' },
    {
      id: 'skipped',
      label: 'Puladas',
      value: progress.skipped,
      color: 'hsl(var(--muted-foreground) / 0.45)',
    },
    { id: 'pending', label: 'Pendentes', value: pending, color: DONUT_REST },
  ].filter((s) => s.value > 0);

  return (
    <section className={CARD}>
      <CardHead
        icon={Gauge}
        title="Seu avanço no material"
        hint="Mede esforço, não resultado — de propósito separado dos números do negócio."
      />

      {progress.total === 0 ? (
        <p className="text-xs text-muted-foreground">Programa ainda carregando atividades.</p>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <Donut
              slices={slices}
              size={104}
              thickness={12}
              centerValue={`${pct}%`}
              centerLabel="concluído"
              ariaLabel={`${progress.done} de ${progress.total} atividades concluídas`}
            />
            <div className="min-w-0 flex-1">
              <DonutLegend
                slices={slices}
                total={progress.total}
                format={(v) => `${v}`}
              />
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Clock className="w-3 h-3 shrink-0" />
                {progress.perWeek ? (
                  <>
                    {progress.perWeek.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}/semana
                    {progress.weeksToFinish && ` · conclui em ~${progress.weeksToFinish} sem.`}
                  </>
                ) : (
                  'Nenhuma atividade nas últimas 4 semanas.'
                )}
              </p>
            </div>
          </div>

          {/* Um anel por manual — mesma informação das 5 barras que havia aqui,
              em metade da altura. */}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 pt-3 border-t border-border/60">
            {progress.manuais.map((manual) => {
              const ratio = manual.total ? manual.done / manual.total : 0;
              return (
                <div key={manual.day} className="flex items-center gap-2">
                  <DonutGauge
                    ratio={ratio}
                    size={40}
                    thickness={5}
                    centerValue={`${manual.done}`}
                    ariaLabel={`${manual.label}: ${manual.done} de ${manual.total} concluídas`}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold truncate max-w-[88px]" title={manual.title}>
                      {manual.label}
                    </p>
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      {manual.done}/{manual.total}
                      {manual.skipped > 0 && ` · ${manual.skipped} pul.`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {(() => {
            const next = progress.manuais.find((m) => m.pending.length > 0);
            if (!next) return null;
            return (
              <p className="mt-3 text-[11px] text-muted-foreground">
                Pendente em <strong className="text-foreground">{next.label}</strong>:{' '}
                {next.pending.slice(0, 2).join(' · ')}
                {next.pending.length > 2 && ` +${next.pending.length - 2}`}
              </p>
            );
          })()}

          {onSelectTab && (
            <div className="mt-3 flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-7 text-[11px]"
                onClick={() => onSelectTab('playbook')}
              >
                <CalendarClock className="w-3 h-3" />
                Playbook
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-7 text-[11px]"
                onClick={() => onSelectTab('planejamento')}
              >
                <CalendarClock className="w-3 h-3" />
                Planejamento
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ─── 2a. Onde o dinheiro vaza ──────────────────────────────────────────

function toSlices(segments: CompositionSegment[]): DonutSlice[] {
  return segments.map((segment, i) => ({
    id: segment.id,
    label: segment.label,
    value: segment.value,
    // Ordem fixa dos slots: a cor segue a posição na composição, nunca o rank
    // de um filtro — quem aprendeu "laranja = pipeline" continua certo.
    color: segment.id === 'outros' ? DONUT_REST : DONUT_COLORS[i % DONUT_COLORS.length],
  }));
}

function VazamentosCard({
  leaks,
  hrefFor,
}: {
  leaks: CompositionSegment[];
  hrefFor: (key: string) => string | null;
}) {
  const slices = toSlices(leaks);
  const total = compositionTotal(leaks);
  const originById = new Map(leaks.map((l) => [l.id, l.originActivityKey]));

  return (
    <section className={CARD}>
      <CardHead
        icon={TrendingDown}
        title="Onde o dinheiro vaza"
        hint="Nos próximos 12 meses, se nada mudar."
      />

      {leaks.length === 0 ? (
        <EmptyCard
          message="Nenhum vazamento quantificado ainda."
          actions={[
            { label: 'Radar de Gargalos', activityKey: 'ia-bloco-2-radar-gargalos' },
            { label: 'Raio-X do Pipeline', activityKey: 'ia-bloco-5-raio-x-pipeline' },
          ]}
          hrefFor={hrefFor}
        />
      ) : (
        <div className="flex items-center gap-4">
          <Donut
            slices={slices}
            size={104}
            thickness={14}
            centerValue={formatMoneyShort(total)}
            centerLabel="em 12 meses"
            ariaLabel={`Vazamentos projetados: ${formatMoneyShort(total)} em 12 meses`}
          />
          <DonutLegend
            slices={slices}
            total={total}
            format={formatMoneyShort}
            linkFor={(id) => {
              const key = originById.get(id);
              return key ? hrefFor(key) : null;
            }}
          />
        </div>
      )}
    </section>
  );
}

// ─── 2b. Os números da empresa ─────────────────────────────────────────

function MetricasCard({
  data,
  hrefFor,
}: {
  data: ReturnType<typeof useMaestroDashboard>;
  hrefFor: (key: string) => string | null;
}) {
  const { metrics } = data;

  return (
    <section className={`${CARD} lg:col-span-2`}>
      <CardHead
        icon={TrendingUp}
        title="Antes → agora"
        hint="O histórico por tentativa é a série: a 1ª resposta é o antes, a última é o agora. Unidades diferentes não formam pizza — cada uma é um número."
      />

      {metrics.length === 0 ? (
        <EmptyCard
          message="Nenhuma métrica medida ainda — são estas que alimentam o resto do painel."
          actions={[
            { label: 'CAC & LTV', activityKey: 'mkt-bloco-8-cac-ltv' },
            { label: 'Dashboard de Marketing', activityKey: 'mkt-bloco-7-dashboard' },
            { label: 'Churn & Retenção', activityKey: 'mkt-bloco-8-churn-retencao' },
          ]}
          hrefFor={hrefFor}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {metrics.map((series) => (
            <MetricTile key={series.def.id} series={series} hrefFor={hrefFor} />
          ))}
        </div>
      )}
    </section>
  );
}

function MetricTile({
  series,
  hrefFor,
}: {
  series: MetricSeries;
  hrefFor: (key: string) => string | null;
}) {
  const delta = metricDelta(series);
  const age = daysSince(series.last.at);
  const isStale = age > STALE_AFTER_DAYS;
  // Métrica cuja atividade saiu do programa (bloco oculto) mantém o valor já
  // medido, mas sem convite para remedir — não há onde.
  const href = hrefFor(series.def.activityKey);

  const DeltaIcon =
    delta === null || delta.direction === 'estavel'
      ? Minus
      : series.last.value > series.first.value
        ? ArrowUp
        : ArrowDown;

  const deltaTone =
    delta?.direction === 'melhorou'
      ? 'text-status-completed'
      : delta?.direction === 'piorou'
        ? 'text-destructive'
        : 'text-muted-foreground';

  return (
    <div className="rounded-lg border border-border/60 p-2.5" title={series.def.hint}>
      <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
        {series.def.label}
      </p>
      <p className="mt-1 flex items-baseline gap-1 flex-wrap">
        <span className="text-base font-bold leading-none tabular-nums">
          {formatMetric(series.last.value, series.def.unit)}
        </span>
        {delta && (
          <span className={`inline-flex items-center text-[11px] font-semibold ${deltaTone}`}>
            <DeltaIcon className="w-3 h-3" />
            {formatDelta(delta, series.def.unit)}
          </span>
        )}
      </p>
      <p className="mt-1 text-[10px] text-muted-foreground tabular-nums truncate">
        {series.isSinglePoint
          ? `1ª medição · ${age}d`
          : `antes ${formatMetric(series.first.value, series.def.unit)}`}
      </p>
      {href && (
        <Link
          to={href}
          className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:underline"
        >
          <RefreshCw className="w-2.5 h-2.5" />
          {series.isSinglePoint ? 'Remedir' : 'Atualizar'}
        </Link>
      )}
      {isStale && (
        <p className="mt-0.5 text-[10px] font-medium text-status-pending">Velho ({age}d)</p>
      )}
    </div>
  );
}

// ─── 3. Projeção ───────────────────────────────────────────────────────

function ProjecaoCard({
  projection,
  gap,
  cenario,
  onCenario,
  hrefFor,
}: {
  projection: ReturnType<typeof projectScenarios> | null;
  gap: ReturnType<typeof projectionGap>;
  cenario: ScenarioPreset;
  onCenario: (c: ScenarioPreset) => void;
  hrefFor: (key: string) => string | null;
}) {
  const gain = useMemo(
    () => (projection ? buildGainComposition(projection) : []),
    [projection],
  );
  const gainSlices = toSlices(gain);
  const gainOrigin = new Map(gain.map((g) => [g.id, g.originActivityKey]));

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardHead
          icon={PieChart}
          title="Aplicado X Não Aplicado"
          hint="Projeção, não medição. Cada ganho é um número que uma das suas atividades produziu."
          className="mb-0"
        />
        {projection && !gap && (
          <div
            className="flex gap-1 rounded-lg border border-border p-0.5"
            role="group"
            aria-label="Agressividade do cenário"
          >
            {DASHBOARD_CENARIOS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onCenario(preset)}
                aria-pressed={cenario.id === preset.id}
                title={preset.description}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  cenario.id === preset.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!projection || gap ? (
        <div className="mt-4">
          <EmptyCard
            message={
              gap?.reason === 'sem_base'
                ? 'Falta uma receita mensal de partida — ela sai do cadastro da empresa ou destas atividades.'
                : 'A base existe, mas nenhuma alavanca foi quantificada ainda.'
            }
            actions={(gap?.missing ?? []).map((m) => ({
              label: m.label,
              activityKey: m.activityKey,
            }))}
            hrefFor={hrefFor}
          />
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-5 lg:grid-cols-5">
            {/* Rosca: de onde vem o ganho. Part-to-whole real — as parcelas
                somam exatamente o gap da manchete. */}
            <div className="lg:col-span-2 min-w-0">
              <p className="text-3xl font-bold leading-none tabular-nums">
                {formatMoneyShort(projection.gap)}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                a diferença entre executar o material e seguir como está, em{' '}
                {projection.horizonMonths} meses
              </p>

              <div className="mt-4 flex items-center gap-3">
                <Donut
                  slices={gainSlices}
                  size={96}
                  thickness={13}
                  ariaLabel={`Composição do ganho de ${formatMoneyShort(projection.gap)}`}
                />
                <DonutLegend
                  slices={gainSlices}
                  total={compositionTotal(gain)}
                  format={formatMoneyShort}
                  linkFor={(id) => {
                    const key = gainOrigin.get(id);
                    return key ? hrefFor(key) : null;
                  }}
                />
              </div>
            </div>

            {/* Linha: a rosca não mostra tempo. "Quando" é a pergunta aqui, e
                só um eixo temporal responde. */}
            <div className="lg:col-span-3 min-w-0">
              <Suspense
                fallback={
                  <SkeletonCards
                    count={1}
                    columns={1}
                    cardClassName="h-[200px]"
                    label="Carregando gráfico de projeção"
                  />
                }
              >
                <ProjecaoChart projection={projection} />
              </Suspense>
            </div>
          </div>

          {/* Premissas abertas por default — curva opaca é lida como propaganda. */}
          <dl className="mt-4 pt-3 border-t border-border/60 grid gap-x-6 gap-y-1.5 sm:grid-cols-2 text-[11px]">
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <dt className="font-semibold">Partida</dt>
              <dd className="tabular-nums font-semibold">
                {formatMoneyShort(projection.base.value)}/mês
              </dd>
              <dd className="text-muted-foreground">({projection.base.source})</dd>
            </div>

            {projection.churnMensalPct !== null && (
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <dt className="font-semibold">Churn</dt>
                <dd className="text-muted-foreground tabular-nums">
                  {projection.churnMensalPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                  /mês sem seguir →{' '}
                  {projection.churnSeguindoPct!.toLocaleString('pt-BR', {
                    maximumFractionDigits: 1,
                  })}
                  % seguindo
                </dd>
              </div>
            )}

            {projection.levers.map(({ lever, appliedValue }) => (
              <div key={lever.id} className="flex flex-wrap items-baseline gap-x-1.5">
                <dt className="font-semibold">{lever.label}</dt>
                <dd className="text-muted-foreground">
                  {lever.kind === 'recorrente'
                    ? `${formatMoneyShort(appliedValue)}/mês em regime`
                    : `${formatMoneyShort(appliedValue)} ao todo`}
                  , de {formatMoneyShort(lever.declaredValue)} em{' '}
                  {(() => {
                    const href = hrefFor(lever.originActivityKey);
                    return href ? (
                      <Link to={href} className="font-semibold text-primary hover:underline">
                        {lever.originLabel}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground">{lever.originLabel}</span>
                    );
                  })()}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
            O eixo é <strong className="text-foreground">resultado mensal</strong> — receita menos
            os vazamentos que você identificou —, com a mesma definição nos dois cenários. A única
            premissa que não sai dos seus dados é quanto do ganho declarado se realiza: é o botão
            acima, e o default é o cenário mais conservador.
          </p>
        </>
      )}
    </section>
  );
}

// ─── 4. Próximos passos ────────────────────────────────────────────────

function ProximosPassosCard({
  data,
  onSelectTab,
}: {
  data: ReturnType<typeof useMaestroDashboard>;
  onSelectTab?: (tab: TabTarget) => void;
}) {
  const { plano, progress } = data;
  const semana = plano?.semanas?.[0] ?? null;

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardHead
          icon={Target}
          title={semana ? `Semana 1 — ${semana.tema}` : 'O que fazer agora'}
          hint="Sem esta faixa, tudo acima é boletim. Com ela, é plano."
          className="mb-0"
        />
        {onSelectTab && (
          <Button
            variant={semana ? 'outline' : 'default'}
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            onClick={() => onSelectTab('planejamento')}
          >
            {semana ? 'Ver as 4 semanas' : 'Ir para o Planejamento'}
            <ArrowRight className="w-3 h-3" />
          </Button>
        )}
      </div>

      {semana ? (
        <>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {semana.entregaveis.slice(0, 6).map((item, i) => (
              <div
                key={`${item.titulo}-${i}`}
                className="rounded-lg border border-border/60 p-2.5"
              >
                <p className="text-xs font-semibold leading-tight">{item.titulo}</p>
                <p className="mt-1 text-[10px] text-muted-foreground tabular-nums">
                  {item.owner} · {item.horas} h
                  {item.custo > 0 &&
                    ` · ${item.custo.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}`}
                </p>
                <p className="mt-1 text-[10px] text-muted-foreground leading-relaxed line-clamp-2">
                  Pronto quando: {item.criterio_aceite}
                </p>
              </div>
            ))}
          </div>

          {semana.kpi_semanal && (
            <p className="mt-3 text-[11px]">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground mr-1.5">
                KPI da semana
              </span>
              {semana.kpi_semanal}
            </p>
          )}
        </>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
          Seu Planejamento de 30 dias ainda não foi gerado — é ele que transforma as alavancas
          acima em entregáveis com responsável, prazo e critério de aceite.
          {progress.total > progress.done + progress.skipped && (
            <>
              {' '}
              Faltam {progress.total - progress.done - progress.skipped} atividades para
              destravá-lo.
            </>
          )}
        </p>
      )}
    </section>
  );
}

// ─── Peças compartilhadas ──────────────────────────────────────────────

function CardHead({
  icon: Icon,
  title,
  hint,
  className = 'mb-4',
}: {
  icon: typeof Compass;
  title: string;
  hint: string;
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <h3 className="flex items-center gap-1.5 text-sm font-bold leading-tight">
        <Icon className="w-4 h-4 text-primary shrink-0" />
        <span className="truncate">{title}</span>
      </h3>
      <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">{hint}</p>
    </div>
  );
}

/**
 * Estado vazio com os atalhos nominais. Cada ação é um `<Link>` de verdade
 * para a ÂNCORA da atividade (`#activity-<key>`), não para o topo do bloco:
 * âncora de verdade também significa abrir em nova aba, copiar o endereço e
 * voltar pelo histórico.
 *
 * Ação cuja atividade não está no programa (chave renomeada, bloco oculto)
 * não vira botão morto — `activityHref` devolve null e ela simplesmente não
 * aparece.
 */
function EmptyCard({
  message,
  actions,
  hrefFor,
}: {
  message: string;
  actions: Array<{ label: string; activityKey: string }>;
  hrefFor: (key: string) => string | null;
}) {
  const links = actions
    .map((action) => ({ ...action, href: hrefFor(action.activityKey) }))
    .filter((action): action is typeof action & { href: string } => action.href !== null);

  return (
    <div className="rounded-lg border border-dashed border-border p-3">
      <p className="text-xs text-muted-foreground leading-relaxed">{message}</p>
      {links.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {links.map((action) => (
            <Button
              key={action.activityKey}
              asChild
              variant="outline"
              size="sm"
              className="gap-1 h-7 text-[11px]"
            >
              <Link to={action.href}>
                {action.label}
                <ArrowRight className="w-3 h-3" />
              </Link>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Mesma grade dos quatro cartões — a tela não salta quando o dado chega. */
function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD}>
          <SkeletonLines lines={2} className="max-w-xs" label="Carregando diagnóstico" />
          <SkeletonCards count={3} columns={3} cardClassName="h-14" className="mt-4" label="Carregando estágios" />
        </section>
        <section className={CARD}>
          <SkeletonLines lines={2} className="max-w-xs" label="Carregando progresso" />
          <SkeletonCards count={2} columns={2} cardClassName="h-24" className="mt-4" label="Carregando progresso" />
        </section>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={CARD}>
          <SkeletonLines lines={2} className="max-w-xs" label="Carregando vazamentos" />
          <SkeletonCards count={1} columns={1} cardClassName="h-24" className="mt-4" label="Carregando rosca" />
        </section>
        <section className={`${CARD} lg:col-span-2`}>
          <SkeletonLines lines={2} className="max-w-xs" label="Carregando métricas" />
          <SkeletonCards count={8} columns={4} cardClassName="h-20" className="mt-4" label="Carregando métricas" />
        </section>
      </div>
      <section className={CARD}>
        <SkeletonLines lines={2} className="max-w-xs" label="Carregando projeção" />
        <SkeletonCards count={1} columns={1} cardClassName="h-[200px]" className="mt-4" label="Carregando projeção" />
      </section>
      <section className={CARD}>
        <SkeletonLines lines={2} className="max-w-xs" label="Carregando próximos passos" />
        <SkeletonRows rows={2} className="mt-4" label="Carregando entregáveis" />
      </section>
    </div>
  );
}
