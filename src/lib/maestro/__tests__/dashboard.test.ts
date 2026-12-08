import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_CENARIOS,
  buildGainComposition,
  buildLeaks,
  compositionTotal,
  foldSegments,
  buildLevers,
  computeProgress,
  formatDelta,
  metricDelta,
  parseMoney,
  projectScenarios,
  projectionGap,
  readMetricSeries,
  readStages,
  resolveBaseRevenue,
  type DashboardLever,
  type DashboardSubmission,
} from '../dashboard';
import type { ProgramDay } from '@/data/maestro/types';

const OTIMISTA = DASHBOARD_CENARIOS.find((c) => c.id === 'otimista')!;

function sub(
  activity_key: string,
  created_at: string,
  output: Record<string, unknown> = {},
  input: Record<string, unknown> = {},
): DashboardSubmission {
  return { activity_key, created_at, output, input };
}

describe('parseMoney', () => {
  it('lê números direto', () => {
    expect(parseMoney(12500)).toBe(12500);
    expect(parseMoney(0)).toBe(0);
  });

  it('lê moeda pt-BR com milhar e decimal', () => {
    expect(parseMoney('R$ 12.500,00')).toBe(12500);
    expect(parseMoney('R$ 1.200,50')).toBe(1200.5);
  });

  it('trata ponto de milhar sem decimal', () => {
    expect(parseMoney('R$ 12.500')).toBe(12500);
    expect(parseMoney('R$ 1.200.000')).toBe(1200000);
  });

  it('lê multiplicador por extenso', () => {
    expect(parseMoney('R$ 12 mil')).toBe(12000);
    expect(parseMoney('cerca de R$ 1,2 milhão')).toBe(1200000);
    // "milhão" não pode cair no teste de "mil" e sair mil vezes menor.
    expect(parseMoney('R$ 2 milhões')).toBe(2000000);
  });

  it('ignora sufixos e prefixos livres da IA', () => {
    expect(parseMoney('~R$ 8.000/mês')).toBe(8000);
    expect(parseMoney('aprox. R$ 450 por semana')).toBe(450);
  });

  it('devolve null — nunca zero — quando não há número', () => {
    expect(parseMoney('não sei estimar')).toBeNull();
    expect(parseMoney('')).toBeNull();
    expect(parseMoney(null)).toBeNull();
    expect(parseMoney(undefined)).toBeNull();
    expect(parseMoney({})).toBeNull();
  });
});

describe('readMetricSeries', () => {
  it('usa a submissão mais antiga como "antes" e a mais nova como "agora"', () => {
    const series = readMetricSeries([
      // Fora de ordem de propósito: a função ordena por created_at.
      sub('mkt-bloco-8-cac-ltv', '2026-03-01T10:00:00Z', { cac: 300, razao_ltv_cac: 4 }),
      sub('mkt-bloco-8-cac-ltv', '2026-01-01T10:00:00Z', { cac: 500, razao_ltv_cac: 2 }),
    ]);

    const cac = series.find((s) => s.def.id === 'cac')!;
    expect(cac.first.value).toBe(500);
    expect(cac.last.value).toBe(300);
    expect(cac.measurements).toBe(2);
    expect(cac.isSinglePoint).toBe(false);
  });

  it('marca medição única e repete o valor nas duas pontas', () => {
    const series = readMetricSeries([
      sub('ia-bloco-2-radar-gargalos', '2026-02-01T10:00:00Z', {
        custo_oculto_mensal: 'R$ 7.500',
        horas_desperdicadas_mes: 40,
      }),
    ]);

    const custo = series.find((s) => s.def.id === 'custo_oculto')!;
    expect(custo.isSinglePoint).toBe(true);
    expect(custo.first.value).toBe(7500);
    expect(custo.last.value).toBe(7500);
  });

  it('pula submissões cujo campo não tem valor utilizável', () => {
    const series = readMetricSeries([
      sub('ia-bloco-2-radar-gargalos', '2026-01-01T10:00:00Z', {
        custo_oculto_mensal: 'não consigo estimar',
      }),
      sub('ia-bloco-2-radar-gargalos', '2026-02-01T10:00:00Z', {
        custo_oculto_mensal: 'R$ 4.000',
      }),
    ]);

    const custo = series.find((s) => s.def.id === 'custo_oculto')!;
    expect(custo.measurements).toBe(1);
    expect(custo.last.value).toBe(4000);
  });

  it('não devolve métrica alguma sem a atividade de origem', () => {
    expect(readMetricSeries([])).toEqual([]);
  });
});

