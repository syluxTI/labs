/**
 * Renderiza o PDF de verdade.
 *
 * Um PDF que compila em TS ainda quebra em runtime: estilo inválido, unidade
 * que o @react-pdf não aceita, `fontStyle` sem fonte registrada. O único jeito
 * de saber é renderizar. Este teste gera o buffer e confere que saiu um PDF.
 *
 * Cobre os dois modos: com memória de cálculo e sem (ciclo sem matriz).
 */
import { describe, it, expect } from "vitest";
import { pdf } from "@react-pdf/renderer";
import { DiagnosticoEstruturalPdf } from "@/components/core/pdf/DiagnosticoEstruturalPdf";
import {
  resolveDiagnosticoDocumento,
  type DiagnosticoDocumentoVM,
  type ResolveDiagnosticoDocumentoInput,
} from "@/lib/core/diagnostico-documento";
import type { DiagnosticoEstruturalReport } from "@/types/core/ai-reports";
import type {
  MatrizDecisaoRow,
  SubcriterioScoreRow,
} from "@/hooks/core/useMatrizDecisao";

const bloco = (titulo: string) => ({
  titulo,
  texto:
    "Texto de teste com densidade suficiente para o slide diagramar como no modelo, cobrindo o mínimo do schema do gerador sem depender da IA.",
});

