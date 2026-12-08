export const FASES_DE_IMPLANTACAO = [
  {
    numero: "0",
    titulo: "Preparar",
    quando: "Semanas 1 e 2",
    texto:
      "Listas, metas e pesos validados; vagas abertas migradas para o sistema; consultoras treinadas no registro.",
    criterio: "100% das vagas abertas registradas",
  },
  {
    numero: "1",
    titulo: "Registrar",
    quando: "Semanas 3 a 6",
    texto:
      "Todo candidato e toda devolutiva registrados no dia; painel da carteira em uso; primeiro fechamento mensal.",
    criterio: "Dados completos em 95% ou mais",
  },
  {
    numero: "2",
    titulo: "Medir qualidade",
    quando: "Meses 2 e 3",
    texto:
      "Check-ins de 30, 60 e 90 dias, NPS de candidato e cliente, primeiro scorecard com 3 meses, calibração dos pareceres.",
    criterio: "Scorecard trimestral apresentado",
  },
  {
    numero: "3",
    titulo: "Ajustar",
    quando: "Mês 4 em diante",
    texto:
      "Metas e referências revistas com dados próprios; probabilidades do pipeline recalculadas; régua de capacidade revisada.",
    criterio: "Previsão do mês com acurácia de 80% ou mais",
  },
];

export const DONOS_DO_DADO = [
  {
    dado: "Vagas e candidatos (datas, notas, devolutivas)",
    dono: "Consultora da vaga",
    regra: "Registrado no dia; campos obrigatórios completos antes do envio ao cliente",
  },
  {
    dado: "Taxas de abertura e fechamento, custos e comissões",
    dono: "Financeiro",
    regra:
      "Data de recebimento lançada na semana; receita conta no mês de início do contratado",
  },
  {
    dado: "Pós-contratação (check-ins, avaliação do gestor, garantia)",
    dono: "Consultora, com conferência da coordenação",
    regra: "Check-ins de 30, 60 e 90 dias agendados no fechamento da vaga",
  },
  {
    dado: "Scorecard, metas e réguas",
    dono: "Coordenação de R&S e RH",
    regra: "Revisão trimestral; mudança de régua só vale para o trimestre seguinte",
  },
  {
    dado: "Listas fechadas e parâmetros",
    dono: "RH",
    regra: "Alteração registrada com data",
  },
  {
    dado: "Dados pessoais e consentimento",
    dono: "RH (LGPD)",
    regra:
      "Consentimento registrado; banco de talentos só com aprovados, revisado a cada 6 meses",
  },
];

export const PAINEIS = [
  {
    cadencia: "Diário e semanal · consultora",
    titulo: "Minha carteira",
    texto:
      "Vagas abertas com dias em aberto contra prazo (verde, amarelo, vermelho), próximo marco de cada vaga, candidatos por etapa, envios pendentes, clientes sem resposta, check-ins de garantia vencendo.",
    perguntas: "Qual vaga vence primeiro? Onde estou travada? Qual cliente ainda não respondeu?",
  },
  {
    cadencia: "Semanal e mensal · coordenação e RH",
    titulo: "Operação de R&S",
    texto:
      "Funil consolidado do mês, vagas abertas, fechadas e canceladas, SLA cumprido, mediana de prazo por complexidade, aprovação da shortlist, aceite de proposta, garantia acionada, receita fechada e a receber, scorecard das consultoras.",
    perguntas:
      "Estamos entregando no prazo? Onde o funil perde? Quem precisa de ajuda? Vamos bater a meta do mês?",
  },
  {
    cadencia: "Mensal e trimestral · diretoria",
    titulo: "Diretoria",
    texto:
      "Vagas fechadas contra a meta e contra os cenários do plano (8, 15 ou 25 por mês), receita e ticket médio, mix por origem (base BRL e mercado), retenção na garantia, NPS do cliente, pipeline ponderado, custo por contratação e margem.",
    perguntas:
      "O negócio cresce com qualidade? O ecossistema BRL gera a demanda prevista? Qual é a previsão do próximo mês?",
  },
];

export const CRUZAMENTOS = [
  {
    cruzamento: "Complexidade e prazo até finalistas",
    aprende: "Se as metas de 15 e 30 dias são realistas para cada tipo de vaga",
  },
  {
    cruzamento: "Fonte e contratação; fonte e aprovação nos 3 pilares",
    aprende: "Qual canal traz quem fecha vaga, não só quem se inscreve",
  },
  {
    cruzamento: "Consultora e pilar de reprovação",
    aprende: "Réguas diferentes entre consultoras; pauta de calibração",
  },
  {
    cruzamento: "Família de cargo e aceite de proposta, com motivo de recusa",
    aprende: "Em que cargos o salário proposto está fora do mercado",
  },
  {
    cruzamento: "Origem comercial, ticket e garantia",
    aprende:
      "O cliente BRL (90 dias de garantia) dá mais ou menos retrabalho que o cliente de mercado?",
  },
  {
    cruzamento: "Tempo de resposta do cliente e time-to-fill",
    aprende: "Quanto do prazo total é demora do cliente; argumento para o follow-up comercial",
  },
  {
    cruzamento: "Nota do parecer e avaliação do gestor aos 90 dias",
    aprende: "Se o parecer prevê o desempenho; qual pilar erra mais",
  },
  {
    cruzamento: "Rodadas e satisfação do cliente",
    aprende: "Quanto cada rodada extra custa em satisfação",
  },
  {
    cruzamento: "Coorte de abertura e fechamento em 30, 60 e 90 dias",
    aprende: "Curva de fechamento da operação; base da previsão",
  },
];

export const RITUAIS_DE_LEITURA = [
  {
    quando: "Segunda-feira · 15 min",
    titulo: "Todas as consultoras",
    texto: "Vagas em amarelo e vermelho, bloqueios, clientes sem resposta.",
  },
  {
    quando: "Semanal · 30 min",
    titulo: "Pipeline review",
    texto: "Por consultora: carteira, próximos envios, dias em aberto contra prazo.",
  },
  {
    quando: "Mensal · dia 1",
    titulo: "Fechamento",
    texto:
      "Mês anterior, scorecard, receita, calibração de pareceres, previsão do mês que começa.",
  },
  {
    quando: "Trimestral",
    titulo: "Revisão",
    texto: "Média móvel de 3 meses, metas e referências com dados próprios, listas e pesos.",
  },
];

export const ONDE_SE_APLICA = [
  {
    titulo: "BRL Talentos",
    texto:
      "Vagas de clientes externos (alunos BRL e PMEs do mercado), com ticket de 1 salário (piso R$ 4.000), prazo acordado e garantia contratual de 30, 60 ou 90 dias.",
  },
  {
    titulo: "Vagas internas da BRL",
    texto:
      "Mesmo funil e mesmos indicadores, sem receita e sem garantia contratual; a experiência de 90 dias faz o papel da garantia.",
  },
  {
    titulo: "Projetos de volume",
    texto:
      "Um cliente abre várias posições iguais. O lote recebe um ID de projeto e indicadores próprios.",
  },
];
