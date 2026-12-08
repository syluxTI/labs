import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { MaestroDashboardData } from '@/hooks/maestro/useMaestroDashboard';
import {
  buildLevers,
  readMetricSeries,
  readStages,
  resolveBaseRevenue,
  type DashboardSubmission,
} from '@/lib/maestro/dashboard';

/* O painel não faz conta nenhuma — a matemática vive em lib/maestro/dashboard
   (testada em data.test.ts). O que estes testes protegem é a FACHADA:
   que cada faixa renderize o que derivou, que os estados vazios apareçam em
   vez de uma tela quebrada para quem acabou de entrar, e que o esqueleto
   tenha a forma do conteúdo enquanto a query não resolve.

   O gráfico (recharts) é lazy e a ResponsiveContainer não tem largura no
   jsdom, então o que se verifica é a camada ao redor dele: manchete, seletor
   de cenário e o painel de premissas — que é justamente a parte que precisa
   estar correta para o número não ser lido como adivinhação. */

const dashboardState: { data: MaestroDashboardData } = { data: emptyDashboard() };

vi.mock('@/hooks/maestro/useMaestroDashboard', () => ({
  useMaestroDashboard: () => dashboardState.data,
}));

// Importado depois do mock para o lazy/Suspense do painel resolver contra ele.
const { DashboardPanel } = await import('../DashboardPanel');

function emptyDashboard(): MaestroDashboardData {
  return {
    company: null,
    stages: [],
    metrics: [],
    levers: [],
    base: null,
    progress: { manuais: [], total: 0, done: 0, skipped: 0, perWeek: null, weeksToFinish: null },
    plano: null,
    target: { businessId: null, productId: null },
    isLoading: false,
  };
}

function sub(
  activity_key: string,
  created_at: string,
  output: Record<string, unknown> = {},
  input: Record<string, unknown> = {},
): DashboardSubmission {
  return { activity_key, created_at, output, input };
}

/** Aluno com as atividades numéricas respondidas duas vezes. */
function fullDashboard(): MaestroDashboardData {
  const subs: DashboardSubmission[] = [
    sub('mkt-bloco-8-cac-ltv', '2026-01-10T10:00:00Z', { cac: 500, ltv: 6000, razao_ltv_cac: 12 }, { ticket_medio: 1500 }),
    sub('mkt-bloco-8-cac-ltv', '2026-03-10T10:00:00Z', { cac: 350, ltv: 7500, razao_ltv_cac: 21 }, { ticket_medio: 1800 }),
    sub('mkt-bloco-8-churn-retencao', '2026-03-10T10:00:00Z', { churn_mensal_pct: 6 }),
    sub('ia-bloco-2-radar-gargalos', '2026-03-11T10:00:00Z', {
      custo_oculto_mensal: 'R$ 9.000',
      horas_desperdicadas_mes: 48,
    }),
    sub('ia-bloco-5-raio-x-pipeline', '2026-03-11T10:00:00Z', {
      receita_potencial_travada: 'R$ 60.000',
      leads_em_risco: 14,
    }),
    sub('ia-bloco-7-maturidade-ia', '2026-03-12T10:00:00Z', {
      nivel: 2,
      nivel_label: 'Nível 2 — IA assistindo',
      proximo_passo: 'Montar a biblioteca de prompts do time',
    }),
  ];

  const metrics = readMetricSeries(subs);

  return {
    ...emptyDashboard(),
    company: { name: 'Padaria do Bairro', current_monthly_revenue: 120000 },
    stages: readStages(subs),
    metrics,
    levers: buildLevers(metrics, subs),
    base: resolveBaseRevenue({ current_monthly_revenue: 120000 }, metrics, subs),
    progress: {
      manuais: [
        { day: 1, label: 'Manual 1', title: 'Fundação', total: 8, done: 6, skipped: 1, pending: ['Bloco 7'] },
        { day: 2, label: 'Manual 2', title: 'Marca', total: 6, done: 2, skipped: 0, pending: ['Bloco 3', 'Bloco 4'] },
      ],
      total: 14,
      done: 8,
      skipped: 1,
      perWeek: 2,
      weeksToFinish: 3,
    },
  };
}

function renderPanel() {
  return render(
    <MemoryRouter>
      <DashboardPanel />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  dashboardState.data = emptyDashboard();
});

describe('DashboardPanel — carregando', () => {
  it('mostra esqueleto com a forma das faixas, não "Carregando..."', () => {
    dashboardState.data = { ...emptyDashboard(), isLoading: true };
    renderPanel();

    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Carregando\.\.\./)).not.toBeInTheDocument();
  });
});

describe('DashboardPanel — aluno novo (nada respondido)', () => {
  it('cada faixa convida à atividade que a preenche, em vez de ficar vazia', () => {
    renderPanel();

    expect(screen.getByText(/Nenhum diagnóstico respondido ainda/)).toBeInTheDocument();
    expect(screen.getByText(/Nenhuma métrica medida ainda/)).toBeInTheDocument();
    expect(screen.getByText(/Falta uma receita mensal de partida/)).toBeInTheDocument();

    // Os atalhos nominais — "falta isso" com nome e link, não só barra vazia.
    expect(screen.getAllByRole('link', { name: /Maturidade em IA/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Radar de Gargalos/ }).length).toBeGreaterThan(0);
  });

  it('o atalho leva à ÂNCORA da atividade, não ao topo do bloco', () => {
    renderPanel();

    // `#activity-<key>` é o que faz o BlockContent rolar até a atividade; sem
    // o hash o cliente cai no topo do bloco e tem de procurá-la no conteúdo.
    const [link] = screen.getAllByRole('link', { name: /Radar de Gargalos/ });
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining('#activity-ia-bloco-2-radar-gargalos'),
    );
  });

  it('todo atalho renderizado resolve para um bloco real do programa', () => {
    renderPanel();
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^\/maestro\/dia\/\d+\/bloco\/\d+#activity-/);
    }
  });

  it('atividade fora do programa não vira link morto', () => {
    renderPanel();

    // O bloco 8 de Marketing está comentado em data/maestro/marketing.ts, então
    // CAC & LTV não tem página — o atalho simplesmente não é renderizado, em
    // vez de virar um controle que não leva a lugar nenhum.
    expect(screen.queryByRole('link', { name: /CAC & LTV/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /CAC & LTV/ })).not.toBeInTheDocument();
  });

  it('não promete planejamento que não existe', () => {
    renderPanel();
    expect(screen.getByText(/Planejamento de 30 dias ainda não foi gerado/)).toBeInTheDocument();
  });
});

