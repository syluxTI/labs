/**
 * Roteiro de bolso da Entrevista do Dono — CORE (somente leitura).
 *
 * Usado na aba "Dono" da página de Roteiros (`CorePerguntasLideres` → tab
 * Dono). O consultor usa lado a lado com o Meet.
 *
 * TEXTO VERBATIM do documento oficial
 * `CORE_Roteiro_Entrevista_Dono.docx.pdf` (ROTEIRO DE ENTREVISTA COM O
 * GESTOR-PROPRIETÁRIO). Não adaptar / não resumir — qualquer ajuste de
 * palavra deve vir de uma nova versão do documento. O bloco B10 do PDF está
 * marcado "RETIRAR ESTE BLOCO 10" e por isso não aparece aqui.
 *
 * Divergências deliberadas em relação ao PDF (pedidas pelo TI — não
 * "corrigir de volta"):
 *   - B2 q5: "fluxo do contato com o lead" (PDF: "desde o primeiro contato").
 *   - B4 q1: "processo de entrega ou atendimento" (PDF: só "de entrega") —
 *     nem toda empresa do CORE entrega produto; muitas atendem.
 *
 * Este arquivo é só de apresentação. NÃO é o contrato de extração por IA /
 * scoring — esse continua sendo `ENTREVISTA_DONO_ROTEIRO` em
 * `entrevista-dono-roteiro.ts`.
 */

import type { LeaderCargo } from "@/lib/core-methodology";

export interface DonoQuestion {
  /** Pergunta — texto exato do PDF. */
  text: string;
  /** Coluna da direita do PDF — o que verificar/observar. */
  purpose: string;
}

export interface DonoMaturity {
  /** Sufixo do título "Leitura de maturidade — {label}". */
  label: string;
  critico: string;
  basico: string;
  estruturado: string;
}

export interface DonoBlock {
  id: string;
  /** Código visível ("B1"…"B9"). */
  code: string;
  title: string;
  /** Subtítulo na faixa escura do bloco. */
  subtitle: string;
  /** Texto após "Objetivo:". */
  objective: string;
  /** Pilar (área) — define o badge. Blocos transversais (B7–B9) não têm. */
  pilar?: LeaderCargo;
  /** Aviso ⛑ de ativação (blocos transversais B7–B9). */
  warning?: string;
  questions: DonoQuestion[];
  /** Lista "Se a resposta for genérica, aprofunde:". */
  aprofunde?: string[];
  /** Tabela "Leitura de maturidade". */
  maturity?: DonoMaturity;
}

/**
 * AB — Script de abertura da entrevista do dono. Exclusivo desta entrevista
 * (não vem do PDF do roteiro): é a fala literal que o consultor lê ao entrar
 * na reunião, antes de qualquer pergunta. Renderizado com o mesmo
 * `ScriptCard` da abertura da aba Líderes.
 */
export const ABERTURA_DONO = {
  id: "abertura_dono",
  code: "AB",
  title: "Abertura",
  subtitle: "Fala de boas-vindas — ler antes da primeira pergunta",
  body: [
    "Olá, [nome do empresário]. Seja bem-vindo(a).",
    "É um prazer recebê-lo(a). Meu nome é .., sou consultor(a) empresarial na BRL Educação, com formação em.. e atuação na área de...",
    "Nossa reunião será objetiva, com duração aproximada de uma hora, e tem como finalidade compreender a sua percepção sobre o momento atual da empresa, contribuindo para a construção do diagnóstico do negócio.",
    "Este não é um momento para entrega de documentos, realização de consultoria ou emissão de juízo de valor. Farei perguntas sobre diferentes áreas da empresa e, caso você não tenha alguma informação no momento, poderá sinalizar normalmente que não ou informar que o ponto ainda está em processo de estruturação.",
    "A reunião será gravada e transcrita para registro na plataforma Core. Por isso, mesmo que alguma informação já tenha sido mencionada anteriormente, algumas perguntas poderão ser reforçadas para garantir que as respostas fiquem devidamente registradas. Caso alguma pergunta não esteja clara, pode solicitar que eu repita ou apresente um exemplo.",
    "Todas as informações serão tratadas com ética, objetividade e confidencialidade. Seus líderes, demais sócios ou colaboradores não terão acesso ao conteúdo desta entrevista. Posteriormente, terão acesso apenas aos planos de ações relacionados às respectivas áreas, após a conclusão do relatório de diagnóstico do seu negócio.",
    "Antes de começarmos, ficou alguma dúvida?",
    "Ok, vamos lá!",
  ],
};

