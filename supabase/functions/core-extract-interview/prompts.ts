/**
 * System prompts + roteiro shape for `core-extract-interview`.
 *
 * Mirrors the question / block IDs declared in:
 *   - src/data/core/entrevista-dono-roteiro.ts
 *   - src/data/core/entrevista-lider-roteiro.ts
 *
 * KEEP IN SYNC: Deno edge functions can't import from the React `src/`
 * tree, so the structure is duplicated here. When you add or rename a
 * question, update both files. Tests verify nothing — the contract is
 * social.
 */

import { CORE_REF_CALCULO_PROMPT } from "../_shared/core-ref-calculo.ts";

export type Kind = "entrevista_dono" | "entrevista_lider";

// Subcritérios canônicos (CORE_Ref_Calculo §A2). Devem espelhar
// SUBCRITERIOS_BY_PILAR em src/lib/core-methodology.ts.
const SUBCRITERIOS_BY_PILAR = {
  receita: ["previsibilidade", "conversao", "canal", "ticket", "expansao"],
  operacao: ["padronizacao", "eficiencia", "qualidade", "capacidade", "gargalos"],
  pessoas: ["lideranca", "clareza", "cultura", "produtividade", "retencao"],
  gestao: ["kpis", "rotina", "decisao", "accountability", "estrategia"],
  financeiro: ["margem", "caixa", "precificacao", "separacao", "leitura"],
} as const;

export type SubcriterioPilar = keyof typeof SUBCRITERIOS_BY_PILAR;
export type Subcriterio = typeof SUBCRITERIOS_BY_PILAR[SubcriterioPilar][number];

const SUSTENTACAO_BLOCKS = ["centralizacao", "responsabilidade", "capacidade_crescimento"] as const;
export type SustentacaoBlock = typeof SUSTENTACAO_BLOCKS[number];

interface RoteiroQuestion {
  id: string;
  text: string;
  subcriterios?: readonly Subcriterio[];
  sustentacao?: readonly SustentacaoBlock[];
}

interface RoteiroBlock {
  id: string;
  number: number;
  title: string;
  /** Pilar canônico que o bloco alimenta. Blocos de investigação ficam
   * undefined — atravessam pilares na agregação. */
  pilar?: SubcriterioPilar;
  /** Marca blocos universais do roteiro do líder (B1/B2/B8/B9). */
  universal?: boolean;
  questions: RoteiroQuestion[];
}

interface RoteiroDef {
  /** What the AI should extract overall. */
  intent: string;
  blocks: RoteiroBlock[];
  /** Keys allowed in the `summary` object. */
  summaryKeys: string[];
  /** A short paragraph describing what each summary key captures. */
  summaryGuide: string;
}

