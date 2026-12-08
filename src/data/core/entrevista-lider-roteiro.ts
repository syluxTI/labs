/**
 * Roteiro estruturado da Entrevista do Líder — CORE.
 *
 * Mesma forma do roteiro do dono:
 *   - Visualmente: a página `EntrevistaRoteiroPage` renderiza este array.
 *   - Dados: `core.meetings.extraction` é um JSONB cuja primeira chave
 *     é o `id` do bloco abaixo, e cada resposta usa o `id` da pergunta.
 *
 * Diferenças relevantes vs roteiro do dono:
 *   - Os 5 critérios de leitura (clareza · processo · indicador ·
 *     responsabilidade · execução) viram a "síntese" no fim.
 *   - Os 9 blocos seguem o `docs/Guia Entrevista Lider .pdf`. Blocos
 *     1, 2, 8 e 9 são universais (sem `pilares`); os demais carregam
 *     uma única área no `pilares: LeaderCargo[]` e só aparecem para
 *     líderes daquela área (filtro feito em `EntrevistaRoteiroPage`).
 *
 * Não renomeie ids existentes sem migrar os dados.
 */

import type {
  LeaderCargo,
  Subcriterio,
  SubcriterioPilar,
  SustentacaoBlock,
} from "@/lib/core-methodology";

export interface InterviewQuestion {
  id: string;
  text: string;
  /** Subcritérios que a resposta alimenta na agregação de pontuação.
   * Pode ser vazio para perguntas de calibração (B9 trabalha sustentação
   * + flag de divergência, não pontua pilar diretamente). */
  subcriterios?: Subcriterio[];
  /** Blocos de sustentação que esta pergunta alimenta. Vale para perguntas
   * dos blocos universais B1/B8/B9 que cruzam centralização, responsabilidade
   * e capacidade de crescimento. */
  sustentacao?: SustentacaoBlock[];
  /** Subseção interna do bloco (ex: B3 do PDF tem "Entrada e atendimento",
   * "Conversão e perdas", "Marketing e aquisição"). Renderizado como
   * subheading quando muda entre perguntas consecutivas. */
  section?: string;
  /** Coluna direita do PDF — descreve o que a pergunta busca verificar. */
  purpose?: string;
}

export interface InterviewBlock {
  id: string;
  number: number;
  title: string;
  /** Pequena nota contextual (ex.: "Esse bloco é o mais importante"). */
  note?: string;
  /** Objetivo do bloco — texto do PDF que aparece logo abaixo do título. */
  objective?: string;
  /** Áreas (cargos de líder) para as quais o bloco é específico. Quando
   * ausente, o bloco é universal — renderizado para todo líder. */
  pilares?: LeaderCargo[];
  /** Pilar canônico que o bloco alimenta. Blocos B9 (Realidade e Risco) e
   * outros calibradores deixam undefined — não pontuam pilar diretamente. */
  pilar?: SubcriterioPilar;
  /** True se o bloco é universal (B1, B2, B8, B9). Todos os líderes
   * respondem; entram no cálculo independente do cargo. */
  universal?: boolean;
  /** Marca o bloco como "destaque" (rendering enfatizado). */
  highlight?: boolean;
  questions: InterviewQuestion[];
  /** Campos legados — não renderizados mais. Mantidos opcionais pra
   * compatibilidade de tipos. */
  conduct?: string[];
  extract?: string[];
  maturityReading?: {
    baixa: string[];
    intermediaria: string[];
    alta: string[];
  };
}

/**
 * Princípios antes das perguntas — cinco regras de condução para a
 * entrevista com líderes (vs dono, que tem 3 filtros).
 */