export const ROTEIRO_DONO: DonoBlock[] = [
  {
    id: "crescimento_direcao",
    code: "B1",
    title: "CRESCIMENTO E DIREÇÃO ESTRATÉGICA",
    subtitle:
      "Entender histórico, metas formalizadas e clareza sobre vetores do negócio",
    objective:
      "compreender como o gestor lê o crescimento da empresa, se existe planejamento real e em que medida as decisões são orientadas por dados.",
    pilar: "gestao",
    questions: [
      {
        text: "Qual foi o faturamento dos últimos seis meses? Como ele variou ao longo desse período?",
        purpose:
          "Solicitar valores mês a mês. Verificar se há acompanhamento sistemático.",
      },
      {
        text: "Existe uma meta estabelecida para esse período? Ela foi atingida?",
        purpose:
          "Se não atingida, explorar o que impediu — sem aceitar resposta genérica.",
      },
      {
        text: "Na sua avaliação, qual é o principal fator que está limitando o crescimento hoje?",
        purpose:
          "Checar se a resposta é baseada em dados ou em percepção subjetiva.",
      },
      {
        text: "Se fosse necessário crescer 30% nos próximos três meses, em qual área você atuaria primeiro? Por quê?",
        purpose: "Testar clareza estratégica e capacidade de priorização.",
      },
      {
        text: "Quais iniciativas de crescimento já foram tentadas e não trouxeram resultado?",
        purpose: "Mapear histórico de tentativas e padrão de insucesso.",
      },
      {
        text: "As decisões estratégicas são tomadas com base em dados ou predominantemente por percepção? Qual foi a última decisão relevante tomada?",
        purpose:
          "Explorar o processo de decisão — o que foi analisado, quais informações foram consideradas.",
      },
    ],
    aprofunde: [
      "Me mostra esses números — existe algum registro, planilha ou painel?",
      "Essa meta foi comunicada para o time?",
      "O que você faria diferente se tivesse tomado essa decisão hoje?",
    ],
  },
  {
    id: "receita_comercial_marketing",
    code: "B2",
    title: "RECEITA / COMERCIAL / MARKETING",
    subtitle: "Identificar perda de oportunidades e ausência de previsibilidade",
    objective:
      "entender como os clientes chegam à empresa, como funciona o processo comercial e onde há ruptura no funil.",
    pilar: "receita",
    questions: [
      {
        text: "Quais são os principais canais de captação de clientes? Quantos leads entram, em média, por mês?",
        purpose: "Mapear canais e volume de entrada.",
      },
      {
        text: "Desses leads, quantos são atendidos e quantos convertem em venda?",
        purpose:
          "Calcular ou estimar a taxa de conversão. Identificar etapas de maior queda no funil.",
      },
      {
        text: "Qual é o ticket médio? Você consegue prever o faturamento com antecedência?",
        purpose: "Avaliar previsibilidade de receita.",
      },
      {
        text: "Existe um processo comercial formalizado — com etapas, scripts e critérios de follow-up — ou o atendimento varia por profissional?",
        purpose: "Verificar padronização vs. dependência do estilo individual.",
      },
      {
        text: "Descreva o fluxo do contato com o lead até o fechamento.",
        purpose: "Mapear o fluxo real passo a passo.",
      },
      {
        text: "Em qual etapa do processo você identifica a maior perda de oportunidades?",
        purpose: "Localizar gargalo de conversão.",
      },
    ],
    aprofunde: [
      "Você consegue me mostrar o funil atual — como está distribuído?",
      "Quanto foi investido em marketing nos últimos 30 dias? Qual o retorno?",
      "O que acontece com um lead que não respondeu após o primeiro contato?",
    ],
    maturity: {
      label: "Receita",
      critico:
        "Sem controle de leads. Sem processo comercial. Conversão desconhecida. Resultado depende do esforço individual.",
      basico:
        "Algum fluxo existe. Dados parciais. Processo roda com variação. Acompanhamento fraco.",
      estruturado:
        "Entrada organizada. Funil claro. Conversão acompanhada. Perdas analisadas. Receita previsível.",
    },
  },
  {
    id: "saude_financeira",
    code: "B3",
    title: "SAÚDE FINANCEIRA",
    subtitle:
      "Avaliar controle real, margens e capacidade de sustentar crescimento",
    objective:
      "distinguir entre registro financeiro e inteligência financeira. Identificar fragilidades que comprometem a sustentabilidade do crescimento.",
    pilar: "financeiro",
    questions: [
      {
        text: "Você conhece a margem de lucro da empresa? Quanto, aproximadamente, sobra ao final de cada mês?",
        purpose:
          "Hesitação ou desconhecimento = fragilidade crítica no controle financeiro.",
      },
      {
        text: "Existe controle formal de fluxo de caixa? Quem é responsável por esse acompanhamento?",
        purpose: "Verificar responsável e frequência de atualização.",
      },
      {
        text: "Você sabe quanto custa adquirir um novo cliente? Quanto a empresa pode investir para crescer sem comprometer a operação?",
        purpose:
          "Medir consciência de CAC e margem disponível para crescimento.",
      },
      {
        text: "As finanças pessoais e da empresa estão formalmente separadas?",
        purpose: "Identificar risco estrutural básico.",
      },
      {
        text: "Já houve situações em que a empresa ficou sem caixa mesmo com bom faturamento? O que causou isso?",
        purpose: "Mapear histórico de desencaixe e causa raiz.",
      },
      {
        text: "Onde você identifica as maiores perdas financeiras da empresa hoje?",
        purpose:
          "Verificar se há leitura de onde o dinheiro está sendo desperdiçado.",
      },
    ],
    aprofunde: [
      "Me mostra o fluxo de caixa — como está organizado hoje?",
      "Qual foi a última decisão tomada com base em dado financeiro?",
      "Existe DRE ou algum fechamento mensal estruturado?",
    ],
    maturity: {
      label: "Financeiro",
      critico:
        "Margem desconhecida. Fluxo de caixa inexistente ou parcial. Finanças pessoais e empresariais misturadas. Decisões sem base financeira.",
      basico:
        "Algum controle existe. Há previsibilidade parcial. Ainda há falhas de análise ou rotina de fechamento.",
      estruturado:
        "Margem conhecida. Fluxo atualizado. Dados orientam decisão. Capacidade de antecipar risco financeiro.",
    },
  },
  {
    id: "operacao_entrega",
    code: "B4",
    title: "OPERAÇÃO E CAPACIDADE DE ENTREGA",
    subtitle: "Identificar gargalos, falhas recorrentes e limite de escala",
    objective:
      "analisar como a empresa entrega e avaliar se a operação sustenta crescimento sem comprometer qualidade.",
    pilar: "operacao",
    questions: [
      {
        text: "Como funciona o processo de entrega ou atendimento do início ao fim? Existe um fluxo documentado?",
        purpose:
          "Solicitar descrição etapa por etapa. Identificar onde o processo se torna informal ou dependente de pessoas.",
      },
      {
        text: "Qual é o prazo médio entre um atendimento e outro ou venda e a entrega? Esse prazo é consistente?",
        purpose: "Medir previsibilidade operacional.",
      },
      {
        text: "Onde ocorrem os erros com maior frequência? Esses pontos se repetem?",
        purpose: "Identificar falhas recorrentes e padrão de reincidência.",
      },
      {
        text: "A operação atual suporta um aumento de volume sem comprometer a qualidade? Qual seria o limite?",
        purpose: "Testar capacidade de escala.",
      },
      {
        text: "O que mais gera reclamações ou insatisfação dos clientes?",
        purpose: "Mapear o sintoma mais visível da falha operacional.",
      },
      {
        text: "Existe um processo de controle de qualidade formalizado? O que acontece quando algo falha?",
        purpose: "Verificar se a resposta à falha é pontual ou estrutural.",
      },
    ],
    aprofunde: [
      "Me descreve a última entrega que deu errado. O que aconteceu?",
      "Existe algum checklist ou padrão documentado para a entrega?",
      "Se a demanda dobrar amanhã, o que para primeiro?",
    ],
    maturity: {
      label: "Operação",
      critico:
        "Processo depende de memória. Retrabalho frequente. Qualidade sem critério. Não sustenta crescimento.",
      basico:
        "Processo parcialmente definido. Gargalos conhecidos, pouco tratados. Entrega oscila.",
      estruturado:
        "Fluxo claro. Controles de prazo e qualidade. Falhas tratadas na causa. Operação escalável.",
    },
  },
  {
    id: "pessoas_estrutura",
    code: "B5",
    title: "PESSOAS, ESTRUTURA E RESPONSABILIDADES",
    subtitle: "Avaliar distribuição de papéis e dependência operacional do dono",
    objective:
      "compreender como o time está organizado, o nível de autonomia das lideranças e o grau de centralização do gestor-proprietário.",
    pilar: "pessoas",
    questions: [
      {
        text: "Como está organizado o time hoje — quais são as áreas e quem responde por cada uma?",
        purpose: "Mapear estrutura real versus estrutura percebida.",
      },
      {
        text: "Os processos estão documentados? Existem fluxogramas, organograma ou descrições de cargo formalizadas?",
        purpose:
          "Verificar se a operação depende da memória de pessoas específicas.",
      },
      {
        text: "Como é realizada a supervisão das equipes? Existem reuniões de alinhamento e acompanhamento de indicadores por área?",
        purpose: "Verificar ritmo de gestão e presença de cobrança estruturada.",
      },
      {
        text: "Existem metas no nível coletivo e individual? Como são comunicadas e acompanhadas?",
        purpose: "Medir clareza de expectativa e estrutura de performance.",
      },
      {
        text: "As lideranças têm papéis formalmente definidos e autonomia para tomar decisões dentro de suas áreas?",
        purpose:
          "Identificar a dependência do dono para decisões que deveriam ser da liderança.",
      },
      {
        text: "Como funciona o processo de contratação? Existe integração e capacitação estruturada para novos colaboradores?",
        purpose: "Avaliar a maturidade do processo de entrada de pessoas.",
      },
      {
        text: "Em quais áreas há maior retrabalho, perda de informação ou dependência de pessoas chave?",
        purpose: "Localizar fragilidades estruturais no time.",
      },
    ],
    aprofunde: [
      "Se você tirar férias por 30 dias, o que para?",
      "Quem é a pessoa mais insubstituível hoje — e por quê?",
      "Qual foi a última contratação? Como foi o processo de integração?",
    ],
    maturity: {
      label: "Pessoas",
      critico:
        "Funções confusas. Sem documentação. Dono centraliza tudo. Alta dependência de pessoas específicas.",
      basico:
        "Funções razoavelmente claras. Alguma autonomia. Performance percebida, pouco estruturada.",
      estruturado:
        "Papéis definidos. Lideranças autônomas. Onboarding e metas organizados. Operação independe do dono.",
    },
  },
  {
    id: "gestao_decisao",
    code: "B6",
    title: "GESTÃO E TOMADA DE DECISÃO",
    subtitle: "Verificar se a empresa é gerida ou apenas operada",
    objective:
      "identificar se existe cadência de gestão real — indicadores úteis, rituais de acompanhamento e decisões orientadas por dados.",
    pilar: "gestao",
    questions: [
      {
        text: "Existe uma rotina formal de reuniões com lideranças para acompanhamento das áreas? Como ela funciona na prática?",
        purpose:
          "Distinguir reuniões com pauta e indicadores de encontros informais sem estrutura.",
      },
      {
        text: "Como são tomadas as decisões estratégicas atualmente? Quais decisões ainda dependem diretamente de você?",
        purpose: "Mapear centralização e gargalo de decisão.",
      },
      {
        text: "Os líderes ou prestadores atuam predominantemente de forma estratégica ou operacional?",
        purpose: "Verificar se a liderança está gerindo ou apenas executando.",
      },
      {
        text: "Existe processo de feedback ou avaliação periódica de desempenho das equipes?",
        purpose: "Medir maturidade de gestão de pessoas.",
      },
      {
        text: "Quais áreas apresentam maior dificuldade de controle ou previsibilidade de resultados?",
        purpose: "Identificar pontos cegos de gestão.",
      },
      {
        text: "A empresa está operando próxima ao seu potencial? O que justifica essa percepção?",
        purpose:
          "Verificar autoconsciência estratégica — pressionar por dado, não por opinião.",
      },
    ],
    aprofunde: [
      "Qual indicador você olha toda semana?",
      "Qual foi a última decisão tomada com base em número — não em percepção?",
      "Existe plano de ação vigente? Onde está registrado?",
    ],
    maturity: {
      label: "Gestão",
      critico:
        "Sem ritual de gestão. Decisões reativas. Urgência vence prioridade. Tudo passa pelo dono.",
      basico:
        "Alguma rotina existe. Indicadores acompanhados parcialmente. Gestão oscila entre controle e reação.",
      estruturado:
        "Metas e indicadores claros. Cadência de gestão. Decisão orientada por dado. Liderança com autonomia.",
    },
  },
  {
    id: "linha_tempo",
    code: "B7",
    title: "LINHA DO TEMPO E ORIGEM DOS PROBLEMAS",
    subtitle: "Identificar quando os problemas surgiram e como evoluíram",
    objective:
      "rastrear a origem dos problemas — se estão associados ao crescimento, a mudanças internas ou a decisões específicas. Este bloco deve ser ativado ao longo da entrevista sempre que um problema relevante for mencionado, não necessariamente como um bloco isolado.",
    warning:
      "Ative estas perguntas quando um problema for relatado — não espere o fim da entrevista para aplicá-las.",
    questions: [
      {
        text: "Ao identificar um problema, quando ele é percebido pela primeira vez, quais mudanças acontecem na empresa?",
        purpose: "Rastrear a origem e gatilho do problema.",
      },
      {
        text: "Esse problema mencionado se intensificou desde quando?",
        purpose:
          "Verificar se é consequência de escala ou de falha estrutural anterior.",
      },
      {
        text: "Como a empresa reagiu quando o problema foi identificado? Quais ações funcionaram e quais não funcionaram?",
        purpose: "Mapear tentativas de resolução e aprendizados.",
      },
      {
        text: "Esse problema tem se tornado mais frequente ou mais grave ao longo do tempo?",
        purpose:
          "Medir a trajetória do problema — estável, crescente ou crítico.",
      },
    ],
  },
];