describe('metricDelta', () => {
  const series = (first: number, last: number, id = 'cac') =>
    readMetricSeries([
      sub(
        'mkt-bloco-8-cac-ltv',
        '2026-01-01T10:00:00Z',
        { cac: first, razao_ltv_cac: first },
      ),
      sub(
        'mkt-bloco-8-cac-ltv',
        '2026-02-01T10:00:00Z',
        { cac: last, razao_ltv_cac: last },
      ),
    ]).find((s) => s.def.id === id)!;

  it('CAC caindo melhora (betterWhen down)', () => {
    expect(metricDelta(series(500, 300))!.direction).toBe('melhorou');
  });

  it('CAC subindo piora', () => {
    expect(metricDelta(series(300, 500))!.direction).toBe('piorou');
  });

  it('LTV:CAC subindo melhora (betterWhen up)', () => {
    expect(metricDelta(series(2, 4, 'ltv_cac'))!.direction).toBe('melhorou');
  });

  it('variação abaixo do piso de ruído é estável', () => {
    expect(metricDelta(series(1000, 1005))!.direction).toBe('estavel');
  });

  it('medição única não tem delta', () => {
    const single = readMetricSeries([
      sub('mkt-bloco-8-cac-ltv', '2026-01-01T10:00:00Z', { cac: 400 }),
    ]).find((s) => s.def.id === 'cac')!;
    expect(metricDelta(single)).toBeNull();
  });

  it('formata o delta em % quando há baseline', () => {
    const delta = metricDelta(series(500, 400))!;
    expect(formatDelta(delta, 'brl')).toBe('-20%');
  });
});

describe('readStages', () => {
  it('normaliza a escala de cada estágio e guarda a 1ª medição', () => {
    const stages = readStages([
      sub('bloco-2-audit-10-dimensoes', '2026-01-01T10:00:00Z', {
        total: 20,
        tier_label: 'Marca inconsistente',
      }),
      sub('bloco-2-audit-10-dimensoes', '2026-03-01T10:00:00Z', {
        total: 30,
        tier_label: 'Marca em estruturação',
        priority_actions: [{ title: 'Padronizar o perfil' }],
      }),
    ]);

    const marca = stages.find((s) => s.def.id === 'marca')!;
    expect(marca.value).toBe(30);
    expect(marca.previousValue).toBe(20);
    // Escala 10..50 → 30 fica exatamente na metade.
    expect(marca.ratio).toBeCloseTo(0.5);
    expect(marca.stageLabel).toBe('Marca em estruturação');
    expect(marca.nextStep).toBe('Padronizar o perfil');
  });

  it('aceita nível 0 (maturidade em IA) sem tratá-lo como ausente', () => {
    const stages = readStages([
      sub('ia-bloco-7-maturidade-ia', '2026-01-01T10:00:00Z', {
        nivel: 0,
        nivel_label: 'Nível 0 — manual',
        proximo_passo: 'Criar a biblioteca de prompts',
      }),
    ]);
    expect(stages).toHaveLength(1);
    expect(stages[0].value).toBe(0);
    expect(stages[0].ratio).toBe(0);
  });
});

describe('resolveBaseRevenue', () => {
  it('prefere o faturamento do cadastro da empresa', () => {
    const base = resolveBaseRevenue({ current_monthly_revenue: 80000 }, [], []);
    expect(base).toEqual({
      value: 80000,
      source: 'faturamento mensal do cadastro da empresa',
      isDirect: true,
    });
  });

  it('compõe a base pelo Dashboard de Marketing quando falta o cadastro', () => {
    const subs = [
      sub(
        'mkt-bloco-7-dashboard',
        '2026-01-01T10:00:00Z',
        { cpl_atual: 30 },
        { leads_ultimos_30_dias: 200, conversao_lead_venda: 10 },
      ),
      sub('mkt-bloco-8-cac-ltv', '2026-01-01T10:00:00Z', { cac: 300 }, { ticket_medio: 1500 }),
    ];
    const base = resolveBaseRevenue(null, readMetricSeries(subs), subs);
    // 200 leads × 10% × R$ 1.500
    expect(base!.value).toBe(30000);
    expect(base!.isDirect).toBe(false);
  });

  it('cai para novos clientes × ticket quando não há dados de marketing', () => {
    const subs = [
      sub(
        'mkt-bloco-8-cac-ltv',
        '2026-01-01T10:00:00Z',
        { cac: 300 },
        { ticket_medio: 2000, novos_clientes: 12 },
      ),
    ];
    const base = resolveBaseRevenue(null, readMetricSeries(subs), subs);
    expect(base!.value).toBe(24000);
  });

  it('devolve null em vez de inventar uma base', () => {
    expect(resolveBaseRevenue(null, [], [])).toBeNull();
    expect(resolveBaseRevenue({ current_monthly_revenue: 0 }, [], [])).toBeNull();
  });
});