const report: DiagnosticoEstruturalReport = {
  capa: {
    empresa: "Empresa Teste",
    data: "29/07/2026",
    consultor: "Consultor Teste",
    subtitulo:
      "Consultoria Estratégica para Escalabilidade e Sustentabilidade de Negócios",
  },
  sumario: {
    quem_somos: bloco("Fundação e Consolidação"),
    onde_estamos: bloco("O Platô da Escalabilidade"),
    onde_queremos_chegar: bloco("Visão de Futuro e Escala"),
    destaques: [
      { label: "MOTOR COMERCIAL", valor: "Improvisado (8% Conv.)" },
      { label: "GESTÃO ATUAL", valor: "Reativa e Centralizada" },
      { label: "DEPENDÊNCIA", valor: "Foco no Proprietário" },
    ],
  },
  fluxo_sistema: {
    cadeia: [
      { pilar: "gestao", tag: "PONTO DE FALHA" },
      { pilar: "pessoas", tag: "DEPENDÊNCIA" },
      { pilar: "receita", tag: "INSTABILIDADE" },
      { pilar: "operacao", tag: "OCIOSIDADE" },
    ],
    efeito_cascata:
      "O diagnóstico revela que a fragilidade na Gestão impacta diretamente a performance das Pessoas, gerando dependência excessiva do proprietário. Essa falta de autonomia compromete a geração de Receita, que opera abaixo do potencial por falta de método, levando à ociosidade da Operação e culminando em Perdas financeiras diretas.",
  },
  matriz_contradicoes: (["receita", "gestao", "operacao", "pessoas"] as const).map(
    (pilar) => ({
      pilar,
      percepcao_interna: "Demanda suficiente e controle do negócio.",
      realidade_operacional: "Conversão não controlada nem consistente.",
      evidencia_tecnica: "Taxa de ~8% vs. 15% de mercado.",
      leitura_core: "Ausência de Sistema.",
    }),
  ),
  forca_por_pilar: (["receita", "gestao", "operacao", "pessoas"] as const).map(
    (pilar) => ({
      pilar,
      contradicao: bloco("Demanda Validada vs. Motor Improvisado"),
      sintomas: bloco("Instabilidade e Baixa Conversão"),
      causa_raiz: bloco("Ausência de Sistema Comercial"),
    }),
  ),
  mapa_perdas: {
    potencial_mensal_brl: 450_000,
    perdas: [
      {
        titulo: "Gap de Conversão",
        valor_brl: 128_000,
        descricao: "Erosão direta causada pela baixa taxa de fechamento.",
      },
      {
        titulo: "Falha de Follow-up",
        valor_brl: 48_000,
        descricao: "Leads qualificados que escorrem do funil.",
      },
      {
        titulo: "Ociosidade Operacional",
        valor_brl: 20_000,
        descricao: "Capacidade instalada subutilizada.",
      },
    ],
  },
  arvore_causa_raiz: {
    sintomas_visiveis:
      "Baixa taxa de conversão comercial, instabilidade crônica de receita mensal e dependência severa da microgestão do proprietário.",
    causas_imediatas:
      "Ausência de um processo comercial estruturado, falta de indicadores de gestão e rotinas de acompanhamento.",
    causas_subjacentes:
      "Inexistência de rotinas estruturadas para planejamento e execução, e cultura organizacional centrada no proprietário.",
    causa_raiz_fundamental: "AUSÊNCIA DE SISTEMA",
  },
  prioridade_foco: {
    exclusoes_texto:
      "Não serão realizados investimentos em novas tecnologias ou expansão para novos mercados antes da consolidação dos processos internos.",
  },
  sistema_em_movimento: {
    prioridades: [
      {
        titulo: "Estruturar Pessoas",
        metrica: "clareza de função e alçada de decisão",
        nota: "libera o dono da microgestão diária",
      },
    ],
    resultado: ["previsibilidade · controle", "escala sustentável"],
  },
  okr: {
    objetivos: [
      {
        pilar: "receita",
        objetivo: "Estruturar o sistema comercial da Empresa Teste",
        krs: [
          {
            descricao: "Estruturar funil comercial completo com CRM",
            meta: "Taxa de conversão de 8% para 14%",
          },
          {
            descricao: "Implementar régua de follow-up rastreável",
            meta: "100% dos leads com follow-up registrado",
          },
          {
            descricao: "Documentar script comercial transferível",
            meta: "Script em uso pela equipe até a semana 8",
          },
        ],
        kpis: [
          { nome: "Taxa de conversão comercial", valor_atual: "8%", meta: "14%" },
          { nome: "Receita recorrente mensal", valor_atual: "R$ 380k", meta: "R$ 444k" },
        ],
      },
      {
        pilar: "receita",
        objetivo: "Dar previsibilidade à entrada de receita da Empresa Teste",
        krs: [
          {
            descricao: "Rastrear origem de todo lead por canal",
            meta: "100% dos leads com canal identificado",
          },
          {
            descricao: "Definir critério de passagem entre marketing e vendas",
            meta: "Critério aplicado em 100% das passagens",
          },
          {
            descricao: "Implantar rotina semanal de pipeline",
            meta: "8 revisões de pipeline realizadas no ciclo",
          },
        ],
        kpis: [
          { nome: "Leads com origem rastreada", valor_atual: "0%", meta: "100%" },
          { nome: "Revisões de pipeline", valor_atual: "0 / 8", meta: "8/8" },
        ],
      },
      {
        pilar: "receita",
        objetivo: "Reduzir a dependência do dono no fechamento comercial",
        krs: [
          {
            descricao: "Treinar a equipe no script e critérios de fechamento",
            meta: "2 vendedoras autônomas até a semana 12",
          },
          {
            descricao: "Definir alçada de negociação sem o dono",
            meta: "Alçada documentada e em uso",
          },
          {
            descricao: "Registrar todas as oportunidades no CRM",
            meta: "100% das oportunidades registradas",
          },
        ],
        kpis: [
          { nome: "Fechamentos sem o dono", valor_atual: "0%", meta: "60%" },
          { nome: "Oportunidades no CRM", valor_atual: "0%", meta: "100%" },
        ],
      },
    ],
  },
  cronograma: [
    { nome: "Diagnóstico e Base Comercial", semana_inicio: 1, semana_fim: 4, foco: "Estruturar funil de vendas e CRM básico." },
    { nome: "Gestão e Indicadores", semana_inicio: 4, semana_fim: 7, foco: "Implantar 5 KPIs de gestão e rotinas quinzenais." },
    { nome: "Processos e Operação", semana_inicio: 6, semana_fim: 10, foco: "Documentar processos críticos." },
    { nome: "Funil e Conversão", semana_inicio: 10, semana_fim: 13, foco: "Estruturar follow-up e métricas de conversão." },
    { nome: "Consolidação e Escala", semana_inicio: 13, semana_fim: 16, foco: "Score CORE, relatório final e validação do sistema." },
  ],
  fecho: {
    frase:
      "O crescimento atual depende de esforço. O crescimento futuro depende de sistema.",
    destaque: "sistema",
  },
};

