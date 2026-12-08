/**
 * Roteiro estruturado da Entrevista do Dono — CORE.
 *
 * Esse arquivo é o contrato visual + o contrato de dados.
 *
 * - Visualmente: a página `EntrevistaRoteiroPage` renderiza cada bloco
 *   (perguntas, condução, extração) usando essa estrutura.
 * - Dados: o campo `core.meetings.extraction` é um JSONB cuja chave de
 *   primeiro nível é o `id` do bloco abaixo, e cada resposta usa o `id`
 *   da pergunta.
 *
 * Não renomeie ids existentes sem migrar os dados — quebra a
 * correspondência entre transcrições antigas e o roteiro novo.
 */

import type { Subcriterio, SubcriterioPilar } from "@/lib/core-methodology";

export interface InterviewQuestion {
  id: string;
  text: string;
  /** Subcritérios que a resposta alimenta. Multi-tag = uma única resposta
   * pode cobrir vários (ex.: "Ticket / Previsibilidade"). Investigation
   * blocks (linha_tempo, evidencia, responsabilidade, confronto) deixam
   * o campo vazio: alimentam o cruzamento, não a pontuação direta. */
  subcriterios?: Subcriterio[];
}

export interface InterviewBlock {
  id: string;
  /** Número visível no roteiro (1, 2, 3...). */
  number: number;
  title: string;
  /** Pequena nota contextual (ex.: "(Esse bloco acontece DURANTE toda a entrevista)"). */
  note?: string;
  /** Pilar canônico que o bloco alimenta. Investigation blocks (linha_tempo,
   * evidencia, responsabilidade, confronto) deixam undefined — esses blocos
   * cruzam evidências através de todos os pilares na fase de scoring. */
  pilar?: SubcriterioPilar;
  questions: InterviewQuestion[];
  /** Como conduzir esse bloco — guia para o entrevistador. */
  conduct: string[];
  /** O que extrair (sinais a observar). */
  extract: string[];
}

/**
 * Lógica geral antes de qualquer pergunta — o entrevistador deve ler
 * isso antes de abrir o roteiro.
 */
export const INTERVIEW_PREFLIGHT = {
  title: "Antes das perguntas",
  principles: [
    {
      title: "Você não está conversando — está investigando",
      bullets: [
        "Não valide respostas",
        "Não complete raciocínio do dono",
        "Não ajude ele a parecer certo",
      ],
    },
    {
      title: "Toda resposta passa por 3 filtros",
      bullets: [
        "Isso é percepção ou dado?",
        "Isso é padrão ou episódio?",
        "Isso é causa ou sintoma?",
      ],
    },
    {
      title: "Regras durante a condução",
      bullets: [
        "Se estiver genérico → peça exemplo",
        "Se estiver bonito → peça número",
        "Se estiver confuso → quebre em etapas",
        "Se estiver incoerente → confronte",
      ],
    },
  ],
} as const;

/**
 * Resultado esperado se a entrevista for conduzida certo. Renderizado
 * no rodapé do roteiro como checklist final.
 */
export const INTERVIEW_OUTCOMES: string[] = [
  "Percepção do dono",
  "Inconsistências claras",
  "Pontos de quebra do sistema",
  "Indícios de causa raiz",
  "Nível de maturidade real",
];