/** "Resultado esperado ao final da entrevista" — fecho do roteiro. */
/**
 * EN — Script de encerramento da entrevista do dono. Exclusivo desta
 * entrevista (não vem do PDF do roteiro): reforça a confidencialidade do
 * diagnóstico pro dono e o anexo de documentos na plataforma Core.
 * Renderizado com o mesmo `ScriptCard` do encerramento da aba Líderes.
 */
export const ENCERRAMENTO_DONO = {
  id: "encerramento_dono",
  code: "EN",
  title: "Encerramento",
  subtitle: "Finalizar com clareza, confidencialidade e próximos passos",
  body: [
    "Com isso, concluímos a etapa de entrevista com o dono, lembrando que só você terá acesso ao diagnóstico e todas informações, sendo confidencial. O líder só terá acesso aos planos de ações vinculadas à área dele. A partir daqui, as informações coletadas serão cruzadas com os dados da empresa e com o que foi levantado nas outras conversas.",
    "Esse cruzamento é o que permite ao time CORE estruturar o diagnóstico com precisão — identificando onde atuar primeiro e por quê.",
    "Na plataforma Core você já pode anexar os documentos, sendo de extrema importância para gerar seu relatório. Qualquer dúvida pode acionar que daremos o suporte, obrigado (a) pelo tempo e pela abertura, tenha um ótimo dia.",
  ],
};

export const RESULTADO_ESPERADO = {
  intro:
    "A entrevista bem conduzida deve produzir uma leitura clara da realidade organizacional, sustentada por evidências — não por percepções do gestor.",
  items: [
    "Mapeamento da percepção do gestor-proprietário sobre o negócio.",
    "Identificação de inconsistências entre discurso e dados apresentados.",
    "Diagnóstico dos principais pontos de ruptura em processos e gestão.",
    "Indícios consistentes sobre as causas-raiz dos problemas identificados.",
    "Avaliação do nível real de maturidade da gestão organizacional.",
  ],
} as const;