export const INTERVIEW_LIDER_PREFLIGHT = {
  title: "Antes das perguntas",
  intro:
    "Aqui o erro mais comum é entrevistar para entender a visão deles. Isso é fraco. Você entrevista para testar 5 coisas: clareza, consistência, responsabilidade, rotina, evidência. O líder não pode responder em tese — ele tem que responder em rotina.",
  principles: [
    {
      title: "1. Não comece pelo problema",
      bullets: [
        "Comece perguntando como a rotina funciona hoje",
        "“Qual o problema?” traz opinião",
        "“Me explica como isso acontece, do início ao fim” traz estrutura",
      ],
    },
    {
      title: "2. Sempre volte para o concreto",
      bullets: [
        "Me mostra como isso acontece na prática",
        "Quem faz essa etapa?",
        "Quando isso aconteceu pela última vez?",
        "Qual número acompanha isso?",
        "Onde isso é registrado?",
        "O que acontece quando não acontece?",
      ],
    },
    {
      title: "3. Nunca valide o líder",
      bullets: [
        "Não diga “entendi”, “faz sentido”, “claro”",
        "Mantenha postura de apuração",
      ],
    },
    {
      title: "4. Leia em 4 camadas",
      bullets: [
        "O que a pessoa diz",
        "O que ela realmente faz",
        "O que ela mede",
        "O que ela controla",
      ],
    },
    {
      title: "5. Onde a verdade aparece",
      bullets: [
        "Quem é responsável?",
        "O que acontece quando falha?",
        "Mostra o dado / registro",
      ],
    },
  ],
} as const;

/**
 * Script de abertura (AB) e encerramento (EN) do PDF. Sem perguntas — são
 * apenas falas que o CS lê em voz alta no início e fim da entrevista. Ficam
 * fora de `ENTREVISTA_LIDER_ROTEIRO` para não interferir no filtro por cargo
 * nem no cálculo de pontuação.
 */
export interface InterviewScript {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  body: string[];
}

export const INTERVIEW_LIDER_OPENING: InterviewScript = {
  id: "abertura",
  code: "AB",
  title: "Abertura",
  subtitle: "Estabelecer contexto e postura da conversa",
  body: [
    "O objetivo desta conversa é entender como a sua área funciona na prática — rotinas, fluxos e como as decisões são tomadas no dia a dia.",
    "Em alguns pontos vou pedir mais detalhes, especialmente sobre sequência, responsabilidade e frequência. Isso é parte do método.",
    "Se algo ainda não estiver estruturado, não há problema — trabalhamos com o que existe hoje. O importante é que suas respostas reflitam a realidade da operação.",
  ],
};

export const INTERVIEW_LIDER_CLOSING: InterviewScript = {
  id: "encerramento",
  code: "EN",
  title: "Encerramento",
  subtitle: "Finalizar com clareza e próximos passos",
  body: [
    "Com isso, concluímos a etapa de entrevistas. A partir daqui, as informações coletadas serão cruzadas com os dados da empresa e com o que foi levantado nas outras conversas.",
    "Esse cruzamento é o que permite ao time CORE estruturar o diagnóstico com precisão — identificando onde atuar primeiro e por quê.",
    "Vou te comunicar sobre os próximos passos e os documentos que precisamos receber. Obrigado pelo tempo e pela abertura.",
  ],
};

/** Resultado esperado se a entrevista for conduzida certo. */
export const INTERVIEW_LIDER_OUTCOMES: string[] = [
  "Essa área sabe o que faz?",
  "Essa área faz de forma repetível?",
  "Essa área mede o que faz?",
  "Essa área tem dono?",
  "Essa área executa com consistência?",
  "Essa área depende do dono?",
  "Essa área sustenta crescimento ou trava crescimento?",
];

/**
 * Os 5 critérios objetivos para ler maturidade do líder/área. Renderizados
 * na "Síntese" no fim da entrevista — cada um vira um campo de texto livre.
 */
export const LEADER_MATURITY_CRITERIA: Array<{
  id: keyof NonNullable<InterviewLiderExtraction["summary"]>;
  label: string;
  description: string;
}> = [
  {
    id: "clareza",
    label: "Clareza",
    description:
      "A pessoa sabe explicar o que faz, o que precisa acontecer e o que é prioridade?",
  },
  {
    id: "processo",
    label: "Processo",
    description:
      "Existe sequência clara ou tudo depende da cabeça das pessoas?",
  },
  {
    id: "indicador",
    label: "Indicador",
    description: "A pessoa sabe o que mede e acompanha número real?",
  },
  {
    id: "responsabilidade",
    label: "Responsabilidade",
    description: "Existe dono da atividade, cobrança e consequência?",
  },
  {
    id: "execucao",
    label: "Execução",
    description: "O combinado acontece com consistência?",
  },
];