export const ENTREVISTA_DONO_ROTEIRO: InterviewBlock[] = [
  {
    id: "crescimento",
    number: 1,
    title: "Crescimento e direção",
    pilar: "gestao",
    questions: [
      { id: "faturamento_6m", text: "Qual foi o faturamento dos últimos 6 meses?", subcriterios: ["estrategia", "expansao"] },
      { id: "variacao_mes", text: "Como esse faturamento variou mês a mês?", subcriterios: ["estrategia", "expansao"] },
      { id: "meta_atingida", text: "Qual era a meta? Foi atingida?", subcriterios: ["estrategia", "expansao"] },
      { id: "trava_crescimento", text: "O que você acredita que está travando o crescimento hoje?", subcriterios: ["estrategia", "expansao"] },
      { id: "30pct_3meses", text: "Se você tivesse que crescer 30% nos próximos 3 meses, onde mexeria?", subcriterios: ["estrategia", "expansao"] },
      { id: "tentativas_falhas", text: "O que você já tentou fazer para crescer e não funcionou?", subcriterios: ["estrategia", "expansao"] },
      { id: "clareza_gargalo", text: "Hoje você tem clareza do principal gargalo do negócio?", subcriterios: ["estrategia", "expansao"] },
      { id: "planejamento", text: "Existe um planejamento claro ou as decisões são reativas?", subcriterios: ["estrategia"] },
      { id: "dado_vs_percepcao", text: "Você toma decisões com base em dados ou percepção?", subcriterios: ["kpis"] },
      { id: "ultima_decisao", text: "Qual foi a última decisão estratégica que você tomou?", subcriterios: ["kpis"] },
    ],
    conduct: [
      "Peça números reais",
      "Compare discurso vs histórico",
      "Pressione inconsistências",
    ],
    extract: [
      "Clareza estratégica ou confusão",
      "Direção vs reação",
      "Se existe ou não leitura real do negócio",
    ],
  },
  {
    id: "receita",
    number: 2,
    title: "Receita (Comercial / Marketing)",
    pilar: "receita",
    questions: [
      { id: "origem_clientes", text: "De onde vêm seus clientes hoje?", subcriterios: ["canal"] },
      { id: "leads_mes", text: "Quantos leads entram por mês?", subcriterios: ["canal"] },
      { id: "atendidos", text: "Quantos são atendidos?", subcriterios: ["conversao"] },
      { id: "viraram_venda", text: "Quantos viram venda?", subcriterios: ["conversao"] },
      { id: "taxa_conversao", text: "Qual sua taxa de conversão?", subcriterios: ["conversao"] },
      { id: "ticket_medio", text: "Qual seu ticket médio?", subcriterios: ["ticket"] },
      { id: "previsibilidade", text: "Você consegue prever faturamento?", subcriterios: ["previsibilidade", "ticket"] },
      { id: "processo_comercial", text: "Existe processo comercial definido?", subcriterios: ["conversao"] },
      { id: "script_vs_improviso", text: "Existe script ou cada vendedor atende do seu jeito?", subcriterios: ["conversao"] },
      { id: "follow_up", text: "Existe follow-up estruturado?", subcriterios: ["conversao"] },
      { id: "onde_perde_vendas", text: "Onde você mais perde vendas hoje?", subcriterios: ["conversao"] },
      { id: "pos_lead", text: "O que acontece depois que o lead entra?", subcriterios: ["canal", "conversao"] },
      { id: "etapa_quebra", text: "Em qual etapa do processo mais quebra?", subcriterios: ["conversao"] },
    ],
    conduct: [
      "Faça o dono descrever o funil completo",
      "Quebre etapa por etapa",
      "Identifique onde há queda",
    ],
    extract: [
      "Gargalo do funil",
      "Previsibilidade (ou ausência)",
      "Estrutura vs improviso",
    ],
  },
  {
    id: "financeiro",
    number: 3,
    title: "Financeiro (Controle)",
    pilar: "financeiro",
    questions: [
      { id: "margem", text: "Você sabe sua margem de lucro?", subcriterios: ["margem"] },
      { id: "sobra", text: "Quanto sobra no final do mês?", subcriterios: ["margem"] },
      { id: "fluxo_caixa", text: "Existe controle de fluxo de caixa?", subcriterios: ["caixa"] },
      { id: "cac", text: "Você sabe quanto custa adquirir um cliente?", subcriterios: ["precificacao"] },
      { id: "investir", text: "Você sabe quanto pode investir para crescer?", subcriterios: ["precificacao"] },
      { id: "separacao_pf_pj", text: "Existe separação entre conta pessoal e empresa?", subcriterios: ["separacao"] },
      { id: "sem_caixa", text: "Você já ficou sem caixa mesmo faturando bem?", subcriterios: ["caixa"] },
      { id: "planejamento_financeiro", text: "Existe planejamento financeiro ou só reação?", subcriterios: ["caixa", "leitura"] },
      { id: "perde_dinheiro", text: "Você sabe onde mais perde dinheiro hoje?", subcriterios: ["leitura"] },
    ],
    conduct: [
      "Peça valores aproximados (mesmo que ele resista)",
      "Observe hesitação (sinal de descontrole)",
      "Cruze com crescimento",
    ],
    extract: [
      "Controle real vs sensação",
      "Saúde financeira",
      "Capacidade de sustentar crescimento",
    ],
  },
  {
    id: "operacao",
    number: 4,
    title: "Operação (Entrega)",
    pilar: "operacao",
    questions: [
      { id: "processo_entrega", text: "Como funciona o processo de entrega hoje?", subcriterios: ["padronizacao"] },
      { id: "passo_a_passo", text: "Existe um passo a passo definido?", subcriterios: ["padronizacao"] },
      { id: "tempo_venda_entrega", text: "Quanto tempo leva da venda até a entrega?", subcriterios: ["eficiencia"] },
      { id: "erro_retrabalho", text: "Onde mais acontece erro ou retrabalho?", subcriterios: ["qualidade", "gargalos"] },
      { id: "gargalo_operacao", text: "Qual é o maior gargalo da operação hoje?", subcriterios: ["gargalos"] },
      { id: "volume_qualidade", text: "Você consegue aumentar volume sem perder qualidade?", subcriterios: ["capacidade"] },
      { id: "reclamacao_cliente", text: "O que mais gera reclamação de cliente?", subcriterios: ["qualidade"] },
      { id: "padronizacao", text: "Existe padronização ou cada um faz de um jeito?", subcriterios: ["padronizacao"] },
      { id: "controle_qualidade", text: "Existe controle de qualidade?", subcriterios: ["qualidade"] },
      { id: "quando_da_errado", text: "O que acontece quando algo dá errado?", subcriterios: ["qualidade", "gargalos"] },
    ],
    conduct: [
      "Faça ele descrever o processo completo",
      "Identifique onde quebra",
      "Pressione sobre repetição de erros",
    ],
    extract: [
      "Capacidade de escala",
      "Gargalos operacionais",
      "Qualidade vs volume",
    ],
  },
  {
    id: "pessoas",
    number: 5,
    title: "Pessoas",
    pilar: "pessoas",
    questions: [
      { id: "tamanho_time", text: "Quantas pessoas fazem parte do time hoje?", subcriterios: ["clareza"] },
      { id: "responsaveis_por_area", text: "Quem são os principais responsáveis por cada área?", subcriterios: ["clareza"] },
      { id: "descricoes_cargo", text: "Existem descrições de cargos de cada função?", subcriterios: ["clareza"] },
      { id: "processos_documentados", text: "Se alguém sair hoje, existem os processos documentados? (POPs, fluxogramas)", subcriterios: ["clareza", "retencao"] },
      { id: "supervisao", text: "Como é realizada a supervisão / coordenação da equipe?", subcriterios: ["cultura"] },
      { id: "intervencao_dono", text: "Você precisa intervir com frequência?", subcriterios: ["lideranca"] },
      { id: "reuniao_indicadores", text: "Existem reuniões de indicadores?", subcriterios: ["cultura"] },
      { id: "meta_individual", text: "Existe meta individual?", subcriterios: ["produtividade"] },
      { id: "avaliacao_performance", text: "Como você avalia performance hoje?", subcriterios: ["produtividade"] },
      { id: "contratacao", text: "Como é realizada a contratação?", subcriterios: ["retencao"] },
    ],
    conduct: [
      "Identifique dependência do dono",
      "Teste clareza de papéis",
      "Pressione sobre autonomia",
    ],
    extract: [
      "Estrutura vs centralização",
      "Dependência do dono",
      "Maturidade da equipe",
      "Gestão de processos",
    ],
  },
  {
    id: "gestao",
    number: 6,
    title: "Gestão",
    pilar: "gestao",
    questions: [
      { id: "indicadores_acompanha", text: "Quais indicadores você acompanha hoje?", subcriterios: ["kpis"] },
      { id: "frequencia_analise", text: "Com que frequência você analisa esses números?", subcriterios: ["kpis", "rotina"] },
      { id: "reuniao_gestores", text: "Existe reunião com os gestores?", subcriterios: ["rotina"] },
      { id: "tomada_decisao", text: "Como as decisões são tomadas?", subcriterios: ["decisao"] },
      { id: "rotina_acompanhamento", text: "Existe rotina de acompanhamento e como é realizado?", subcriterios: ["rotina", "accountability"] },
      { id: "performance_negocio", text: "Você sabe se o negócio está performando bem hoje?", subcriterios: ["estrategia"] },
      { id: "definicao_metas", text: "Existe definição de metas e diretrizes claras?", subcriterios: ["estrategia", "kpis"] },
      { id: "acompanhamento_metas", text: "Existe acompanhamento dessas metas, como é realizado?", subcriterios: ["accountability"] },
      { id: "visibilidade_areas", text: "Você tem visibilidade das áreas ou só de algumas?", subcriterios: ["kpis"] },
    ],
    conduct: [
      "Peça indicadores específicos",
      "Teste frequência e uso real",
      "Observe se é controle ou sensação",
    ],
    extract: [
      "Sistema de gestão ou ausência",
      "Maturidade de decisão",
      "Controle real do negócio",
    ],
  },
  {
    id: "linha_tempo",
    number: 7,
    title: "Linha do tempo do problema",
    questions: [
      { id: "quando_comecou", text: "Quando esse problema começou?" },
      { id: "o_que_mudou", text: "O que mudou nesse período?" },
      { id: "piorou_crescimento", text: "Isso piorou com o crescimento?" },
      { id: "ja_existia", text: "Esse problema já existia antes?" },
      { id: "o_que_fez", text: "O que você fez quando percebeu isso?" },
      { id: "mais_frequente", text: "Isso está mais frequente hoje?" },
    ],
    conduct: [
      "Busque padrão temporal",
      "Relacione com crescimento ou mudança estrutural",
    ],
    extract: [
      "Origem do problema",
      "Relação com evolução da empresa",
      "Indício de causa raiz",
    ],
  },
  {
    id: "evidencia",
    number: 8,
    title: "Validação por evidência",
    note: "Esse bloco acontece DURANTE toda a entrevista — use sempre.",
    questions: [
      { id: "mostra_pratica", text: "Me mostra isso na prática" },
      { id: "aparece_numeros", text: "Onde isso aparece nos números?" },
      { id: "exemplo_real", text: "Me dá um exemplo real recente" },
      { id: "sempre_ou_pontual", text: "Isso acontece sempre ou foi pontual?" },
      { id: "ultima_semana", text: "Quantas vezes isso aconteceu na última semana?" },
    ],
    conduct: [
      "Não aceite resposta sem prova",
      "Volte sempre para evidência",
    ],
    extract: [
      "Verdade vs narrativa",
      "Consistência",
      "Frequência do problema",
    ],
  },
  {
    id: "responsabilidade",
    number: 9,
    title: "Pressão de responsabilidade",
    questions: [
      { id: "responsavel", text: "Quem é responsável por isso?" },
      { id: "sabe_que_e", text: "Essa pessoa sabe que é responsável?" },
      { id: "e_cobrada", text: "Ela é cobrada?" },
      { id: "quando_da_errado", text: "O que acontece quando dá errado?" },
      { id: "consequencia", text: "Existe consequência?" },
    ],
    conduct: [
      "Não aceite \"todo mundo faz\"",
      "Sempre busque um responsável claro",
    ],
    extract: [
      "Clareza de ownership",
      "Sistema de cobrança",
      "Estrutura ou caos",
    ],
  },
  {
    id: "confronto",
    number: 10,
    title: "Confronto final",
    questions: [
      { id: "por_que_nao_resolveu", text: "Se você sabe o problema, por que ainda não resolveu?" },
      { id: "evitando_olhar", text: "O que você está evitando olhar hoje?" },
      { id: "nao_quer_mexer", text: "O que você não quer mexer?" },
      { id: "perderia_controle", text: "Onde você sente que perderia controle se organizasse?" },
    ],
    conduct: [
      "Direto",
      "Sem suavizar",
      "Sem justificar por ele",
    ],
    extract: [
      "Travamento real",
      "Resistência do dono",
      "Ponto de sabotagem estrutural",
    ],
  },
];