const matriz = {
  cycle_id: "c1",
  pilar_scores: { operacao: 2.4, pessoas: 2.2, gestao: 2.3, receita: null, financeiro: 2.2 },
  indice_core: 2.3,
  indice_classificacao: "instavel",
  financeiro_score: 2.2,
  filtro_financeiro_by_pilar: {
    operacao: true,
    pessoas: true,
    gestao: true,
    receita: false,
  },
  impacto_by_pilar: {
    operacao: {
      total: 15,
      components: {
        impacto_receita: 3,
        impacto_entrega: 5,
        dependencia_dono: 3,
        efeito_dominio: 4,
      },
    },
    pessoas: { total: 16, components: {} },
    gestao: null,
    receita: null,
  },
  viabilidade: {
    total: 18,
    classification: "viavel",
    components: { clareza: 4, acesso: 4, decisao: 3, execucao: 3, aderencia: 4 },
  },
  sustentacao: {
    total: 22,
    classification: "critica",
    centralizacao: 8,
    responsabilidade: 7,
    capacidade_crescimento: 7,
  },
  travado: true,
  corte: "1pilar-3krs",
  pilar_principal: "pessoas",
  pilar_secundario: null,
  desempate_por_efeito_dominio: true,
  warnings: ["Receita pausado: Índice CORE = média de 3 pilares"],
  computed_at: "2026-07-20T10:00:00.000Z",
  computed_by_model: "claude-sonnet-4-6",
} as unknown as MatrizDecisaoRow;

const scores = [
  {
    id: "1",
    cycle_id: "c1",
    pilar: "operacao",
    subcriterio: "padronizacao",
    respondent_kind: "dono",
    respondent_id: null,
    nota: 5,
    rationale: null,
    confidence: "high",
    scored_at: "2026-07-20T10:00:00.000Z",
    scored_by_model: null,
  },
  {
    id: "2",
    cycle_id: "c1",
    pilar: "operacao",
    subcriterio: "padronizacao",
    respondent_kind: "document",
    respondent_id: "d1",
    nota: 2,
    rationale: null,
    confidence: "high",
    scored_at: "2026-07-20T10:00:00.000Z",
    scored_by_model: null,
  },
  {
    id: "3",
    cycle_id: "c1",
    pilar: "financeiro",
    subcriterio: "margem",
    respondent_kind: "dono",
    respondent_id: null,
    nota: 2,
    rationale: null,
    confidence: "low",
    scored_at: "2026-07-20T10:00:00.000Z",
    scored_by_model: null,
  },
] as unknown as SubcriterioScoreRow[];

function buildVM(
  over: Partial<ResolveDiagnosticoDocumentoInput> = {},
): DiagnosticoDocumentoVM {
  return resolveDiagnosticoDocumento({
    matriz,
    scores,
    coerencia: [
      {
        area: "Operação",
        dono_disse: "Processo roda",
        dados_mostram: "Sem POP",
        coerencia: "divergente",
        risco: "Depende de memória",
      },
    ],
    validacao: [
      {
        area: "Operação",
        dono: "Time autônomo",
        lider: "Depende do dono",
        dados: "Retrabalho 40%",
        realidade: "Dono no fluxo",
        classificacao: "problema_real",
      },
    ],
    justificativa: {
      geradoEm: "2026-07-28T12:00:00.000Z",
      modelo: "claude-sonnet-4-6",
      matrizComputedAt: "2026-07-20T10:00:00.000Z",
      porPilar: {
        pessoas: {
          pilar: "pessoas",
          papel: "principal",
          titulo: "Por que Pessoas é o pilar principal",
          texto: "Maior impacto em (16/20).",
          candidatoProximoCiclo: false,
        },
      },
      sintese: {
        dadosRevelam: "Opera no limite do dono.",
        coreVaiAtacar: "Pessoas.",
        mudaComoConsequencia: "Operação melhora como efeito.",
      },
    },
    ...over,
  });
}