describe('buildLevers', () => {
  const subs = [
    sub('ia-bloco-5-raio-x-pipeline', '2026-01-01T10:00:00Z', {
      receita_potencial_travada: 'R$ 60.000',
      leads_em_risco: 14,
    }),
    sub('ia-bloco-2-radar-gargalos', '2026-01-01T10:00:00Z', {
      custo_oculto_mensal: 'R$ 9.000',
      horas_desperdicadas_mes: 50,
    }),
    sub('bloco-9-impacto-branding', '2026-01-01T10:00:00Z', { impacto_anual: 120000 }),
  ];

  it('monta uma alavanca por número declarado, com a origem rastreável', () => {
    const levers = buildLevers(readMetricSeries(subs), subs);
    const byId = new Map(levers.map((l) => [l.id, l]));

    expect(byId.get('pipeline')!.declaredValue).toBe(60000);
    expect(byId.get('pipeline')!.kind).toBe('pontual');

    expect(byId.get('gargalo')!.declaredValue).toBe(9000);
    expect(byId.get('gargalo')!.kind).toBe('recorrente');

    // Impacto ANUAL do branding entra como ganho mensal.
    expect(byId.get('branding')!.declaredValue).toBe(10000);

    for (const lever of levers) {
      expect(lever.originActivityKey).toBeTruthy();
      expect(lever.originLabel).toBeTruthy();
      expect(lever.assumption).toBeTruthy();
    }
  });

  it('não cria alavanca sem a atividade correspondente', () => {
    expect(buildLevers([], [])).toEqual([]);
  });

  it('ignora valor zerado — alavanca de R$ 0 só poluiria as premissas', () => {
    const zeroed = [
      sub('ia-bloco-2-radar-gargalos', '2026-01-01T10:00:00Z', { custo_oculto_mensal: 'R$ 0' }),
    ];
    expect(buildLevers(readMetricSeries(zeroed), zeroed)).toEqual([]);
  });
});

describe('projectScenarios', () => {
  const base = { value: 100000, source: 'teste', isDirect: true };
  const recorrente: DashboardLever = {
    id: 'gargalo',
    label: 'Fechar o gargalo',
    assumption: 'teste',
    declaredValue: 10000,
    kind: 'recorrente',
    rampMonths: 2,
    originActivityKey: 'ia-bloco-2-radar-gargalos',
    originLabel: 'Radar',
  };
  const pontual: DashboardLever = { ...recorrente, id: 'pipeline', kind: 'pontual', rampMonths: 3 };
  const otimista = DASHBOARD_CENARIOS.find((c) => c.id === 'otimista')!;
  const conservador = DASHBOARD_CENARIOS.find((c) => c.id === 'conservador')!;

  it('mês 0 é a medição de hoje e é idêntico nos dois cenários', () => {
    const p = projectScenarios({
      base,
      churnMensalPct: 5,
      levers: [recorrente],
      cenario: otimista,
    });
    expect(p.points[0].month).toBe(0);
    expect(p.points[0].seguindo).toBe(100000);
    expect(p.points[0].semSeguir).toBe(100000);
  });

  it('o cenário sem seguir decai pelo churn declarado', () => {
    const p = projectScenarios({ base, churnMensalPct: 10, levers: [], cenario: otimista });
    expect(p.points[1].semSeguir).toBeCloseTo(90000);
    expect(p.points[2].semSeguir).toBeCloseTo(81000);
  });

  it('churn nulo deixa a linha sem seguir estável', () => {
    const p = projectScenarios({ base, churnMensalPct: null, levers: [], cenario: otimista });
    expect(p.points[12].semSeguir).toBe(100000);
    expect(p.churnSeguindoPct).toBeNull();
  });

  it('a alavanca recorrente sobe em rampa e estabiliza', () => {
    const p = projectScenarios({ base, churnMensalPct: null, levers: [recorrente], cenario: otimista });
    expect(p.points[1].seguindo).toBeCloseTo(105000); // metade da rampa
    expect(p.points[2].seguindo).toBeCloseTo(110000); // regime
    expect(p.points[12].seguindo).toBeCloseTo(110000);
  });

  it('a alavanca pontual se esgota após a rampa', () => {
    const p = projectScenarios({ base, churnMensalPct: null, levers: [pontual], cenario: otimista });
    expect(p.points[3].seguindo).toBeCloseTo(100000 + 10000 / 3);
    expect(p.points[4].seguindo).toBeCloseTo(100000);
  });

  it('o cenário conservador aplica metade do ganho declarado', () => {
    const full = projectScenarios({ base, churnMensalPct: null, levers: [recorrente], cenario: otimista });
    const half = projectScenarios({ base, churnMensalPct: null, levers: [recorrente], cenario: conservador });
    expect(half.levers[0].appliedValue).toBe(full.levers[0].appliedValue / 2);
    expect(half.gap).toBeCloseTo(full.gap / 2);
  });

  it('seguir reduz o churn, e o gap sai da diferença dos dois totais', () => {
    const p = projectScenarios({ base, churnMensalPct: 8, levers: [], cenario: otimista });
    expect(p.churnSeguindoPct).toBeCloseTo(4); // metade, no fator cheio
    expect(p.gap).toBeCloseTo(p.totalSeguindo - p.totalSemSeguir);
    expect(p.gap).toBeGreaterThan(0);
  });

  it('o total ignora o mês 0 — ele é o presente, não um mês projetado', () => {
    const p = projectScenarios({ base, churnMensalPct: null, levers: [], cenario: otimista });
    expect(p.totalSemSeguir).toBeCloseTo(100000 * 12);
  });
});

