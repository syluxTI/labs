/**
 * Métricas de mídia (Meta Ads, Google Ads, GA4) cruzadas com o que o aluno
 * declarou nas atividades do Maestro.
 *
 * Tudo aqui é puro: a edge function `maestro-metrics-sync` normaliza a
 * resposta de cada plataforma para `MetricSnapshot` (mesma forma para as
 * três) e grava em `maestro.metric_snapshots`; o painel lê o snapshot e o
 * `useMaestroDashboard` e monta a leitura cruzada com `crossAnalyze`.
 */

export type MetricProvider = 'meta' | 'google_ads' | 'ga4';

export interface ProviderDef {
  id: MetricProvider;
  label: string;
  /** Nome da conta empresarial que a pessoa deve usar no login. */
  accountKind: string;
  /** O que a conexão lê, em uma linha. */
  reads: string;
  /** Aviso de SSO: qual conta usar e qual não usar. */
  ssoNotice: string;
  /** Família de OAuth: muda o aviso e o ícone do botão. */
  family: 'meta' | 'google';
}

export const PROVIDERS: ProviderDef[] = [
  {
    id: 'meta',
    label: 'Meta Business',
    accountKind: 'Meta Business Suite',
    reads: 'Investimento, tráfego, leads, conversas, compras e receita das campanhas do Facebook e Instagram, por campanha e por plataforma.',
    ssoNotice:
      'Entre com a conta que administra o Meta Business Suite da empresa (gerente de negócios). Não use o Facebook pessoal: ele não tem acesso às contas de anúncio e a conexão falha.',
    family: 'meta',
  },
  {
    id: 'google_ads',
    label: 'Google Ads',
    accountKind: 'Google Ads',
    reads: 'Custo, impressões, cliques, conversões e valor de conversão das campanhas de pesquisa e display.',
    ssoNotice:
      'Entre com a conta Google que tem acesso à conta do Google Ads da empresa (normalmente o e-mail do Workspace). Não use o Gmail pessoal: ele não enxerga a conta de anúncios.',
    family: 'google',
  },
  {
    id: 'ga4',
    label: 'Google Analytics (GA4)',
    accountKind: 'Google Analytics',
    reads: 'Sessões, usuários, canais de aquisição, engajamento e eventos-chave do site ou e-commerce.',
    ssoNotice:
      'Entre com a conta Google que administra a propriedade GA4 da empresa (e-mail do Workspace). Não use o Gmail pessoal: a propriedade não aparece e nada é importado.',
    family: 'google',
  },
];

export function providerDef(id: MetricProvider): ProviderDef {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
}

/** Totais de um período, na mesma forma para as três plataformas. */
export interface MetricTotals {
  /** Investimento em R$ (mídia paga). GA4 não tem: null. */
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  /** Leads/conversões principais (lead, mensagem iniciada, evento-chave). */
  leads: number | null;
  /** Compras/conversões de venda quando a plataforma informa. */
  purchases: number | null;
  /** Receita atribuída (valor de conversão), quando existe. */
  revenue: number | null;
  /** GA4: sessões e usuários. */
  sessions: number | null;
  users: number | null;
  /** 0..1 */
  engagementRate: number | null;
  reach: number | null;
  linkClicks?: number | null;
  landingPageViews?: number | null;
  conversations?: number | null;
}

export interface CampaignMetrics {
  id: string;
  name: string;
  objective: string | null;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  purchases: number;
  revenue: number | null;
}

export interface PlatformMetrics {
  platform: string;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  purchases: number;
}

export interface DailyPoint {
  /** YYYY-MM-DD */
  date: string;
  spend: number | null;
  clicks: number | null;
  leads: number | null;
  sessions: number | null;
}

export interface BreakdownItem {
  label: string;
  value: number;
}

export interface MetricSnapshot {
  provider: MetricProvider;
  accountId: string;
  accountName: string;
  currency: string;
  period: { start: string; end: string; days: number };
  totals: MetricTotals;
  /** Mesmo tamanho de período, imediatamente anterior. */
  previous: MetricTotals | null;
  daily: DailyPoint[];
  /** Campanhas (mídia) ou canais (GA4), do maior para o menor. */
  breakdown: { kind: 'campanhas' | 'canais'; items: BreakdownItem[] };
  campaigns?: CampaignMetrics[];
  platforms?: PlatformMetrics[];
  fetchedAt: string;
}

