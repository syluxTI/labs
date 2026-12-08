// Estrutura dos diagnósticos reais - Vanguard

export type TipoResposta = 
  | "escala" // 1-5 Likert
  | "escolha_unica" // Radio buttons
  | "escolha_multipla" // Checkboxes
  | "texto" // Input de texto
  | "numero" // Input numérico
  | "sim_nao" // Toggle
  | "tabela" // Dados estruturados
  | "moeda" // Input de R$ formatado
  | "percentual" // Input de % formatado
  | "lista" // Lista de itens de texto
  | "funnel" // Construtor de funil de vendas
  | "jornada" // Jornada do cliente
  | "journey_stages" // Jornada do cliente (alias)
  | "ferramentas_area" // Ferramentas por área
  | "tools_by_area" // Ferramentas por área (alias)
  | "sim_nao_explicar" // Sim/Não com explicação
  | "yes_no_explain" // Sim/Não com explicação (alias)
  | "mapeamento_areas"; // Mapeamento de áreas da empresa

export interface OpcaoResposta {
  valor: string;
  label: string;
}

export interface Pergunta {
  id: string;
  texto: string;
  tipo: TipoResposta;
  obrigatoria: boolean;
  opcoes?: OpcaoResposta[] | string[]; // Pode ser array de objetos ou strings
  placeholder?: string;
  sufixo?: string; // Ex: "%" ou "R$"
  ajuda?: string; // Tooltip de ajuda
}

export interface BlocoPergunta {
  id: string;
  titulo: string;
  descricao?: string;
  icone?: string;
  perguntas: Pergunta[];
  tempoEstimado?: number; // minutos
}

// Materiais solicitados para validação do insight 360°
export interface MaterialSolicitado {
  id: string;
  categoria: string;
  nome: string;
  descricao?: string;
  obrigatorio: boolean;
}

export interface Diagnostico {
  id: string;
  titulo: string;
  subtitulo?: string; // Subtítulo opcional
  descricao: string;
  instrucoes: string;
  blocos: BlocoPergunta[];
  materiais?: MaterialSolicitado[]; // Materiais para validação (opcional)
  materiaisApoio?: MaterialSolicitado[]; // Alias para materiais
  tempoTotal?: number;
  cor: string;
}