describe('projectionGap', () => {
  const lever: DashboardLever = {
    id: 'x',
    label: 'x',
    assumption: 'x',
    declaredValue: 1,
    kind: 'recorrente',
    rampMonths: 1,
    originActivityKey: 'k',
    originLabel: 'k',
  };

  it('sem base, aponta as atividades que produzem a receita de partida', () => {
    const gap = projectionGap(null, [lever])!;
    expect(gap.reason).toBe('sem_base');
    expect(gap.missing.length).toBeGreaterThan(0);
  });

  it('com base e sem alavanca, aponta as atividades que quantificam ganho', () => {
    const gap = projectionGap({ value: 1, source: 's', isDirect: true }, [])!;
    expect(gap.reason).toBe('sem_alavanca');
  });

  it('com base e alavanca, não há lacuna', () => {
    expect(projectionGap({ value: 1, source: 's', isDirect: true }, [lever])).toBeNull();
  });
});

describe('computeProgress', () => {
  const program: ProgramDay[] = [
    {
      day: 1,
      title: 'Manual 1',
      subtitle: '',
      description: '',
      available: true,
      tabLabel: 'Manual 1',
      heroDescription: '',
      horario: '',
      foco: '',
      modules: [],
      blocos: [
        {
          id: 1,
          title: 'Bloco A',
          description: '',
          blocks: [
            { type: 'activity', activity_key: 'a1' },
            { type: 'activity', activity_key: 'a2' },
            { type: 'paragraph', text: 'não é atividade' },
          ],
        },
        {
          id: 2,
          title: 'Bloco B',
          description: '',
          blocks: [{ type: 'activity', activity_key: 'a3' }],
        },
      ],
    },
  ];

  it('conta concluídas e puladas em parcelas separadas', () => {
    const p = computeProgress(program, new Set(['a1']), new Set(['a2']), []);
    expect(p.total).toBe(3);
    expect(p.done).toBe(1);
    expect(p.skipped).toBe(1);
    expect(p.manuais[0].pending).toEqual(['Bloco B']);
  });

  it('uma resposta real ganha do skip da mesma atividade', () => {
    const p = computeProgress(program, new Set(['a1']), new Set(['a1']), []);
    expect(p.done).toBe(1);
    expect(p.skipped).toBe(0);
  });

  it('o ritmo olha só as últimas 4 semanas', () => {
    const now = new Date('2026-03-01T00:00:00Z');
    const p = computeProgress(program, new Set(), new Set(), [
      '2026-02-25T00:00:00Z',
      '2026-02-20T00:00:00Z',
      // Fora da janela — não entra no ritmo.
      '2025-12-01T00:00:00Z',
    ], now);
    expect(p.perWeek).toBeCloseTo(0.5); // 2 atividades / 4 semanas
    expect(p.weeksToFinish).toBe(6);
  });

  it('sem atividade recente, não finge ritmo nem previsão', () => {
    const now = new Date('2026-03-01T00:00:00Z');
    const p = computeProgress(program, new Set(), new Set(), ['2025-01-01T00:00:00Z'], now);
    expect(p.perWeek).toBeNull();
    expect(p.weeksToFinish).toBeNull();
  });
});

