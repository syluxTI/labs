// Dashboard — a camada de derivação do dashboard "antes → agora → depois".
//
// Tudo aqui é PURO: entra a lista de submissões (maestro.activity_submissions)
// + o cadastro da empresa, sai o conjunto de métricas, estágios, alavancas e a
// projeção. A UI (DashboardPanel) não faz conta nenhuma — assim a matemática
// fica testável e, mais importante, auditável: cada número exibido aponta para
// a atividade que o produziu.
//
// Princípio que organiza o módulo: NADA é inventado. Cada métrica vem de um
// campo que o aluno digitou (ou que a IA calculou a partir do que ele digitou)
// e cada alavanca da projeção carrega a atividade de origem. A única premissa
// que não sai do banco é o quanto do ganho declarado se realiza — e ela é um
// controle explícito na tela (`DASHBOARD_CENARIOS`), com o default no cenário
// mais conservador.

import type { ProgramDay } from '@/data/maestro/types';

// ─── Entrada ───────────────────────────────────────────────────────────

export interface DashboardSubmission {
  activity_key: string;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  created_at: string;
}

export interface DashboardCompany {
  name?: string | null;
  segment?: string | null;
  current_monthly_revenue?: number | null;
  average_ticket?: number | null;
  number_employees?: string | null;
}

// ─── Leitura de valores ────────────────────────────────────────────────

/**
 * Converte em número os campos de dinheiro que a IA devolve como TEXTO
 * ("R$ 12.500,00", "~R$ 8.000/mês", "R$ 1,2 milhão"). Vários outputs do
 * Maestro guardam valor monetário em string livre — `custo_oculto_mensal` e
 * `receita_potencial_travada` são os dois que a projeção usa —, e sem isto
 * eles não entram em conta nenhuma.
 *
 * Devolve null quando não há dígito algum: o chamador trata como "não medido",
 * nunca como zero (zero viraria uma alavanca de R$ 0 na projeção).
 */
export function parseMoney(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;

  const text = raw.toLowerCase();
  const match = text.match(/-?\d[\d.,]*/);
  if (!match) return null;

  let digits = match[0];
  const lastComma = digits.lastIndexOf(',');
  const lastDot = digits.lastIndexOf('.');

  if (lastComma > -1 && lastDot > -1) {
    // Os dois presentes: o último é o separador decimal.
    digits =
      lastComma > lastDot
        ? digits.replace(/\./g, '').replace(',', '.')
        : digits.replace(/,/g, '');
  } else if (lastComma > -1) {
    const decimals = digits.length - lastComma - 1;
    digits = decimals >= 1 && decimals <= 2 ? digits.replace(',', '.') : digits.replace(/,/g, '');
  } else if (lastDot > -1) {
    // "12.500" é milhar (3 casas); "1.2" é decimal.
    const decimals = digits.length - lastDot - 1;
    if (decimals !== 1 && decimals !== 2) digits = digits.replace(/\./g, '');
  }

  const value = Number.parseFloat(digits);
  if (!Number.isFinite(value)) return null;

  // Multiplicador por extenso — "milh" antes de "mil" (senão "milhão" casaria
  // com o teste de mil e o valor sairia mil vezes menor).
  if (/milh/.test(text)) return value * 1_000_000;
  if (/\bmil\b/.test(text)) return value * 1_000;
  return value;
}

function num(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') return parseMoney(raw);
  return null;
}

function positive(raw: unknown): number | null {
  const n = num(raw);
  return n !== null && n > 0 ? n : null;
}

