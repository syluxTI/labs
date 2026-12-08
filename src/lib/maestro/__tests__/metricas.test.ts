import { describe, expect, it } from 'vitest';
import {
  crossAnalyze,
  delta,
  derive,
  EMPTY_TOTALS,
  fmtBRL,
  fmtPct,
  type MaestroDeclared,
  type MetricSnapshot,
} from '../metricas';

const DECLARED: MaestroDeclared = {
  company: 'MY SHOP',
  leadsMes: 1450,
  cpl: 6.76,
  conversaoLeadVenda: 12,
  ticketMedio: 280,
  cac: 100,
  ltv: 2800,
  churnMensal: 7,
  investimentoMes: 18000,
};

function snapshot(partial: Partial<MetricSnapshot['totals']>, previous: Partial<MetricSnapshot['totals']> | null = null): MetricSnapshot {
  return {
    provider: 'meta',
    accountId: 'act_1',
    accountName: 'MY SHOP Ads',
    currency: 'BRL',
    period: { start: '2026-10-07', end: '2026-11-05', days: 30 },
    totals: { ...EMPTY_TOTALS, ...partial },
    previous: previous ? { ...EMPTY_TOTALS, ...previous } : null,
    daily: [],
    breakdown: { kind: 'campanhas', items: [] },
    fetchedAt: '2026-11-06T12:00:00Z',
  };
}

describe('derive', () => {
  it('calcula CPL, CPC, CTR, CPM e taxa de lead', () => {
    const d = derive({ ...EMPTY_TOTALS, spend: 3000, impressions: 100000, clicks: 2500, leads: 300 });
    expect(d.cpl).toBe(10);
    expect(d.cpc).toBe(1.2);
    expect(d.ctr).toBe(0.025);
    expect(d.cpm).toBe(30);
    expect(d.leadRate).toBe(0.12);
    expect(d.roas).toBeNull();
  });

  it('devolve null quando falta a base', () => {
    const d = derive({ ...EMPTY_TOTALS, spend: 100 });
    expect(d.cpl).toBeNull();
    expect(d.ctr).toBeNull();
  });
});

describe('delta', () => {
  it('variação relativa', () => {
    expect(delta(120, 100)).toBeCloseTo(0.2);
    expect(delta(80, 100)).toBeCloseTo(-0.2);
    expect(delta(10, 0)).toBeNull();
    expect(delta(null, 5)).toBeNull();
  });
});

describe('crossAnalyze', () => {
  it('monta as linhas com real e declarado e as estimativas', () => {
    const r = crossAnalyze(snapshot({ spend: 3000, impressions: 100000, clicks: 2500, leads: 300 }), DECLARED);
    const cpl = r.rows.find((x) => x.id === 'cpl')!;
    expect(cpl.real).toBe(10);
    expect(cpl.declared).toBe(6.76);
    expect(r.estimates.leadsMes30).toBe(300);
    expect(r.estimates.vendasEsperadas).toBeCloseTo(36);
    expect(r.estimates.receitaEsperada).toBeCloseTo(10080);
    expect(r.estimates.cacReal).toBeCloseTo(3000 / 36);
    expect(r.estimates.retorno).toBeCloseTo(3.36);
  });

  it('alerta quando o CPL real passa muito do declarado e recomenda a atividade', () => {
    const r = crossAnalyze(snapshot({ spend: 3000, clicks: 2500, leads: 300 }), DECLARED);
    const i = r.insights.find((x) => x.id === 'cpl-acima');
    expect(i?.tone).toBe('atencao');
    expect(i?.activityKey).toBe('mkt-bloco-7-dashboard');
  });

  it('alerta de leads muito abaixo do declarado', () => {
    const r = crossAnalyze(snapshot({ spend: 3000, clicks: 2500, leads: 300 }), DECLARED);
    expect(r.insights.some((x) => x.id === 'leads-diff' && x.tone === 'atencao')).toBe(true);
  });

  it('mídia que não se paga vira alerta crítico', () => {
    const r = crossAnalyze(snapshot({ spend: 9000, clicks: 1000, leads: 20 }), DECLARED);
    expect(r.insights.some((x) => x.id === 'ltvcac-ruim' && x.tone === 'critico')).toBe(true);
  });

  it('tendência: CPL subindo em relação ao período anterior', () => {
    const r = crossAnalyze(
      snapshot({ spend: 3000, clicks: 2500, leads: 200 }, { spend: 3000, clicks: 2500, leads: 400 }),
      DECLARED,
    );
    expect(r.insights.some((x) => x.id === 'cpl-subindo')).toBe(true);
    expect(r.insights.some((x) => x.id === 'leads-caindo')).toBe(true);
  });

  it('GA4 não cruza CPL nem CAC e lê engajamento', () => {
    const s: MetricSnapshot = { ...snapshot({ sessions: 5000, users: 4000, leads: 90, engagementRate: 0.3 }), provider: 'ga4' };
    const r = crossAnalyze(s, DECLARED);
    expect(r.rows.map((x) => x.id)).toEqual(['leads']);
    expect(r.insights.some((x) => x.id === 'engajamento-baixo')).toBe(true);
  });

  it('sem dados do Maestro, pede para completar as atividades', () => {
    const r = crossAnalyze(snapshot({ spend: 3000, clicks: 2500, leads: 300 }), {
      ...DECLARED,
      conversaoLeadVenda: null,
      ticketMedio: null,
      leadsMes: null,
      cpl: null,
      cac: null,
      ltv: null,
    });
    expect(r.estimates.vendasEsperadas).toBeNull();
    expect(r.insights.some((x) => x.id === 'faltam-dados')).toBe(true);
  });

  it('tudo alinhado devolve uma leitura positiva', () => {
    const r = crossAnalyze(snapshot({ spend: 9800, clicks: 20000, leads: 1450 }), DECLARED);
    expect(r.insights.length).toBeGreaterThan(0);
    expect(r.insights.some((x) => x.tone === 'critico')).toBe(false);
  });
});

describe('formatadores', () => {
  it('BRL e percentual', () => {
    expect(fmtBRL(1234.5)).toMatch(/R\$\s?1\.235/);
    expect(fmtBRL(null)).toBe('sem dado');
    expect(fmtPct(0.254)).toBe('+25%');
    expect(fmtPct(-0.05)).toBe('-5.0%');
    expect(fmtPct(0.42, false)).toBe('42%');
  });
});