export const METRICS_CONSUMERS: Array<{ label: string; detail: string }> = [
  { label: 'Planejamento de 30 dias', detail: 'Baseline dos KPIs e prioridades partem do investimento, leads e retorno reais.' },
  { label: 'Playbook', detail: 'O capítulo de Marketing compara o que você declarou com o que a plataforma mediu.' },
  { label: 'Dashboard de Marketing', detail: 'CPL e gargalo calculados com custo e leads reais do período.' },
  { label: 'CAC e LTV', detail: 'CAC real da mídia paga ao lado do CAC declarado.' },
  { label: 'Canais de Mídia', detail: 'Alocação de orçamento parte das campanhas e plataformas que já convertem.' },
];

export const EMPTY_TOTALS: MetricTotals = {
  spend: null,
  impressions: null,
  clicks: null,
  leads: null,
  purchases: null,
  revenue: null,
  sessions: null,
  users: null,
  engagementRate: null,
  reach: null,
};

// ─── Derivados ──────────────────────────────────────────────────────────

function ratio(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b <= 0) return null;
  return a / b;
}

export interface DerivedTotals {
  /** Custo por lead (R$). */
  cpl: number | null;
  /** Custo por clique (R$). */
  cpc: number | null;
  /** Taxa de clique, 0..1. */
  ctr: number | null;
  /** Custo por mil impressões (R$). */
  cpm: number | null;
  /** Lead por clique (ou sessão, no GA4), 0..1. */
  leadRate: number | null;
  /** Receita atribuída / investimento. */
  roas: number | null;
}

export function derive(t: MetricTotals): DerivedTotals {
  const base = t.clicks ?? t.sessions;
  return {
    cpl: ratio(t.spend, t.leads),
    cpc: ratio(t.spend, t.clicks),
    ctr: ratio(t.clicks, t.impressions),
    cpm: t.spend !== null && t.impressions ? (t.spend / t.impressions) * 1000 : null,
    leadRate: ratio(t.leads, base),
    roas: ratio(t.revenue, t.spend),
  };
}

/** Variação relativa entre dois valores (0.25 = +25%). */
export function delta(now: number | null, before: number | null): number | null {
  if (now === null || before === null || before === 0) return null;
  return (now - before) / Math.abs(before);
}

// ─── Cruzamento com o Maestro ───────────────────────────────────────────

/**
 * O que o aluno declarou nas atividades e o Dashboard já lê. Só o que entra
 * na conta do cruzamento; tudo opcional porque cada atividade pode não ter
 * sido respondida.
 */
export interface MaestroDeclared {
  /** Nome da empresa, para o texto. */
  company: string | null;
  /** Leads por mês declarados (Dashboard de Marketing). */
  leadsMes: number | null;
  /** Custo por lead declarado (R$). */
  cpl: number | null;
  /** Conversão lead → venda declarada, em % (0..100). */
  conversaoLeadVenda: number | null;
  /** Ticket médio declarado (R$). */
  ticketMedio: number | null;
  /** CAC declarado (R$). */
  cac: number | null;
  /** LTV declarado (R$). */
  ltv: number | null;
  /** Churn mensal declarado, em % (0..100). */
  churnMensal: number | null;
  /** Investimento mensal em marketing e vendas declarado (R$). */
  investimentoMes: number | null;
}

export type InsightTone = 'bom' | 'atencao' | 'critico' | 'neutro';

export interface CrossInsight {
  id: string;
  tone: InsightTone;
  title: string;
  body: string;
  /** Atividade do Maestro que vale revisitar, quando houver. */
  activityKey?: string;
  activityLabel?: string;
}

export interface CrossRow {
  id: string;
  label: string;
  /** Vindo da plataforma. */
  real: number | null;
  /** Vindo das atividades. */
  declared: number | null;
  unit: 'brl' | 'int' | 'pct' | 'ratio';
  /** Para qual lado melhora. */
  betterWhen: 'up' | 'down';
  note?: string;
}

export interface CrossAnalysis {
  rows: CrossRow[];
  insights: CrossInsight[];
  /** Estimativas que só existem juntando os dois lados. */
  estimates: {
    /** Leads do período, projetados para 30 dias. */
    leadsMes30: number | null;
    /** Vendas esperadas = leads × conversão declarada. */
    vendasEsperadas: number | null;
    /** Receita esperada = vendas × ticket declarado. */
    receitaEsperada: number | null;
    /** CAC real estimado = investimento / vendas esperadas. */
    cacReal: number | null;
    /** Retorno = receita esperada / investimento. */
    retorno: number | null;
    /** LTV : CAC usando o CAC real. */
    ltvCacReal: number | null;
  };
}