describe('DashboardPanel — aluno com dados', () => {
  beforeEach(() => {
    dashboardState.data = fullDashboard();
  });

  it('faixa 1 mostra o estágio medido e o próximo passo do diagnóstico', () => {
    renderPanel();
    expect(screen.getByText('Padaria do Bairro hoje')).toBeInTheDocument();
    expect(screen.getByText('Nível 2 — IA assistindo')).toBeInTheDocument();
    expect(screen.getByText('Montar a biblioteca de prompts do time')).toBeInTheDocument();
  });

  it('a rosca de progresso separa concluídas, puladas e pendentes', () => {
    renderPanel();

    // A rosca é `role="img"`: a leitura exata vive no aria-label e na legenda,
    // porque pizza mostra proporção, não quantidade.
    expect(screen.getByLabelText('8 de 14 atividades concluídas')).toBeInTheDocument();
    expect(screen.getByText('Concluídas')).toBeInTheDocument();
    expect(screen.getByText('Puladas')).toBeInTheDocument();
    expect(screen.getByText('Pendentes')).toBeInTheDocument();
    // 8/14 = 57%, no miolo da rosca e na linha da legenda.
    expect(screen.getAllByText('57%').length).toBeGreaterThan(0);
  });

  it('um anel por manual, com o ritmo ao lado', () => {
    renderPanel();
    expect(screen.getByLabelText('Manual 1: 6 de 8 concluídas')).toBeInTheDocument();
    expect(screen.getByLabelText('Manual 2: 2 de 6 concluídas')).toBeInTheDocument();
    expect(screen.getByText(/conclui em ~3 sem\./)).toBeInTheDocument();
  });

  it('os números da empresa ficam em cartões, não em pizza', () => {
    renderPanel();

    // CAC caiu de 500 para 350 → melhora de 30%. Unidades diferentes (R$, %,
    // razão) não formam um inteiro: cada métrica é um número com seu delta.
    expect(screen.getByText('R$ 350')).toBeInTheDocument();
    expect(screen.getByText('antes R$ 500')).toBeInTheDocument();
    expect(screen.getByText('-30%')).toBeInTheDocument();
  });

  it('métrica cuja atividade saiu do programa mantém o valor, sem convite a remedir', () => {
    renderPanel();

    // O valor medido continua lá...
    expect(screen.getByText('R$ 350')).toBeInTheDocument();
    // ...mas CAC & LTV não tem página hoje, então nenhum "Remedir" aponta para
    // ela. Os que existem são das atividades que seguem no programa.
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toContain('mkt-bloco-8-cac-ltv');
    }
  });

  it('marca a métrica de medição única em vez de fingir comparação', () => {
    renderPanel();
    expect(screen.getAllByText(/1ª medição ·/).length).toBeGreaterThan(0);
  });

  it('a rosca de vazamentos anualiza e soma o que cada atividade declarou', () => {
    renderPanel();

    expect(screen.getByText('Onde o dinheiro vaza')).toBeInTheDocument();
    // Cada setor é um link para a atividade que o produziu...
    expect(screen.getByRole('link', { name: 'Gargalo operacional' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pipeline parado' })).toBeInTheDocument();
    // ...exceto o churn, cuja atividade está fora do programa: fica texto.
    expect(screen.getByText('Clientes perdidos')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Clientes perdidos' })).not.toBeInTheDocument();
    // R$ 9.000/mês × 12 = R$ 108 mil, rotulado ao lado do setor.
    expect(screen.getByText('R$ 108 mil')).toBeInTheDocument();
  });

  it('a rosca do ganho mostra de onde vem o gap, e o cenário abre no conservador', () => {
    renderPanel();

    expect(screen.getByRole('button', { name: 'Conservador' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Otimista' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(
      screen.getByRole('link', { name: 'Destravar a receita parada no pipeline' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Fechar o gargalo principal' })).toBeInTheDocument();
  });

  it('as premissas ficam abertas: partida, churn e a origem de cada alavanca', () => {
    renderPanel();

    expect(screen.getByText('Partida')).toBeInTheDocument();
    expect(screen.getByText(/faturamento mensal do cadastro da empresa/)).toBeInTheDocument();
    // O número e o sufixo são nós de texto separados no JSX — casa pelo trecho
    // estável em vez de pelo texto inteiro.
    expect(screen.getByText(/mês sem seguir/)).toBeInTheDocument();
    // A origem é clicável: o cliente confere o número na atividade que o gerou.
    const origem = screen.getByRole('link', { name: 'Radar de Gargalos' });
    expect(origem).toHaveAttribute(
      'href',
      expect.stringContaining('#activity-ia-bloco-2-radar-gargalos'),
    );
  });

  it('declara que a projeção é projeção e qual premissa não vem dos dados', () => {
    renderPanel();
    expect(screen.getByText(/o default é o cenário mais conservador/)).toBeInTheDocument();
  });
});