function str(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

// ─── Métricas medidas (faixa "antes → agora") ──────────────────────────

export type MetricUnit = 'brl' | 'pct' | 'ratio' | 'count' | 'hours';
export type MetricGroup = 'unidade' | 'aquisicao' | 'vazamento';

export interface MetricDef {
  id: string;
  label: string;
  /** Explica o que o número significa — vira a legenda do card. */
  hint: string;
  unit: MetricUnit;
  group: MetricGroup;
  /** Para qual lado o número melhora. Define a cor do delta. */
  betterWhen: 'up' | 'down';
  activityKey: string;
  activityLabel: string;
  read: (s: DashboardSubmission) => number | null;
}

export const DASHBOARD_METRICS: MetricDef[] = [
  {
    id: 'ltv_cac',
    label: 'LTV : CAC',
    hint: 'Quanto cada cliente devolve por real investido para conquistá-lo.',
    unit: 'ratio',
    group: 'unidade',
    betterWhen: 'up',
    activityKey: 'mkt-bloco-8-cac-ltv',
    activityLabel: 'CAC & LTV',
    read: (s) => positive(s.output?.razao_ltv_cac),
  },
  {
    id: 'cac',
    label: 'CAC',
    hint: 'Custo para conquistar um cliente.',
    unit: 'brl',
    group: 'unidade',
    betterWhen: 'down',
    activityKey: 'mkt-bloco-8-cac-ltv',
    activityLabel: 'CAC & LTV',
    read: (s) => positive(s.output?.cac),
  },
  {
    id: 'ltv',
    label: 'LTV',
    hint: 'Receita total que um cliente deixa ao longo da relação.',
    unit: 'brl',
    group: 'unidade',
    betterWhen: 'up',
    activityKey: 'mkt-bloco-8-cac-ltv',
    activityLabel: 'CAC & LTV',
    read: (s) => positive(s.output?.ltv),
  },
  {
    id: 'ticket_medio',
    label: 'Ticket médio',
    hint: 'Valor médio de cada venda.',
    unit: 'brl',
    group: 'unidade',
    betterWhen: 'up',
    activityKey: 'mkt-bloco-8-cac-ltv',
    activityLabel: 'CAC & LTV',
    read: (s) => positive(s.input?.ticket_medio),
  },
  {
    id: 'churn_mensal',
    label: 'Churn mensal',
    hint: 'Fatia da base de clientes que você perde por mês.',
    unit: 'pct',
    group: 'vazamento',
    betterWhen: 'down',
    activityKey: 'mkt-bloco-8-churn-retencao',
    activityLabel: 'Churn & Retenção',
    read: (s) => num(s.output?.churn_mensal_pct),
  },
  {
    id: 'cpl',
    label: 'CPL',
    hint: 'Custo por lead gerado.',
    unit: 'brl',
    group: 'aquisicao',
    betterWhen: 'down',
    activityKey: 'mkt-bloco-7-dashboard',
    activityLabel: 'Dashboard de Marketing',
    read: (s) => positive(s.output?.cpl_atual),
  },
  {
    id: 'conversao_lead_venda',
    label: 'Conversão lead → venda',
    hint: 'De cada 100 leads, quantos fecham.',
    unit: 'pct',
    group: 'aquisicao',
    betterWhen: 'up',
    activityKey: 'mkt-bloco-7-dashboard',
    activityLabel: 'Dashboard de Marketing',
    read: (s) => positive(s.input?.conversao_lead_venda),
  },
  {
    id: 'leads_mes',
    label: 'Leads por mês',
    hint: 'Volume de leads nos últimos 30 dias.',
    unit: 'count',
    group: 'aquisicao',
    betterWhen: 'up',
    activityKey: 'mkt-bloco-7-dashboard',
    activityLabel: 'Dashboard de Marketing',
    read: (s) => positive(s.input?.leads_ultimos_30_dias),
  },
  {
    id: 'receita_travada',
    label: 'Receita travada no pipeline',
    hint: 'Dinheiro que já existe no funil e não anda.',
    unit: 'brl',
    group: 'vazamento',
    betterWhen: 'down',
    activityKey: 'ia-bloco-5-raio-x-pipeline',
    activityLabel: 'Raio-X do Pipeline',
    read: (s) => parseMoney(s.output?.receita_potencial_travada),
  },
  {
    id: 'leads_em_risco',
    label: 'Leads em risco',
    hint: 'Leads parados tempo suficiente para esfriar.',
    unit: 'count',
    group: 'vazamento',
    betterWhen: 'down',
    activityKey: 'ia-bloco-5-raio-x-pipeline',
    activityLabel: 'Raio-X do Pipeline',
    read: (s) => num(s.output?.leads_em_risco),
  },
  {
    id: 'custo_oculto',
    label: 'Custo oculto mensal',
    hint: 'O que o gargalo principal consome todo mês.',
    unit: 'brl',
    group: 'vazamento',
    betterWhen: 'down',
    activityKey: 'ia-bloco-2-radar-gargalos',
    activityLabel: 'Radar de Gargalos',
    read: (s) => parseMoney(s.output?.custo_oculto_mensal),
  },
  {
    id: 'horas_perdidas',
    label: 'Horas perdidas por mês',
    hint: 'Tempo do time consumido pelo gargalo.',
    unit: 'hours',
    group: 'vazamento',
    betterWhen: 'down',
    activityKey: 'ia-bloco-2-radar-gargalos',
    activityLabel: 'Radar de Gargalos',
    read: (s) => num(s.output?.horas_desperdicadas_mes),
  },
];

export const METRIC_GROUP_LABELS: Record<MetricGroup, string> = {
  unidade: 'Economia de cada cliente',
  aquisicao: 'Aquisição',
  vazamento: 'Vazamentos',
};

export interface MetricReading {
  value: number;
  at: string;
}

export interface MetricSeries {
  def: MetricDef;
  /** Primeira medição — o "antes". Igual a `last` quando só houve uma. */
  first: MetricReading;
  /** Medição mais recente — o "agora". */
  last: MetricReading;
  /** Quantas vezes o aluno respondeu a atividade (com valor válido). */
  measurements: number;
  /** Só uma medição: não há delta, e o card convida a remedir. */
  isSinglePoint: boolean;
}

/** Agrupa as submissões por activity_key, já ordenadas da mais antiga à mais nova. */
function byKeyChronological(
  subs: DashboardSubmission[],
): Map<string, DashboardSubmission[]> {
  const map = new Map<string, DashboardSubmission[]>();
  for (const s of subs) {
    const arr = map.get(s.activity_key) ?? [];
    arr.push(s);
    map.set(s.activity_key, arr);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  return map;
}

/**
 * Deriva o par antes/agora de cada métrica. A chave está aqui: o histórico por
 * tentativa de `activity_submissions` JÁ é a série temporal — a submissão mais
 * antiga de cada atividade é o baseline, a mais nova é o estado atual. Nenhuma
 * tabela nova é necessária para o eixo "antes → agora".
 */
export function readMetricSeries(subs: DashboardSubmission[]): MetricSeries[] {
  const grouped = byKeyChronological(subs);
  const out: MetricSeries[] = [];

  for (const def of DASHBOARD_METRICS) {
    const rows = grouped.get(def.activityKey);
    if (!rows?.length) continue;

    const readings: MetricReading[] = [];
    for (const row of rows) {
      const value = def.read(row);
      if (value === null) continue;
      readings.push({ value, at: row.created_at });
    }
    if (!readings.length) continue;

    out.push({
      def,
      first: readings[0],
      last: readings[readings.length - 1],
      measurements: readings.length,
      isSinglePoint: readings.length === 1,
    });
  }

  return out;
}

export type DeltaDirection = 'melhorou' | 'piorou' | 'estavel';

export interface MetricDelta {
  absolute: number;
  /** Variação relativa em % (null quando o baseline é zero). */
  relative: number | null;
  direction: DeltaDirection;
}

/** Variação relativa abaixo disto conta como estável — evita "piorou 0,3%". */
const DELTA_NOISE_FLOOR = 0.01;

export function metricDelta(series: MetricSeries): MetricDelta | null {
  if (series.isSinglePoint) return null;

  const absolute = series.last.value - series.first.value;
  const relative =
    series.first.value !== 0 ? absolute / Math.abs(series.first.value) : null;

  const noise = relative === null ? absolute === 0 : Math.abs(relative) < DELTA_NOISE_FLOOR;
  if (noise) return { absolute, relative, direction: 'estavel' };

  const improved = series.def.betterWhen === 'up' ? absolute > 0 : absolute < 0;
  return { absolute, relative, direction: improved ? 'melhorou' : 'piorou' };
}

/** Dias desde a última medição — alimenta o aviso de dado velho. */
export function daysSince(iso: string, now: Date = new Date()): number {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return 0;
  return Math.max(0, Math.floor((now.getTime() - then) / 86_400_000));
}

/** Acima disto o número já não descreve a operação de hoje. */
export const STALE_AFTER_DAYS = 45;

// ─── Estágios de maturidade (faixa "você está aqui") ───────────────────

export interface StageDef {
  id: string;
  label: string;
  activityKey: string;
  activityLabel: string;
  read: (s: DashboardSubmission) => {
    value: number;
    min: number;
    max: number;
    stageLabel: string;
    nextStep: string | null;
  } | null;
}

export const DASHBOARD_STAGES: StageDef[] = [
  {
    id: 'maturidade_ia',
    label: 'Maturidade em IA',
    activityKey: 'ia-bloco-7-maturidade-ia',
    activityLabel: 'Maturidade em IA',
    read: (s) => {
      const value = num(s.output?.nivel);
      if (value === null) return null;
      return {
        value,
        min: 0,
        max: 4,
        stageLabel: str(s.output?.nivel_label) ?? `Nível ${value}`,
        nextStep: str(s.output?.proximo_passo),
      };
    },
  },
  {
    id: 'consciencia_vendas',
    label: 'Consciência de vendas',
    activityKey: 'vendas-bloco-1-mapa-consciencia',
    activityLabel: 'Mapa de Consciência',
    read: (s) => {
      const value = num(s.output?.score);
      if (value === null) return null;
      const alvo = (s.output?.proximo_estagio as { alvo?: unknown } | null)?.alvo;
      return {
        value,
        min: 0,
        max: 100,
        stageLabel: str(s.output?.tier_label) ?? `Vendas ${str(s.output?.tier) ?? ''}`.trim(),
        nextStep: str(alvo) ? `Próximo estágio: Vendas ${str(alvo)}` : null,
      };
    },
  },
  {
    id: 'marca',
    label: 'Marca',
    activityKey: 'bloco-2-audit-10-dimensoes',
    activityLabel: 'Auditoria de Marca (10D)',
    read: (s) => {
      const value = num(s.output?.total);
      if (value === null) return null;
      return {
        value,
        min: 10,
        max: 50,
        stageLabel: str(s.output?.tier_label) ?? 'Marca avaliada',
        nextStep:
          str(
            (s.output?.priority_actions as Array<{ title?: unknown }> | null)?.[0]?.title,
          ) ?? null,
      };
    },
  },
  {
    id: 'playbook_comercial',
    label: 'Playbook comercial',
    activityKey: 'vendas-bloco-9-playbook-diagnostico',
    activityLabel: 'Diagnóstico de Playbook',
    read: (s) => {
      const value = num(s.output?.score);
      if (value === null) return null;
      return {
        value,
        min: 0,
        max: 100,
        stageLabel: str(s.output?.nivel_label) ?? str(s.output?.nivel) ?? 'Avaliado',
        nextStep: str((s.output?.proximos_passos as unknown[] | null)?.[0]) ?? null,
      };
    },
  },
  {
    id: 'gestao',
    label: 'Gestão do dono',
    activityKey: 'mkt-bloco-1-diagnostico-empresario',
    activityLabel: 'Diagnóstico do Empresário',
    read: (s) => {
      const value = num(s.output?.score);
      if (value === null) return null;
      return {
        value,
        min: 0,
        max: 6,
        stageLabel: str(s.output?.tier_label) ?? 'Diagnosticado',
        nextStep: str(s.output?.recommendation),
      };
    },
  },
];

export interface StageReading {
  def: StageDef;
  value: number;
  min: number;
  max: number;
  /** 0..1 — posição dentro da escala, já normalizada. */
  ratio: number;
  stageLabel: string;
  nextStep: string | null;
  at: string;
  /** Valor da primeira medição, quando houve mais de uma. */
  previousValue: number | null;
}

export function readStages(subs: DashboardSubmission[]): StageReading[] {
  const grouped = byKeyChronological(subs);
  const out: StageReading[] = [];

  for (const def of DASHBOARD_STAGES) {
    const rows = grouped.get(def.activityKey);
    if (!rows?.length) continue;

    const parsed = rows
      .map((row) => ({ row, data: def.read(row) }))
      .filter((p): p is { row: DashboardSubmission; data: NonNullable<ReturnType<StageDef['read']>> } => p.data !== null);
    if (!parsed.length) continue;

    const latest = parsed[parsed.length - 1];
    const span = latest.data.max - latest.data.min;
    out.push({
      def,
      value: latest.data.value,
      min: latest.data.min,
      max: latest.data.max,
      ratio: span > 0 ? Math.min(1, Math.max(0, (latest.data.value - latest.data.min) / span)) : 0,
      stageLabel: latest.data.stageLabel,
      nextStep: latest.data.nextStep,
      at: latest.row.created_at,
      previousValue: parsed.length > 1 ? parsed[0].data.value : null,
    });
  }

  return out;
}

// ─── Progresso no material ─────────────────────────────────────────────

export interface ManualProgress {
  day: number;
  label: string;
  title: string;
  total: number;
  done: number;
  skipped: number;
  pending: string[];
}

export interface ProgressSummary {
  manuais: ManualProgress[];
  total: number;
  done: number;
  skipped: number;
  /** Atividades por semana, calculado sobre as 4 últimas semanas ativas. */
  perWeek: number | null;
  /** Semanas estimadas até concluir no ritmo atual (null sem ritmo). */
  weeksToFinish: number | null;
}

/**
 * Progresso por manual + ritmo. `completed` e `skipped` são os conjuntos que
 * useCompletedActivities já produz — pular conta como resolvido no gate dos
 * capstones, mas é contado em separado aqui: 38/38 com metade pulada seria uma
 * promessa falsa sobre o que o aluno realmente construiu.
 */
export function computeProgress(
  program: ProgramDay[],
  completed: Set<string>,
  skipped: Set<string>,
  submissionDates: string[],
  now: Date = new Date(),
): ProgressSummary {
  const manuais: ManualProgress[] = [];
  let total = 0;
  let done = 0;
  let skippedCount = 0;

  for (const day of program) {
    const keys: string[] = [];
    const titles = new Map<string, string>();
    for (const bloco of day.blocos) {
      for (const block of bloco.blocks) {
        if (block.type === 'activity') {
          keys.push(block.activity_key);
          titles.set(block.activity_key, bloco.title);
        }
      }
    }
    if (!keys.length) continue;

    const dayDone = keys.filter((k) => completed.has(k));
    const daySkipped = keys.filter((k) => !completed.has(k) && skipped.has(k));
    const pending = keys.filter((k) => !completed.has(k) && !skipped.has(k));

    manuais.push({
      day: day.day,
      label: day.tabLabel,
      title: day.title,
      total: keys.length,
      done: dayDone.length,
      skipped: daySkipped.length,
      pending: pending.map((k) => titles.get(k) ?? k),
    });

    total += keys.length;
    done += dayDone.length;
    skippedCount += daySkipped.length;
  }

  // Ritmo: atividades nas últimas 4 semanas. Usa a janela recente em vez da
  // média desde o início — quem fez 20 atividades no evento e parou não tem
  // "ritmo de 5/semana", tem ritmo zero, e a previsão precisa dizer isso.
  const windowDays = 28;
  const cutoff = now.getTime() - windowDays * 86_400_000;
  const recent = submissionDates.filter((d) => {
    const t = new Date(d).getTime();
    return Number.isFinite(t) && t >= cutoff;
  }).length;
  const perWeek = recent > 0 ? recent / (windowDays / 7) : null;

  const remaining = total - done - skippedCount;
  const weeksToFinish =
    perWeek && perWeek > 0 && remaining > 0 ? Math.ceil(remaining / perWeek) : null;

  return { manuais, total, done, skipped: skippedCount, perWeek, weeksToFinish };
}

// ─── Projeção ──────────────────────────────────────────────────────────

export interface ScenarioPreset {
  id: 'conservador' | 'realista' | 'otimista';
  label: string;
  /** Fração do ganho declarado que o cenário assume realizar (0..1). */
  factor: number;
  description: string;
}

/**
 * A única premissa que não sai do banco: quanto do ganho declarado se realiza.
 * Fica como controle na tela, com default no cenário mais conservador — uma
 * projeção otimista por default é o que transforma o dashboard em peça de
 * venda e queima a confiança no resto dos números.
 */
export const DASHBOARD_CENARIOS: ScenarioPreset[] = [
  {
    id: 'conservador',
    label: 'Conservador',
    factor: 0.5,
    description: 'Metade do ganho que suas próprias atividades apontaram.',
  },
  {
    id: 'realista',
    label: 'Realista',
    factor: 0.75,
    description: 'Três quartos do ganho declarado, execução com atrasos normais.',
  },
  {
    id: 'otimista',
    label: 'Otimista',
    factor: 1,
    description: 'Ganho declarado integral, execução sem desvio.',
  },
];

export type LeverKind = 'recorrente' | 'pontual';

export interface DashboardLever {
  id: string;
  label: string;
  /** O que exatamente se assume que acontece. */
  assumption: string;
  /** Valor cheio declarado pela atividade, antes do fator do cenário. */
  declaredValue: number;
  kind: LeverKind;
  /** Meses até o ganho atingir o regime (recorrente) ou se esgotar (pontual). */
  rampMonths: number;
  originActivityKey: string;
  originLabel: string;
}

function metricValue(series: MetricSeries[], id: string): MetricSeries | undefined {
  return series.find((s) => s.def.id === id);
}

/**
 * Monta as alavancas da projeção. Entra apenas o que tem unidade inequívoca e
 * origem rastreável — "horas desperdiçadas", por exemplo, fica de fora da
 * conta de dinheiro porque transformá-la em reais exigiria um valor/hora que
 * ninguém informou.
 */
export function buildLevers(
  series: MetricSeries[],
  subs: DashboardSubmission[],
): DashboardLever[] {
  const levers: DashboardLever[] = [];

  const travada = metricValue(series, 'receita_travada');
  if (travada && travada.last.value > 0) {
    levers.push({
      id: 'pipeline',
      label: 'Destravar a receita parada no pipeline',
      assumption: 'Os leads em risco são retomados e fecham ao longo de um trimestre.',
      declaredValue: travada.last.value,
      kind: 'pontual',
      rampMonths: 3,
      originActivityKey: travada.def.activityKey,
      originLabel: travada.def.activityLabel,
    });
  }

  const custoOculto = metricValue(series, 'custo_oculto');
  if (custoOculto && custoOculto.last.value > 0) {
    levers.push({
      id: 'gargalo',
      label: 'Fechar o gargalo principal',
      assumption: 'O custo oculto mensal deixa de existir após o plano de ação.',
      declaredValue: custoOculto.last.value,
      kind: 'recorrente',
      rampMonths: 3,
      originActivityKey: custoOculto.def.activityKey,
      originLabel: custoOculto.def.activityLabel,
    });
  }

  // Impacto de branding: a própria atividade calcula o impacto ANUAL de levar
  // ticket/conversão ao cenário ideal. Entra como ganho recorrente mensal.
  const branding = byKeyChronological(subs).get('bloco-9-impacto-branding');
  const brandingLatest = branding?.[branding.length - 1];
  const impactoAnual = positive(brandingLatest?.output?.impacto_anual);
  if (impactoAnual) {
    levers.push({
      id: 'branding',
      label: 'Levar marca e preço ao cenário ideal',
      assumption: 'O impacto anual que você calculou se distribui a partir do 6º mês.',
      declaredValue: impactoAnual / 12,
      kind: 'recorrente',
      rampMonths: 6,
      originActivityKey: 'bloco-9-impacto-branding',
      originLabel: 'Impacto do Branding',
    });
  }

  return levers;
}

export interface BaseRevenue {
  value: number;
  source: string;
  /** Veio de um campo de receita de verdade, não de uma composição. */
  isDirect: boolean;
}

/**
 * Receita mensal de partida. Tenta, em ordem, o cadastro da empresa e depois
 * duas composições a partir das atividades — sempre devolvendo de onde veio,
 * porque uma projeção cuja base o cliente não reconhece não é lida como dele.
 */
export function resolveBaseRevenue(
  company: DashboardCompany | null,
  series: MetricSeries[],
  subs: DashboardSubmission[],
): BaseRevenue | null {
  const cadastro = positive(company?.current_monthly_revenue);
  if (cadastro) {
    return { value: cadastro, source: 'faturamento mensal do cadastro da empresa', isDirect: true };
  }

  const leads = metricValue(series, 'leads_mes')?.last.value;
  const conversao = metricValue(series, 'conversao_lead_venda')?.last.value;
  const ticket = metricValue(series, 'ticket_medio')?.last.value;
  if (leads && conversao && ticket) {
    return {
      value: (leads * conversao * ticket) / 100,
      source: 'Dashboard de Marketing (leads × conversão × ticket médio)',
      isDirect: false,
    };
  }

  const cacLtv = byKeyChronological(subs).get('mkt-bloco-8-cac-ltv');
  const latest = cacLtv?.[cacLtv.length - 1];
  const novosClientes = positive(latest?.input?.novos_clientes);
  if (novosClientes && ticket) {
    return {
      value: novosClientes * ticket,
      source: 'CAC & LTV (novos clientes × ticket médio)',
      isDirect: false,
    };
  }

  return null;
}

export interface ProjectionPoint {
  month: number;
  /** Resultado mensal mantendo tudo como está hoje. */
  semSeguir: number;
  /** Resultado mensal executando o material. */
  seguindo: number;
}

export interface AppliedLever {
  lever: DashboardLever;
  /** Valor após o fator do cenário. */
  appliedValue: number;
  /** Contribuição somada ao longo do horizonte. */
  totalContribution: number;
}

export interface Projection {
  points: ProjectionPoint[];
  /** Soma dos meses 1..H em cada cenário. */
  totalSemSeguir: number;
  totalSeguindo: number;
  /** A diferença entre seguir e não seguir — o número da manchete. */
  gap: number;
  base: BaseRevenue;
  churnMensalPct: number | null;
  churnSeguindoPct: number | null;
  levers: AppliedLever[];
  horizonMonths: number;
  cenario: ScenarioPreset;
}

/** Quanto do churn o cenário assume eliminar, no fator cheio. */
const CHURN_MAX_REDUCTION = 0.5;

function leverGainAtMonth(lever: DashboardLever, applied: number, month: number): number {
  if (month <= 0) return 0;
  if (lever.kind === 'pontual') {
    return month <= lever.rampMonths ? applied / lever.rampMonths : 0;
  }
  const ramp = Math.min(1, month / Math.max(1, lever.rampMonths));
  return applied * ramp;
}

/**
 * Projeta os dois cenários mês a mês.
 *
 * O eixo é "resultado mensal" = receita − vazamentos identificados, e a MESMA
 * definição vale nos dois cenários: as alavancas ou recuperam receita ou
 * removem um vazamento, nunca as duas coisas pelo mesmo número. O mês 0 é a
 * medição de hoje e é idêntico nos dois — as linhas nascem do mesmo ponto, o
 * que deixa visível que a diferença é só a execução.
 */
export function projectScenarios(args: {
  base: BaseRevenue;
  churnMensalPct: number | null;
  levers: DashboardLever[];
  cenario: ScenarioPreset;
  horizonMonths?: number;
}): Projection {
  const { base, churnMensalPct, levers, cenario } = args;
  const horizonMonths = args.horizonMonths ?? 12;

  const churnB = churnMensalPct !== null ? Math.min(0.9, Math.max(0, churnMensalPct / 100)) : 0;
  const churnA = churnB * (1 - CHURN_MAX_REDUCTION * cenario.factor);

  const applied: AppliedLever[] = levers.map((lever) => ({
    lever,
    appliedValue: lever.declaredValue * cenario.factor,
    totalContribution: 0,
  }));

  const points: ProjectionPoint[] = [];
  let totalSemSeguir = 0;
  let totalSeguindo = 0;

  for (let month = 0; month <= horizonMonths; month++) {
    const semSeguir = base.value * Math.pow(1 - churnB, month);
    let seguindo = base.value * Math.pow(1 - churnA, month);

    for (const entry of applied) {
      const gain = leverGainAtMonth(entry.lever, entry.appliedValue, month);
      seguindo += gain;
      entry.totalContribution += gain;
    }

    points.push({ month, semSeguir, seguindo });
    if (month > 0) {
      totalSemSeguir += semSeguir;
      totalSeguindo += seguindo;
    }
  }

  return {
    points,
    totalSemSeguir,
    totalSeguindo,
    gap: totalSeguindo - totalSemSeguir,
    base,
    churnMensalPct,
    churnSeguindoPct: churnMensalPct !== null ? churnA * 100 : null,
    levers: applied,
    horizonMonths,
    cenario,
  };
}

/** O que falta para a projeção existir — vira o estado vazio da faixa. */
export interface ProjectionGap {
  reason: 'sem_base' | 'sem_alavanca';
  missing: Array<{ activityKey: string; label: string }>;
}

export function projectionGap(
  base: BaseRevenue | null,
  levers: DashboardLever[],
): ProjectionGap | null {
  if (!base) {
    return {
      reason: 'sem_base',
      missing: [
        { activityKey: 'mkt-bloco-7-dashboard', label: 'Dashboard de Marketing' },
        { activityKey: 'mkt-bloco-8-cac-ltv', label: 'CAC & LTV' },
      ],
    };
  }
  if (!levers.length) {
    return {
      reason: 'sem_alavanca',
      missing: [
        { activityKey: 'ia-bloco-2-radar-gargalos', label: 'Radar de Gargalos' },
        { activityKey: 'ia-bloco-5-raio-x-pipeline', label: 'Raio-X do Pipeline' },
        { activityKey: 'bloco-9-impacto-branding', label: 'Impacto do Branding' },
      ],
    };
  }
  return null;
}

// ─── Formatação ────────────────────────────────────────────────────────

export function formatMetric(value: number, unit: MetricUnit): string {
  switch (unit) {
    case 'brl':
      return value.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: 0,
      });
    case 'pct':
      return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
    case 'ratio':
      return `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} : 1`;
    case 'hours':
      return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} h`;
    case 'count':
    default:
      return value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  }
}

/** Compacto para eixo e manchete: R$ 1,2 mi / R$ 340 mil. */
export function formatMoneyShort(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  }
  if (abs >= 1_000) {
    return `R$ ${(value / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  }
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

export function formatDelta(delta: MetricDelta, unit: MetricUnit): string {
  const sign = delta.absolute > 0 ? '+' : '';
  if (delta.relative !== null && unit !== 'pct') {
    const pct = delta.relative * 100;
    return `${pct > 0 ? '+' : ''}${pct.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`;
  }
  return `${sign}${formatMetric(delta.absolute, unit)}`;
}

// ─── Composições para os gráficos de rosca ─────────────────────────────

/**
 * Um setor de rosca/pizza. Só use isto para part-to-whole de VERDADE — as
 * parcelas têm de somar o inteiro e compartilhar a unidade. CAC, churn e
 * ticket, por exemplo, não formam um inteiro: viram cartões de número.
 */
export interface CompositionSegment {
  id: string;
  label: string;
  value: number;
  /** Atividade que produziu o número (null em "Outros"). */
  originActivityKey: string | null;
  originLabel: string | null;
}

/**
 * Setores visíveis por rosca. A paleta validada garante separação para
 * daltonismo em até TRÊS matizes quando todos os pares aparecem juntos (o caso
 * da pizza, em que todo setor confronta todo setor). Acima disso a cauda é
 * dobrada em "Outros" em vez de gerar uma 4ª cor.
 */
export const MAX_COMPOSITION_SEGMENTS = 3;

/** Dobra a cauda em "Outros", preservando a ordem decrescente. */
export function foldSegments(
  segments: CompositionSegment[],
  max: number = MAX_COMPOSITION_SEGMENTS,
): CompositionSegment[] {
  const positive = segments.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  if (positive.length <= max) return positive;

  const head = positive.slice(0, max - 1);
  const tail = positive.slice(max - 1);
  return [
    ...head,
    {
      id: 'outros',
      label: `Outros (${tail.length})`,
      value: tail.reduce((sum, s) => sum + s.value, 0),
      originActivityKey: null,
      originLabel: null,
    },
  ];
}

/**
 * Para onde o dinheiro vaza nos próximos 12 meses se nada mudar.
 *
 * Tudo anualizado para a unidade fechar: o custo oculto é mensal e multiplica
 * pelo horizonte; a receita travada no pipeline é pontual e conta uma vez; a
 * perda por churn é a soma mês a mês da receita que a base decaindo deixa de
 * entregar — a MESMA conta do cenário "sem seguir" do gráfico de linha, para
 * os dois números não se contradizerem na mesma tela.
 */
export function buildLeaks(
  series: MetricSeries[],
  base: BaseRevenue | null,
  horizonMonths = 12,
): CompositionSegment[] {
  const segments: CompositionSegment[] = [];

  const custoOculto = metricValue(series, 'custo_oculto');
  if (custoOculto && custoOculto.last.value > 0) {
    segments.push({
      id: 'custo_oculto',
      label: 'Gargalo operacional',
      value: custoOculto.last.value * horizonMonths,
      originActivityKey: custoOculto.def.activityKey,
      originLabel: custoOculto.def.activityLabel,
    });
  }

  const travada = metricValue(series, 'receita_travada');
  if (travada && travada.last.value > 0) {
    segments.push({
      id: 'pipeline',
      label: 'Pipeline parado',
      value: travada.last.value,
      originActivityKey: travada.def.activityKey,
      originLabel: travada.def.activityLabel,
    });
  }

  const churn = metricValue(series, 'churn_mensal');
  if (base && churn && churn.last.value > 0) {
    const rate = Math.min(0.9, churn.last.value / 100);
    let lost = 0;
    for (let month = 1; month <= horizonMonths; month++) {
      lost += base.value - base.value * Math.pow(1 - rate, month);
    }
    segments.push({
      id: 'churn',
      label: 'Clientes perdidos',
      value: lost,
      originActivityKey: churn.def.activityKey,
      originLabel: churn.def.activityLabel,
    });
  }

  return foldSegments(segments);
}

/**
 * De onde vem o ganho do cenário "seguindo": a contribuição de cada alavanca
 * ao longo do horizonte, mais a parcela que vem só de segurar o churn (o
 * resto do gap que nenhuma alavanca explica).
 */
export function buildGainComposition(projection: Projection): CompositionSegment[] {
  const segments: CompositionSegment[] = projection.levers.map(
    ({ lever, totalContribution }) => ({
      id: lever.id,
      label: lever.label,
      value: totalContribution,
      originActivityKey: lever.originActivityKey,
      originLabel: lever.originLabel,
    }),
  );

  const fromLevers = segments.reduce((sum, s) => sum + s.value, 0);
  const fromChurn = projection.gap - fromLevers;
  if (fromChurn > 0) {
    segments.push({
      id: 'churn_evitado',
      label: 'Churn que deixa de acontecer',
      value: fromChurn,
      originActivityKey: 'mkt-bloco-8-churn-retencao',
      originLabel: 'Churn & Retenção',
    });
  }

  return foldSegments(segments);
}

/** Soma dos setores — o "inteiro" que a rosca representa. */
export function compositionTotal(segments: CompositionSegment[]): number {
  return segments.reduce((sum, s) => sum + s.value, 0);
}
