// Perguntas curadas para o Mini Quiz (Diagnóstico Rápido)
// 10 perguntas por pilar, selecionadas dos diagnósticos completos (1 por bloco temático)

export interface MiniQuizPergunta {
  id: string;
  texto: string;
}

export interface MiniQuizPilar {
  id: string;
  nome: string;
  descricao: string;
  icon: string; // Lucide icon name
  perguntas: MiniQuizPergunta[];
}

// Order: no form → form → no form → form → no form
export const miniQuizPilares: MiniQuizPilar[] = [
  {
    id: "vendas",
    nome: "Vendas",
    descricao: "Maturidade comercial e previsibilidade de vendas",
    icon: "TrendingUp",
    perguntas: [
      { id: "mq-vend-1", texto: "Temos uma meta clara de faturamento para os próximos 12 meses." },
      { id: "mq-vend-2", texto: "Nossa proposta de valor é clara para o cliente." },
      { id: "mq-vend-3", texto: "Temos um funil de vendas definido e documentado." },
      { id: "mq-vend-4", texto: "Sabemos exatamente de onde vêm nossos leads." },
      { id: "mq-vend-5", texto: "Cada vendedor possui meta clara." },
      { id: "mq-vend-6", texto: "O CRM é usado estrategicamente." },
      { id: "mq-vend-7", texto: "Sabemos por que perdemos vendas." },
      { id: "mq-vend-8", texto: "O pós-venda é estruturado." },
      { id: "mq-vend-9", texto: "Sabemos nossas alavancas de crescimento." },
      { id: "mq-vend-10", texto: "As funções dentro do comercial são claras e bem definidas." },
    ],
  },
  {
    id: "pessoas",
    nome: "Gestão de Pessoas",
    descricao: "Estrutura organizacional e desenvolvimento humano",
    icon: "Users",
    perguntas: [
      { id: "mq-pess-1", texto: "A empresa possui uma estratégia de gestão de pessoas alinhada à estratégia do negócio." },
      { id: "mq-pess-2", texto: "Propósito, missão, visão e valores estão claros e são praticados no dia a dia." },
      { id: "mq-pess-3", texto: "A liderança está preparada para gerir pessoas." },
      { id: "mq-pess-4", texto: "O processo seletivo é estruturado e padronizado." },
      { id: "mq-pess-5", texto: "A empresa possui processo de onboarding estruturado." },
      { id: "mq-pess-6", texto: "O desempenho é avaliado periodicamente." },
      { id: "mq-pess-7", texto: "Existem programas de capacitação contínua." },
      { id: "mq-pess-8", texto: "Os salários estão alinhados ao mercado." },
      { id: "mq-pess-9", texto: "A empresa consegue reter talentos-chave." },
      { id: "mq-pess-10", texto: "A gestão de pessoas está preparada para o crescimento da empresa." },
    ],
  },
  {
    id: "processos",
    nome: "Processos",
    descricao: "Estrutura operacional e escalabilidade",
    icon: "Settings",
    perguntas: [
      { id: "mq-proc-1", texto: "O caminho do cliente é claro do início ao fim." },
      { id: "mq-proc-2", texto: "As atividades principais estão documentadas." },
      { id: "mq-proc-3", texto: "O negócio funciona sem depender do dono." },
      { id: "mq-proc-4", texto: "Tarefas e prazos são acompanhados." },
      { id: "mq-proc-5", texto: "Há pouco retrabalho." },
      { id: "mq-proc-6", texto: "Cada área possui ferramentas definidas para executar suas atividades." },
      { id: "mq-proc-7", texto: "O tempo do time é bem utilizado." },
      { id: "mq-proc-8", texto: "Cada área da empresa possui responsabilidades claramente definidas." },
      { id: "mq-proc-9", texto: "O processo aguenta dobrar o volume de clientes." },
      { id: "mq-proc-10", texto: "A empresa depende mais de processos do que de pessoas." },
    ],
  },
  {
    id: "financeiro",
    nome: "Financeiro",
    descricao: "Maturidade e controles financeiros",
    icon: "DollarSign",
    perguntas: [
      { id: "mq-fin-1", texto: "Os relatórios financeiros são analisados com frequência adequada." },
      { id: "mq-fin-2", texto: "O faturamento da empresa é previsível e recorrente." },
      { id: "mq-fin-3", texto: "A empresa conhece claramente seus custos fixos e variáveis." },
      { id: "mq-fin-4", texto: "A empresa mantém equilíbrio entre entradas e saídas de caixa ao longo do mês." },
      { id: "mq-fin-5", texto: "O nível de endividamento da empresa é saudável." },
      { id: "mq-fin-6", texto: "A empresa conhece claramente sua margem de lucro." },
      { id: "mq-fin-7", texto: "A empresa possui planejamento financeiro ou orçamento anual." },
      { id: "mq-fin-8", texto: "Os principais riscos financeiros da empresa são conhecidos e monitorados." },
      { id: "mq-fin-9", texto: "Existe uma pessoa claramente responsável pelas decisões financeiras do dia a dia." },
      { id: "mq-fin-10", texto: "Existe uma reserva financeira para emergências." },
    ],
  },
  {
    id: "marketing",
    nome: "Marketing",
    descricao: "Estratégia de marketing e geração de demanda",
    icon: "Megaphone",
    perguntas: [
      { id: "mq-mkt-1", texto: "Existe um objetivo claro de marketing alinhado ao crescimento do negócio." },
      { id: "mq-mkt-2", texto: "Nossa proposta de valor é clara e diferenciada." },
      { id: "mq-mkt-3", texto: "Não dependemos de um único canal de aquisição." },
      { id: "mq-mkt-4", texto: "O marketing gera leads de forma consistente." },
      { id: "mq-mkt-5", texto: "O conteúdo reforça posicionamento e autoridade." },
      { id: "mq-mkt-6", texto: "O marketing é acompanhado por dados." },
      { id: "mq-mkt-7", texto: "Marketing e vendas possuem metas conectadas." },
      { id: "mq-mkt-8", texto: "Existe um time de marketing definido." },
      { id: "mq-mkt-9", texto: "O marketing é escalável." },
      { id: "mq-mkt-10", texto: "Temos visão clara do marketing que precisamos construir." },
    ],
  },
];