// =========================================
// INSIGHT 360° 1: COMPLIANCE 360º
// =========================================
export const diagnosticoCompliance: Diagnostico = {
  id: "compliance",
  titulo: "Compliance 360º",
  descricao: "Maturidade de Compliance em todas as áreas",
  instrucoes: "Este instrumento visa mensurar o nível de integridade, governança e mitigação de riscos em todas as dimensões da organização.",
  cor: "from-slate-500 to-zinc-600",
  blocos: [
    {
      id: "comp-1",
      titulo: "Gestão Estratégica e Tone at the Top",
      descricao: "Compromisso da alta direção com ética e compliance",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-1-1", texto: "A alta direção demonstra compromisso explícito com a ética e investe recursos no Compliance.", tipo: "escala", obrigatoria: true },
        { id: "comp-1-2", texto: "O Código de Conduta é conhecido por todos e aplicado sem distinção de cargo.", tipo: "escala", obrigatoria: true },
        { id: "comp-1-3", texto: "Existe autonomia real para o responsável pela conformidade reportar desvios aos sócios.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "comp-2",
      titulo: "Financeiro, Fiscal e Contábil",
      descricao: "Controles financeiros e prevenção de riscos",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-2-1", texto: "Há segregação clara de funções (quem autoriza o pagamento não é quem o executa).", tipo: "escala", obrigatoria: true },
        { id: "comp-2-2", texto: "A empresa monitora mensalmente as CNDs e obrigações fiscais para evitar multas.", tipo: "escala", obrigatoria: true },
        { id: "comp-2-3", texto: "Existe controle rigoroso sobre a origem de receitas e prevenção à lavagem de dinheiro.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "comp-3",
      titulo: "Recursos Humanos e DP",
      descricao: "Conformidade trabalhista e canais de denúncia",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-3-1", texto: "Os processos de admissão, demissão e jornada seguem rigorosamente a legislação vigente.", tipo: "escala", obrigatoria: true },
        { id: "comp-3-2", texto: "Existe um canal de denúncias seguro que garante anonimato e não retaliação.", tipo: "escala", obrigatoria: true },
        { id: "comp-3-3", texto: "A empresa possui políticas claras contra assédio e promove a isonomia salarial.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "comp-4",
      titulo: "Compras e Suprimentos",
      descricao: "Due diligence e idoneidade de fornecedores",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-4-1", texto: "Realizamos checagem de idoneidade (ficha limpa) de fornecedores antes da contratação.", tipo: "escala", obrigatoria: true },
        { id: "comp-4-2", texto: "Existem barreiras contratuais e práticas contra conflitos de interesse e suborno.", tipo: "escala", obrigatoria: true },
        { id: "comp-4-3", texto: "A escolha de fornecedores críticos baseia-se em critérios técnicos e múltiplas cotações.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "comp-5",
      titulo: "Comercial, Vendas e Marketing",
      descricao: "Ética comercial e concorrencial",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-5-1", texto: "A equipe de vendas é treinada para não utilizar práticas de corrupção ou promessas enganosas.", tipo: "escala", obrigatoria: true },
        { id: "comp-5-2", texto: "As campanhas de marketing respeitam o Código de Defesa do Consumidor e a ética concorrencial.", tipo: "escala", obrigatoria: true },
        { id: "comp-5-3", texto: "Existe monitoramento sobre concessão de brindes e hospitalidade para agentes públicos/privados.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "comp-6",
      titulo: "T.I. e Privacidade de Dados (LGPD)",
      descricao: "Segurança da informação e conformidade LGPD",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-6-1", texto: "A empresa mapeou o fluxo de dados pessoais e cumpriu as exigências da LGPD.", tipo: "escala", obrigatoria: true },
        { id: "comp-6-2", texto: "Os acessos aos sistemas são individuais, protegidos e revogados no desligamento.", tipo: "escala", obrigatoria: true },
        { id: "comp-6-3", texto: "Existe um plano de backup e resposta a incidentes de segurança cibernética testado.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "comp-7",
      titulo: "Operações, Logística e Estoque",
      descricao: "Procedimentos operacionais e segurança do trabalho",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-7-1", texto: "Os POPs (Procedimentos Operacionais Padrão) são documentados e seguidos com rigor.", tipo: "escala", obrigatoria: true },
        { id: "comp-7-2", texto: "A empresa cumpre 100% das Normas Regulamentadoras (NRs) de segurança do trabalho.", tipo: "escala", obrigatoria: true },
        { id: "comp-7-3", texto: "O controle de inventário é preciso, com conferências periódicas para evitar desvios.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "comp-8",
      titulo: "Jurídico e Administrativo",
      descricao: "Alvarás, licenças e gestão ambiental",
      tempoEstimado: 2,
      perguntas: [
        { id: "comp-8-1", texto: "Alvarás, licenças e contratos de facilities (aluguel/manutenção) estão em dia.", tipo: "escala", obrigatoria: true },
        { id: "comp-8-2", texto: "Existe uma gestão proativa de processos judiciais com provisões financeiras adequadas.", tipo: "escala", obrigatoria: true },
        { id: "comp-8-3", texto: "O descarte de resíduos e a gestão ambiental seguem a legislação setorial específica.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],
  materiais: [
    { id: "comp-mat-1", categoria: "Estrutura e Governança", nome: "Organograma", descricao: "Estrutura hierárquica da empresa", obrigatorio: true },
    { id: "comp-mat-2", categoria: "Estrutura e Governança", nome: "Descrição de Cargos/Responsabilidades", descricao: "Documento com funções e responsabilidades", obrigatorio: true },
    { id: "comp-mat-3", categoria: "Processos", nome: "POPs (Procedimentos Operacionais Padrão)", descricao: "Procedimentos documentados", obrigatorio: true },
    { id: "comp-mat-4", categoria: "Processos", nome: "Manuais e Checklists", descricao: "Guias operacionais internos", obrigatorio: false },
    { id: "comp-mat-5", categoria: "Processos", nome: "Fluxogramas de trabalho", descricao: "Representação visual dos processos", obrigatorio: false },
    { id: "comp-mat-6", categoria: "Dados e Clientes", nome: "Documentação da Jornada do Cliente", descricao: "Foco em conformidade LGPD", obrigatorio: true },
    { id: "comp-mat-7", categoria: "Gestão", nome: "Pautas e Registros de reuniões", descricao: "Atas e decisões documentadas", obrigatorio: false },
    { id: "comp-mat-8", categoria: "Gestão", nome: "Indicadores Operacionais (KPIs)", descricao: "Métricas acompanhadas", obrigatorio: false },
    { id: "comp-mat-9", categoria: "Tecnologia", nome: "Inventário de sistemas e softwares", descricao: "Lista de ferramentas utilizadas", obrigatorio: false },
    { id: "comp-mat-10", categoria: "Cultura", nome: "Código de Conduta", descricao: "Guia de ética interno", obrigatorio: true },
  ],
};

// =========================================
// INSIGHT 360° 2: GESTÃO DE PESSOAS
// =========================================
export const diagnosticoPessoas: Diagnostico = {
  id: "pessoas",
  titulo: "Gestão de Pessoas",
  subtitulo: "Estrutura Organizacional & Desenvolvimento Humano",
  descricao: "Este insight 360° avalia a maturidade da gestão de pessoas da organização, identificando riscos, lacunas e oportunidades de melhoria.",
  instrucoes: "Para garantir resultados precisos e confiáveis, é fundamental que as respostas sejam claras, honestas e alinhadas à realidade atual da empresa, permitindo uma análise técnica adequada e o correto direcionamento das ações estratégicas.",
  cor: "from-blue-500 to-cyan-600",
  blocos: [
    {
      id: "pess-perfil",
      titulo: "Perfil Organizacional",
      descricao: "Informações básicas sobre a estrutura da empresa",
      tempoEstimado: 3,
      perguntas: [
        { 
          id: "pess-p-1", 
          texto: "Tempo de atuação da empresa", 
          tipo: "escolha_unica", 
          obrigatoria: true,
          opcoes: [
            { valor: "menos_2", label: "Menos de 2 anos" },
            { valor: "2_5", label: "De 2 a 5 anos" },
            { valor: "6_10", label: "De 6 a 10 anos" },
            { valor: "mais_10", label: "Mais de 10 anos" },
          ]
        },
        { 
          id: "pess-p-2", 
          texto: "Número total de colaboradores (incluindo líderes, gestores e sócios)", 
          tipo: "escolha_unica", 
          obrigatoria: true,
          opcoes: [
            { valor: "ate_10", label: "Até 10 colaboradores" },
            { valor: "11_30", label: "De 11 a 30 colaboradores" },
            { valor: "31_50", label: "De 31 a 50 colaboradores" },
            { valor: "51_100", label: "De 51 a 100 colaboradores" },
            { valor: "mais_100", label: "Acima de 100 colaboradores" },
          ]
        },
        { 
          id: "pess-p-3", 
          texto: "Estrutura organizacional atual", 
          tipo: "escolha_unica", 
          obrigatoria: true,
          opcoes: [
            { valor: "sem_niveis", label: "Empresa sem níveis formais de liderança" },
            { valor: "informal", label: "Liderança informal (donos/gestores acumulam funções)" },
            { valor: "simples", label: "Lideranças definidas, porém com estrutura simples" },
            { valor: "formalizada", label: "Estrutura organizacional formalizada com múltiplos níveis" },
          ]
        },
        { 
          id: "pess-p-4", 
          texto: "Quantidade aproximada de áreas ou departamentos", 
          tipo: "escolha_unica", 
          obrigatoria: true,
          opcoes: [
            { valor: "1_2", label: "1 a 2 áreas" },
            { valor: "3_4", label: "3 a 4 áreas" },
            { valor: "5_7", label: "5 a 7 áreas" },
            { valor: "mais_7", label: "Mais de 7 áreas" },
          ]
        },
        { 
          id: "pess-p-5", 
          texto: "Expectativa para crescimento: abrir sociedade ou novas filiais para os próximos 12 a 24 meses", 
          tipo: "escolha_unica", 
          obrigatoria: true,
          opcoes: [
            { valor: "manter", label: "Manter o tamanho atual" },
            { valor: "gradual", label: "Crescer de forma gradual" },
            { valor: "acelerado", label: "Crescer de forma acelerada" },
            { valor: "reestruturar", label: "Reestruturar a empresa" },
          ]
        },
        { 
          id: "pess-p-6", 
          texto: "Nível de envolvimento dos sócios com a cultura organizacional (propósito, visão, missão valores)", 
          tipo: "escolha_unica", 
          obrigatoria: true,
          opcoes: [
            { valor: "total", label: "Total – atua diretamente" },
            { valor: "parcial", label: "Parcial – acompanha indicadores e decisões" },
            { valor: "baixo", label: "Baixo – atuação pontual" },
            { valor: "nenhum", label: "Nenhum/sem interesse" },
          ]
        },
      ],
    },
    {
      id: "pess-1",
      titulo: "Estratégia de Pessoas",
      descricao: "Alinhamento entre gestão de pessoas e estratégia do negócio",
      tempoEstimado: 3,
      perguntas: [
        { id: "pess-1-1", texto: "A empresa possui uma estratégia de gestão de pessoas alinhada à estratégia do negócio.", tipo: "escala", obrigatoria: true },
        { id: "pess-1-2", texto: "As metas organizacionais são claras e compreendidas pelos colaboradores.", tipo: "escala", obrigatoria: true },
        { id: "pess-1-3", texto: "A pessoa responsável pela gestão de pessoas participa ativamente das decisões estratégicas da empresa.", tipo: "escala", obrigatoria: true },
        { id: "pess-1-4", texto: "Existe planejamento estruturado de força de trabalho.", tipo: "escala", obrigatoria: true },
        { id: "pess-1-5", texto: "As lideranças entendem seu papel no desenvolvimento das pessoas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-2",
      titulo: "Cultura Organizacional",
      descricao: "Propósito, valores e clima organizacional",
      tempoEstimado: 3,
      perguntas: [
        { id: "pess-2-1", texto: "Propósito, missão, visão e valores estão claros e são praticados no dia a dia.", tipo: "escala", obrigatoria: true },
        { id: "pess-2-2", texto: "A cultura organizacional é coerente com o comportamento das lideranças.", tipo: "escala", obrigatoria: true },
        { id: "pess-2-3", texto: "As pessoas sabem claramente o que é esperado delas.", tipo: "escala", obrigatoria: true },
        { id: "pess-2-4", texto: "A empresa aplica ferramentas formais para mensuração de clima organizacional.", tipo: "escala", obrigatoria: true },
        { id: "pess-2-5", texto: "Existe abertura para diálogo e feedback.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-3",
      titulo: "Gestão Maior e Liderança",
      descricao: "Preparo e alinhamento das lideranças",
      tempoEstimado: 3,
      perguntas: [
        { id: "pess-3-1", texto: "A liderança está preparada para gerir pessoas.", tipo: "escala", obrigatoria: true },
        { id: "pess-3-2", texto: "Há clareza de papéis, responsabilidades e alinhamento entre sócios, líderes e áreas.", tipo: "escala", obrigatoria: true },
        { id: "pess-3-3", texto: "As decisões são coerentes com as diretrizes organizacionais e comunicadas de forma clara.", tipo: "escala", obrigatoria: true },
        { id: "pess-3-4", texto: "A comunicação interna é estruturada e as informações chegam adequadamente às equipes.", tipo: "escala", obrigatoria: true },
        { id: "pess-3-5", texto: "Ruídos de comunicação são identificados e tratados pela organização.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-4",
      titulo: "Recrutamento e Seleção",
      descricao: "Assertividade e estrutura do processo seletivo",
      tempoEstimado: 2,
      perguntas: [
        { id: "pess-4-1", texto: "O perfil das vagas é bem definido antes do início das contratações.", tipo: "escala", obrigatoria: true },
        { id: "pess-4-2", texto: "O processo seletivo é estruturado e padronizado.", tipo: "escala", obrigatoria: true },
        { id: "pess-4-3", texto: "O recrutamento e seleção e as contratações são realizadas assertivas.", tipo: "escala", obrigatoria: true },
        { id: "pess-4-4", texto: "O responsável pelo recrutamento e seleção possui competência técnica em gestão de pessoas necessária para analisar e selecionar perfis adequados às vagas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-5",
      titulo: "Onboarding e Integração",
      descricao: "Estrutura e acompanhamento de novos colaboradores",
      tempoEstimado: 2,
      perguntas: [
        { id: "pess-5-1", texto: "A empresa possui processo de onboarding estruturado.", tipo: "escala", obrigatoria: true },
        { id: "pess-5-2", texto: "O novo colaborador entende a cultura e as expectativas da empresa.", tipo: "escala", obrigatoria: true },
        { id: "pess-5-3", texto: "O onboarding contribui para reduzir erros e retrabalho.", tipo: "escala", obrigatoria: true },
        { id: "pess-5-4", texto: "O gestor participa ativamente do processo de integração.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-6",
      titulo: "Desempenho e Metas",
      descricao: "Avaliação, feedback e gestão de performance",
      tempoEstimado: 3,
      perguntas: [
        { id: "pess-6-1", texto: "Existem metas individuais claras.", tipo: "escala", obrigatoria: true },
        { id: "pess-6-2", texto: "O desempenho é avaliado periodicamente.", tipo: "escala", obrigatoria: true },
        { id: "pess-6-3", texto: "Os feedbacks são frequentes e construtivos.", tipo: "escala", obrigatoria: true },
        { id: "pess-6-4", texto: "Os resultados alcançados são reconhecidos.", tipo: "escala", obrigatoria: true },
        { id: "pess-6-5", texto: "A empresa possui diretrizes ou política formal de gestão de desempenho e metas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-7",
      titulo: "Treinamento e Desenvolvimento",
      descricao: "Capacitação e desenvolvimento de competências",
      tempoEstimado: 3,
      perguntas: [
        { id: "pess-7-1", texto: "Existe levantamento de necessidades de treinamento.", tipo: "escala", obrigatoria: true },
        { id: "pess-7-2", texto: "Existe um Plano de Desenvolvimento Individual (PDI).", tipo: "escala", obrigatoria: true },
        { id: "pess-7-3", texto: "Os sócios e lideranças participam de treinamentos voltados à gestão de pessoas e à estratégia do negócio.", tipo: "escala", obrigatoria: true },
        { id: "pess-7-4", texto: "Existem programas de capacitação contínua.", tipo: "escala", obrigatoria: true },
        { id: "pess-7-5", texto: "O aprendizado gera melhoria de performance.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-8",
      titulo: "Remuneração e Reconhecimento",
      descricao: "Política salarial, benefícios e reconhecimento",
      tempoEstimado: 3,
      perguntas: [
        { id: "pess-8-1", texto: "A política de remuneração é clara.", tipo: "escala", obrigatoria: true },
        { id: "pess-8-2", texto: "Os salários estão alinhados ao mercado.", tipo: "escala", obrigatoria: true },
        { id: "pess-8-3", texto: "Existe reconhecimento além do salário.", tipo: "escala", obrigatoria: true },
        { id: "pess-8-4", texto: "Existe bonificação, premiação ou remunerações variáveis.", tipo: "escala", obrigatoria: true },
        { id: "pess-8-5", texto: "Os benefícios são percebidos como valor pelos colaboradores.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-9",
      titulo: "Clima, Engajamento e Retenção",
      descricao: "Engajamento, valorização e retenção de talentos",
      tempoEstimado: 2,
      perguntas: [
        { id: "pess-9-1", texto: "A empresa acompanha indicadores de engajamento ou turnover.", tipo: "escala", obrigatoria: true },
        { id: "pess-9-2", texto: "Existe acompanhamento periódico do clima organizacional.", tipo: "escala", obrigatoria: true },
        { id: "pess-9-3", texto: "A empresa consegue reter talentos-chave.", tipo: "escala", obrigatoria: true },
        { id: "pess-9-4", texto: "A empresa realiza controles de indicadores para apoiar decisões de gestão de pessoas?", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "pess-10",
      titulo: "Visão Futura e Maturidade",
      descricao: "Preparo para crescimento e visão estratégica de GP",
      tempoEstimado: 3,
      perguntas: [
        { id: "pess-10-1", texto: "O departamento e o setor de gestão de pessoas estão preparados para o crescimento da empresa.", tipo: "escala", obrigatoria: true },
        { id: "pess-10-2", texto: "A empresa possui sucessores mapeados.", tipo: "escala", obrigatoria: true },
        { id: "pess-10-3", texto: "A gestão de pessoas sustenta a estratégia futura.", tipo: "escala", obrigatoria: true },
        { id: "pess-10-4", texto: "O departamento de gestão de pessoas é visto como área estratégica.", tipo: "escala", obrigatoria: true },
        { id: "pess-10-5", texto: "A empresa está preparada para mudanças.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],
  materiais: [
    { id: "pess-mat-1", categoria: "Estrutura Organizacional", nome: "Organograma atualizado", descricao: "Estrutura hierárquica e áreas", obrigatorio: true },
    { id: "pess-mat-2", categoria: "Estrutura Organizacional", nome: "Descrição de cargos", descricao: "Responsabilidades por função", obrigatorio: true },
    { id: "pess-mat-3", categoria: "Processos de GP", nome: "POPs de RH/DP", descricao: "Procedimentos de admissão, demissão, jornada", obrigatorio: true },
    { id: "pess-mat-4", categoria: "Processos de GP", nome: "Manual do colaborador", descricao: "Guia de convivência e conduta", obrigatorio: false },
    { id: "pess-mat-5", categoria: "Processos de GP", nome: "Fluxo de recrutamento e seleção", descricao: "Etapas do processo seletivo", obrigatorio: false },
    { id: "pess-mat-6", categoria: "Desempenho", nome: "Modelo de avaliação de desempenho", descricao: "Formulários e critérios", obrigatorio: false },
    { id: "pess-mat-7", categoria: "Desempenho", nome: "Modelo de PDI", descricao: "Plano de Desenvolvimento Individual", obrigatorio: false },
    { id: "pess-mat-8", categoria: "Remuneração", nome: "Política de remuneração", descricao: "Critérios de salário e benefícios", obrigatorio: false },
    { id: "pess-mat-9", categoria: "Remuneração", nome: "Plano de cargos e salários", descricao: "Se existir, mesmo em construção", obrigatorio: false },
    { id: "pess-mat-10", categoria: "Compliance", nome: "Código de ética e conduta", descricao: "Políticas contra assédio e isonomia", obrigatorio: true },
    { id: "pess-mat-11", categoria: "Compliance", nome: "Política de canal de denúncias", descricao: "Procedimentos e garantias", obrigatorio: false },
    { id: "pess-mat-12", categoria: "Indicadores", nome: "KPIs de gestão de pessoas", descricao: "Turnover, absenteísmo, clima", obrigatorio: false },
  ],
};

// =========================================
// INSIGHT 360° 3: FINANCEIRO
// =========================================
export const diagnosticoFinanceiro: Diagnostico = {
  id: "financeiro",
  titulo: "Insight 360° Financeiro",
  descricao: "Maturidade e controles financeiros",
  instrucoes: "Este insight 360° avalia o nível de maturidade financeiro da empresa, sua clareza de direção, capacidade de gestão financeira, previsibilidade de recebimentos e pagamentos e eficiência na conversão em faturamento.",
  cor: "from-yellow-500 to-amber-600",
  blocos: [
    {
      id: "fin-1",
      titulo: "Estrutura Financeira e Controles",
      descricao: "Métodos e ferramentas de controle financeiro",
      tempoEstimado: 3,
      perguntas: [
        { 
          id: "fin-1-1", 
          texto: "Qual método de controle financeiro a empresa utiliza?", 
          tipo: "escolha_multipla", 
          obrigatoria: true,
          opcoes: [
            { valor: "planilha", label: "Planilha" },
            { valor: "sistemas", label: "Sistemas" },
            { valor: "contador", label: "Terceirizado para contador" },
            { valor: "apps", label: "Aplicativos" },
          ]
        },
        { 
          id: "fin-1-2", 
          texto: "Qual é o regime de tributação da sua empresa?", 
          tipo: "escolha_unica", 
          obrigatoria: true,
          opcoes: [
            { valor: "mei", label: "MEI" },
            { valor: "simples", label: "SIMPLES Nacional" },
            { valor: "presumido", label: "Lucro Presumido" },
            { valor: "real", label: "Lucro Real" },
          ]
        },
        { id: "fin-1-3", texto: "O regime de tributação é adequado à realidade da empresa.", tipo: "escala", obrigatoria: true },
        { id: "fin-1-4", texto: "As demonstrações financeiras estão atualizadas.", tipo: "escala", obrigatoria: true },
        { id: "fin-1-5", texto: "Os relatórios financeiros são analisados com frequência adequada.", tipo: "escala", obrigatoria: true },
        { id: "fin-1-6", texto: "Existe uma pessoa claramente responsável pelas decisões financeiras do dia a dia.", tipo: "escala", obrigatoria: true },
        { id: "fin-1-7", texto: "As informações financeiras estão disponíveis em tempo hábil para a tomada de decisão.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "fin-2",
      titulo: "Faturamento e Receitas",
      descricao: "Previsibilidade e diversificação de receitas",
      tempoEstimado: 2,
      perguntas: [
        { id: "fin-2-1", texto: "As fontes de receita da empresa são bem definidas e conhecidas.", tipo: "escala", obrigatoria: true },
        { id: "fin-2-2", texto: "O faturamento da empresa é previsível e recorrente.", tipo: "escala", obrigatoria: true },
        { id: "fin-2-3", texto: "A empresa não depende excessivamente de poucos clientes para gerar receita.", tipo: "escala", obrigatoria: true },
        { id: "fin-2-4", texto: "A empresa está financeiramente preparada para períodos de sazonalidade.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "fin-3",
      titulo: "Custos e Despesas",
      descricao: "Conhecimento e controle de custos",
      tempoEstimado: 2,
      perguntas: [
        { id: "fin-3-1", texto: "A empresa conhece claramente seus custos fixos e variáveis.", tipo: "escala", obrigatoria: true },
        { id: "fin-3-2", texto: "Os custos e despesas são organizados por produto, serviço ou centro de custo.", tipo: "escala", obrigatoria: true },
        { id: "fin-3-3", texto: "A empresa acompanha a evolução dos custos ao longo do tempo.", tipo: "escala", obrigatoria: true },
        { id: "fin-3-4", texto: "Existem ações ativas para redução de despesas sem comprometer a operação.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "fin-4",
      titulo: "Fluxo de Caixa e Capital de Giro",
      descricao: "Equilíbrio e reservas financeiras",
      tempoEstimado: 2,
      perguntas: [
        { id: "fin-4-1", texto: "A empresa mantém equilíbrio entre entradas e saídas de caixa ao longo do mês.", tipo: "escala", obrigatoria: true },
        { id: "fin-4-2", texto: "Os prazos de recebimento e pagamento são bem administrados.", tipo: "escala", obrigatoria: true },
        { id: "fin-4-3", texto: "A empresa depende pouco de empréstimos bancários para manter o caixa.", tipo: "escala", obrigatoria: true },
        { id: "fin-4-4", texto: "Existe uma reserva financeira para emergências.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "fin-5",
      titulo: "Endividamento e Obrigações",
      descricao: "Saúde do endividamento e cumprimento de obrigações",
      tempoEstimado: 2,
      perguntas: [
        { id: "fin-5-1", texto: "O nível de endividamento da empresa é saudável.", tipo: "escala", obrigatoria: true },
        { id: "fin-5-2", texto: "As dívidas não comprometem excessivamente o caixa mensal.", tipo: "escala", obrigatoria: true },
        { id: "fin-5-3", texto: "A empresa cumpre suas obrigações financeiras sem atrasos.", tipo: "escala", obrigatoria: true },
        { id: "fin-5-4", texto: "A empresa conhece o custo efetivo (juros reais) de suas dívidas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "fin-6",
      titulo: "Rentabilidade e Precificação",
      descricao: "Margens e estratégia de preços",
      tempoEstimado: 2,
      perguntas: [
        { id: "fin-6-1", texto: "A empresa conhece claramente sua margem de lucro.", tipo: "escala", obrigatoria: true },
        { id: "fin-6-2", texto: "Os preços são definidos com base em critérios financeiros consistentes.", tipo: "escala", obrigatoria: true },
        { id: "fin-6-3", texto: "A empresa sabe quais produtos ou serviços são mais rentáveis.", tipo: "escala", obrigatoria: true },
        { id: "fin-6-4", texto: "A empresa avalia a descontinuação de produtos ou serviços que não geram lucro.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "fin-7",
      titulo: "Planejamento e Estratégia Financeira",
      descricao: "Orçamento e metas financeiras",
      tempoEstimado: 2,
      perguntas: [
        { id: "fin-7-1", texto: "A empresa possui planejamento financeiro ou orçamento anual.", tipo: "escala", obrigatoria: true },
        { id: "fin-7-2", texto: "Metas financeiras são definidas e acompanhadas regularmente.", tipo: "escala", obrigatoria: true },
        { id: "fin-7-3", texto: "As decisões financeiras são majoritariamente planejadas, e não apenas reativas.", tipo: "escala", obrigatoria: true },
        { id: "fin-7-4", texto: "A empresa está financeiramente preparada para uma queda relevante no faturamento.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "fin-8",
      titulo: "Crescimento e Futuro",
      descricao: "Sustentabilidade do crescimento financeiro",
      tempoEstimado: 2,
      perguntas: [
        { id: "fin-8-1", texto: "A empresa possui um plano financeiro para sustentar o crescimento.", tipo: "escala", obrigatoria: true },
        { id: "fin-8-2", texto: "O crescimento atual da empresa gera caixa positivo.", tipo: "escala", obrigatoria: true },
        { id: "fin-8-3", texto: "Os principais riscos financeiros da empresa são conhecidos e monitorados.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],
  materiais: [
    { id: "fin-mat-1", categoria: "Demonstrações", nome: "DRE dos últimos 3 meses", descricao: "Demonstração de Resultado do Exercício", obrigatorio: true },
    { id: "fin-mat-2", categoria: "Demonstrações", nome: "Balanço Patrimonial anual", descricao: "Último exercício fechado", obrigatorio: true },
    { id: "fin-mat-3", categoria: "Estrutura", nome: "Plano de Contas Financeiro", descricao: "Estrutura de classificação contábil", obrigatorio: false },
    { id: "fin-mat-4", categoria: "Faturamento", nome: "Demonstrativo de faturamento mensal", descricao: "Últimos 12 meses", obrigatorio: true },
    { id: "fin-mat-5", categoria: "Custos", nome: "Estrutura de custos fixos e variáveis", descricao: "Detalhamento por categoria", obrigatorio: true },
    { id: "fin-mat-6", categoria: "Fluxo de Caixa", nome: "Controle de fluxo de caixa", descricao: "Planilha ou sistema utilizado", obrigatorio: true },
    { id: "fin-mat-7", categoria: "Precificação", nome: "Tabela de preços", descricao: "Precificação de produtos/serviços", obrigatorio: false },
    { id: "fin-mat-8", categoria: "Precificação", nome: "Margem por produto/serviço", descricao: "Se houver controle", obrigatorio: false },
    { id: "fin-mat-9", categoria: "Vendas", nome: "Modelos de comissionamento", descricao: "Contratos ou políticas", obrigatorio: false },
    { id: "fin-mat-10", categoria: "Inadimplência", nome: "Relatórios de inadimplência", descricao: "Controle de recebimentos", obrigatorio: false },
    { id: "fin-mat-11", categoria: "Planejamento", nome: "Projeções financeiras", descricao: "Se houver planejamento", obrigatorio: false },
    { id: "fin-mat-12", categoria: "Planejamento", nome: "Orçamento anual", descricao: "Budget previsto para o ano", obrigatorio: false },
  ],
};

// =========================================
// INSIGHT 360° 4: VENDAS/COMERCIAL
// =========================================
export const diagnosticoVendas: Diagnostico = {
  id: "receita",
  titulo: "Vendas e Comercial",
  descricao: "Maturidade comercial e previsibilidade de vendas",
  instrucoes: "Este insight 360° avalia o nível de maturidade comercial da empresa, sua clareza de direção, capacidade de gerar demanda, previsibilidade de vendas e eficiência na conversão em faturamento.",
  cor: "from-amber-500 to-orange-600",
  blocos: [
    {
      id: "vend-1",
      titulo: "Direção e Objetivo Comercial",
      descricao: "Clareza de metas e direcionamento",
      tempoEstimado: 3,
      perguntas: [
        { id: "vend-1-1", texto: "Temos uma meta clara de faturamento para os próximos 12 meses.", tipo: "escala", obrigatoria: true },
        { id: "vend-1-2", texto: "Existe uma meta clara de crescimento em relação ao último ano.", tipo: "escala", obrigatoria: true },
        { id: "vend-1-3", texto: "Sabemos quais produtos/serviços são estratégicos para crescer.", tipo: "escala", obrigatoria: true },
        { id: "vend-1-4", texto: "Se nada mudar, sabemos projetar onde estaremos em um ano.", tipo: "escala", obrigatoria: true },
        { id: "vend-1-5", texto: "Faturamento médio mensal atual (R$)", tipo: "numero", obrigatoria: false, placeholder: "Ex: 150000", sufixo: "R$" },
        { id: "vend-1-6", texto: "Meta de faturamento anual (R$)", tipo: "numero", obrigatoria: false, placeholder: "Ex: 2000000", sufixo: "R$" },
        { id: "vend-1-7", texto: "Ticket médio (R$)", tipo: "numero", obrigatoria: false, placeholder: "Ex: 3500", sufixo: "R$" },
      ],
    },
    {
      id: "vend-2",
      titulo: "Oferta, Valor e Qualidade da Receita",
      descricao: "Proposta de valor e qualidade das vendas",
      tempoEstimado: 3,
      perguntas: [
        { id: "vend-2-1", texto: "Nossa proposta de valor é clara para o cliente.", tipo: "escala", obrigatoria: true },
        { id: "vend-2-2", texto: "Sabemos por que o cliente nos escolhe.", tipo: "escala", obrigatoria: true },
        { id: "vend-2-3", texto: "Temos ofertas recorrentes além de vendas pontuais.", tipo: "escala", obrigatoria: true },
        { id: "vend-2-4", texto: "Cross-sell e upsell acontecem de forma estruturada.", tipo: "escala", obrigatoria: true },
        { id: "vend-2-5", texto: "Vendemos com margem saudável.", tipo: "escala", obrigatoria: true },
        { id: "vend-2-6", texto: "Crescer não significa 'vender pior'.", tipo: "escala", obrigatoria: true },
        { id: "vend-2-7", texto: "O time entende o impacto do desconto no negócio.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "vend-3",
      titulo: "Funil, Previsibilidade e Capacidade",
      descricao: "Estrutura do funil e taxas de conversão",
      tempoEstimado: 4,
      perguntas: [
        { id: "vend-3-1", texto: "Temos um funil de vendas definido e documentado.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-2", texto: "Conhecemos as etapas exatas do funil.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-3", texto: "Sabemos nossas taxas de conversão.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-4", texto: "Conseguimos prever o faturamento do próximo mês com boa precisão.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-5", texto: "O funil é acompanhado semanalmente.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-6", texto: "Nosso volume de oportunidades é compatível com a capacidade do time.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-7", texto: "Sabemos quantas vendas cada vendedor consegue fechar por mês com qualidade.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-8", texto: "A meta está alinhada com a capacidade real da operação.", tipo: "escala", obrigatoria: true },
        { id: "vend-3-9", texto: "Leads por mês", tipo: "numero", obrigatoria: false, placeholder: "Ex: 200" },
        { id: "vend-3-10", texto: "Vendas por mês", tipo: "numero", obrigatoria: false, placeholder: "Ex: 25" },
        { id: "vend-3-11", texto: "Ciclo médio de vendas (dias)", tipo: "numero", obrigatoria: false, placeholder: "Ex: 30" },
      ],
    },
    {
      id: "vend-4",
      titulo: "Geração de Demanda",
      descricao: "Origem e qualidade dos leads",
      tempoEstimado: 3,
      perguntas: [
        { id: "vend-4-1", texto: "Sabemos exatamente de onde vêm nossos leads.", tipo: "escala", obrigatoria: true },
        { id: "vend-4-2", texto: "Conhecemos qual canal gera mais vendas.", tipo: "escala", obrigatoria: true },
        { id: "vend-4-3", texto: "Não dependemos de um único canal.", tipo: "escala", obrigatoria: true },
        { id: "vend-4-4", texto: "Os leads chegam qualificados.", tipo: "escala", obrigatoria: true },
        { id: "vend-4-5", texto: "O volume de leads sustenta nossas metas.", tipo: "escala", obrigatoria: true },
        { id: "vend-4-6", texto: "Sabemos quanto custa gerar um cliente.", tipo: "escala", obrigatoria: true },
        { id: "vend-4-7", texto: "Avaliamos a eficiência dos canais com base em retorno financeiro, não apenas volume.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "vend-5",
      titulo: "Time de Vendas",
      descricao: "Estrutura e capacidade do time comercial",
      tempoEstimado: 2,
      perguntas: [
        { id: "vend-5-1", texto: "Cada vendedor possui meta clara.", tipo: "escala", obrigatoria: true },
        { id: "vend-5-2", texto: "Existe especialização no time.", tipo: "escala", obrigatoria: true },
        { id: "vend-5-3", texto: "O time suporta crescimento.", tipo: "escala", obrigatoria: true },
        { id: "vend-5-4", texto: "Existe um playbook de vendas.", tipo: "escala", obrigatoria: true },
        { id: "vend-5-5", texto: "Há gargalos claros de performance.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "vend-6",
      titulo: "Gestão e Rotina Comercial",
      descricao: "Rituais e acompanhamento de indicadores",
      tempoEstimado: 2,
      perguntas: [
        { id: "vend-6-1", texto: "Existe rotina de reuniões comerciais.", tipo: "escala", obrigatoria: true },
        { id: "vend-6-2", texto: "O gestor acompanha indicadores.", tipo: "escala", obrigatoria: true },
        { id: "vend-6-3", texto: "Existem metas intermediárias.", tipo: "escala", obrigatoria: true },
        { id: "vend-6-4", texto: "O CRM é usado estrategicamente.", tipo: "escala", obrigatoria: true },
        { id: "vend-6-5", texto: "O time recebe feedback estruturado.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "vend-7",
      titulo: "Eficiência, Perdas e Experiência de Compra",
      descricao: "Motivos de perda e experiência do cliente",
      tempoEstimado: 3,
      perguntas: [
        { id: "vend-7-1", texto: "Sabemos por que perdemos vendas.", tipo: "escala", obrigatoria: true },
        { id: "vend-7-2", texto: "Existe follow-up estruturado.", tipo: "escala", obrigatoria: true },
        { id: "vend-7-3", texto: "O cliente entende o próximo passo.", tipo: "escala", obrigatoria: true },
        { id: "vend-7-4", texto: "O preço não é a principal objeção.", tipo: "escala", obrigatoria: true },
        { id: "vend-7-5", texto: "Poucas vendas se perdem por falta de retorno.", tipo: "escala", obrigatoria: true },
        { id: "vend-7-6", texto: "O cliente sente clareza durante todo o processo de compra.", tipo: "escala", obrigatoria: true },
        { id: "vend-7-7", texto: "Existe padrão de comunicação em cada etapa.", tipo: "escala", obrigatoria: true },
        { id: "vend-7-8", texto: "A jornada de compra é simples e sem fricções.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "vend-8",
      titulo: "Pós-venda e Retenção",
      descricao: "Acompanhamento, recompra e retenção",
      tempoEstimado: 3,
      perguntas: [
        { id: "vend-8-1", texto: "O pós-venda é estruturado.", tipo: "escala", obrigatoria: true },
        { id: "vend-8-2", texto: "Existe acompanhamento do cliente.", tipo: "escala", obrigatoria: true },
        { id: "vend-8-3", texto: "Temos estratégia de recompra.", tipo: "escala", obrigatoria: true },
        { id: "vend-8-4", texto: "Clientes indicam novos clientes.", tipo: "escala", obrigatoria: true },
        { id: "vend-8-5", texto: "A perda de clientes é controlada.", tipo: "escala", obrigatoria: true },
        { id: "vend-8-6", texto: "Sabemos quanto um cliente gera de valor ao longo do tempo.", tipo: "escala", obrigatoria: true },
        { id: "vend-8-7", texto: "Crescer significa aumentar o valor do cliente, não apenas a quantidade.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "vend-9",
      titulo: "Maturidade e Futuro",
      descricao: "Visão estratégica e alavancas de crescimento",
      tempoEstimado: 2,
      perguntas: [
        { id: "vend-9-1", texto: "Temos visão clara de onde queremos chegar.", tipo: "escala", obrigatoria: true },
        { id: "vend-9-2", texto: "Conhecemos nossos riscos.", tipo: "escala", obrigatoria: true },
        { id: "vend-9-3", texto: "Sabemos nossas alavancas de crescimento.", tipo: "escala", obrigatoria: true },
        { id: "vend-9-4", texto: "O processo precisa mudar agora.", tipo: "escala", obrigatoria: true },
        { id: "vend-9-5", texto: "Sabemos projetar nosso futuro atual.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "vend-10",
      titulo: "Estrutura do Departamento Comercial",
      descricao: "Organização e clareza de funções",
      tempoEstimado: 3,
      perguntas: [
        { id: "vend-10-1", texto: "Existe hoje um departamento comercial formalmente estruturado?", tipo: "sim_nao", obrigatoria: true },
        { id: "vend-10-2", texto: "Existe um responsável direto pela área comercial?", tipo: "sim_nao", obrigatoria: true },
        { id: "vend-10-3", texto: "Quantidade de pessoas em Prospecção/SDR", tipo: "numero", obrigatoria: false, placeholder: "Ex: 2" },
        { id: "vend-10-4", texto: "Quantidade de pessoas em Vendas/Atendimento", tipo: "numero", obrigatoria: false, placeholder: "Ex: 5" },
        { id: "vend-10-5", texto: "As funções dentro do comercial são claras e bem definidas.", tipo: "escala", obrigatoria: true },
        { id: "vend-10-6", texto: "Cada pessoa sabe exatamente seu papel no processo de vendas.", tipo: "escala", obrigatoria: true },
        { id: "vend-10-7", texto: "Existe hierarquia e fluxo de decisão definidos.", tipo: "escala", obrigatoria: true },
        { id: "vend-10-8", texto: "O time sabe a quem recorrer em caso de dúvida ou travamento.", tipo: "escala", obrigatoria: true },
        { id: "vend-10-9", texto: "A estrutura atual comporta crescimento sem sobrecarga.", tipo: "escala", obrigatoria: true },
        { id: "vend-10-10", texto: "Novas pessoas conseguem ser integradas com facilidade.", tipo: "escala", obrigatoria: true },
        { id: "vend-10-11", texto: "O conhecimento comercial está documentado, não apenas 'na cabeça' das pessoas.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],
  materiais: [
    { id: "vend-mat-1", categoria: "Estratégia & Direção", nome: "Planejamento comercial", descricao: "Metas e objetivos formais", obrigatorio: true },
    { id: "vend-mat-2", categoria: "Estratégia & Direção", nome: "Estrutura de metas por vendedor", descricao: "Metas individuais e coletivas", obrigatorio: false },
    { id: "vend-mat-3", categoria: "Processo Comercial", nome: "Funil de vendas documentado", descricao: "Etapas e definições", obrigatorio: true },
    { id: "vend-mat-4", categoria: "Processo Comercial", nome: "Playbook de vendas", descricao: "Scripts e roteiros comerciais", obrigatorio: false },
    { id: "vend-mat-5", categoria: "Processo Comercial", nome: "Materiais comerciais", descricao: "Apresentações, propostas, PDFs", obrigatorio: false },
    { id: "vend-mat-6", categoria: "Gestão & Performance", nome: "Relatórios do CRM", descricao: "Prints ou exports do sistema", obrigatorio: true },
    { id: "vend-mat-7", categoria: "Gestão & Performance", nome: "Indicadores comerciais", descricao: "KPIs acompanhados hoje", obrigatorio: true },
    { id: "vend-mat-8", categoria: "Gestão & Performance", nome: "Estrutura de comissionamento", descricao: "Política de comissões", obrigatorio: false },
  ],
};

// =========================================
// INSIGHT 360° 5: PROCESSOS
// =========================================
export const diagnosticoProcessos: Diagnostico = {
  id: "processos",
  titulo: "Gestão de Processos",
  descricao: "Estrutura operacional e escalabilidade",
  instrucoes: "Este insight 360° avalia o nível de estrutura operacional do negócio: como o trabalho flui, onde há dependência de pessoas, falhas, retrabalho e riscos de colapso com o crescimento.",
  cor: "from-pink-500 to-rose-600",
  blocos: [
    {
      id: "proc-1",
      titulo: "Fluxo e Jornada",
      descricao: "Clareza do caminho do cliente",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-1-1", texto: "O caminho do cliente é claro do início ao fim.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-2", texto: "Todas as áreas conhecem esse caminho.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-3", texto: "O fluxo entre áreas é bem definido.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-4", texto: "O cliente não percebe falhas internas.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-5", texto: "O processo flui sem depender da memória das pessoas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-2",
      titulo: "Padronização",
      descricao: "Documentação e padrões de execução",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-2-1", texto: "As atividades principais estão documentadas.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-2", texto: "Existe padrão de execução.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-3", texto: "Um novo colaborador consegue se orientar sozinho.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-4", texto: "As funções são bem definidas.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-5", texto: "As pessoas sabem exatamente o que se espera delas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-3",
      titulo: "Dependência",
      descricao: "Independência de pessoas-chave",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-3-1", texto: "O negócio funciona sem depender do dono.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-2", texto: "O conhecimento está nos processos, não apenas nas pessoas.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-3", texto: "Nenhuma função é insubstituível.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-4", texto: "A saída de alguém não quebra a operação.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-5", texto: "Existe plano de substituição para funções críticas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-4",
      titulo: "Rotina e Controle",
      descricao: "Acompanhamento e priorização",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-4-1", texto: "Existe rotina clara de operação.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-2", texto: "As prioridades são visíveis para todos.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-3", texto: "Tarefas e prazos são acompanhados.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-4", texto: "Problemas são resolvidos rapidamente.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-5", texto: "As áreas se alinham regularmente.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-5",
      titulo: "Falhas e Retrabalho",
      descricao: "Frequência de erros e correções",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-5-1", texto: "Erros são raros.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-2", texto: "Há pouco retrabalho.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-3", texto: "O time não vive apagando incêndios.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-4", texto: "Falhas não chegam ao cliente.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-5", texto: "Problemas têm sua causa tratada, não apenas o efeito.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-6",
      titulo: "Tecnologia e Suporte Operacional",
      descricao: "Ferramentas e integração de sistemas",
      tempoEstimado: 4,
      perguntas: [
        { id: "proc-6-1", texto: "Cada área possui ferramentas definidas para executar suas atividades.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-2", texto: "Existe padrão de uso das ferramentas por função.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-3", texto: "As ferramentas seguem o processo, não o contrário.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-4", texto: "As informações são registradas de forma consistente.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-5", texto: "As ferramentas reduzem retrabalho e dependência de pessoas.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-6", texto: "Os sistemas conversam entre si ou possuem integração funcional.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-7", texto: "Há clareza sobre onde cada informação deve ser registrada.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-8", texto: "Controles manuais são exceção, não regra.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-9", texto: "Um novo colaborador aprende rapidamente a usar as ferramentas.", tipo: "escala", obrigatoria: true },
        { id: "proc-6-10", texto: "A tecnologia sustenta o crescimento sem gerar confusão.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-7",
      titulo: "Tempo e Produtividade",
      descricao: "Uso eficiente do tempo",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-7-1", texto: "O tempo do time é bem utilizado.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-2", texto: "As tarefas são simples e claras.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-3", texto: "O time planeja mais do que reage.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-4", texto: "Todos sabem o que é prioridade.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-5", texto: "Há foco no que realmente gera valor.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-8",
      titulo: "Estrutura Operacional por Setor",
      descricao: "Delimitação e organização entre áreas",
      tempoEstimado: 4,
      perguntas: [
        { id: "proc-8-1", texto: "Cada área da empresa possui responsabilidades claramente definidas.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-2", texto: "Existe delimitação clara entre onde termina uma área e começa outra.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-3", texto: "Cada setor possui seus próprios processos mapeados.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-4", texto: "Existem POPs (Procedimentos Operacionais Padrão) por área.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-5", texto: "As entregas entre áreas seguem um padrão definido.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-6", texto: "Não há sobreposição constante de funções entre setores.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-7", texto: "As áreas sabem exatamente o que recebem e o que entregam.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-8", texto: "Os gargalos entre áreas são conhecidos.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-9", texto: "As áreas operam com autonomia, sem depender de improviso.", tipo: "escala", obrigatoria: true },
        { id: "proc-8-10", texto: "O crescimento não desorganiza a estrutura entre setores.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-9",
      titulo: "Escalabilidade",
      descricao: "Capacidade de crescer com controle",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-9-1", texto: "O processo aguenta dobrar o volume de clientes.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-2", texto: "O crescimento gera mais ordem, não mais caos.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-3", texto: "Sabemos exatamente onde o processo quebraria primeiro.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-4", texto: "O modelo operacional é escalável.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-5", texto: "Crescer não significa perder controle.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "proc-10",
      titulo: "Consciência Operacional",
      descricao: "Visão sistêmica e comunicação entre áreas",
      tempoEstimado: 2,
      perguntas: [
        { id: "proc-10-1", texto: "O time entende o todo, não apenas sua parte.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-2", texto: "As áreas se comunicam bem.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-3", texto: "Existe visão de processo dentro da empresa.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-4", texto: "As pessoas sabem qual é o impacto do seu trabalho.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-5", texto: "A empresa depende mais de processos do que de pessoas.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],
  materiais: [
    { id: "proc-mat-1", categoria: "Estrutura Organizacional", nome: "Organograma da empresa", descricao: "Estrutura hierárquica atualizada", obrigatorio: true },
    { id: "proc-mat-2", categoria: "Estrutura Organizacional", nome: "Descrição de cargos e responsabilidades", descricao: "Funções e atribuições por cargo", obrigatorio: true },
    { id: "proc-mat-3", categoria: "Processos & Operação", nome: "POPs (Procedimentos Operacionais Padrão)", descricao: "Por área, se existirem", obrigatorio: true },
    { id: "proc-mat-4", categoria: "Processos & Operação", nome: "Fluxos de trabalho entre áreas", descricao: "Desenhos, prints ou explicações", obrigatorio: false },
    { id: "proc-mat-5", categoria: "Processos & Operação", nome: "Jornada do cliente documentada", descricao: "Se houver mapeamento", obrigatorio: false },
    { id: "proc-mat-6", categoria: "Processos & Operação", nome: "Checklists operacionais", descricao: "Por área ou função", obrigatorio: false },
    { id: "proc-mat-7", categoria: "Rotina & Gestão", nome: "Rotinas de reuniões", descricao: "Pautas, agendas ou registros", obrigatorio: false },
    { id: "proc-mat-8", categoria: "Rotina & Gestão", nome: "Ferramentas utilizadas por área", descricao: "Sistemas, planilhas, apps", obrigatorio: false },
    { id: "proc-mat-9", categoria: "Rotina & Gestão", nome: "Indicadores operacionais", descricao: "KPIs acompanhados hoje", obrigatorio: false },
    { id: "proc-mat-10", categoria: "Documentação", nome: "Manuais internos", descricao: "Qualquer material de orientação", obrigatorio: false },
  ],
};

// =========================================
// INSIGHT 360° 6: MARKETING
// =========================================
export const diagnosticoMarketing: Diagnostico = {
  id: "marketing",
  titulo: "Marketing",
  descricao: "Maturidade e estratégia de marketing",
  instrucoes: "Este insight 360° avalia o nível de maturidade do Marketing da empresa, sua clareza estratégica, capacidade de gerar demanda qualificada, posicionamento de marca, integração com vendas e eficiência na transformação de atenção em crescimento sustentável.",
  cor: "from-red-500 to-rose-600",
  blocos: [
    {
      id: "mkt-1",
      titulo: "Direção Estratégica de Marketing",
      descricao: "Objetivos e clareza estratégica",
      tempoEstimado: 2,
      perguntas: [
        { id: "mkt-1-1", texto: "Existe um objetivo claro de marketing alinhado ao crescimento do negócio.", tipo: "escala", obrigatoria: true },
        { id: "mkt-1-2", texto: "O marketing sabe exatamente qual resultado precisa gerar.", tipo: "escala", obrigatoria: true },
        { id: "mkt-1-3", texto: "Existe clareza entre branding, performance e geração de receita.", tipo: "escala", obrigatoria: true },
        { id: "mkt-1-4", texto: "As ações de marketing seguem uma estratégia — não apenas ideias pontuais.", tipo: "escala", obrigatoria: true },
        { id: "mkt-1-5", texto: "Sabemos o papel do marketing nos próximos 12 meses.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-2",
      titulo: "Posicionamento, Marca e Proposta de Valor",
      descricao: "Diferenciação e percepção de marca",
      tempoEstimado: 3,
      perguntas: [
        { id: "mkt-2-1", texto: "Nossa proposta de valor é clara e diferenciada.", tipo: "escala", obrigatoria: true },
        { id: "mkt-2-2", texto: "O público entende rapidamente o que fazemos.", tipo: "escala", obrigatoria: true },
        { id: "mkt-2-3", texto: "A marca transmite autoridade e confiança.", tipo: "escala", obrigatoria: true },
        { id: "mkt-2-4", texto: "Existe coerência entre discurso, identidade visual e entrega.", tipo: "escala", obrigatoria: true },
        { id: "mkt-2-5", texto: "O marketing fortalece o valor percebido — não apenas gera leads.", tipo: "escala", obrigatoria: true },
        { id: "mkt-2-6", texto: "Sabemos para quem não queremos vender.", tipo: "escala", obrigatoria: true },
        { id: "mkt-2-7", texto: "O posicionamento é consistente em todos os canais.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-3",
      titulo: "Estratégia de Aquisição e Canais",
      descricao: "Diversificação e eficiência de canais",
      tempoEstimado: 3,
      perguntas: [
        { id: "mkt-3-1", texto: "Sabemos exatamente quais canais usamos.", tipo: "escala", obrigatoria: true },
        { id: "mkt-3-2", texto: "Conhecemos o papel de cada canal no funil.", tipo: "escala", obrigatoria: true },
        { id: "mkt-3-3", texto: "Não dependemos de um único canal.", tipo: "escala", obrigatoria: true },
        { id: "mkt-3-4", texto: "Os canais são escolhidos por retorno, não por tendência.", tipo: "escala", obrigatoria: true },
        { id: "mkt-3-5", texto: "Existe priorização clara de canais.", tipo: "escala", obrigatoria: true },
        { id: "mkt-3-6", texto: "Testes e otimizações fazem parte da rotina.", tipo: "escala", obrigatoria: true },
        { id: "mkt-3-7", texto: "Sabemos quais canais escalam e quais não.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-4",
      titulo: "Geração de Demanda e Qualificação",
      descricao: "Volume, qualidade e alinhamento com vendas",
      tempoEstimado: 3,
      perguntas: [
        { id: "mkt-4-1", texto: "O marketing gera leads de forma consistente.", tipo: "escala", obrigatoria: true },
        { id: "mkt-4-2", texto: "Existe definição clara do que é um lead qualificado.", tipo: "escala", obrigatoria: true },
        { id: "mkt-4-3", texto: "O marketing entende o impacto da qualidade do lead em vendas.", tipo: "escala", obrigatoria: true },
        { id: "mkt-4-4", texto: "Leads chegam com expectativa correta.", tipo: "escala", obrigatoria: true },
        { id: "mkt-4-5", texto: "O volume de leads sustenta o crescimento esperado.", tipo: "escala", obrigatoria: true },
        { id: "mkt-4-6", texto: "Existe alinhamento entre marketing e vendas sobre qualidade.", tipo: "escala", obrigatoria: true },
        { id: "mkt-4-7", texto: "O marketing responde por parte do resultado comercial.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-5",
      titulo: "Conteúdo, Comunicação e Autoridade",
      descricao: "Estratégia de conteúdo e construção de autoridade",
      tempoEstimado: 3,
      perguntas: [
        { id: "mkt-5-1", texto: "Existe uma linha editorial definida.", tipo: "escala", obrigatoria: true },
        { id: "mkt-5-2", texto: "O conteúdo reforça posicionamento e autoridade.", tipo: "escala", obrigatoria: true },
        { id: "mkt-5-3", texto: "Sabemos por que produzimos cada tipo de conteúdo.", tipo: "escala", obrigatoria: true },
        { id: "mkt-5-4", texto: "Existe consistência de publicação.", tipo: "escala", obrigatoria: true },
        { id: "mkt-5-5", texto: "Conteúdo gera conversas, não apenas alcance.", tipo: "escala", obrigatoria: true },
        { id: "mkt-5-6", texto: "A comunicação educa o mercado.", tipo: "escala", obrigatoria: true },
        { id: "mkt-5-7", texto: "O marketing não depende apenas de anúncios.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-6",
      titulo: "Performance, Dados e Métricas",
      descricao: "Acompanhamento e tomada de decisão baseada em dados",
      tempoEstimado: 3,
      perguntas: [
        { id: "mkt-6-1", texto: "Métricas relevantes estão claras.", tipo: "escala", obrigatoria: true },
        { id: "mkt-6-2", texto: "O marketing é acompanhado por dados.", tipo: "escala", obrigatoria: true },
        { id: "mkt-6-3", texto: "Sabemos o custo real de gerar um cliente.", tipo: "escala", obrigatoria: true },
        { id: "mkt-6-4", texto: "Decisões são tomadas com base em números.", tipo: "escala", obrigatoria: true },
        { id: "mkt-6-5", texto: "Resultados são analisados com regularidade.", tipo: "escala", obrigatoria: true },
        { id: "mkt-6-6", texto: "Métricas de vaidade não guiam decisões.", tipo: "escala", obrigatoria: true },
        { id: "mkt-6-7", texto: "CAC médio (se souber)", tipo: "numero", obrigatoria: false, placeholder: "Ex: 150", sufixo: "R$" },
        { id: "mkt-6-8", texto: "Investimento mensal em marketing", tipo: "numero", obrigatoria: false, placeholder: "Ex: 10000", sufixo: "R$" },
      ],
    },
    {
      id: "mkt-7",
      titulo: "Integração Marketing e Vendas",
      descricao: "Alinhamento e SLA entre áreas",
      tempoEstimado: 2,
      perguntas: [
        { id: "mkt-7-1", texto: "Marketing e vendas possuem metas conectadas.", tipo: "escala", obrigatoria: true },
        { id: "mkt-7-2", texto: "Existe SLA entre marketing e vendas.", tipo: "escala", obrigatoria: true },
        { id: "mkt-7-3", texto: "O feedback de vendas retorna ao marketing.", tipo: "escala", obrigatoria: true },
        { id: "mkt-7-4", texto: "Ajustes são feitos com base no desempenho comercial.", tipo: "escala", obrigatoria: true },
        { id: "mkt-7-5", texto: "Existe clareza de responsabilidade entre as áreas.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-8",
      titulo: "Time, Processos e Execução",
      descricao: "Estrutura e capacidade do time de marketing",
      tempoEstimado: 2,
      perguntas: [
        { id: "mkt-8-1", texto: "Existe um time de marketing definido.", tipo: "escala", obrigatoria: true },
        { id: "mkt-8-2", texto: "Papéis e responsabilidades são claros.", tipo: "escala", obrigatoria: true },
        { id: "mkt-8-3", texto: "Processos estão documentados.", tipo: "escala", obrigatoria: true },
        { id: "mkt-8-4", texto: "A operação não depende de pessoas-chave.", tipo: "escala", obrigatoria: true },
        { id: "mkt-8-5", texto: "O time consegue sustentar crescimento.", tipo: "escala", obrigatoria: true },
        { id: "mkt-8-6", texto: "Existe liderança clara no marketing.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-9",
      titulo: "Eficiência, Escala e Sustentabilidade",
      descricao: "Capacidade de crescer com eficiência",
      tempoEstimado: 2,
      perguntas: [
        { id: "mkt-9-1", texto: "O marketing é escalável.", tipo: "escala", obrigatoria: true },
        { id: "mkt-9-2", texto: "Crescer não aumenta o caos operacional.", tipo: "escala", obrigatoria: true },
        { id: "mkt-9-3", texto: "Sabemos onde estão os gargalos.", tipo: "escala", obrigatoria: true },
        { id: "mkt-9-4", texto: "O marketing suporta o crescimento do negócio.", tipo: "escala", obrigatoria: true },
        { id: "mkt-9-5", texto: "Existe clareza do próximo nível.", tipo: "escala", obrigatoria: true },
      ],
    },
    {
      id: "mkt-10",
      titulo: "Maturidade e Futuro do Marketing",
      descricao: "Visão de evolução e urgência estratégica",
      tempoEstimado: 2,
      perguntas: [
        { id: "mkt-10-1", texto: "Temos visão clara do marketing que precisamos construir.", tipo: "escala", obrigatoria: true },
        { id: "mkt-10-2", texto: "Sabemos o que precisa mudar agora.", tipo: "escala", obrigatoria: true },
        { id: "mkt-10-3", texto: "Conhecemos nossas alavancas de crescimento.", tipo: "escala", obrigatoria: true },
        { id: "mkt-10-4", texto: "O marketing está no nível exigido pelo negócio.", tipo: "escala", obrigatoria: true },
        { id: "mkt-10-5", texto: "Existe urgência estratégica.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],
  materiais: [
    { id: "mkt-mat-1", categoria: "Estratégia", nome: "Planejamento de marketing", descricao: "Objetivos e metas formais", obrigatorio: true },
    { id: "mkt-mat-2", categoria: "Estratégia", nome: "Definição de ICP", descricao: "Perfil de Cliente Ideal documentado", obrigatorio: false },
    { id: "mkt-mat-3", categoria: "Posicionamento", nome: "Proposta de valor", descricao: "Documento ou apresentação", obrigatorio: true },
    { id: "mkt-mat-4", categoria: "Posicionamento", nome: "Manual de marca", descricao: "Brand guidelines", obrigatorio: false },
    { id: "mkt-mat-5", categoria: "Aquisição", nome: "Relatórios de canais", descricao: "Performance por canal de aquisição", obrigatorio: true },
    { id: "mkt-mat-6", categoria: "Aquisição", nome: "Investimento mensal em marketing", descricao: "Breakdown de gastos", obrigatorio: false },
    { id: "mkt-mat-7", categoria: "Conteúdo", nome: "Linha editorial", descricao: "Calendário ou planejamento de conteúdo", obrigatorio: false },
    { id: "mkt-mat-8", categoria: "Performance", nome: "Dashboards de métricas", descricao: "CAC, ROI, conversões", obrigatorio: true },
    { id: "mkt-mat-9", categoria: "Performance", nome: "Relatórios de campanhas", descricao: "Resultados de ações recentes", obrigatorio: false },
    { id: "mkt-mat-10", categoria: "Estrutura", nome: "Organograma do time de marketing", descricao: "Funções e responsáveis", obrigatorio: false },
  ],
};

// Mapeamento dos pilares para diagnósticos
// Importar diagnósticos completos
import { diagnosticoVendasCompleto } from "./diagnostico-vendas";
import { diagnosticoProcessosCompleto } from "./diagnostico-processos";
import { diagnosticoMarketingCompleto } from "./diagnostico-marketing";

export const diagnosticosPorPilar: Record<string, Diagnostico> = {
  compliance: diagnosticoCompliance,
  pessoas: diagnosticoPessoas,
  financeiro: diagnosticoFinanceiro,
  receita: diagnosticoVendasCompleto,
  vendas: diagnosticoVendasCompleto, // Diagnóstico completo de vendas
  processos: diagnosticoProcessosCompleto, // Diagnóstico completo de processos
  marketing: diagnosticoMarketingCompleto, // Diagnóstico completo de marketing
};

// Lista de todos os diagnósticos
export const todosDiagnosticos: Diagnostico[] = [
  diagnosticoCompliance,
  diagnosticoPessoas,
  diagnosticoFinanceiro,
  diagnosticoVendas,
  diagnosticoProcessos,
  diagnosticoMarketing,
];

// Função para calcular tempo total de um diagnóstico
export function calcularTempoTotal(diagnostico: Diagnostico): number {
  return diagnostico.blocos.reduce((acc, bloco) => acc + (bloco.tempoEstimado || 3), 0);
}

// Função para contar perguntas de um diagnóstico
export function contarPerguntas(diagnostico: Diagnostico): number {
  return diagnostico.blocos.reduce((acc, bloco) => acc + bloco.perguntas.length, 0);
}