export const DONO_ROTEIRO: RoteiroDef = {
  intent:
    "Você está extraindo evidências da entrevista do dono CORE. " +
    "Para cada pergunta, traga UM resumo objetivo do que o dono disse, " +
    "com números quando ele citou e exemplos quando aparecerem. Não " +
    "valide o dono — registre o que foi dito, não o que faria sentido.",
  blocks: [
    {
      id: "crescimento",
      number: 1,
      title: "Crescimento e direção",
      pilar: "gestao",
      questions: [
        { id: "faturamento_6m", text: "Faturamento dos últimos 6 meses", subcriterios: ["estrategia", "expansao"] },
        { id: "variacao_mes", text: "Variação mês a mês", subcriterios: ["estrategia", "expansao"] },
        { id: "meta_atingida", text: "Meta vs realizado", subcriterios: ["estrategia", "expansao"] },
        { id: "trava_crescimento", text: "O que trava o crescimento", subcriterios: ["estrategia", "expansao"] },
        { id: "30pct_3meses", text: "Onde mexeria para crescer 30% em 3m", subcriterios: ["estrategia", "expansao"] },
        { id: "tentativas_falhas", text: "Tentativas que não funcionaram", subcriterios: ["estrategia", "expansao"] },
        { id: "clareza_gargalo", text: "Clareza do principal gargalo", subcriterios: ["estrategia", "expansao"] },
        { id: "planejamento", text: "Planejamento ou reação", subcriterios: ["estrategia"] },
        { id: "dado_vs_percepcao", text: "Decisão por dado ou percepção", subcriterios: ["kpis"] },
        { id: "ultima_decisao", text: "Última decisão estratégica", subcriterios: ["kpis"] },
      ],
    },
    {
      id: "receita",
      number: 2,
      title: "Receita (Comercial / Marketing)",
      pilar: "receita",
      questions: [
        { id: "origem_clientes", text: "De onde vêm os clientes", subcriterios: ["canal"] },
        { id: "leads_mes", text: "Leads/mês", subcriterios: ["canal"] },
        { id: "atendidos", text: "Atendidos", subcriterios: ["conversao"] },
        { id: "viraram_venda", text: "Viraram venda", subcriterios: ["conversao"] },
        { id: "taxa_conversao", text: "Taxa de conversão", subcriterios: ["conversao"] },
        { id: "ticket_medio", text: "Ticket médio", subcriterios: ["ticket"] },
        { id: "previsibilidade", text: "Previsibilidade de faturamento", subcriterios: ["previsibilidade", "ticket"] },
        { id: "processo_comercial", text: "Processo comercial definido", subcriterios: ["conversao"] },
        { id: "script_vs_improviso", text: "Script vs improviso", subcriterios: ["conversao"] },
        { id: "follow_up", text: "Follow-up estruturado", subcriterios: ["conversao"] },
        { id: "onde_perde_vendas", text: "Onde mais perde vendas", subcriterios: ["conversao"] },
        { id: "pos_lead", text: "O que acontece depois que o lead entra", subcriterios: ["canal", "conversao"] },
        { id: "etapa_quebra", text: "Etapa que mais quebra", subcriterios: ["conversao"] },
      ],
    },
    {
      id: "financeiro",
      number: 3,
      title: "Financeiro (Controle)",
      pilar: "financeiro",
      questions: [
        { id: "margem", text: "Margem de lucro", subcriterios: ["margem"] },
        { id: "sobra", text: "Quanto sobra no fim do mês", subcriterios: ["margem"] },
        { id: "fluxo_caixa", text: "Fluxo de caixa", subcriterios: ["caixa"] },
        { id: "cac", text: "Custo de aquisição", subcriterios: ["precificacao"] },
        { id: "investir", text: "Quanto pode investir para crescer", subcriterios: ["precificacao"] },
        { id: "separacao_pf_pj", text: "Separação PF / PJ", subcriterios: ["separacao"] },
        { id: "sem_caixa", text: "Já ficou sem caixa mesmo faturando bem", subcriterios: ["caixa"] },
        { id: "planejamento_financeiro", text: "Planejamento financeiro ou reação", subcriterios: ["caixa", "leitura"] },
        { id: "perde_dinheiro", text: "Onde mais perde dinheiro", subcriterios: ["leitura"] },
      ],
    },
    {
      id: "operacao",
      number: 4,
      title: "Operação (Entrega)",
      pilar: "operacao",
      questions: [
        { id: "processo_entrega", text: "Processo de entrega", subcriterios: ["padronizacao"] },
        { id: "passo_a_passo", text: "Passo a passo definido", subcriterios: ["padronizacao"] },
        { id: "tempo_venda_entrega", text: "Tempo da venda à entrega", subcriterios: ["eficiencia"] },
        { id: "erro_retrabalho", text: "Onde mais acontece erro / retrabalho", subcriterios: ["qualidade", "gargalos"] },
        { id: "gargalo_operacao", text: "Maior gargalo operacional", subcriterios: ["gargalos"] },
        { id: "volume_qualidade", text: "Volume sem perder qualidade", subcriterios: ["capacidade"] },
        { id: "reclamacao_cliente", text: "O que mais gera reclamação", subcriterios: ["qualidade"] },
        { id: "padronizacao", text: "Padronização", subcriterios: ["padronizacao"] },
        { id: "controle_qualidade", text: "Controle de qualidade", subcriterios: ["qualidade"] },
        { id: "quando_da_errado", text: "O que acontece quando dá errado", subcriterios: ["qualidade", "gargalos"] },
      ],
    },
    {
      id: "pessoas",
      number: 5,
      title: "Pessoas",
      pilar: "pessoas",
      questions: [
        { id: "tamanho_time", text: "Tamanho do time", subcriterios: ["clareza"] },
        { id: "responsaveis_por_area", text: "Responsáveis por área", subcriterios: ["clareza"] },
        { id: "descricoes_cargo", text: "Descrições de cargo", subcriterios: ["clareza"] },
        { id: "processos_documentados", text: "Processos documentados", subcriterios: ["clareza", "retencao"] },
        { id: "supervisao", text: "Supervisão / coordenação", subcriterios: ["cultura"] },
        { id: "intervencao_dono", text: "Intervenção do dono", subcriterios: ["lideranca"] },
        { id: "reuniao_indicadores", text: "Reuniões de indicadores", subcriterios: ["cultura"] },
        { id: "meta_individual", text: "Meta individual", subcriterios: ["produtividade"] },
        { id: "avaliacao_performance", text: "Avaliação de performance", subcriterios: ["produtividade"] },
        { id: "contratacao", text: "Contratação", subcriterios: ["retencao"] },
      ],
    },
    {
      id: "gestao",
      number: 6,
      title: "Gestão",
      pilar: "gestao",
      questions: [
        { id: "indicadores_acompanha", text: "Indicadores acompanhados", subcriterios: ["kpis"] },
        { id: "frequencia_analise", text: "Frequência de análise", subcriterios: ["kpis", "rotina"] },
        { id: "reuniao_gestores", text: "Reunião com gestores", subcriterios: ["rotina"] },
        { id: "tomada_decisao", text: "Como decisões são tomadas", subcriterios: ["decisao"] },
        { id: "rotina_acompanhamento", text: "Rotina de acompanhamento", subcriterios: ["rotina", "accountability"] },
        { id: "performance_negocio", text: "Performance do negócio hoje", subcriterios: ["estrategia"] },
        { id: "definicao_metas", text: "Metas e diretrizes claras", subcriterios: ["estrategia", "kpis"] },
        { id: "acompanhamento_metas", text: "Acompanhamento das metas", subcriterios: ["accountability"] },
        { id: "visibilidade_areas", text: "Visibilidade das áreas", subcriterios: ["kpis"] },
      ],
    },
    {
      id: "linha_tempo",
      number: 7,
      title: "Linha do tempo do problema",
      questions: [
        { id: "quando_comecou", text: "Quando o problema começou" },
        { id: "o_que_mudou", text: "O que mudou nesse período" },
        { id: "piorou_crescimento", text: "Piorou com o crescimento" },
        { id: "ja_existia", text: "Já existia antes" },
        { id: "o_que_fez", text: "O que ele fez quando percebeu" },
        { id: "mais_frequente", text: "Mais frequente hoje" },
      ],
    },
    {
      id: "evidencia",
      number: 8,
      title: "Validação por evidência",
      questions: [
        { id: "mostra_pratica", text: "Mostra na prática" },
        { id: "aparece_numeros", text: "Onde aparece nos números" },
        { id: "exemplo_real", text: "Exemplo real recente" },
        { id: "sempre_ou_pontual", text: "Sempre ou pontual" },
        { id: "ultima_semana", text: "Quantas vezes na última semana" },
      ],
    },
    {
      id: "responsabilidade",
      number: 9,
      title: "Pressão de responsabilidade",
      questions: [
        { id: "responsavel", text: "Quem é responsável" },
        { id: "sabe_que_e", text: "A pessoa sabe que é responsável" },
        { id: "e_cobrada", text: "Ela é cobrada" },
        { id: "quando_da_errado", text: "O que acontece quando dá errado" },
        { id: "consequencia", text: "Existe consequência" },
      ],
    },
    {
      id: "confronto",
      number: 10,
      title: "Confronto final",
      questions: [
        { id: "por_que_nao_resolveu", text: "Por que ainda não resolveu" },
        { id: "evitando_olhar", text: "O que está evitando olhar" },
        { id: "nao_quer_mexer", text: "O que não quer mexer" },
        { id: "perderia_controle", text: "Onde perderia controle se organizasse" },
      ],
    },
  ],
  summaryKeys: ["percepcao_vs_dado", "padrao_vs_episodio", "causa_vs_sintoma", "findings"],
  summaryGuide:
    "percepcao_vs_dado: onde a percepção do dono diverge do dado/realidade. " +
    "padrao_vs_episodio: o que é padrão recorrente vs episódio isolado. " +
    "causa_vs_sintoma: o que parece ser causa raiz vs apenas sintoma. " +
    "findings: array de strings com os 3-5 achados mais decisivos da entrevista.",
};