/**
 * Renderiza e devolve os bytes.
 *
 * `toBuffer()` devolve stream no ambiente jsdom do vitest, então normalizamos:
 * o que importa é ter os bytes pra conferir a assinatura do formato.
 */
async function render(element: React.ReactElement): Promise<Uint8Array> {
  const out = await pdf(element).toBuffer();
  if (out instanceof Uint8Array) return out;
  // Stream do Node: acumula os chunks.
  const chunks: Uint8Array[] = [];
  await new Promise<void>((resolve, reject) => {
    const stream = out as unknown as {
      on: (ev: string, cb: (arg?: unknown) => void) => void;
    };
    stream.on("data", (c) => chunks.push(c as Uint8Array));
    stream.on("end", () => resolve());
    stream.on("error", (e) => reject(e));
  });
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const merged = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    merged.set(c, at);
    at += c.length;
  }
  return merged;
}

const head = (bytes: Uint8Array, n = 5) =>
  String.fromCharCode(...bytes.subarray(0, n));

/** Quantas páginas o PDF tem. Lido em fatias: o deck inteiro não cabe num
 *  único `String.fromCharCode(...)` (estouro da lista de argumentos). */
function countPages(bytes: Uint8Array): number {
  let texto = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return texto.match(/\/Type \/Page[^s]/g)?.length ?? 0;
}

describe("DiagnosticoEstruturalPdf — render real", () => {
  it("renderiza com a memória de cálculo completa", async () => {
    const buf = await render(
      <DiagnosticoEstruturalPdf
        report={report}
        empresa="Empresa Teste"
        documento={buildVM()}
      />,
    );
    // %PDF- é a assinatura do formato: se saiu, o documento montou.
    expect(head(buf)).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(4000);
  }, 30_000);

  it("renderiza só a narrativa quando não há matriz", async () => {
    const buf = await render(
      <DiagnosticoEstruturalPdf
        report={report}
        empresa="Empresa Teste"
        documento={null}
      />,
    );
    expect(head(buf)).toBe("%PDF-");
  }, 30_000);

  it("relatório v1 (formato antigo) vira a página de regeração, não um crash", async () => {
    const v1 = {
      capa: report.capa,
      sumario_executivo: "Formato antigo.",
      analise_por_pilar: [],
    } as unknown as DiagnosticoEstruturalReport;
    const buf = await render(
      <DiagnosticoEstruturalPdf
        report={v1}
        empresa="Empresa Teste"
        documento={null}
      />,
    );
    expect(head(buf)).toBe("%PDF-");
    // Uma página só (o aviso), não as 14 do deck.
    expect(countPages(buf)).toBe(1);
  }, 30_000);

  // O deck NÃO imprime mais "Mapa de perdas" nem "Prioridade e foco do ciclo"
  // (set/2026), ainda que `mapa_perdas` e `prioridade_foco` continuem no
  // relatório. A contagem de páginas é a trava: com estes dados presentes no
  // fixture, o deck saía com 17 páginas; sem os dois slides e com a Matriz de
  // Validação no lugar deles, sai com 16.
  it("não monta os slides de mapa de perdas e prioridade/foco", async () => {
    expect(report.mapa_perdas.perdas.length).toBeGreaterThan(0);
    expect(report.prioridade_foco.exclusoes_texto.length).toBeGreaterThan(0);
    const buf = await render(
      <DiagnosticoEstruturalPdf
        report={report}
        empresa="Empresa Teste"
        documento={buildVM()}
      />,
    );
    // 14 slides, sendo 3 de OKR (um por objetivo do fixture) = 16 páginas.
    expect(countPages(buf)).toBe(16);
  }, 30_000);

  // A Matriz de Validação é o artifact `matriz_validacao` da Imersão, o mesmo
  // que a tela Análise do cliente mostra. Ciclo sem ela → o slide não entra,
  // em vez de uma tabela vazia.
  it("pula a matriz de validação quando a Imersão não foi analisada", async () => {
    const buf = await render(
      <DiagnosticoEstruturalPdf
        report={report}
        empresa="Empresa Teste"
        documento={buildVM({ validacao: [] })}
      />,
    );
    expect(countPages(buf)).toBe(15);
  }, 30_000);
});