function toMonth(value: number | null, days: number): number | null {
  if (value === null || days <= 0) return null;
  return (value / days) * 30;
}

function pct(v: number | null): number | null {
  return v === null ? null : v * 100;
}

/**
 * Cruza o snapshot da plataforma com o que o aluno declarou. Determinístico
 * e sem IA de propósito: o valor está em mostrar o número real ao lado do
 * número que a pessoa acreditava, com a diferença explicada.
 */
export function crossAnalyze(snapshot: MetricSnapshot, declared: MaestroDeclared): CrossAnalysis {
  const t = snapshot.totals;
  const d = derive(t);
  const days = snapshot.period.days || 30;
  const isGa4 = snapshot.provider === 'ga4';

  const leadsMes30 = toMonth(t.leads, days);
  const spendMes30 = toMonth(t.spend, days);
  const conv = declared.conversaoLeadVenda !== null ? declared.conversaoLeadVenda / 100 : null;
  const vendasEsperadas = leadsMes30 !== null && conv !== null ? leadsMes30 * conv : null;
  const receitaEsperada =
    vendasEsperadas !== null && declared.ticketMedio !== null
      ? vendasEsperadas * declared.ticketMedio
      : null;
  const cacReal =
    spendMes30 !== null && vendasEsperadas !== null && vendasEsperadas > 0
      ? spendMes30 / vendasEsperadas
      : null;
  const retorno = ratio(receitaEsperada, spendMes30);
  const ltvCacReal = ratio(declared.ltv, cacReal);

  const rows: CrossRow[] = [];
  if (!isGa4) {
    rows.push({
      id: 'cpl',
      label: 'Custo por lead',
      real: d.cpl,
      declared: declared.cpl,
      unit: 'brl',
      betterWhen: 'down',
      note: 'Plataforma: investimento ÷ leads do período. Maestro: Dashboard de Marketing.',
    });
    rows.push({
      id: 'investimento',
      label: 'Investimento por mês',
      real: spendMes30,
      declared: declared.investimentoMes,
      unit: 'brl',
      betterWhen: 'down',
      note: 'Plataforma projetada para 30 dias. Maestro: CAC e LTV.',
    });
  }
  rows.push({
    id: 'leads',
    label: 'Leads por mês',
    real: leadsMes30,
    declared: declared.leadsMes,
    unit: 'int',
    betterWhen: 'up',
    note: isGa4
      ? 'GA4 conta eventos-chave. Maestro: Dashboard de Marketing.'
      : 'Plataforma projetada para 30 dias. Maestro: Dashboard de Marketing.',
  });
  if (!isGa4) {
    rows.push({
      id: 'cac',
      label: 'CAC',
      real: cacReal,
      declared: declared.cac,
      unit: 'brl',
      betterWhen: 'down',
      note: 'Real estimado: investimento ÷ (leads × conversão declarada).',
    });
    rows.push({
      id: 'ltv_cac',
      label: 'LTV : CAC',
      real: ltvCacReal,
      declared: declared.ltv !== null && declared.cac ? declared.ltv / declared.cac : null,
      unit: 'ratio',
      betterWhen: 'up',
    });
  }

  const insights: CrossInsight[] = [];

  // 1. CPL real vs declarado
  if (d.cpl !== null && declared.cpl !== null && declared.cpl > 0) {
    const diff = delta(d.cpl, declared.cpl);
    if (diff !== null && diff > 0.25) {
      insights.push({
        id: 'cpl-acima',
        tone: 'atencao',
        title: 'O lead custa mais do que você declarou',
        body: `A plataforma mostra CPL de ${fmtBRL(d.cpl)} contra ${fmtBRL(declared.cpl)} informado no Maestro (${fmtPct(diff)} acima). Refaça o Dashboard de Marketing com o número real: o diagnóstico e as metas estavam partindo de um custo otimista.`,
        activityKey: 'mkt-bloco-7-dashboard',
        activityLabel: 'Dashboard de Marketing',
      });
    } else if (diff !== null && diff < -0.25) {
      insights.push({
        id: 'cpl-abaixo',
        tone: 'bom',
        title: 'O lead está mais barato do que você pensava',
        body: `CPL real de ${fmtBRL(d.cpl)} contra ${fmtBRL(declared.cpl)} declarado. Há espaço para escalar o investimento enquanto o custo por venda se mantiver.`,
      });
    }
  }

  // 2. Leads reais vs declarados
  if (leadsMes30 !== null && declared.leadsMes !== null && declared.leadsMes > 0) {
    const diff = delta(leadsMes30, declared.leadsMes);
    if (diff !== null && Math.abs(diff) > 0.3) {
      const acima = diff > 0;
      insights.push({
        id: 'leads-diff',
        tone: acima ? 'neutro' : 'atencao',
        title: acima ? 'Entram mais leads do que o Maestro sabe' : 'Entram menos leads do que você declarou',
        body: acima
          ? `A plataforma projeta ${fmtInt(leadsMes30)} leads por mês; o Maestro tem ${fmtInt(declared.leadsMes)}. Parte da demanda não está sendo contada no funil: confira se todo lead da campanha chega ao WhatsApp ou ao CRM.`
          : `A plataforma projeta ${fmtInt(leadsMes30)} leads por mês; o Maestro tem ${fmtInt(declared.leadsMes)}. O volume declarado pode incluir orgânico e indicação, ou a campanha caiu. Vale separar as origens no CRM.`,
        activityKey: 'mkt-bloco-7-dashboard',
        activityLabel: 'Dashboard de Marketing',
      });
    }
  }

  // 3. CAC real vs declarado
  if (cacReal !== null && declared.cac !== null && declared.cac > 0) {
    const diff = delta(cacReal, declared.cac);
    if (diff !== null && diff > 0.3) {
      insights.push({
        id: 'cac-acima',
        tone: 'critico',
        title: 'O CAC real da mídia paga é maior que o declarado',
        body: `Com os leads da plataforma e a conversão que você informou, cada venda custa ${fmtBRL(cacReal)}, contra ${fmtBRL(declared.cac)} no Maestro. O CAC declarado provavelmente dilui orgânico e indicação; a mídia paga, sozinha, é menos eficiente do que parece.`,
        activityKey: 'mkt-bloco-8-cac-ltv',
        activityLabel: 'CAC e LTV',
      });
    }
  }

  // 4. LTV:CAC com CAC real
  if (ltvCacReal !== null) {
    if (ltvCacReal < 1) {
      insights.push({
        id: 'ltvcac-ruim',
        tone: 'critico',
        title: 'A mídia paga não se paga',
        body: `LTV : CAC real de ${ltvCacReal.toFixed(1)} : 1. Cada cliente vindo de anúncio devolve menos do que custou. Antes de investir mais, revise a oferta, a segmentação ou a conversão do WhatsApp.`,
        activityKey: 'mkt-bloco-5-oferta-irresistivel',
        activityLabel: 'Oferta Irresistível',
      });
    } else if (ltvCacReal >= 3) {
      insights.push({
        id: 'ltvcac-bom',
        tone: 'bom',
        title: 'A mídia paga está saudável',
        body: `LTV : CAC real de ${ltvCacReal.toFixed(1)} : 1. Acima de 3 há margem para aumentar o orçamento de forma gradual, acompanhando o CPL semana a semana.`,
      });
    }
  }

  // 5. Retorno estimado
  if (retorno !== null && spendMes30 !== null) {
    insights.push({
      id: 'retorno',
      tone: retorno >= 3 ? 'bom' : retorno >= 1.5 ? 'neutro' : 'atencao',
      title: `Cada R$ 1 investido volta como R$ ${retorno.toFixed(2)}`,
      body: `Estimativa com os leads da plataforma, a conversão de ${declared.conversaoLeadVenda?.toFixed(0)}% e o ticket de ${fmtBRL(declared.ticketMedio)} declarados: ${fmtBRL(receitaEsperada)} de receita esperada por mês para ${fmtBRL(spendMes30)} de investimento.`,
    });
  }

  // 6. Tendência vs período anterior
  if (snapshot.previous) {
    const p = snapshot.previous;
    const pd = derive(p);
    const cplDelta = delta(d.cpl, pd.cpl);
    if (cplDelta !== null && cplDelta > 0.2) {
      insights.push({
        id: 'cpl-subindo',
        tone: 'atencao',
        title: 'O custo por lead subiu no último período',
        body: `CPL ${fmtPct(cplDelta)} acima do período anterior (${fmtBRL(pd.cpl)} → ${fmtBRL(d.cpl)}). Sinal de criativo cansado ou público saturado: teste um ângulo novo antes de aumentar o orçamento.`,
        activityKey: 'mkt-bloco-4-ia-anuncios',
        activityLabel: 'IA nos Anúncios',
      });
    }
    const leadsDelta = delta(t.leads, p.leads);
    if (leadsDelta !== null && leadsDelta < -0.2) {
      insights.push({
        id: 'leads-caindo',
        tone: 'atencao',
        title: 'Os leads caíram em relação ao período anterior',
        body: `${fmtPct(leadsDelta)} de leads (${fmtInt(p.leads)} → ${fmtInt(t.leads)}). Se o investimento se manteve, o problema está no anúncio ou na página; se caiu, é só volume.`,
      });
    }
    const sessDelta = delta(t.sessions, p.sessions);
    if (isGa4 && sessDelta !== null && sessDelta > 0.2) {
      insights.push({
        id: 'sessoes-subindo',
        tone: 'bom',
        title: 'O site está recebendo mais visitas',
        body: `Sessões ${fmtPct(sessDelta)} acima do período anterior. Garanta que a frase de posicionamento e o WhatsApp estejam visíveis na primeira dobra para converter esse tráfego.`,
        activityKey: 'bloco-4-posicionamento',
        activityLabel: 'Posicionamento',
      });
    }
  }

  // 7. GA4: engajamento
  if (isGa4 && t.engagementRate !== null) {
    if (t.engagementRate < 0.4) {
      insights.push({
        id: 'engajamento-baixo',
        tone: 'atencao',
        title: 'Muita gente entra e sai sem interagir',
        body: `Taxa de engajamento de ${fmtPct(t.engagementRate, false)}. Abaixo de 40% costuma indicar página lenta ou promessa do anúncio diferente da página. Compare o título do anúncio com o título da página.`,
      });
    }
  }

  // 8. Faltou base no Maestro
  const faltando: string[] = [];
  if (declared.conversaoLeadVenda === null) faltando.push('conversão lead → venda');
  if (declared.ticketMedio === null) faltando.push('ticket médio');
  if (declared.leadsMes === null) faltando.push('leads por mês');
  if (faltando.length > 0 && !isGa4) {
    insights.push({
      id: 'faltam-dados',
      tone: 'neutro',
      title: 'Complete o Maestro para cruzar tudo',
      body: `Sem ${faltando.join(', ')} declarados, o cruzamento fica parcial. Responda o Dashboard de Marketing e o CAC e LTV para o Maestro calcular CAC real, retorno e LTV : CAC.`,
      activityKey: 'mkt-bloco-7-dashboard',
      activityLabel: 'Dashboard de Marketing',
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'sem-alerta',
      tone: 'bom',
      title: 'Plataforma e Maestro contam a mesma história',
      body: 'Os números reais ficaram perto do que você declarou nas atividades. Mantenha a sincronização semanal para pegar desvios cedo.',
    });
  }

  return {
    rows,
    insights,
    estimates: { leadsMes30, vendasEsperadas, receitaEsperada, cacReal, retorno, ltvCacReal },
  };
}

// ─── Formatação ─────────────────────────────────────────────────────────

export function fmtBRL(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return 'sem dado';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: v >= 100 ? 0 : 2 });
}

export function fmtInt(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return 'sem dado';
  return Math.round(v).toLocaleString('pt-BR');
}

/** `signed` = mostra +/- (variação); senão, mostra a taxa (0..1 → %). */
export function fmtPct(v: number | null, signed = true): string {
  if (v === null || !Number.isFinite(v)) return 'sem dado';
  const n = v * 100;
  const s = `${Math.abs(n) >= 10 ? n.toFixed(0) : n.toFixed(1)}%`;
  return signed ? (n > 0 ? `+${s}` : n < 0 ? `-${s.replace('-', '')}` : s) : s;
}

export function fmtMetric(v: number | null, unit: CrossRow['unit']): string {
  if (v === null) return 'sem dado';
  switch (unit) {
    case 'brl':
      return fmtBRL(v);
    case 'int':
      return fmtInt(v);
    case 'pct':
      return `${v.toFixed(1)}%`;
    case 'ratio':
      return `${v.toFixed(1)} : 1`;
  }
}
