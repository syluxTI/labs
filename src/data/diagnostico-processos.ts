import { Diagnostico } from "./diagnosticos";

// =========================================
// DIAGNÓSTICO COMPLETO: PROCESSOS
// Estrutura Operacional & Escalabilidade
// =========================================
export const diagnosticoProcessosCompleto: Diagnostico = {
  id: "processos",
  titulo: "Processos",
  subtitulo: "Estrutura Operacional & Escalabilidade do Negócio",
  descricao: "Este diagnóstico avalia o nível de estrutura operacional do negócio: como o trabalho flui, onde há dependência de pessoas, falhas, retrabalho e riscos de colapso com o crescimento.",
  instrucoes: "Ele revela se a empresa cresce sustentada por processos ou por esforço humano, mostrando se o aumento de clientes trará mais lucro ou mais caos.\n\nAs perguntas a seguir avaliam o nível de clareza, organização, controle e sustentabilidade da operação.\n\nNão existe resposta 'certa' ou 'errada'. O objetivo é revelar com precisão o momento atual da empresa, para que decisões estratégicas possam ser tomadas com base na realidade, e não na percepção.",
  cor: "from-violet-500 to-purple-600",
  blocos: [
    // ===============================
    // BLOCO 1: Fluxo & Jornada
    // ===============================
    {
      id: "proc-1",
      titulo: "Fluxo & Jornada",
      descricao: "Clareza do caminho do cliente e fluxo entre áreas",
      tempoEstimado: 4,
      perguntas: [
        { id: "proc-1-1", texto: "O caminho do cliente é claro do início ao fim.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-2", texto: "Todas as áreas conhecem esse caminho.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-3", texto: "O fluxo entre áreas é bem definido.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-4", texto: "O cliente não percebe falhas internas.", tipo: "escala", obrigatoria: true },
        { id: "proc-1-5", texto: "O processo flui sem depender da memória das pessoas.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "proc-1-d1-etapas_jornada", 
          texto: "Principais etapas da jornada do cliente", 
          tipo: "lista", 
          obrigatoria: true,
          placeholder: "Ex: Primeiro contato, Proposta, Contrato...",
          ajuda: "Liste as principais etapas que o cliente percorre"
        },
        { 
          id: "proc-1-d2", 
          texto: "Quantas áreas o cliente atravessa até ser atendido plenamente?", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0",
          sufixo: "áreas"
        },
        { 
          id: "proc-1-d3", 
          texto: "Onde ocorrem mais atrasos ou falhas hoje?", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Descreva os principais pontos de atrito"
        },
      ],
    },

    // ===============================
    // BLOCO 2: Padronização
    // ===============================
    {
      id: "proc-2",
      titulo: "Padronização",
      descricao: "Documentação, padrões de execução e clareza de funções",
      tempoEstimado: 3,
      perguntas: [
        { id: "proc-2-1", texto: "As atividades principais estão documentadas.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-2", texto: "Existe padrão de execução.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-3", texto: "Um novo colaborador consegue se orientar sozinho.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-4", texto: "As funções são bem definidas.", tipo: "escala", obrigatoria: true },
        { id: "proc-2-5", texto: "As pessoas sabem exatamente o que se espera delas.", tipo: "escala", obrigatoria: true },
      ],
    },

    // ===============================
    // BLOCO 3: Dependência
    // ===============================
    {
      id: "proc-3",
      titulo: "Dependência",
      descricao: "Nível de dependência de pessoas específicas vs processos",
      tempoEstimado: 3,
      perguntas: [
        { id: "proc-3-1", texto: "O negócio funciona sem depender do dono.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-2", texto: "O conhecimento está nos processos, não apenas nas pessoas.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-3", texto: "Nenhuma função é insubstituível.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-4", texto: "A saída de alguém não quebra a operação.", tipo: "escala", obrigatoria: true },
        { id: "proc-3-5", texto: "Existe plano de substituição para funções críticas.", tipo: "escala", obrigatoria: true },
      ],
    },

    // ===============================
    // BLOCO 4: Rotina & Controle
    // ===============================
    {
      id: "proc-4",
      titulo: "Rotina & Controle",
      descricao: "Rotinas operacionais, visibilidade e alinhamento entre áreas",
      tempoEstimado: 3,
      perguntas: [
        { id: "proc-4-1", texto: "Existe rotina clara de operação.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-2", texto: "As prioridades são visíveis para todos.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-3", texto: "Tarefas e prazos são acompanhados.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-4", texto: "Problemas são resolvidos rapidamente.", tipo: "escala", obrigatoria: true },
        { id: "proc-4-5", texto: "As áreas se alinham regularmente.", tipo: "escala", obrigatoria: true },
      ],
    },

    // ===============================
    // BLOCO 5: Falhas & Retrabalho
    // ===============================
    {
      id: "proc-5",
      titulo: "Falhas & Retrabalho",
      descricao: "Frequência de erros, retrabalho e tratamento de problemas",
      tempoEstimado: 4,
      perguntas: [
        { id: "proc-5-1", texto: "Erros são raros.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-2", texto: "Há pouco retrabalho.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-3", texto: "O time não vive apagando incêndios.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-4", texto: "Falhas não chegam ao cliente.", tipo: "escala", obrigatoria: true },
        { id: "proc-5-5", texto: "Problemas têm sua causa tratada, não apenas o efeito.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "proc-5-d1", 
          texto: "Onde ocorre mais retrabalho hoje?", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Área ou processo com mais retrabalho"
        },
        { 
          id: "proc-5-d2", 
          texto: "Principais erros recorrentes", 
          tipo: "lista", 
          obrigatoria: true,
          placeholder: "Descreva um erro comum",
          ajuda: "Liste os erros que mais se repetem"
        },
        { 
          id: "proc-5-d3", 
          texto: "Quantas horas por semana são gastas corrigindo falhas?", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0",
          sufixo: "horas/semana"
        },
      ],
    },

    // ===============================
    // BLOCO 6: Tecnologia & Suporte Operacional
    // ===============================
    {
      id: "proc-6",
      titulo: "Tecnologia & Suporte Operacional",
      descricao: "Ferramentas, sistemas, integrações e suporte tecnológico",
      tempoEstimado: 6,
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
        // Dados objetivos - Ferramentas por área
        { 
          id: "proc-6-d1", 
          texto: "Ferramenta principal do Comercial", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: HubSpot, Pipedrive, RD Station..."
        },
        { 
          id: "proc-6-d2", 
          texto: "Ferramenta principal do Atendimento", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: Zendesk, Intercom, WhatsApp Business..."
        },
        { 
          id: "proc-6-d3", 
          texto: "Ferramenta principal da Operação/Produção", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: Trello, Monday, Sistema próprio..."
        },
        { 
          id: "proc-6-d4", 
          texto: "Ferramenta principal do Financeiro", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: Conta Azul, Omie, Nibo..."
        },
        { 
          id: "proc-6-d5", 
          texto: "Ferramenta principal do Administrativo", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: Google Workspace, Notion..."
        },
        { 
          id: "proc-6-d6", 
          texto: "Ferramenta principal do Marketing", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: Meta Ads, RD Station, Mailchimp..."
        },
        { 
          id: "proc-6-d7", 
          texto: "Ferramenta principal da Logística", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: Bling, Tiny, Frenet..."
        },
        { 
          id: "proc-6-d8", 
          texto: "Existe algum processo que depende de planilhas manuais?", 
          tipo: "sim_nao", 
          obrigatoria: true
        },
        { 
          id: "proc-6-d9", 
          texto: "Qual processo depende de planilhas manuais?", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Descreva o processo",
          ajuda: "Responda se marcou 'Sim' na pergunta anterior"
        },
        { 
          id: "proc-6-d10", 
          texto: "Onde hoje há perda de informação?", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Área ou processo onde informações se perdem"
        },
      ],
    },

    // ===============================
    // BLOCO 7: Tempo & Produtividade
    // ===============================
    {
      id: "proc-7",
      titulo: "Tempo & Produtividade",
      descricao: "Uso do tempo, clareza de tarefas e foco em valor",
      tempoEstimado: 4,
      perguntas: [
        { id: "proc-7-1", texto: "O tempo do time é bem utilizado.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-2", texto: "As tarefas são simples e claras.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-3", texto: "O time planeja mais do que reage.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-4", texto: "Todos sabem o que é prioridade.", tipo: "escala", obrigatoria: true },
        { id: "proc-7-5", texto: "Há foco no que realmente gera valor.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "proc-7-d1", 
          texto: "Principais atividades que consomem tempo do time", 
          tipo: "lista", 
          obrigatoria: true,
          placeholder: "Atividade que consome muito tempo",
          ajuda: "Liste as 3 atividades que mais consomem tempo"
        },
        { 
          id: "proc-7-d2", 
          texto: "O que mais atrasa entregas hoje?", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Principal causa de atrasos"
        },
        { 
          id: "proc-7-d3", 
          texto: "Existe prazo padrão por tipo de demanda?", 
          tipo: "sim_nao", 
          obrigatoria: true
        },
      ],
    },

    // ===============================
    // BLOCO 8: Estrutura Operacional por Setor
    // ===============================
    {
      id: "proc-8",
      titulo: "Estrutura Operacional por Setor",
      descricao: "Mapeamento detalhado de cada área da empresa",
      tempoEstimado: 8,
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
        // Dados objetivos - Áreas existentes
        { 
          id: "proc-8-d1-areas_empresa", 
          texto: "Quais áreas existem hoje na empresa?", 
          tipo: "escolha_multipla", 
          obrigatoria: true,
          opcoes: [
            "Comercial",
            "Atendimento",
            "Operação/Produção",
            "Financeiro",
            "Administrativo",
            "Marketing",
            "Logística",
            "RH/Pessoas",
            "TI/Tecnologia"
          ],
          ajuda: "Selecione todas as áreas que existem formalmente na empresa"
        },
        // Mapeamento por área - será um componente especial
        { 
          id: "proc-8-d2-mapeamento_areas", 
          texto: "Mapeamento detalhado por área", 
          tipo: "mapeamento_areas", 
          obrigatoria: true,
          ajuda: "Preencha as informações de cada área selecionada"
        },
      ],
    },

    // ===============================
    // BLOCO 9: Escalabilidade
    // ===============================
    {
      id: "proc-9",
      titulo: "Escalabilidade",
      descricao: "Capacidade de crescer sem perder controle",
      tempoEstimado: 4,
      perguntas: [
        { id: "proc-9-1", texto: "O processo aguenta dobrar o volume de clientes.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-2", texto: "O crescimento gera mais ordem, não mais caos.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-3", texto: "Sabemos exatamente onde o processo quebraria primeiro.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-4", texto: "O modelo operacional é escalável.", tipo: "escala", obrigatoria: true },
        { id: "proc-9-5", texto: "Crescer não significa perder controle.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "proc-9-d1", 
          texto: "O que quebraria primeiro se o volume dobrasse?", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Área ou processo mais frágil"
        },
        { 
          id: "proc-9-d2", 
          texto: "Quantas pessoas seriam necessárias para dobrar a operação?", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0",
          sufixo: "pessoas"
        },
        { 
          id: "proc-9-d3", 
          texto: "Onde hoje já existe um gargalo claro?", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Principal gargalo atual"
        },
      ],
    },

    // ===============================
    // BLOCO 10: Consciência Operacional
    // ===============================
    {
      id: "proc-10",
      titulo: "Consciência Operacional",
      descricao: "Visão sistêmica e cultura de processos",
      tempoEstimado: 3,
      perguntas: [
        { id: "proc-10-1", texto: "O time entende o todo, não apenas sua parte.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-2", texto: "As áreas se comunicam bem.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-3", texto: "Existe visão de processo dentro da empresa.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-4", texto: "As pessoas sabem qual é o impacto do seu trabalho.", tipo: "escala", obrigatoria: true },
        { id: "proc-10-5", texto: "A empresa depende mais de processos do que de pessoas.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],

  // Materiais de apoio
  materiaisApoio: [
    // Estrutura Organizacional
    { id: "proc-mat-1", categoria: "Estrutura Organizacional", nome: "Organograma da empresa", descricao: "Estrutura hierárquica atual", obrigatorio: false },
    { id: "proc-mat-2", categoria: "Estrutura Organizacional", nome: "Descrição de cargos e responsabilidades", descricao: "Documento com atribuições por função", obrigatorio: false },
    // Processos & Operação
    { id: "proc-mat-3", categoria: "Processos & Operação", nome: "POPs - Procedimentos Operacionais Padrão", descricao: "Documentos de procedimentos padronizados", obrigatorio: false },
    { id: "proc-mat-4", categoria: "Processos & Operação", nome: "Fluxos de trabalho entre áreas", descricao: "Desenhos, prints ou explicações dos fluxos", obrigatorio: true },
    { id: "proc-mat-5", categoria: "Processos & Operação", nome: "Jornada do cliente documentada", descricao: "Mapeamento da experiência do cliente", obrigatorio: false },
    { id: "proc-mat-6", categoria: "Processos & Operação", nome: "Checklists operacionais", descricao: "Listas de verificação usadas nas rotinas", obrigatorio: false },
    // Rotina & Gestão
    { id: "proc-mat-7", categoria: "Rotina & Gestão", nome: "Rotinas de reuniões", descricao: "Pautas, agendas ou registros de reuniões", obrigatorio: false },
    { id: "proc-mat-8", categoria: "Rotina & Gestão", nome: "Ferramentas utilizadas por área", descricao: "Lista de sistemas, planilhas e apps", obrigatorio: false },
    { id: "proc-mat-9", categoria: "Rotina & Gestão", nome: "Indicadores operacionais", descricao: "KPIs acompanhados atualmente", obrigatorio: false },
    { id: "proc-mat-10", categoria: "Rotina & Gestão", nome: "Material interno de orientação", descricao: "Qualquer documento que oriente 'como as coisas devem ser feitas'", obrigatorio: false },
  ],
};