export const LIDER_ROTEIRO: RoteiroDef = {
  intent:
    "Você está extraindo evidências da entrevista de um líder de área CORE. " +
    "Não é conversa, é apuração. Para cada pergunta, traga o que o líder " +
    "disse com clareza — separe o que ele diz do que ele realmente faz, " +
    "do que ele mede, do que ele controla. Quando a resposta for genérica " +
    "ou for desabafo, sinalize em 'inconsistencies' do bloco.",
  // Estrutura espelha src/data/core/entrevista-lider-roteiro.ts (9 blocos
  // alinhados ao PDF Guia Entrevista Líder). Blocos B1/B2/B8/B9 são universais,
  // B3-B7 são por setor. Mantenha em sincronia ao alterar perguntas.
  blocks: [
    {
      id: "funcao_responsabilidade",
      number: 1,
      title: "Função e Responsabilidade",
      universal: true,
      questions: [
        { id: "b1_q1", text: "Qual é a sua função hoje?", subcriterios: ["clareza"] },
        { id: "b1_q2", text: "Pelo que você responde diretamente?", subcriterios: ["clareza"], sustentacao: ["responsabilidade"] },
        { id: "b1_q3", text: "Quais decisões você toma sem precisar de aprovação?", subcriterios: ["lideranca"], sustentacao: ["centralizacao", "responsabilidade"] },
        { id: "b1_q4", text: "O que depende de aprovação do dono ou de outra área?", subcriterios: ["lideranca"], sustentacao: ["centralizacao"] },
        { id: "b1_q5", text: "Como você sabe se a sua área está indo bem?", subcriterios: ["kpis"] },
        { id: "b1_q6", text: "Quando algo falha na sua área, quem responde? O que acontece em seguida?", subcriterios: ["accountability"], sustentacao: ["responsabilidade"] },
      ],
    },
    {
      id: "rotina_area",
      number: 2,
      title: "Rotina da Área",
      universal: true,
      pilar: "operacao",
      questions: [
        { id: "b2_q1", text: "Me explica como a sua área funciona no dia a dia, do início ao fim.", subcriterios: ["padronizacao"] },
        { id: "b2_q2", text: "Quem inicia esse processo? Tem alguém que assume na sequência?", subcriterios: ["gargalos"] },
        { id: "b2_q3", text: "Onde esse fluxo é registrado?", subcriterios: ["padronizacao"] },
        { id: "b2_q4", text: "Esse processo acontece sempre da mesma forma ou varia?", subcriterios: ["padronizacao"] },
        { id: "b2_q5", text: "Quando não acontece como deveria, o que é feito? Quem responde?", subcriterios: ["gargalos"], sustentacao: ["responsabilidade"] },
      ],
    },
    {
      id: "receita_comercial",
      number: 3,
      title: "Receita / Comercial / Marketing",
      pilar: "receita",
      questions: [
        { id: "b3_q1", text: "Como um lead entra hoje? De onde ele vem?", subcriterios: ["canal"] },
        { id: "b3_q2", text: "Onde esse lead é registrado após o primeiro contato?", subcriterios: ["conversao"] },
        { id: "b3_q3", text: "Quem realiza o primeiro atendimento? Existe um padrão definido ou cada pessoa faz do seu jeito?", subcriterios: ["conversao"] },
        { id: "b3_q4", text: "Como funciona o acompanhamento após o primeiro contato? Quantas tentativas são feitas antes de encerrar?", subcriterios: ["conversao"] },
        { id: "b3_q5", text: "Em qual momento ou etapa o lead costuma se perder?", subcriterios: ["conversao"] },
        { id: "b3_q6", text: "Quando uma venda não acontece, existe alguma análise? Quem conduz?", subcriterios: ["conversao"], sustentacao: ["responsabilidade"] },
        { id: "b3_q7", text: "Você acompanha a taxa de conversão? Qual é o número hoje?", subcriterios: ["conversao", "previsibilidade"] },
        { id: "b3_q8", text: "Quais canais de aquisição estão ativos hoje? Qual deles traz mais resultado?", subcriterios: ["canal"] },
        { id: "b3_q9", text: "O marketing gera demanda previsível ou depende de ações pontuais?", subcriterios: ["previsibilidade"] },
        { id: "b3_q10", text: "Existe investimento em tráfego pago? Você sabe o custo por lead e o custo por cliente adquirido?", subcriterios: ["canal", "conversao"] },
      ],
    },
    {
      id: "operacao_entrega",
      number: 4,
      title: "Operação / Entrega",
      pilar: "operacao",
      questions: [
        { id: "b4_q1", text: "Após o fechamento de um atendimento ou procedimento, como é realizado o acompanhamento do paciente ou venda?", subcriterios: ["gargalos"] },
        { id: "b4_q2", text: "Existe um processo definido de pós venda?", subcriterios: ["padronizacao"], sustentacao: ["centralizacao"] },
        { id: "b4_q3", text: "Quais erros ou falhas se repetem com mais frequência?", subcriterios: ["qualidade"] },
        { id: "b4_q4", text: "O que mais gera retrabalho? Com que frequência isso acontece?", subcriterios: ["eficiencia"] },
        { id: "b4_q5", text: "Quando ocorre uma falha, ela é resolvida a causa e tratada?", subcriterios: ["qualidade"] },
        { id: "b4_q6", text: "Quem responde pela qualidade da entrega?", subcriterios: ["qualidade"], sustentacao: ["responsabilidade"] },
        { id: "b4_q7", text: "Se a demanda aumentar 30%, a operação atual sustenta? Qual parte sentiria o impacto primeiro?", subcriterios: ["capacidade"], sustentacao: ["capacidade_crescimento"] },
      ],
    },
    {
      id: "financeiro",
      number: 5,
      title: "Financeiro",
      pilar: "financeiro",
      questions: [
        { id: "b5_q1", text: "Como o financeiro é controlado hoje? Quem lança, quem confere e quem responde?", subcriterios: ["caixa"], sustentacao: ["responsabilidade"] },
        { id: "b5_q2", text: "Existe fluxo de caixa atualizado? Com que frequência ele é revisado?", subcriterios: ["caixa"] },
        { id: "b5_q3", text: "Existe DRE ou fechamento mensal? Vocês sabem a margem atual da empresa?", subcriterios: ["margem", "leitura"] },
        { id: "b5_q4", text: "Os dados financeiros são usados para tomar decisões ou apenas para registrar o que aconteceu?", subcriterios: ["leitura"] },
        { id: "b5_q5", text: "Existe previsão financeira? O que acontece quando aparece um desencaixe?", subcriterios: ["caixa"] },
        { id: "b5_q6", text: "Como funciona a cobrança de inadimplentes? Existe rotina definida?", subcriterios: ["caixa"] },
        { id: "b5_q7", text: "Se o responsável pelo financeiro sair, o que para?", subcriterios: ["caixa"], sustentacao: ["centralizacao"] },
      ],
    },
    {
      id: "pessoas",
      number: 6,
      title: "Pessoas",
      pilar: "pessoas",
      questions: [
        { id: "b6_q1", text: "Cada pessoa do time sabe exatamente o que faz e o que precisa entregar?", subcriterios: ["clareza"] },
        { id: "b6_q2", text: "Existe sobreposição de função — alguém fazendo o que não é da sua responsabilidade?", subcriterios: ["clareza"] },
        { id: "b6_q3", text: "Existe alguém que hoje não está entregando o esperado? O que foi feito?", subcriterios: ["cultura", "produtividade"], sustentacao: ["responsabilidade"] },
        { id: "b6_q4", text: "Como a performance do time é acompanhada? Existe meta individual ou por área?", subcriterios: ["produtividade"] },
        { id: "b6_q5", text: "Como acontece o feedback? Com que frequência? como?", subcriterios: ["cultura"] },
        { id: "b6_q6", text: "Se uma pessoa-chave sair, o que para na operação?", subcriterios: ["retencao"], sustentacao: ["centralizacao"] },
        { id: "b6_q7", text: "O time consegue priorizar e executar sem precisar do dono?", subcriterios: ["lideranca"], sustentacao: ["centralizacao"] },
      ],
    },
    {
      id: "gestao",
      number: 7,
      title: "Gestão",
      pilar: "gestao",
      questions: [
        { id: "b7_q1", text: "Quais indicadores da sua área você acompanha hoje?", subcriterios: ["kpis"] },
        { id: "b7_q2", text: "Com que frequência você acompanha esses números? Onde estão registrados?", subcriterios: ["kpis", "rotina"] },
        { id: "b7_q3", text: "Esses indicadores já geraram alguma decisão ou mudança? Me dá um exemplo.", subcriterios: ["decisao"] },
        { id: "b7_q4", text: "Existe reunião de acompanhamento da área? Com que frequência? Quem participa?", subcriterios: ["rotina"] },
        { id: "b7_q5", text: "Você sabe o que precisa entregar nesta semana e neste mês?", subcriterios: ["estrategia"] },
        { id: "b7_q6", text: "As decisões da área são tomadas com base em dados, urgência ou orientação do dono?", subcriterios: ["decisao"], sustentacao: ["centralizacao"] },
      ],
    },
    {
      id: "execucao",
      number: 8,
      title: "Execução",
      universal: true,
      pilar: "gestao",
      questions: [
        { id: "b8_q1", text: "O que precisa acontecer toda semana para a sua área funcionar bem?", subcriterios: ["rotina"] },
        { id: "b8_q2", text: "Isso de fato acontece de forma consistente?", subcriterios: ["rotina"], sustentacao: ["responsabilidade"] },
        { id: "b8_q3", text: "O que costuma ficar para trás? Por quê?", subcriterios: ["accountability"] },
        { id: "b8_q4", text: "Quem cobra o que foi combinado? Com que frequência essa cobrança acontece?", subcriterios: ["accountability"], sustentacao: ["responsabilidade"] },
        { id: "b8_q5", text: "O que acontece quando alguém não entrega o que foi combinado?", subcriterios: ["accountability"] },
        { id: "b8_q6", text: "O dono muda as prioridades com frequência? Isso impacta a sua execução de trabalho?", subcriterios: ["estrategia"], sustentacao: ["centralizacao"] },
        { id: "b8_q7", text: "O que depende de uma decisão e fica parado à espera?", subcriterios: ["decisao"], sustentacao: ["centralizacao", "capacidade_crescimento"] },
        { id: "b8_q8", text: "Onde a execução encontra mais obstáculos no dia a dia?", subcriterios: ["accountability"], sustentacao: ["capacidade_crescimento"] },
      ],
    },
    {
      id: "realidade_risco",
      number: 9,
      title: "Realidade e Risco",
      universal: true,
      // Não pontua pilar diretamente — alimenta sustentação + flag de divergência (dono vs líder).
      questions: [
        { id: "b9_q1", text: "Se eu acompanhasse a rotina da sua área por um dia, quais pontos de atenção ficariam evidentes?", sustentacao: ["capacidade_crescimento"] },
        { id: "b9_q2", text: "O que parece funcionar bem, mas na prática é frágil?", sustentacao: ["capacidade_crescimento"] },
        { id: "b9_q3", text: "Existe algum problema que todo mundo conhece, mas que ninguém enfrentou de verdade?", sustentacao: ["capacidade_crescimento", "responsabilidade"] },
        { id: "b9_q4", text: "O que o dono acredita que está melhor do que realmente deveria?" },
        { id: "b9_q5", text: "Se nada mudar nos próximos 90 dias, o que tende a piorar primeiro?", sustentacao: ["capacidade_crescimento"] },
      ],
    },
  ],
  summaryKeys: [
    "clareza",
    "processo",
    "indicador",
    "responsabilidade",
    "execucao",
    "maturity_level",
    "findings",
  ],
  summaryGuide:
    "clareza: a pessoa sabe explicar o que faz, o que precisa acontecer e o que é prioridade? " +
    "processo: existe sequência clara ou tudo depende da cabeça das pessoas? " +
    "indicador: a pessoa sabe o que mede e acompanha número real? " +
    "responsabilidade: existe dono da atividade, cobrança e consequência? " +
    "execucao: o combinado acontece com consistência? " +
    "maturity_level: número 0-5 na escala (0 inexistente · 1 intuitivo · 2 básico · 3 funcional · 4 estruturado · 5 maduro). " +
    "findings: array de strings com os 3-5 achados mais decisivos.",
};

