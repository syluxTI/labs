import { Diagnostico } from "./diagnosticos";

// =========================================
// DIAGNÓSTICO COMPLETO: VENDAS/COMERCIAL
// =========================================
export const diagnosticoVendasCompleto: Diagnostico = {
  id: "vendas",
  titulo: "Vendas/Comercial",
  descricao: "Este diagnóstico avalia o nível de maturidade comercial da empresa, sua clareza de direção, capacidade de gerar demanda, previsibilidade de vendas e eficiência na conversão em faturamento.",
  instrucoes: "As perguntas a seguir avaliam o nível de clareza, organização, previsibilidade e sustentabilidade do seu processo comercial. Não existe resposta 'certa' ou 'errada'. O objetivo é revelar com precisão o momento atual do seu negócio, para que decisões estratégicas possam ser tomadas com base em realidade e não em percepção.",
  cor: "from-amber-500 to-orange-600",
  blocos: [
    // ===============================
    // BLOCO 1: Direção & Objetivo Comercial
    // ===============================
    {
      id: "vnd-1",
      titulo: "Direção & Objetivo Comercial",
      descricao: "Clareza sobre metas, direção estratégica e projeções de crescimento",
      tempoEstimado: 5,
      perguntas: [
        // Perguntas Likert
        { id: "vnd-1-1", texto: "Temos uma meta clara de faturamento para os próximos 12 meses.", tipo: "escala", obrigatoria: true },
        { id: "vnd-1-2", texto: "Existe uma meta clara de crescimento em relação ao último ano.", tipo: "escala", obrigatoria: true },
        { id: "vnd-1-3", texto: "Sabemos quais produtos/serviços são estratégicos para crescer.", tipo: "escala", obrigatoria: true },
        { id: "vnd-1-4", texto: "Se nada mudar, sabemos projetar onde estaremos em um ano.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "vnd-1-d1", 
          texto: "Faturamento médio mensal atual", 
          tipo: "moeda", 
          obrigatoria: true,
          placeholder: "R$ 0",
          ajuda: "Média dos últimos 6 meses"
        },
        { 
          id: "vnd-1-d2", 
          texto: "Meta de faturamento anual", 
          tipo: "moeda", 
          obrigatoria: true,
          placeholder: "R$ 0"
        },
        { 
          id: "vnd-1-d3", 
          texto: "Meta de crescimento em relação ao último ano", 
          tipo: "percentual", 
          obrigatoria: true,
          placeholder: "0%"
        },
        { 
          id: "vnd-1-d4", 
          texto: "Ticket médio", 
          tipo: "moeda", 
          obrigatoria: true,
          placeholder: "R$ 0"
        },
        { 
          id: "vnd-1-d5", 
          texto: "Top 3 produtos/serviços por faturamento", 
          tipo: "lista", 
          obrigatoria: true,
          placeholder: "Nome do produto/serviço",
          ajuda: "Liste os 3 produtos ou serviços que mais geram receita"
        },
        { 
          id: "vnd-1-d6", 
          texto: "Principal foco de crescimento nos próximos 12 meses", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Descreva sua principal aposta de crescimento"
        },
      ],
    },

    // ===============================
    // BLOCO 2: Oferta, Valor & Qualidade da Receita
    // ===============================
    {
      id: "vnd-2",
      titulo: "Oferta, Valor & Qualidade da Receita",
      descricao: "Proposta de valor, recorrência, margens e impacto de descontos",
      tempoEstimado: 4,
      perguntas: [
        { id: "vnd-2-1", texto: "Nossa proposta de valor é clara para o cliente.", tipo: "escala", obrigatoria: true },
        { id: "vnd-2-2", texto: "Sabemos por que o cliente nos escolhe.", tipo: "escala", obrigatoria: true },
        { id: "vnd-2-3", texto: "Temos ofertas recorrentes além de vendas pontuais.", tipo: "escala", obrigatoria: true },
        { id: "vnd-2-4", texto: "Cross-sell e upsell acontecem de forma estruturada.", tipo: "escala", obrigatoria: true },
        { id: "vnd-2-5", texto: "Vendemos com margem saudável.", tipo: "escala", obrigatoria: true },
        { id: "vnd-2-6", texto: "Crescer não significa 'vender pior'.", tipo: "escala", obrigatoria: true },
        { id: "vnd-2-7", texto: "O time entende o impacto do desconto no negócio.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "vnd-2-d1", 
          texto: "Margem média por produto/serviço", 
          tipo: "percentual", 
          obrigatoria: false,
          placeholder: "0%",
          ajuda: "Se souber"
        },
        { 
          id: "vnd-2-d2", 
          texto: "% média de desconto praticado", 
          tipo: "percentual", 
          obrigatoria: false,
          placeholder: "0%"
        },
      ],
    },

    // ===============================
    // BLOCO 3: Funil, Previsibilidade & Capacidade
    // ===============================
    {
      id: "vnd-3",
      titulo: "Funil, Previsibilidade & Capacidade",
      descricao: "Estrutura do funil, taxas de conversão e capacidade do time",
      tempoEstimado: 6,
      perguntas: [
        { id: "vnd-3-1", texto: "Temos um funil de vendas definido e documentado.", tipo: "escala", obrigatoria: true },
        { id: "vnd-3-2", texto: "Conhecemos as etapas exatas do funil.", tipo: "escala", obrigatoria: true },
        { id: "vnd-3-3", texto: "Sabemos nossas taxas de conversão.", tipo: "escala", obrigatoria: true },
        { id: "vnd-3-4", texto: "Conseguimos prever o faturamento do próximo mês com boa precisão.", tipo: "escala", obrigatoria: true },
        { id: "vnd-3-5", texto: "O funil é acompanhado semanalmente.", tipo: "escala", obrigatoria: true },
        { id: "vnd-3-6", texto: "Nosso volume de oportunidades é compatível com a capacidade do time.", tipo: "escala", obrigatoria: true },
        { id: "vnd-3-7", texto: "Sabemos quantas vendas cada vendedor consegue fechar por mês com qualidade.", tipo: "escala", obrigatoria: true },
        { id: "vnd-3-8", texto: "A meta está alinhada com a capacidade real da operação.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "vnd-3-d1-etapas_funil", 
          texto: "Etapas do funil hoje", 
          tipo: "lista", 
          obrigatoria: true,
          placeholder: "Nova etapa do funil...",
          ajuda: "Use o template sugerido ou crie suas próprias etapas. Arraste para reordenar."
        },
        { 
          id: "vnd-3-d2", 
          texto: "Leads por mês", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0",
          sufixo: "leads"
        },
        { 
          id: "vnd-3-d3", 
          texto: "Oportunidades por mês", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-3-d4", 
          texto: "Vendas por mês", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-3-d5", 
          texto: "Conversão Lead → Venda", 
          tipo: "percentual", 
          obrigatoria: true,
          placeholder: "0%"
        },
        { 
          id: "vnd-3-d6", 
          texto: "Ciclo médio de vendas", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0",
          sufixo: "dias"
        },
        { 
          id: "vnd-3-d7", 
          texto: "Previsão de faturamento para o próximo mês", 
          tipo: "moeda", 
          obrigatoria: false,
          placeholder: "R$ 0"
        },
        { 
          id: "vnd-3-d8", 
          texto: "Em média, o forecast erra quantos %?", 
          tipo: "percentual", 
          obrigatoria: false,
          placeholder: "0%"
        },
        { 
          id: "vnd-3-d9", 
          texto: "Média de vendas por vendedor/mês", 
          tipo: "numero", 
          obrigatoria: false,
          placeholder: "0"
        },
        { 
          id: "vnd-3-d10", 
          texto: "Capacidade máxima estimada por vendedor/mês", 
          tipo: "numero", 
          obrigatoria: false,
          placeholder: "0"
        },
      ],
    },

    // ===============================
    // BLOCO 4: Geração de Demanda
    // ===============================
    {
      id: "vnd-4",
      titulo: "Geração de Demanda",
      descricao: "Origem dos leads, diversificação de canais e eficiência de aquisição",
      tempoEstimado: 5,
      perguntas: [
        { id: "vnd-4-1", texto: "Sabemos exatamente de onde vêm nossos leads.", tipo: "escala", obrigatoria: true },
        { id: "vnd-4-2", texto: "Conhecemos qual canal gera mais vendas.", tipo: "escala", obrigatoria: true },
        { id: "vnd-4-3", texto: "Não dependemos de um único canal.", tipo: "escala", obrigatoria: true },
        { id: "vnd-4-4", texto: "Os leads chegam qualificados.", tipo: "escala", obrigatoria: true },
        { id: "vnd-4-5", texto: "O volume de leads sustenta nossas metas.", tipo: "escala", obrigatoria: true },
        { id: "vnd-4-6", texto: "Sabemos quanto custa gerar um cliente.", tipo: "escala", obrigatoria: true },
        { id: "vnd-4-7", texto: "Avaliamos a eficiência dos canais com base em retorno financeiro, não apenas volume.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "vnd-4-d1", 
          texto: "Top 3 canais de aquisição (com % aproximada)", 
          tipo: "lista", 
          obrigatoria: true,
          placeholder: "Ex: Google Ads (40%)",
          ajuda: "Liste os 3 principais canais e a porcentagem aproximada"
        },
        { 
          id: "vnd-4-d2", 
          texto: "Canal que mais fecha vendas", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Nome do canal"
        },
        { 
          id: "vnd-4-d3", 
          texto: "% aproximada de leads qualificados", 
          tipo: "percentual", 
          obrigatoria: true,
          placeholder: "0%"
        },
        { 
          id: "vnd-4-d4", 
          texto: "Meta de leads/mês", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-4-d5", 
          texto: "Leads atuais/mês", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-4-d6", 
          texto: "CAC médio (Custo de Aquisição de Cliente)", 
          tipo: "moeda", 
          obrigatoria: false,
          placeholder: "R$ 0",
          ajuda: "Se souber"
        },
        { 
          id: "vnd-4-d7", 
          texto: "Custo mensal em aquisição (marketing + vendas)", 
          tipo: "moeda", 
          obrigatoria: false,
          placeholder: "R$ 0"
        },
      ],
    },

    // ===============================
    // BLOCO 5: Time de Vendas
    // ===============================
    {
      id: "vnd-5",
      titulo: "Time de Vendas",
      descricao: "Estrutura, metas individuais, especialização e capacidade de escala",
      tempoEstimado: 3,
      perguntas: [
        { id: "vnd-5-1", texto: "Cada vendedor possui meta clara.", tipo: "escala", obrigatoria: true },
        { id: "vnd-5-2", texto: "Existe especialização no time (SDR, Closer, CS).", tipo: "escala", obrigatoria: true },
        { id: "vnd-5-3", texto: "O time suporta crescimento.", tipo: "escala", obrigatoria: true },
        { id: "vnd-5-4", texto: "Existe um playbook de vendas.", tipo: "escala", obrigatoria: true },
        { id: "vnd-5-5", texto: "Há gargalos claros de performance.", tipo: "escala", obrigatoria: true },
      ],
    },

    // ===============================
    // BLOCO 6: Gestão & Rotina Comercial
    // ===============================
    {
      id: "vnd-6",
      titulo: "Gestão & Rotina Comercial",
      descricao: "Rituais de gestão, uso de CRM e acompanhamento de indicadores",
      tempoEstimado: 4,
      perguntas: [
        { id: "vnd-6-1", texto: "Existe rotina de reuniões comerciais.", tipo: "escala", obrigatoria: true },
        { id: "vnd-6-2", texto: "O gestor acompanha indicadores.", tipo: "escala", obrigatoria: true },
        { id: "vnd-6-3", texto: "Existem metas intermediárias (semanais/diárias).", tipo: "escala", obrigatoria: true },
        { id: "vnd-6-4", texto: "O CRM é usado estrategicamente.", tipo: "escala", obrigatoria: true },
        { id: "vnd-6-5", texto: "O time recebe feedback estruturado.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "vnd-6-d1", 
          texto: "CRM utilizado", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Ex: HubSpot, Pipedrive, Planilha..."
        },
        { 
          id: "vnd-6-d2", 
          texto: "% aproximada do time que usa o CRM diariamente", 
          tipo: "percentual", 
          obrigatoria: true,
          placeholder: "0%"
        },
        { 
          id: "vnd-6-d3", 
          texto: "Relatórios usados com frequência", 
          tipo: "escolha_multipla", 
          obrigatoria: true,
          opcoes: [
            { valor: "funil", label: "Funil" },
            { valor: "conversao", label: "Conversão" },
            { valor: "ciclo", label: "Ciclo de Vendas" },
            { valor: "forecast", label: "Forecast" },
            { valor: "motivos_perda", label: "Motivos de Perda" },
          ]
        },
      ],
    },

    // ===============================
    // BLOCO 7: Eficiência, Perdas & Experiência de Compra
    // ===============================
    {
      id: "vnd-7",
      titulo: "Eficiência, Perdas & Experiência de Compra",
      descricao: "Motivos de perda, follow-up, objeções e jornada do cliente",
      tempoEstimado: 5,
      perguntas: [
        { id: "vnd-7-1", texto: "Sabemos por que perdemos vendas.", tipo: "escala", obrigatoria: true },
        { id: "vnd-7-2", texto: "Existe follow-up estruturado.", tipo: "escala", obrigatoria: true },
        { id: "vnd-7-3", texto: "O cliente entende o próximo passo.", tipo: "escala", obrigatoria: true },
        { id: "vnd-7-4", texto: "O preço não é a principal objeção.", tipo: "escala", obrigatoria: true },
        { id: "vnd-7-5", texto: "Poucas vendas se perdem por falta de retorno.", tipo: "escala", obrigatoria: true },
        { id: "vnd-7-6", texto: "O cliente sente clareza durante todo o processo de compra.", tipo: "escala", obrigatoria: true },
        { id: "vnd-7-7", texto: "Existe padrão de comunicação em cada etapa.", tipo: "escala", obrigatoria: true },
        { id: "vnd-7-8", texto: "A jornada de compra é simples e sem fricções.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "vnd-7-d1", 
          texto: "Top 5 motivos de perda (ordene por frequência)", 
          tipo: "lista", 
          obrigatoria: true,
          placeholder: "Ex: Preço, Timing, Concorrente...",
          ajuda: "Liste os 5 principais motivos pelos quais vocês perdem vendas"
        },
        { 
          id: "vnd-7-d2", 
          texto: "% aproximada de leads sem retorno / no-show", 
          tipo: "percentual", 
          obrigatoria: true,
          placeholder: "0%"
        },
        { 
          id: "vnd-7-d3", 
          texto: "Tempo médio de 1º retorno ao lead", 
          tipo: "texto", 
          obrigatoria: true,
          placeholder: "Ex: 2 horas, 1 dia..."
        },
        { 
          id: "vnd-7-d4", 
          texto: "NPS de novos clientes", 
          tipo: "numero", 
          obrigatoria: false,
          placeholder: "0",
          ajuda: "Se houver"
        },
        { 
          id: "vnd-7-d5", 
          texto: "Principais reclamações no processo de compra", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Descreva as principais queixas"
        },
      ],
    },

    // ===============================
    // BLOCO 8: Pós-venda & Retenção
    // ===============================
    {
      id: "vnd-8",
      titulo: "Pós-venda & Retenção",
      descricao: "Acompanhamento de clientes, recompra, indicações e LTV",
      tempoEstimado: 5,
      perguntas: [
        { id: "vnd-8-1", texto: "O pós-venda é estruturado.", tipo: "escala", obrigatoria: true },
        { id: "vnd-8-2", texto: "Existe acompanhamento do cliente.", tipo: "escala", obrigatoria: true },
        { id: "vnd-8-3", texto: "Temos estratégia de recompra.", tipo: "escala", obrigatoria: true },
        { id: "vnd-8-4", texto: "Clientes indicam novos clientes.", tipo: "escala", obrigatoria: true },
        { id: "vnd-8-5", texto: "A perda de clientes é controlada.", tipo: "escala", obrigatoria: true },
        { id: "vnd-8-6", texto: "Sabemos quanto um cliente gera de valor ao longo do tempo.", tipo: "escala", obrigatoria: true },
        { id: "vnd-8-7", texto: "Crescer significa aumentar o valor do cliente, não apenas a quantidade.", tipo: "escala", obrigatoria: true },
        // Dados objetivos
        { 
          id: "vnd-8-d1", 
          texto: "Churn (perda de clientes) mensal ou anual", 
          tipo: "percentual", 
          obrigatoria: true,
          placeholder: "0%",
          ajuda: "Taxa de cancelamento ou perda de clientes"
        },
        { 
          id: "vnd-8-d2", 
          texto: "% aproximada de recompra", 
          tipo: "percentual", 
          obrigatoria: false,
          placeholder: "0%",
          ajuda: "Se aplicável ao seu modelo de negócio"
        },
        { 
          id: "vnd-8-d3", 
          texto: "% de vendas originadas por indicação", 
          tipo: "percentual", 
          obrigatoria: false,
          placeholder: "0%"
        },
        { 
          id: "vnd-8-d4", 
          texto: "LTV médio estimado (Lifetime Value)", 
          tipo: "moeda", 
          obrigatoria: false,
          placeholder: "R$ 0",
          ajuda: "Valor total gerado por cliente ao longo do relacionamento"
        },
        { 
          id: "vnd-8-d5", 
          texto: "Tempo médio de permanência do cliente", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: 18 meses, 2 anos..."
        },
      ],
    },

    // ===============================
    // BLOCO 9: Maturidade & Futuro
    // ===============================
    {
      id: "vnd-9",
      titulo: "Maturidade & Futuro",
      descricao: "Visão de futuro, riscos conhecidos e urgência de mudança",
      tempoEstimado: 2,
      perguntas: [
        { id: "vnd-9-1", texto: "Temos visão clara de onde queremos chegar.", tipo: "escala", obrigatoria: true },
        { id: "vnd-9-2", texto: "Conhecemos nossos riscos.", tipo: "escala", obrigatoria: true },
        { id: "vnd-9-3", texto: "Sabemos nossas alavancas de crescimento.", tipo: "escala", obrigatoria: true },
        { id: "vnd-9-4", texto: "O processo precisa mudar agora.", tipo: "escala", obrigatoria: true },
        { id: "vnd-9-5", texto: "Sabemos projetar nosso futuro atual.", tipo: "escala", obrigatoria: true },
      ],
    },

    // ===============================
    // BLOCO 10: Estrutura do Departamento Comercial
    // ===============================
    {
      id: "vnd-10",
      titulo: "Estrutura do Departamento Comercial",
      descricao: "Formalização, tamanho do time, cargos e clareza de funções",
      tempoEstimado: 4,
      perguntas: [
        { 
          id: "vnd-10-d1", 
          texto: "Existe hoje um departamento comercial formalmente estruturado?", 
          tipo: "sim_nao", 
          obrigatoria: true 
        },
        { 
          id: "vnd-10-d2", 
          texto: "Quantas pessoas atuam em Prospecção / SDR?", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-10-d3", 
          texto: "Quantas pessoas atuam em Vendas / Atendimento?", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-10-d4", 
          texto: "Quantas pessoas atuam em Pós-venda / CS?", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-10-d5", 
          texto: "Quantas pessoas atuam em Gestão Comercial?", 
          tipo: "numero", 
          obrigatoria: true,
          placeholder: "0"
        },
        { 
          id: "vnd-10-d6", 
          texto: "Existe um responsável direto pela área comercial?", 
          tipo: "sim_nao", 
          obrigatoria: true 
        },
        { 
          id: "vnd-10-d7", 
          texto: "Se sim, qual o cargo?", 
          tipo: "texto", 
          obrigatoria: false,
          placeholder: "Ex: Diretor Comercial, Head de Vendas..."
        },
        // Perguntas Likert de estrutura
        { id: "vnd-10-1", texto: "As funções dentro do comercial são claras e bem definidas.", tipo: "escala", obrigatoria: true },
        { id: "vnd-10-2", texto: "Cada pessoa sabe exatamente seu papel no processo de vendas.", tipo: "escala", obrigatoria: true },
        { id: "vnd-10-3", texto: "Existe hierarquia e fluxo de decisão definidos.", tipo: "escala", obrigatoria: true },
        { id: "vnd-10-4", texto: "O time sabe a quem recorrer em caso de dúvida ou travamento.", tipo: "escala", obrigatoria: true },
        { id: "vnd-10-5", texto: "A estrutura atual comporta crescimento sem sobrecarga.", tipo: "escala", obrigatoria: true },
        { id: "vnd-10-6", texto: "Novas pessoas conseguem ser integradas com facilidade.", tipo: "escala", obrigatoria: true },
        { id: "vnd-10-7", texto: "O conhecimento comercial está documentado, não apenas 'na cabeça' das pessoas.", tipo: "escala", obrigatoria: true },
      ],
    },
  ],
  materiais: [
    // Estratégia & Direção
    { id: "vnd-mat-1", categoria: "Estratégia & Direção", nome: "Planejamento comercial ou metas formais", descricao: "Documento com metas e objetivos comerciais", obrigatorio: false },
    // Processo Comercial
    { id: "vnd-mat-2", categoria: "Processo Comercial", nome: "Funil de vendas documentado", descricao: "Representação visual das etapas do funil", obrigatorio: true },
    { id: "vnd-mat-3", categoria: "Processo Comercial", nome: "Playbook de vendas ou scripts principais", descricao: "Guia de abordagem e argumentação comercial", obrigatorio: false },
    { id: "vnd-mat-4", categoria: "Processo Comercial", nome: "Materiais comerciais", descricao: "Apresentações, propostas, PDFs", obrigatorio: false },
    // Gestão & Performance
    { id: "vnd-mat-5", categoria: "Gestão & Performance", nome: "Prints ou relatórios do CRM", descricao: "Exemplos de relatórios utilizados", obrigatorio: true },
    { id: "vnd-mat-6", categoria: "Gestão & Performance", nome: "Indicadores acompanhados hoje", descricao: "Lista de KPIs monitorados", obrigatorio: false },
    { id: "vnd-mat-7", categoria: "Gestão & Performance", nome: "Estrutura de comissionamento", descricao: "Regras de comissão do time comercial", obrigatorio: false },
  ],
};
