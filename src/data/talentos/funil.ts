export interface EtapaFunil {
  id: string;
  marcador: string;
  titulo: string;
  objetivo: string;
  dados: string[];
  registra: string;
  indicadores: string[];
  retorno: string | null;
}

export const ETAPAS_FUNIL: EtapaFunil[] = [
  {
    id: "briefing",
    marcador: "1",
    titulo: "Reunião de briefing",
    objetivo:
      "Entender a vaga, o time, a cultura e o perfil ideal com o cliente. Sai o relatório de abertura: perfil, competências, valores reais da empresa, complexidade (simples, complexa ou estratégica), salário, prazo e garantia propostos.",
    dados: [
      "Data do briefing",
      "Origem comercial da vaga e quem prospectou",
      "Complexidade e família de cargo",
      "Preferências do cliente registradas como preferência, com a nota de não discriminação",
    ],
    registra: "Consultora",
    indicadores: [
      "Briefing até abertura",
      "Conversão de briefing em abertura",
      "Relatório de abertura no prazo",
    ],
    retorno: null,
  },
  {
    id: "abertura",
    marcador: "2",
    titulo: "Abertura da vaga",
    objetivo:
      "Taxa de abertura confirmada e briefing feito: o prazo acordado começa a contar (15 dias em vaga simples, 30 em complexa ou estratégica). Enquanto a taxa não é paga, a vaga fica em briefing e não entra no prazo.",
    dados: [
      "Data de abertura",
      "Prazo acordado",
      "Ticket, número de posições, garantia (30, 60 ou 90 dias)",
      "Consultora responsável",
    ],
    registra: "Consultora e financeiro",
    indicadores: [
      "Dias em aberto (aging)",
      "Vagas abertas por origem",
      "Receita a receber",
      "Pipeline ponderado",
    ],
    retorno: null,
  },
  {
    id: "triagem",
    marcador: "3",
    titulo: "Recrutamento e triagem",
    objetivo:
      "Busca ativa em bases próprias e canais especializados; triagem pelos critérios eliminatórios (registro, formação, experiência mínima, condições de trabalho).",
    dados: [
      "Data de entrada e fonte de cada candidato",
      "Data e resultado da triagem",
      "Motivo da reprovação, de lista fechada",
    ],
    registra: "Consultora",
    indicadores: [
      "Candidatos captados por vaga",
      "Aprovação na triagem",
      "Captação e rendimento por fonte",
      "Custo por candidato captado",
    ],
    retorno: null,
  },
  {
    id: "avaliacao",
    marcador: "4",
    titulo: "Avaliações nos 3 pilares",
    objetivo:
      "Entrevista por competências, perguntas situacionais de fit cultural, prova prática ou caso e testes comportamentais aplicados por psicóloga. Nota de 1 a 5 em cada pilar; abaixo de 3 em qualquer um, o candidato não é apresentado.",
    dados: [
      "Data da entrevista e dos testes",
      "Nota comportamental, fit cultural e técnica",
      "Aprovado nos três (sim ou não) e parecer escrito",
    ],
    registra: "Consultora e psicóloga",
    indicadores: [
      "Aprovação nos 3 pilares",
      "Reprovação por pilar",
      "Até o 1º aprovado nos 3 pilares",
      "Candidatos avaliados por semana",
      "Pareceres completos",
    ],
    retorno:
      "Reprovou em um pilar: não é apresentado; a consultora volta a buscar candidatos.",
  },
  {
    id: "envio",
    marcador: "5",
    titulo: "Envio de candidatos",
    objetivo:
      "2 a 3 finalistas por rodada, com parecer nos três pilares. O cliente entrevista e devolve; a espera pelo cliente é registrada e descontada do prazo (SLA líquido).",
    dados: [
      "Data do 1º envio (marco do prazo) e número da rodada",
      "Data da entrevista com o cliente",
      "Devolutiva (aprovado, reprovado, fora do perfil, sem retorno) e motivo",
    ],
    registra: "Consultora",
    indicadores: [
      "Prazo até finalistas",
      "SLA cumprido e SLA líquido",
      "Aprovação da shortlist",
      "Rodadas por vaga",
      "Tempo de resposta do cliente",
      "Enviados fora do perfil",
    ],
    retorno: "Cliente reprova a rodada: nova rodada com 2 a 3 finalistas, no mesmo processo.",
  },
  {
    id: "contratacao",
    marcador: "6",
    titulo: "Contratação",
    objetivo:
      "Proposta, aceite e início. A vaga fecha no dia em que o contratado começa; a taxa de fechamento é cobrada e a garantia passa a contar.",
    dados: [
      "Data da proposta e da resposta",
      "Resultado da proposta e motivo de recusa",
      "Data de início = fechamento da vaga",
      "Taxa de fechamento recebida",
    ],
    registra: "Consultora e financeiro",
    indicadores: [
      "Time-to-fill",
      "Tempo da BRL",
      "Time-to-hire",
      "Aceite de proposta",
      "Receita fechada",
      "Margem por vaga",
    ],
    retorno: "Proposta recusada: outro finalista da rodada, ou nova rodada.",
  },
  {
    id: "garantia",
    marcador: "G",
    titulo: "Garantia de 30, 60 ou 90 dias",
    objetivo:
      "Check-ins de 30, 60 e 90 dias com o gestor, com nota por pilar. Se o profissional sai dentro da garantia, a vaga é reposta uma única vez, sem nova cobrança.",
    dados: [
      "Check-ins feitos e nota do gestor por pilar",
      "Data e motivo do desligamento, quem decidiu",
      "Reposição acionada e data da reposição",
      "Satisfação do cliente (0 a 10)",
    ],
    registra: "Consultora, com conferência da coordenação",
    indicadores: [
      "Retenção na garantia",
      "Garantia acionada",
      "Avaliação do gestor aos 90 dias",
      "Acurácia do parecer",
      "Índice de qualidade da contratação",
      "Tempo de reposição",
    ],
    retorno:
      "Saiu dentro da garantia: reposição única, sem nova cobrança; o registro diz qual pilar falhou.",
  },
];