describe('foldSegments', () => {
  const seg = (id: string, value: number) => ({
    id,
    label: id,
    value,
    originActivityKey: 'k',
    originLabel: 'k',
  });

  it('mantém até três setores, em ordem decrescente', () => {
    const out = foldSegments([seg('a', 10), seg('b', 30), seg('c', 20)]);
    expect(out.map((s) => s.id)).toEqual(['b', 'c', 'a']);
  });

  it('dobra a cauda em "Outros" em vez de gerar uma 4ª cor', () => {
    const out = foldSegments([seg('a', 40), seg('b', 30), seg('c', 20), seg('d', 10)]);
    expect(out).toHaveLength(3);
    expect(out[2].id).toBe('outros');
    // Nada se perde: o inteiro continua inteiro.
    expect(out.reduce((s, x) => s + x.value, 0)).toBe(100);
  });

  it('descarta setor zerado — fatia de 0% não existe na rosca', () => {
    expect(foldSegments([seg('a', 10), seg('b', 0)])).toHaveLength(1);
  });
});

describe('buildLeaks', () => {
  const base = { value: 100000, source: 'teste', isDirect: true };
  const subs = [
    sub('ia-bloco-2-radar-gargalos', '2026-01-01T10:00:00Z', {
      custo_oculto_mensal: 'R$ 5.000',
    }),
    sub('ia-bloco-5-raio-x-pipeline', '2026-01-01T10:00:00Z', {
      receita_potencial_travada: 'R$ 40.000',
    }),
    sub('mkt-bloco-8-churn-retencao', '2026-01-01T10:00:00Z', { churn_mensal_pct: 5 }),
  ];

  it('anualiza o custo oculto e conta o pipeline uma vez só', () => {
    const leaks = buildLeaks(readMetricSeries(subs), base);
    const byId = new Map(leaks.map((l) => [l.id, l]));
    expect(byId.get('custo_oculto')!.value).toBe(5000 * 12);
    expect(byId.get('pipeline')!.value).toBe(40000);
  });

  it('a perda por churn usa a mesma conta do cenário "sem seguir"', () => {
    const leaks = buildLeaks(readMetricSeries(subs), base);
    const churn = leaks.find((l) => l.id === 'churn')!;

    let expected = 0;
    for (let m = 1; m <= 12; m++) expected += 100000 - 100000 * Math.pow(0.95, m);
    expect(churn.value).toBeCloseTo(expected);

    // E fecha com a projeção: a receita que a linha "sem seguir" deixa de
    // entregar em 12 meses é exatamente esse vazamento.
    const p = projectScenarios({ base, churnMensalPct: 5, levers: [], cenario: OTIMISTA });
    expect(100000 * 12 - p.totalSemSeguir).toBeCloseTo(churn.value);
  });

  it('sem base de receita, não inventa perda por churn', () => {
    const leaks = buildLeaks(readMetricSeries(subs), null);
    expect(leaks.find((l) => l.id === 'churn')).toBeUndefined();
    expect(leaks.length).toBe(2);
  });

  it('sem atividade alguma, devolve lista vazia (o cartão mostra o estado vazio)', () => {
    expect(buildLeaks([], base)).toEqual([]);
  });
});

describe('buildGainComposition', () => {
  const base = { value: 100000, source: 'teste', isDirect: true };
  const lever = {
    id: 'gargalo',
    label: 'Fechar o gargalo',
    assumption: 'x',
    declaredValue: 10000,
    kind: 'recorrente' as const,
    rampMonths: 1,
    originActivityKey: 'ia-bloco-2-radar-gargalos',
    originLabel: 'Radar',
  };

  it('as parcelas somam exatamente o gap da manchete', () => {
    const p = projectScenarios({
      base,
      churnMensalPct: 6,
      levers: [lever],
      cenario: OTIMISTA,
    });
    const gain = buildGainComposition(p);
    expect(compositionTotal(gain)).toBeCloseTo(p.gap);
  });

  it('separa o que vem de alavanca do que vem só de segurar o churn', () => {
    const p = projectScenarios({
      base,
      churnMensalPct: 6,
      levers: [lever],
      cenario: OTIMISTA,
    });
    const ids = buildGainComposition(p).map((g) => g.id);
    expect(ids).toContain('gargalo');
    expect(ids).toContain('churn_evitado');
  });

  it('sem churn, o ganho é só das alavancas', () => {
    const p = projectScenarios({
      base,
      churnMensalPct: null,
      levers: [lever],
      cenario: OTIMISTA,
    });
    expect(buildGainComposition(p).map((g) => g.id)).toEqual(['gargalo']);
  });
});