/** Escala prática de maturidade — 0 a 5 — usada como referência. */
export const LEADER_MATURITY_SCALE: Array<{
  level: number;
  label: string;
  bullets: string[];
}> = [
  {
    level: 0,
    label: "Inexistente",
    bullets: [
      "Não sabe explicar",
      "Não existe rotina",
      "Não existe controle",
      "Tudo depende do improviso",
    ],
  },
  {
    level: 1,
    label: "Intuitivo",
    bullets: [
      "Existe execução, mas sem método",
      "Muita dependência pessoal",
      "Pouca visibilidade",
      "Quase nenhum dado",
    ],
  },
  {
    level: 2,
    label: "Básico",
    bullets: [
      "Alguma organização",
      "Responsabilidades parcialmente claras",
      "Alguns dados",
      "Rotina ainda instável",
    ],
  },
  {
    level: 3,
    label: "Funcional",
    bullets: [
      "Processo roda",
      "Há alguma previsibilidade",
      "Existe acompanhamento",
      "Ainda há fragilidades",
    ],
  },
  {
    level: 4,
    label: "Estruturado",
    bullets: [
      "Processo claro",
      "Responsabilidade definida",
      "Indicadores acompanhados",
      "Execução consistente",
    ],
  },
  {
    level: 5,
    label: "Maduro",
    bullets: [
      "Gestão com autonomia",
      "Controle real",
      "Decisão baseada em dado",
      "Capacidade de escalar sem colapsar",
    ],
  },
];