export const TABELAS_DE_REGISTRO = [
  {
    titulo: "Vagas",
    descricao:
      "Uma linha por vaga (ou por posição, em lote): cliente, tipo, cliente BRL, cargo, família, complexidade, posições, consultora, quem prospectou, origem comercial, datas (briefing, abertura, 1º envio, fechamento, cancelamento), prazo, salário, ticket, garantia, status.",
  },
  {
    titulo: "Candidatos",
    descricao:
      "Uma linha por candidato em cada vaga: fonte, entrada, triagem (data, resultado, motivo), entrevista, notas nos 3 pilares, envio e rodada, devolutiva do cliente, proposta, aceite, início, feedback dado.",
  },
  {
    titulo: "Pós-contratação",
    descricao:
      "Uma linha por contratado: início, fim da garantia, check-ins de 30, 60 e 90 dias com nota do gestor por pilar, desligamento (data, motivo, quem decidiu), reposição, satisfação do cliente.",
  },
  {
    titulo: "Financeiro e parâmetros",
    descricao:
      "Ticket, taxa de abertura e de fechamento (datas), custos diretos, comissões, imposto. Cadastros: consultoras, listas fechadas (famílias, complexidades, fontes, motivos), metas e pesos.",
  },
];

export const REGRAS_DE_REGISTRO = [
  "A data é a do dia em que o fato aconteceu, registrada no mesmo dia.",
  "Motivos de reprovação, recusa e desligamento só de lista fechada: perfil técnico abaixo, perfil comportamental, fit cultural, salário acima da faixa, localização ou modelo de trabalho, disponibilidade, desistiu, aceitou outra proposta, sem retorno.",
  "Todo candidato enviado tem parecer com nota nos três pilares. Sem nota, não há envio.",
  "O status da vaga é único: briefing, aberta, em avaliação, finalistas enviados, em proposta, fechada, cancelada ou congelada.",
  "Vaga em lote recebe um ID de projeto e um ID por posição, para medir o lote e cada posição.",
];

export const PRINCIPIOS_DE_LEITURA = [
  {
    titulo: "Dono, fórmula, fonte e meta",
    texto: "Um indicador só existe se tem os quatro.",
  },
  {
    titulo: "Contagem antes de percentual",
    texto:
      "Com menos de 10 casos, mostre o número absoluto; percentual só com 10 ou mais, ou em janela móvel de 3 meses.",
  },
  {
    titulo: "Prazo se lê pela mediana",
    texto: "A média é puxada por uma vaga atípica. Média só para custo e receita.",
  },
  {
    titulo: "Comparar iguais",
    texto:
      "Consultoras e vagas se comparam dentro da mesma complexidade (simples, complexa, estratégica) e do mesmo porte.",
  },
  {
    titulo: "Velocidade nunca anda sozinha",
    texto:
      "Vai sempre ao lado de um indicador de qualidade (garantia, retenção), para não premiar pressa.",
  },
  {
    titulo: "O dado nasce na etapa",
    texto: "Registrado no dia; o funil não se reconstrói no fim do mês.",
  },
];

export const PERGUNTAS_DO_PROJETO = [
  {
    pergunta: "Somos rápidos?",
    texto: "Prazo até os finalistas, time-to-fill, dias em aberto e onde o processo trava.",
  },
  {
    pergunta: "Somos eficientes?",
    texto: "Funil por etapa, aprovação da shortlist, aceite de proposta, custo e fontes.",
  },
  {
    pergunta: "Acertamos a contratação?",
    texto: "Retenção na garantia, avaliação do gestor aos 90 dias, acurácia do parecer.",
  },
  {
    pergunta: "O cliente ficou satisfeito?",
    texto: "Satisfação por vaga, NPS de cliente e candidato, indicação e recompra.",
  },
];

export const PUBLICOS = [
  {
    publico: "Consultoras (recrutadoras)",
    le: "Carteira própria: vagas abertas, dias em aberto contra prazo, funil por vaga, clientes sem resposta",
    cadencia: "Diária e semanal",
  },
  {
    publico: "Coordenação de R&S",
    le: "Funil consolidado, scorecard das consultoras, qualidade e garantia",
    cadencia: "Semanal e mensal",
  },
  {
    publico: "Diretoria",
    le: "Vagas fechadas, receita, prazo mediano, reposições em garantia, satisfação do cliente",
    cadencia: "Mensal e trimestral",
  },
  {
    publico: "Cliente da vaga",
    le: "Relatório da vaga: etapas, candidatos enviados, pareceres nos 3 pilares, prazo",
    cadencia: "Por vaga",
  },
];