export const ROTEIROS: Record<Kind, RoteiroDef> = {
  entrevista_dono: DONO_ROTEIRO,
  entrevista_lider: LIDER_ROTEIRO,
};

/**
 * Build the system prompt the AI sees. After the tool-calling migration,
 * the prompt only carries INTENT + reading rules + question titles for
 * context — the JSON shape is enforced by the tool's input_schema, so we
 * no longer recite "use these ids" or describe the JSON format. Stable
 * across all extractions of the same kind → cache-friendly.
 */
export function buildSystemPrompt(kind: Kind): string {
  const r = ROTEIROS[kind];
  // Plain-text reference of the blocks + question titles so the model
  // can ground its excerpts in the original phrasing. NO ids, NO format
  // hints — those live in the tool schema.
  const blocksRef = r.blocks
    .map((b) => {
      const qs = b.questions.map((q) => `  • ${q.text}`).join("\n");
      return `${b.number}. ${b.title}\n${qs}`;
    })
    .join("\n\n");

  return [
    r.intent,
    "",
    "━━━ REFERÊNCIA CANÔNICA — CORE_Ref_Calculo.md ━━━",
    CORE_REF_CALCULO_PROMPT,
    "━━━ FIM DA REFERÊNCIA ━━━",
    "",
    "Regras de leitura (CORE_Ref_Calculo §B3-B5):",
    "- Vale o que a pessoa FAZ, MEDE e CONTROLA — não o que declara.",
    "- Em conflito entre narrativa e dado, o DADO MANDA.",
    "- Se uma fala cobrir várias perguntas, repita o trecho relevante em cada slot — o cruzamento é parte do diagnóstico.",
    "- O(a) entrevistador(a) PARAFRASEIA e reordena as perguntas do roteiro — localize cada pergunta pelo SENTIDO, varrendo o transcript inteiro, não pela forma exata das palavras.",
    "- Preencha TODAS as perguntas de TODOS os blocos. Se o entrevistado respondeu parcialmente ou de forma indireta, registre o que há. Escreva exatamente 'não abordado na entrevista' SOMENTE se, depois de varrer o transcript todo, o tema realmente não apareceu — nunca invente resposta.",
    "- Campos de evidência (`subcriterio_assignments`) e `notes` são obrigatórios no formato: quando não houver evidência ou nota, emita string vazia \"\". Nunca use \"\" em `answers`.",
    "- `subcriterio_assignments` é onde você pendura a EVIDÊNCIA do transcript ligada ao subcritério específico daquela pergunta. Uma frase curta basta.",
    "- `inconsistencies` só entra quando houver contradição interna ou narrativa sem evidência.",
    "- `findings` (no resumo) deve ter 3-5 frases curtas com os achados mais decisivos.",
    "",
    r.summaryGuide,
    "",
    "Roteiro de referência (use as perguntas abaixo como ancoragem; os ids exatos estão definidos no schema da tool):",
    "",
    blocksRef,
  ].join("\n");
}

/** Set of valid (block_id, question_id) tuples for shape validation.
 * `subcriterios` is a nested map: blockId → questionId → allowed subcritérios
 * for that question. Used by sanitizeExtraction to validate the
 * subcriterio_assignments emitted by the AI in Phase 3. */
export function validKeys(kind: Kind): {
  blocks: Set<string>;
  questions: Map<string, Set<string>>;
  summaryKeys: Set<string>;
  subcriterios: Map<string, Map<string, Set<string>>>;
} {
  const r = ROTEIROS[kind];
  const blocks = new Set<string>();
  const questions = new Map<string, Set<string>>();
  const subcriterios = new Map<string, Map<string, Set<string>>>();
  for (const b of r.blocks) {
    blocks.add(b.id);
    questions.set(b.id, new Set(b.questions.map((q) => q.id)));
    const byQuestion = new Map<string, Set<string>>();
    for (const q of b.questions) {
      if (q.subcriterios && q.subcriterios.length > 0) {
        byQuestion.set(q.id, new Set(q.subcriterios));
      }
    }
    subcriterios.set(b.id, byQuestion);
  }
  return { blocks, questions, summaryKeys: new Set(r.summaryKeys), subcriterios };
}