/**
 * Shape contract for `core.meetings.extraction`. The AI is expected to
 * return JSON in this shape after parsing the transcript.
 *
 * The RUNTIME contract is enforced by the Zod schema in
 * `src/lib/core-extraction-schema.ts` → `buildExtractionSchema(DONO_ROTEIRO)`,
 * which `core-extract-interview` pipes through `zod-to-json-schema` and
 * uses as the Anthropic tool's `input_schema`. The model can't return
 * any block_id / question_id / subcritério outside that schema. This
 * interface is kept as the wide read-side type for the React UI.
 */
export interface InterviewExtraction {
  /** Per-block findings — one entry per block id above. */
  blocks: Record<
    string,
    {
      /** Per-question text answer (may be summarized by the AI). */
      answers?: Record<string, string>;
      /** Phase 3: per-question evidence excerpts grouped by subcritério.
       * Outer key = question_id, inner key = subcritério slug,
       * value = short evidence text from the transcript. Only present for
       * questions with `subcriterios` annotated; missing means the AI
       * didn't find subcritério-level evidence (vs answers, which captures
       * the whole answer). Used by `core-score-pilar` (Phase 4). */
      subcriterio_assignments?: Record<string, Record<string, string>>;
      /** Inconsistencies the AI flagged in this block. */
      inconsistencies?: string[];
      /** Free-text observations the AI captured beyond the questions. */
      notes?: string;
    }
  >;
  /** Cross-block synthesis filled at the end. */
  summary?: {
    percepcao_vs_dado?: string;
    padrao_vs_episodio?: string;
    causa_vs_sintoma?: string;
    findings?: string[];
  };
}