// 9 blocos seguindo `docs/core/CORE_Roteiro Líder_Entrevista_CS (Khaled).docx.pdf`.
// A ordem, a numeração e o texto das perguntas vêm DIRETO do PDF (fonte de
// verdade). Quando esse roteiro for atualizado, sincronize aqui.
//
//   Universais (sem `pilares`): 1, 2, 8, 9.
//   Áreas específicas: 3 (receita), 4 (operacao), 5 (financeiro),
//                      6 (pessoas), 7 (gestao).
export const ENTREVISTA_LIDER_ROTEIRO: InterviewBlock[] = [
  {
    id: "funcao_responsabilidade",
    number: 1,
    title: "Função e Responsabilidade",
    note: "Verificar se existe cargo real ou apenas título",
    objective:
      "Entender se o responsável tem clareza do seu papel, autonomia real e capacidade de responder pelo resultado da área.",
    universal: true,
    questions: [
      { id: "b1_q1", text: "Qual é a sua função hoje?", purpose: "Verificar clareza de papel", subcriterios: ["clareza"] },
      { id: "b1_q2", text: "Pelo que você responde diretamente?", purpose: "Identificar reponsabilidade real", subcriterios: ["clareza"], sustentacao: ["responsabilidade"] },
      { id: "b1_q3", text: "Quais decisões você toma sem precisar de aprovação?", purpose: "Medir autonomia operacional", subcriterios: ["lideranca"], sustentacao: ["centralizacao", "responsabilidade"] },
      { id: "b1_q4", text: "O que depende de aprovação do dono ou de outra área?", purpose: "Mapear dependências e travamentos", subcriterios: ["lideranca"], sustentacao: ["centralizacao"] },
      { id: "b1_q5", text: "Como você sabe se a sua área está indo bem?", purpose: "Verificar se existe indicador ou se a leitura é subjetiva", subcriterios: ["kpis"] },
      { id: "b1_q6", text: "Quando algo falha na sua área, quem responde? O que acontece em seguida?", purpose: "Medir responsabilidade e resposta a falha", subcriterios: ["accountability"], sustentacao: ["responsabilidade"] },
    ],
  },
  {
    id: "rotina_area",
    number: 2,
    title: "Rotina da Área",
    note: "Extrair o funcionamento real — base do diagnóstico",
    objective:
      "Compreender o fluxo real das atividades, as sequências, dependências e variações da operação. Este é o bloco de maior profundidade — não aceite descrições genéricas.",
    universal: true,
    pilar: "operacao",
    questions: [
      { id: "b2_q1", text: "Me explica como a sua área funciona no dia a dia, do início ao fim.", purpose: "Mapear o fluxo real/atribuições — deixe a pessoa falar sem interromper", subcriterios: ["padronizacao"] },
      { id: "b2_q2", text: "Quem inicia esse processo? Tem alguém que assume na sequência?", purpose: "Identificar responsáveis por etapa. Caso seja a mesma pessoa, só reforça que o processo é o mesmo e que não tem outra pessoa que faz a sequ~encia", subcriterios: ["gargalos"] },
      { id: "b2_q3", text: "Onde esse fluxo é registrado?", purpose: "Verificar se existe controle ou se opera de memória", subcriterios: ["padronizacao"] },
      { id: "b2_q4", text: "Esse processo acontece sempre da mesma forma ou varia?", purpose: "Medir padronização", subcriterios: ["padronizacao"] },
      { id: "b2_q5", text: "Quando não acontece como deveria, o que é feito? Quem responde?", purpose: "Verificar resposta a desvio e responsabilidade", subcriterios: ["gargalos"], sustentacao: ["responsabilidade"] },
    ],
  },
  {
    id: "receita_comercial",
    number: 3,
    title: "Receita / Comercial / Marketing",
    note: "Aplicar apenas se o entrevistado atua nessa área",
    objective:
      "Entender como o negócio conduz a entrada de demanda, a conversão e a análise de perdas. Exige descrição de fluxo real — não aceite respostas como 'a gente atende normalmente'.",
    pilares: ["receita"],
    pilar: "receita",
    questions: [
      { id: "b3_q1", section: "Entrada e atendimento", text: "Como um lead entra hoje? De onde ele vem?", purpose: "Mapear canais e origem", subcriterios: ["canal"] },
      { id: "b3_q2", section: "Entrada e atendimento", text: "Onde esse lead é registrado após o primeiro contato?", purpose: "Verificar controle e rastreabilidade", subcriterios: ["conversao"] },
      { id: "b3_q3", section: "Entrada e atendimento", text: "Quem realiza o primeiro atendimento? Existe um padrão definido ou cada pessoa faz do seu jeito?", purpose: "Avaliar padronização do atendimento", subcriterios: ["conversao"] },
      { id: "b3_q4", section: "Entrada e atendimento", text: "Como funciona o acompanhamento após o primeiro contato? Quantas tentativas são feitas antes de encerrar?", purpose: "Medir consistência do follow-up", subcriterios: ["conversao"] },
      { id: "b3_q5", section: "Conversão e perdas", text: "Em qual momento ou etapa o lead costuma se perder?", purpose: "Identificar gargalo de conversão", subcriterios: ["conversao"] },
      { id: "b3_q6", section: "Conversão e perdas", text: "Quando uma venda não acontece, existe alguma análise? Quem conduz?", purpose: "Verificar maturidade de análise de perda", subcriterios: ["conversao"], sustentacao: ["responsabilidade"] },
      { id: "b3_q7", section: "Conversão e perdas", text: "Você acompanha a taxa de conversão? Qual é o número hoje?", purpose: "Testar se existe indicador real", subcriterios: ["conversao", "previsibilidade"] },
      { id: "b3_q8", section: "Marketing e aquisição", text: "Quais canais de aquisição estão ativos hoje? Qual deles traz mais resultado?", purpose: "Mapear canais e eficiência", subcriterios: ["canal"] },
      { id: "b3_q9", section: "Marketing e aquisição", text: "O marketing gera demanda previsível ou depende de ações pontuais?", purpose: "Medir previsibilidade da entrada", subcriterios: ["previsibilidade"] },
      { id: "b3_q10", section: "Marketing e aquisição", text: "Existe investimento em tráfego pago? Você sabe o custo por lead e o custo por cliente adquirido?", purpose: "Verificar consciência de CAC, CPL e ROAS", subcriterios: ["canal", "conversao"] },
    ],
  },
  {
    id: "operacao_entrega",
    number: 4,
    title: "Operação / Entrega",
    note: "Identificar gargalos e fragilidades estruturais",
    objective:
      "Entender como a empresa sustenta o que foi gerado. É aqui que aparecem retrabalho, inconsistências de entrega e capacidade real de escala.",
    pilares: ["operacao"],
    pilar: "operacao",
    questions: [
      { id: "b4_q1", text: "Após o fechamento de um atendimento ou procedimento, como é realizado o acompanhamento do paciente ou venda?", purpose: "Mapear o fluxo pós-venda", subcriterios: ["gargalos"] },
      { id: "b4_q2", text: "Existe um processo definido de pós venda?", purpose: "Verificar padronização e registro.", subcriterios: ["padronizacao"], sustentacao: ["centralizacao"] },
      { id: "b4_q3", text: "Quais erros ou falhas se repetem com mais frequência?", purpose: "Identificar falhas recorrentes", subcriterios: ["qualidade"] },
      { id: "b4_q4", text: "O que mais gera retrabalho? Com que frequência isso acontece?", purpose: "Medir impacto operacional do retrabalho", subcriterios: ["eficiencia"] },
      { id: "b4_q5", text: "Quando ocorre uma falha, ela é resolvida a causa e tratada?", purpose: "Verificar nível de correção — pontual vs. estrutural", subcriterios: ["qualidade"] },
      { id: "b4_q6", text: "Quem responde pela qualidade da entrega?", purpose: "Identificar accountability operacional", subcriterios: ["qualidade"], sustentacao: ["responsabilidade"] },
      { id: "b4_q7", text: "Se a demanda aumentar 30%, a operação atual sustenta? Qual parte sentiria o impacto primeiro?", purpose: "Testar capacidade de escala, fazer pausa em cada questionamento.", subcriterios: ["capacidade"], sustentacao: ["capacidade_crescimento"] },
    ],
  },
  {
    id: "financeiro",
    number: 5,
    title: "Financeiro",
    note: "Aplicar se o entrevistado atua ou tem acesso ao financeiro",
    objective:
      "Distinguir entre financeiro operacional (registro de lançamentos) e inteligência financeira (capacidade de ler, interpretar e decidir com base em dados).",
    pilares: ["financeiro"],
    pilar: "financeiro",
    questions: [
      { id: "b5_q1", text: "Como o financeiro é controlado hoje? Quem lança, quem confere e quem responde?", purpose: "Identificar responsáveis e estrutura de controle", subcriterios: ["caixa"], sustentacao: ["responsabilidade"] },
      { id: "b5_q2", text: "Existe fluxo de caixa atualizado? Com que frequência ele é revisado?", purpose: "Verificar existência de controle básico", subcriterios: ["caixa"] },
      { id: "b5_q3", text: "Existe DRE ou fechamento mensal? Vocês sabem a margem atual da empresa?", purpose: "Medir nível de inteligência financeira", subcriterios: ["margem", "leitura"] },
      { id: "b5_q4", text: "Os dados financeiros são usados para tomar decisões ou apenas para registrar o que aconteceu?", purpose: "Separar registro de inteligência", subcriterios: ["leitura"] },
      { id: "b5_q5", text: "Existe previsão financeira? O que acontece quando aparece um desencaixe?", purpose: "Verificar capacidade de antecipação", subcriterios: ["caixa"] },
      { id: "b5_q6", text: "Como funciona a cobrança de inadimplentes? Existe rotina definida?", purpose: "Avaliar controle de recebíveis", subcriterios: ["caixa"] },
      { id: "b5_q7", text: "Se o responsável pelo financeiro sair, o que para?", purpose: "Identificar dependência crítica de pessoa", subcriterios: ["caixa"], sustentacao: ["centralizacao"] },
    ],
  },
  {
    id: "pessoas",
    number: 6,
    title: "Pessoas",
    note: "Validar estrutura de execução e responsabilidade",
    objective:
      "Avaliar clareza de papéis, estrutura de cobrança e capacidade produtiva do time. No CORE, Pessoas são pilares de execução — não de clima organizacional.",
    pilares: ["pessoas"],
    pilar: "pessoas",
    questions: [
      { id: "b6_q1", text: "Cada pessoa do time sabe exatamente o que faz e o que precisa entregar?", purpose: "Verificar clareza de atribuições", subcriterios: ["clareza"] },
      { id: "b6_q2", text: "Existe sobreposição de função — alguém fazendo o que não é da sua responsabilidade?", purpose: "Identificar disfunções de papel", subcriterios: ["clareza"] },
      { id: "b6_q3", text: "Existe alguém que hoje não está entregando o esperado? O que foi feito?", purpose: "Medir cobrança e resposta a baixa performance", subcriterios: ["cultura", "produtividade"], sustentacao: ["responsabilidade"] },
      { id: "b6_q4", text: "Como a performance do time é acompanhada? Existe meta individual ou por área?", purpose: "Verificar estrutura de avaliação", subcriterios: ["produtividade"] },
      { id: "b6_q5", text: "Como acontece o feedback? Com que frequência? como?", purpose: "Identificar maturidade de gestão de pessoas", subcriterios: ["cultura"] },
      { id: "b6_q6", text: "Se uma pessoa-chave sair, o que para na operação?", purpose: "Mapear dependências críticas", subcriterios: ["retencao"], sustentacao: ["centralizacao"] },
      { id: "b6_q7", text: "O time consegue priorizar e executar sem precisar do dono?", purpose: "Medir autonomia operacional do time", subcriterios: ["lideranca"], sustentacao: ["centralizacao"] },
    ],
  },
  {
    id: "gestao",
    number: 7,
    title: "Gestão",
    note: "Verificar se a empresa é gerida ou apenas operada",
    objective:
      "Identificar se existe cadência de gestão real — rituais, indicadores que geram ação e capacidade de decisão orientada por dados.",
    pilares: ["gestao"],
    pilar: "gestao",
    questions: [
      { id: "b7_q1", text: "Quais indicadores da sua área você acompanha hoje?", purpose: "Verificar se existe indicador real ou percepção subjetiva", subcriterios: ["kpis"] },
      { id: "b7_q2", text: "Com que frequência você acompanha esses números? Onde estão registrados?", purpose: "Verificar rotina e acesso. Caso não tenha, pergunte o motivo.", subcriterios: ["kpis", "rotina"] },
      { id: "b7_q3", text: "Esses indicadores já geraram alguma decisão ou mudança? Me dá um exemplo.", purpose: "Se a resposta for não, só pontua o motivo, repetindo a pergunta.", subcriterios: ["decisao"] },
      { id: "b7_q4", text: "Existe reunião de acompanhamento da área? Com que frequência? Quem participa?", purpose: "Verificar ritmo de gestão", subcriterios: ["rotina"] },
      { id: "b7_q5", text: "Você sabe o que precisa entregar nesta semana e neste mês?", purpose: "Avaliar clareza de prioridade", subcriterios: ["estrategia"] },
      { id: "b7_q6", text: "As decisões da área são tomadas com base em dados, urgência ou orientação do dono?", purpose: "Identificar base da tomada de decisão", subcriterios: ["decisao"], sustentacao: ["centralizacao"] },
    ],
  },
  {
    id: "execucao",
    number: 8,
    title: "Execução",
    note: "Bloco crítico — identifica o que realmente acontece",
    objective:
      "Medir se a empresa transforma direção em movimento. Aqui não interessa intenção — interessa repetição. O que é combinado, acontece?",
    universal: true,
    pilar: "gestao",
    questions: [
      { id: "b8_q1", text: "O que precisa acontecer toda semana para a sua área funcionar bem?", purpose: "Identificar o mínimo necessário para a operação rodar", subcriterios: ["rotina"] },
      { id: "b8_q2", text: "Isso de fato acontece de forma consistente?", purpose: "Verificar aderência à rotina", subcriterios: ["rotina"], sustentacao: ["responsabilidade"] },
      { id: "b8_q3", text: "O que costuma ficar para trás? Por quê?", purpose: "Mapear falhas recorrentes de execução", subcriterios: ["accountability"] },
      { id: "b8_q4", text: "Quem cobra o que foi combinado? Com que frequência essa cobrança acontece?", purpose: "Identificar responsável pela cobrança e disciplina", subcriterios: ["accountability"], sustentacao: ["responsabilidade"] },
      { id: "b8_q5", text: "O que acontece quando alguém não entrega o que foi combinado?", purpose: "Verificar consequência ou ausência dela", subcriterios: ["accountability"] },
      { id: "b8_q6", text: "O dono muda as prioridades com frequência? Isso impacta a sua execução de trabalho?", purpose: "Medir instabilidade de direção", subcriterios: ["estrategia"], sustentacao: ["centralizacao"] },
      { id: "b8_q7", text: "O que depende de uma decisão e fica parado à espera?", purpose: "Identificar gargalo de decisão, se precisa de terceiros para finalizar uma demanda.", subcriterios: ["decisao"], sustentacao: ["centralizacao", "capacidade_crescimento"] },
      { id: "b8_q8", text: "Onde a execução encontra mais obstáculos no dia a dia?", purpose: "Localizar pontos de recorrências de desvios ou vulnerabilidade/paralisa.", subcriterios: ["accountability"], sustentacao: ["capacidade_crescimento"] },
    ],
  },
  {
    id: "realidade_risco",
    number: 9,
    title: "Realidade e Risco",
    note: "Expor o que não aparece nas respostas anteriores",
    objective:
      "Identificar o que está funcionando apenas na percepção — e o que representa risco real caso nada mude. Este bloco é conduzido no final, depois que o entrevistado já está confortável. Importante: este bloco exige leitura técnica, não desabafo. Se a resposta virar reclamação genérica, reoriente com as perguntas de aprofundamento.",
    universal: true,
    questions: [
      { id: "b9_q1", text: "Se eu acompanhasse a rotina da sua área por um dia, quais pontos de atenção ficariam evidentes?", purpose: "Extrair visão crítica real. Pontuar que não há julgamento.", sustentacao: ["capacidade_crescimento"] },
      { id: "b9_q2", text: "O que parece funcionar bem, mas na prática é frágil?", purpose: "Identificar aparência de estrutura sem estrutura real", sustentacao: ["capacidade_crescimento"] },
      { id: "b9_q3", text: "Existe algum problema que todo mundo conhece, mas que ninguém enfrentou de verdade?", purpose: "Mapear problema ignorado, se houve tentativa de resolução.", sustentacao: ["capacidade_crescimento", "responsabilidade"] },
      { id: "b9_q4", text: "O que o dono acredita que está melhor do que realmente deveria?", purpose: "Identificar desalinhamento entre percepção e realidade" },
      { id: "b9_q5", text: "Se nada mudar nos próximos 90 dias, o que tende a piorar primeiro?", purpose: "Mapear risco de curto prazo", sustentacao: ["capacidade_crescimento"] },
    ],
  },
];

/** Shape contract for `core.meetings.extraction` (kind = entrevista_lider).
 *
 * Runtime contract is enforced by `buildExtractionSchema(LIDER_ROTEIRO, { cargo })`
 * in `src/lib/core-extraction-schema.ts` — the Anthropic tool can't return
 * any block_id / question_id / subcritério outside that schema, and the
 * lider schema is trimmed to universal blocks + the one area block matching
 * the leader's cargo. This interface is the wide read-side type for the UI. */
export interface InterviewLiderExtraction {
  blocks: Record<
    string,
    {
      answers?: Record<string, string>;
      /** Phase 3: per-question evidence excerpts grouped by subcritério.
       * Outer key = question_id, inner key = subcritério slug,
       * value = short evidence text from the transcript. Populated by
       * core-extract-interview after Phase 3; consumed by core-score-pilar
       * (Phase 4) to ground the per-pilar agent scores. */
      subcriterio_assignments?: Record<string, Record<string, string>>;
      inconsistencies?: string[];
      notes?: string;
    }
  >;
  /** 5 critérios objetivos de leitura de maturidade — preenchidos no fim. */
  summary?: {
    clareza?: string;
    processo?: string;
    indicador?: string;
    responsabilidade?: string;
    execucao?: string;
    /** Nível 0–5 da escala consolidada. */
    maturity_level?: number;
    findings?: string[];
  };
}
