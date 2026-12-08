import type { ProgramDay } from './types';

export const iaPratica: ProgramDay = {
  day: 5,
  title: 'IA para Empresários',
  subtitle: 'Implementação Prática com Impacto Real',
  description:
    'Do mapeamento de processos ao plano de 30 dias: como implementar IA de forma sustentável e com retorno mensurável.',
  available: true,
  tabLabel: 'IA para Empresários',
  heroDescription:
    'Saber o que a IA faz é o começo. Implementar de forma que o time adote, os processos rodem e os resultados apareçam — esse é o desafio real. Este manual cobre a implementação prática para empresas: automações, fluxos prontos, diagnóstico de maturidade, stack por perfil e plano de 30 dias.',
  horario: 'Carga horária ~8h',
  foco: 'Implementação e governança de IA',
  modules: [
    { id: 1, title: 'Mapeamento de Processos da Sua Empresa', topics: ['As 4 grandes áreas de processo', 'Como mapear em 3 perguntas', 'Template por área'] },
    { id: 2, title: 'Diagnóstico de Gargalos — Onde a IA Atua', topics: ['Os 10 gargalos mais comuns', 'Matriz de priorização', 'Sinais silenciosos'] },
    { id: 3, title: 'Automação Inteligente — O que Automatizar Primeiro', topics: ['Critérios de priorização', 'Ferramentas — Zapier, ManyChat, ActiveCampaign, OpenClaw, N8N', 'O primeiro processo a automatizar'] },
    { id: 4, title: '4 Fluxos Prontos para Implementar Agora', topics: ['Boas-vindas e 1º contato', 'Follow-up pós-proposta', 'Régua de pós-venda', 'Reativação de inativos'] },
    { id: 5, title: 'Chatbots e CRM com IA', topics: ['Atendimento inteligente 24h', 'Pipeline gerado pela IA', 'Alertas e próxima ação'] },
    { id: 6, title: 'Teste de Turing', topics: ['IA real ou humana?', 'Conversação com Marcia & Laine'] },
    { id: 7, title: 'Criação de Imagens e Vídeos com IA', topics: ['Stack visual: Canva, Midjourney, DALL-E, Runway, ElevenLabs', 'Processo — Reel em 30 minutos', 'Limites do visual automatizado'] },
    { id: 8, title: 'Limites, Maturidade e Fases de Implementação', topics: ['O que NÃO automatizar', 'Diagnóstico de maturidade em IA', 'As 3 fases (Produtividade → Processos → Escala)'] },
    { id: 9, title: 'Stack por Perfil e Governança', topics: ['Stack mínimo por tipo de negócio', 'Tabela de responsabilidades', 'Sem governança = caos em 90 dias'] },
    { id: 10, title: 'IA e Time + LGPD e Compliance', topics: ['5 princípios para adoção bem-sucedida', 'Respondendo objeções do time', 'LGPD — boas práticas e situações de risco'] },
    { id: 11, title: 'Plano de 30 Dias + IA em Cada Área', topics: ['Roteiro semana a semana', 'Métricas de sucesso', 'Aplicações práticas em todas as áreas'] },
  ],
  blocos: [
    // ═══════════════════════════════════════════════════
    // BLOCO 1 — MAPEAMENTO DE PROCESSOS
    // ═══════════════════════════════════════════════════
    {
      id: 1,
      title: 'Mapeamento de Processos da Sua Empresa',
      description: 'Antes de implementar qualquer ferramenta, entenda como o seu negócio realmente funciona — não como você acha que funciona.',
      blocks: [
        { type: 'paragraph', text: 'Antes de implementar qualquer ferramenta de IA, é preciso entender como o seu negócio realmente funciona — não como você acha que funciona. A maioria dos empresários conhece o resultado dos processos, mas não os passos exatos que levam até ele. E é exatamente aí que a IA encontra espaço para atuar.' },
        { type: 'paragraph', text: 'Processo é qualquer sequência de passos repetíveis que transforma uma entrada em um resultado. Todo negócio, independentemente do tamanho, roda em processos — mesmo que ninguém os tenha documentado.' },
        { type: 'callout', variant: 'info', text: 'Você não melhora o que não enxerga. E você não automatiza o que não mapeou. O mapeamento de processos não é burocracia — é clareza operacional.' },

        { type: 'heading', level: 3, text: 'As 4 Grandes Áreas de Processo' },
        { type: 'paragraph', text: 'Todo negócio tem processos que se encaixam em quatro grandes áreas. Conhecer essa estrutura é o primeiro passo para identificar onde há desperdício de tempo, dinheiro e energia.' },
        {
          type: 'table',
          headers: ['Área', 'O que engloba', 'Processos típicos', 'Impacto quando funciona bem'],
          rows: [
            ['🎯 Comercial', 'Atrair lead → cliente recorrente', 'Geração, qualificação, abordagem, proposta, fechamento, follow-up, pós-venda, reativação', 'Pipeline previsível, menor CAC, maior conversão'],
            ['⚙️ Operações', 'Entrega do que foi vendido', 'Onboarding, execução, qualidade, fornecedores, entregas', 'Cliente satisfeito, menos retrabalho, margem protegida'],
            ['💼 Financeiro', 'Controle do dinheiro', 'Cobranças, contas a pagar, fluxo de caixa, fechamento, previsão', 'Visibilidade real, decisões por dados, sem sustos'],
            ['👥 Pessoas & Admin', 'Contratação e gestão do time', 'Recrutamento, onboarding, treinamentos, avaliação, comunicados', 'Time alinhado, produtivo, empresa cresce sem depender do dono'],
          ],
        },

        { type: 'heading', level: 3, text: 'Como Mapear um Processo em 3 Perguntas' },
        { type: 'paragraph', text: 'Três perguntas são suficientes para identificar onde a IA pode entrar com impacto:' },
        {
          type: 'list',
          ordered: true,
          items: [
            'O QUE DISPARA? — Qual evento, ação ou situação dá início ao processo? (ex.: cliente manda mensagem, pedido é confirmado, proposta é enviada)',
            'QUAIS SÃO OS PASSOS? — Do disparo até o resultado final, o que acontece em sequência? Quem faz? Quanto tempo leva? Onde pode dar errado?',
            'QUAL É O RESULTADO ESPERADO? — Quando termina bem, o que aconteceu exatamente? (ex.: lead qualificado no CRM, proposta entregue, entrega confirmada)',
          ],
        },

        { type: 'heading', level: 3, text: 'Mapa de Processos por Área — Template' },
        {
          type: 'table',
          headers: ['Área', 'Processo', 'O que dispara', 'Passos principais', 'Resultado esperado', 'Quem executa'],
          rows: [
            ['Comercial', 'Primeiro contato com lead', 'Lead envia mensagem', '1. Leitura 2. Resposta 3. Qualificação 4. CRM', 'Lead qualificado com próxima ação', 'Vendedor ou dono'],
            ['Comercial', 'Follow-up de proposta', 'Reunião ou solicitação', '1. Elaborar 2. Enviar 3. D+1, D+3, D+7', 'Proposta aceita ou objeção tratada', 'Vendedor'],
            ['Operações', 'Onboarding de cliente', 'Contrato assinado', '1. Boas-vindas 2. Coleta 3. Início', 'Cliente com expectativas claras', 'Responsável operacional'],
            ['Operações', 'Gestão de reclamações', 'Mensagem de insatisfação', '1. Triagem 2. Resposta 3. Solução 4. Confirmação', 'Cliente satisfeito, churn evitado', 'Atendimento'],
            ['Financeiro', 'Cobrança', 'Data de vencimento', '1. Emitir 2. Enviar 3. Confirmar 4. Registrar', 'Pagamento recebido', 'Financeiro ou dono'],
            ['Financeiro', 'Fechamento mensal', 'Fim do mês', '1. Consolidar receitas 2. Despesas 3. Relatório', 'Relatório disponível', 'Dono ou contador'],
            ['Pessoas', 'Contratação', 'Vaga identificada', '1. Divulgar 2. Triagem 3. Entrevistas 4. Oferta 5. Onboarding', 'Colaborador integrado', 'Dono ou RH'],
            ['Pessoas', 'Treinamento', 'Admissão', '1. Material 2. Técnico 3. Acompanhamento', 'Autonomia básica', 'Liderança ou dono'],
          ],
        },
        { type: 'callout', variant: 'highlight', text: '💡 Esses são exemplos genéricos. No exercício a seguir, você vai mapear os processos REAIS do seu negócio — com os nomes, pessoas e situações que existem na sua operação.' },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 2 — DIAGNÓSTICO DE GARGALOS
    // ═══════════════════════════════════════════════════
    {
      id: 2,
      title: 'Diagnóstico de Gargalos — Onde a IA Atua',
      description: 'O gargalo que você não diagnostica é o gargalo que você paga todo mês sem perceber.',
      blocks: [
        { type: 'paragraph', text: 'Gargalo é qualquer ponto do processo que trava, atrasa ou desperdiça o resultado. Os gargalos mais comuns têm uma característica em comum: são gerados por tarefas manuais e repetitivas que consomem tempo de pessoas que deveriam estar gerando valor.' },
        { type: 'paragraph', text: 'A boa notícia: a maioria dos gargalos mais dolorosos pode ser resolvida — ou drasticamente reduzida — com IA. Mas para isso, é preciso primeiro enxergá-los com clareza.' },
        { type: 'callout', variant: 'warning', text: 'O gargalo que você não diagnostica é o gargalo que você paga todo mês sem perceber. Tempo perdido em processo ineficiente é dinheiro que não volta.' },

        { type: 'heading', level: 3, text: 'Os 10 Gargalos Mais Comuns' },
        {
          type: 'table',
          headers: ['#', 'Gargalo', 'Como aparece', 'O que a IA resolve'],
          rows: [
            ['1', 'Demora no 1º contato com leads', '"Respondemos quando podemos" — leads esfriam', 'Chatbot responde em <1 min, 24h/7'],
            ['2', 'Follow-up dependente de memória', '"Esquecemos de dar retorno"', 'Automação envia no dia certo, sem falhar'],
            ['3', 'Atendimento afogado em repetição', '30 dúvidas repetidas por dia', 'FAQ + chatbot IA resolve 60–70% sem humano'],
            ['4', 'Produção de conteúdo lenta e cara', '"Não postamos por falta de tempo"', 'IA gera textos, imagens e vídeos em minutos'],
            ['5', 'CRM desatualizado', '"Nosso CRM é uma planilha que ninguém atualiza"', 'Integração preenche o CRM automaticamente'],
            ['6', 'Propostas demoradas e inconsistentes', 'Cada vendedor faz diferente', 'IA gera minutas baseadas no perfil'],
            ['7', 'Treinamento dependente do dono', '"Só eu sei fazer"', 'IA documenta processos e gera materiais'],
            ['8', 'Análise financeira travada', '"Só sei como está quando o contador manda"', 'IA interpreta dados e gera relatórios claros'],
            ['9', 'Retrabalho por falta de padrão', 'Cada pessoa faz diferente', 'IA cria e mantém scripts, templates, checklists'],
            ['10', 'Decisões por intuição', '"Não sei o que está funcionando"', 'IA analisa métricas e sugere ações'],
          ],
        },

        { type: 'heading', level: 3, text: 'Matriz de Priorização' },
        { type: 'paragraph', text: 'Não dá para resolver tudo ao mesmo tempo. Priorize pelo que combina alto impacto com maior facilidade de implementação.' },
        {
          type: 'table',
          headers: ['Gargalo', 'Impacto', 'Frequência', 'Dificuldade', 'Pontuação'],
          rows: [
            ['Demora no 1º contato', '5', '5', '1', '25 — PRIORIDADE MÁXIMA'],
            ['Follow-up manual', '5', '5', '1', '25 — PRIORIDADE MÁXIMA'],
            ['Atendimento repetitivo', '4', '5', '2', '10 — ALTA'],
            ['Conteúdo lento', '4', '5', '1', '20 — ALTA'],
            ['CRM desatualizado', '4', '5', '2', '10 — ALTA'],
            ['Propostas inconsistentes', '4', '3', '2', '6 — MÉDIA'],
            ['Treinamento dependente do dono', '5', '2', '3', '3 — PLANEJAR'],
            ['Análise financeira travada', '4', '3', '3', '4 — PLANEJAR'],
            ['Retrabalho por falta de padrão', '3', '4', '2', '6 — MÉDIA'],
            ['Decisões sem dados', '5', '3', '3', '5 — MÉDIA'],
          ],
        },
        { type: 'callout', variant: 'highlight', text: '💡 Quanto maior a pontuação, mais urgente. Comece pelos dois primeiros — resposta ao lead e follow-up — são os mais fáceis de implementar com maior retorno imediato.' },

        { type: 'heading', level: 3, text: 'Sinais Silenciosos de Gargalo' },
        {
          type: 'table',
          headers: ['Sinal de alerta', 'O que está causando', 'Custo oculto'],
          rows: [
            ['"Sou eu quem faz porque ninguém mais sabe"', 'Conhecimento na cabeça do dono', 'Se você sair, o processo para — risco alto'],
            ['"Não sei quantos leads perdemos"', 'Atendimento sem mensuração', 'CAC desperdiçado + receita perdida'],
            ['"Time passa mais tempo em reunião que executando"', 'Falta de processos claros', 'Horas improdutivas × custo/hora'],
            ['"Proposta demora dias"', 'Processo de vendas manual', 'Lead esfria, concorrente fecha'],
            ['"Postamos quando sobra tempo"', 'Marketing sem processo', 'Menor alcance, mais tráfego pago'],
            ['"Não sei quanto ganhei esse mês"', 'Controle financeiro atrasado', 'Decisões sem visibilidade = risco de caixa'],
          ],
        },

        { type: 'heading', level: 3, text: 'Radar de gargalos — com estimativa de custo' },
        { type: 'paragraph', text: 'Marque os gargalos ativos, pontue impacto, frequência e dificuldade, e a IA devolve: gargalo principal, custo oculto mensal estimado, horas desperdiçadas, ganho rápido e um plano dividido em "resolver agora", "resolver em 30 dias" e "delegar depois".' },
        { type: 'activity', activity_key: 'ia-bloco-2-radar-gargalos' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 3 — AUTOMAÇÃO INTELIGENTE
    // ═══════════════════════════════════════════════════
    {
      id: 3,
      title: 'Automação Inteligente — O que Automatizar Primeiro',
      description: 'Automatize o que é repetitivo, previsível e de alto impacto. Ferramentas e critérios para escolher.',
      blocks: [
        { type: 'paragraph', text: 'O erro mais comum é querer automatizar tudo de uma vez. Isso gera confusão, retrabalho e abandono das ferramentas. A regra prática é simples: automatize primeiro o que é ao mesmo tempo repetitivo, previsível e de alto impacto.' },

        { type: 'heading', level: 3, text: 'Critérios para Priorizar' },
        {
          type: 'table',
          headers: ['Critério', 'O que significa', 'Exemplos'],
          rows: [
            ['Repetitivo', 'Acontece todo dia ou toda semana, sempre igual', 'Resposta ao 1º contato, confirmação de agendamento, envio de proposta padrão'],
            ['Previsível', 'Segue o mesmo fluxo lógico — sem variações complexas', 'Sequência de follow-up, boas-vindas, NPS pós-entrega'],
            ['Alto impacto', 'Impacta conversão, retenção ou faturamento', 'Qualificação de leads, reativação de inativos, nutrição'],
            ['Consome tempo valioso', 'Tempo que poderia estar em vendas ou atendimento estratégico', 'Triagem de mensagens, FAQ, atualização manual de CRM'],
          ],
        },

        { type: 'heading', level: 3, text: 'Ferramentas de Automação' },
        {
          type: 'table',
          headers: ['Ferramenta', 'Para que serve', 'Nível técnico', 'Quando usar'],
          rows: [
            ['Zapier', 'Conecta apps e cria gatilhos sem código', 'Baixo — visual', 'Primeiro passo — centenas de integrações prontas'],
            ['ManyChat', 'Automação de mensagens WhatsApp e Instagram', 'Baixo a médio — visual', 'Atendimento automático e qualificação 24h'],
            ['ActiveCampaign', 'E-mail marketing com segmentação', 'Baixo a médio — PT-BR', 'Nutrição de leads e régua de e-mail'],
            ['OpenClaw', 'Agente autônomo em WhatsApp/Telegram — executa tarefas reais', 'Médio — setup inicial', 'Assistente digital agindo 24h'],
            ['Claude Cowork', 'Automação de arquivos e tarefas no desktop com IA', 'Baixo — plug-and-play', 'Empresário sem equipe técnica'],
            ['N8N', 'Automação open source totalmente customizável', 'Alto — suporte técnico', 'Integrações complexas com controle total'],
          ],
        },

        { type: 'heading', level: 3, text: 'Blueprint de automação' },
        { type: 'paragraph', text: 'Informe volume de leads, horas gastas em tarefas repetitivas, canal principal e maior dor. A IA entrega um blueprint passo a passo com ferramentas, stack recomendada e metas para os primeiros 30 dias.' },
        { type: 'activity', activity_key: 'ia-bloco-3-blueprint-automacao' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 4 — 4 FLUXOS PRONTOS
    // ═══════════════════════════════════════════════════
    {
      id: 4,
      title: '4 Fluxos Prontos para Implementar Agora',
      description: 'Os quatro fluxos de automação com maior retorno: boas-vindas, follow-up, pós-venda e reativação.',
      blocks: [
        { type: 'paragraph', text: 'Os quatro fluxos com maior retorno para empresas. Cada fluxo descrito em etapas — pronto para configurar na ferramenta de sua escolha. Comece pelo que mais se encaixa na sua dor atual.' },

        { type: 'heading', level: 3, text: 'Fluxo 1 — Boas-vindas e Primeiro Contato' },
        { type: 'paragraph', text: 'Objetivo: todo lead recebe resposta imediata e profissional, independentemente do horário — e o vendedor só recebe leads já qualificados.' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Lead entra pelo WhatsApp, formulário ou Instagram',
            'Mensagem de boas-vindas em <1 minuto',
            'Chatbot faz perguntas de qualificação: nome, necessidade, momento, perfil',
            'Lead qualificado → vendedor recebe resumo; lead frio → nutrição automática',
            'Vendedor recebe o lead com histórico completo — sem repetir perguntas',
          ],
        },
        { type: 'callout', variant: 'info', text: '💡 Use ManyChat para o chatbot e conecte a um CRM com API que recebe o lead, registra histórico e dispara nutrição automaticamente.' },

        { type: 'heading', level: 3, text: 'Fluxo 2 — Follow-up Automático Pós-proposta' },
        { type: 'paragraph', text: 'Objetivo: nenhum lead esfria por falta de acompanhamento após a proposta — o momento de maior perda de vendas.' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Proposta enviada → gatilho ativado no CRM',
            'Dia 1: confirmação de recebimento + abertura para dúvidas',
            'Dia 3: reforço de valor — benefício mais relevante para o perfil',
            'Dia 5: prova social — depoimento ou case similar',
            'Dia 7: última tentativa estruturada com CTA direto',
            'Sem resposta após dia 7: lead marcado como "em nutrição"',
          ],
        },
        { type: 'callout', variant: 'info', text: '💡 Use ActiveCampaign para a sequência de e-mails e ManyChat para os toques de WhatsApp nos dias 3 e 7.' },

        { type: 'heading', level: 3, text: 'Fluxo 3 — Régua de Pós-venda' },
        { type: 'paragraph', text: 'Objetivo: garantir retenção, satisfação e recorrência sem depender da memória do time.' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Venda fechada → gatilho de pós-venda no CRM',
            'Dia 1: boas-vindas e próximos passos',
            'Dia 3: conteúdo útil relacionado ao produto',
            'Dia 7: check de satisfação — identifica problemas antes do churn',
            'Dia 30: NPS — promotores, neutros e detratores',
            'Dia 31 (promotores): pedido de depoimento e indicação',
            'Dia 45: abordagem de upsell ou produto complementar',
            'Dia 90: nova abordagem — conteúdo, novidade ou oferta',
          ],
        },
        { type: 'callout', variant: 'info', text: '💡 ActiveCampaign para a régua automática, ManyChat para os momentos mais pessoais (depoimento, upsell). Monte todas as mensagens de uma vez com Claude.' },

        { type: 'heading', level: 3, text: 'Fluxo 4 — Reativação de Clientes Inativos' },
        { type: 'paragraph', text: 'Objetivo: recuperar clientes que compraram mas não voltaram — o grupo com maior chance de conversão e menor CAC.' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Clientes sem compra há X dias → gatilho de reativação',
            'Mensagem com referência à última compra — mostra que você lembra',
            'Oferta exclusiva ou conteúdo de valor para o perfil',
            'Convite direto para conversa, avaliação ou agendamento',
            'Sem resposta em 7 dias: 2ª tentativa com abordagem diferente',
            'Sem resposta na 2ª: nutrição passiva com conteúdo mensal',
          ],
        },
        { type: 'callout', variant: 'info', text: '💡 Filtre no CRM os clientes sem compra no prazo relevante — esse filtro vira o gatilho. Use o Claude para escrever variações de abordagem: descreva o perfil e peça 2 ângulos.' },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 5 — CHATBOTS E CRM COM IA
    // ═══════════════════════════════════════════════════
    {
      id: 5,
      title: 'Chatbots e CRM com IA',
      description: 'Atendimento inteligente 24h e pipeline que não apenas registra — também recomenda próxima ação.',
      blocks: [
        { type: 'heading', level: 3, text: 'Chatbots com IA — Atendimento Inteligente 24h' },
        { type: 'paragraph', text: 'Um chatbot com IA vai muito além de um menu de opções fixo. É possível criar atendimento que entende a mensagem do cliente, responde de forma personalizada, qualifica o lead e passa para o humano apenas quando necessário.' },
        {
          type: 'table',
          headers: ['Função', 'Benefício direto', 'Exemplo'],
          rows: [
            ['Responde perguntas frequentes', '-60–70% do tempo com dúvidas repetitivas', 'Preço, prazo, disponibilidade'],
            ['Qualifica o lead', 'Vendedor recebe só leads com real potencial', 'Identifica perfil, necessidade, urgência, capacidade'],
            ['Agenda reuniões no calendário', 'Elimina troca de mensagens', 'Google Calendar ou Calendly'],
            ['Envia materiais e propostas', 'Acelera o processo sem depender do time', 'Portfólio, apresentação, checkout, contrato'],
            ['Funciona 24h, 7 dias', 'Nenhum lead sem resposta — mesmo às 23h de domingo', 'Leads de fim de semana respondidos na hora'],
            ['Alimenta o CRM automaticamente', 'Histórico sem digitação manual', 'Nome, telefone, necessidade, estágio'],
          ],
        },

        { type: 'heading', level: 3, text: 'CRM + IA — Inteligência no Pipeline' },
        { type: 'paragraph', text: 'Quando o CRM é integrado à IA, ele deixa de ser repositório de dados e passa a ser sistema inteligente de gestão comercial. A IA analisa o pipeline, alerta sobre riscos e sugere ações — permitindo que o gestor decida por dados, não intuição.' },
        {
          type: 'list',
          items: [
            'Classificação automática de leads por comportamento, perfil e histórico',
            'Alerta para leads esfriando — "este lead não recebe contato há 5 dias"',
            'Sugestão da próxima ação para cada negociação',
            'Análise de probabilidade de fechamento por oportunidade',
            'Geração automática de tarefas com base no comportamento',
            'Resumo inteligente do histórico antes de cada contato',
            'Previsão de faturamento baseada no pipeline e taxas históricas',
          ],
        },

        { type: 'heading', level: 3, text: 'Raio-X do pipeline' },
        { type: 'paragraph', text: 'Informe a distribuição do seu pipeline (leads por etapa, parados, ticket médio, taxa de fechamento e CRM). A IA devolve leads em risco, receita potencial travada, etapa com maior vazamento e a próxima automação recomendada.' },
        { type: 'activity', activity_key: 'ia-bloco-5-raio-x-pipeline' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 6 — TESTE DE TURING
    // ═══════════════════════════════════════════════════
    {
      id: 6,
      title: 'Teste de Turing',
      description: 'Você consegue distinguir quem é IA e quem é humano? Um exercício ao vivo de percepção e empatia na era da inteligência artificial.',
      eventOnly: true,
      hidden: true,
      blocks: [
        { type: 'paragraph', text: 'O Teste de Turing propõe uma pergunta simples e profunda: você consegue dizer se está conversando com uma IA ou com uma pessoa real? Neste bloco, você coloca isso à prova em tempo real.' },
        { type: 'heading', level: 3, text: 'Bate-papo ao vivo — Marcia & Laine' },
        { type: 'paragraph', text: 'Quando o evento ao vivo abrir, o bate-papo aparece aqui automaticamente. Apenas uma pessoa em todo o evento conversa com a Laine de verdade — todos os outros conversam com a IA Marcia ou Laine. Você consegue dizer com quem está falando?' },
        { type: 'activity', activity_key: 'turing-event-chat' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 7 — CRIAÇÃO VISUAL
    // ═══════════════════════════════════════════════════
    {
      id: 7,
      title: 'Criação de Imagens e Vídeos com IA',
      description: 'A IA democratizou a produção visual — qualquer empresário com um bom prompt gera material profissional em minutos.',
      blocks: [
        { type: 'paragraph', text: 'O marketing visual sempre foi um gargalo: ou dependia de designer caro e demorado, ou o conteúdo saía sem qualidade. A IA democratizou a produção visual — qualquer empresário com um bom prompt gera material profissional em minutos.' },

        { type: 'heading', level: 3, text: 'Ferramentas de Criação Visual' },
        {
          type: 'table',
          headers: ['Ferramenta', 'O que cria', 'Nível', 'Melhor para'],
          rows: [
            ['Canva IA', 'Posts, carrosséis, apresentações, vídeos curtos', 'Fácil — visual', 'Uso diário sem designer'],
            ['DALL-E (via ChatGPT)', 'Imagens a partir de texto', 'Fácil', 'Imagens específicas que banco de fotos não tem'],
            ['Midjourney', 'Imagens de altíssima qualidade artística', 'Médio — requer prática', 'Branding premium e campanhas'],
            ['Adobe Firefly', 'Imagens com licença limpa', 'Médio — integrado ao Adobe', 'Materiais comerciais onde licença é crítica'],
            ['Runway ML', 'Vídeos gerados ou editados com IA', 'Médio — curva maior', 'Reels e conteúdo em vídeo sem câmera'],
            ['Kling AI / Pika', 'Vídeos curtos inovadores', 'Médio — tecnologia nova', 'Conteúdo visual inovador'],
            ['ElevenLabs', 'Narração realista sintetizada', 'Fácil — colar texto', 'Narração de vídeos, podcasts, stories'],
            ['Nano Banana', 'Imagens geradas e editadas por texto', 'Fácil — conversacional', 'Redes sociais e produtos'],
            ['Seedance', 'Vídeos cinematográficos multimodais', 'Médio', 'Alto impacto para redes sociais'],
          ],
        },

        { type: 'heading', level: 3, text: 'Processo — Reel em 30 Minutos' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Passo 1 (10 min): roteiro no ChatGPT — gancho + desenvolvimento + CTA',
            'Passo 2 (5 min): narração no ElevenLabs — cole o roteiro, escolha voz, baixe MP3',
            'Passo 3 (10 min): imagens no Midjourney ou DALL-E para cada parte do roteiro',
            'Passo 4 (5 min): monte no Runway ML ou Canva — áudio + imagens + legendas',
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'Resultado: Reel de 60 segundos, narração profissional, imagens autorais e legendas — sem câmera, sem ator, sem editor. Custo: menos de R$ 5 em ferramentas.' },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 8 — LIMITES, MATURIDADE, FASES
    // ═══════════════════════════════════════════════════
    {
      id: 8,
      title: 'Limites, Maturidade e Fases de Implementação',
      description: 'O que NÃO automatizar, onde você está hoje e as 3 fases que respeitam a capacidade do time.',
      blocks: [
        { type: 'heading', level: 3, text: 'Limites e Armadilhas — O que NÃO Automatizar' },
        { type: 'paragraph', text: 'Automatizar sem critério pode ser tão prejudicial quanto não automatizar. Existem processos que dependem de julgamento humano, empatia e relacionamento — e que, se delegados completamente para a IA, deterioram a experiência do cliente.' },
        {
          type: 'list',
          items: [
            'Negociações complexas que exigem sensibilidade e julgamento',
            'Situações de crise ou insatisfação profunda — aqui o humano é insubstituível',
            'Decisões estratégicas — a IA informa, o empresário decide',
            'Relacionamentos de alto valor — grandes clientes exigem presença humana',
            'Validação de informações geradas antes de publicar',
          ],
        },
        { type: 'callout', variant: 'warning', text: 'A automação serve para liberar o humano do que é mecânico — não para substituir o que é genuinamente humano. Quanto mais a IA assume o operacional, mais o empresário e o time se dedicam ao estratégico e ao relacional.' },

        { type: 'heading', level: 3, text: 'Diagnóstico de Maturidade em IA' },
        {
          type: 'table',
          headers: ['Nível', 'Como é hoje', 'Sinal', 'O que priorizar'],
          rows: [
            ['Nível 0 — Iniciante', 'Não usa IA. Tudo manual.', 'Nunca abriu o ChatGPT ou desistiu', 'Produtividade pessoal — ChatGPT para conteúdo, foco no empresário'],
            ['Nível 1 — Em transição', 'Usa pontualmente, sem processo', 'Só o dono usa — time não treinado', 'Estruturar: Biblioteca de Prompts, treinar time, conectar IA ao comercial'],
            ['Nível 2 — Operando', 'IA integrada à rotina', 'Resultados visíveis — mas há processos manuais', 'Escalar: otimizar fluxos, CRM, automações complexas, análise estratégica'],
          ],
        },

        { type: 'heading', level: 3, text: 'As 3 Fases de Implementação' },
        { type: 'paragraph', text: 'A implementação não acontece de uma vez. Segue sequência lógica que respeita a capacidade de absorção do time e garante resultado real em cada etapa.' },

        { type: 'heading', level: 4, text: 'Fase 1 — Produtividade Pessoal (Semanas 1–2)' },
        { type: 'paragraph', text: 'Objetivo: empresário e lideranças-chave dominam o uso pessoal. Antes de treinar o time, é preciso ter domínio próprio — senão não há critério para cobrar resultado.' },
        {
          type: 'list',
          items: [
            'Criar conta e se familiarizar com ChatGPT, Claude ou Gemini',
            'Usar IA diariamente para pelo menos 1 tarefa real',
            'Criar os primeiros 10 prompts da Biblioteca',
            'Testar e validar antes de expandir para o time',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Marco: o empresário cria qualquer conteúdo ou script com IA de forma independente e consistente.' },

        { type: 'heading', level: 4, text: 'Fase 2 — Processos (Semanas 3–6)' },
        { type: 'paragraph', text: 'Objetivo: integrar a IA aos processos — especialmente em marketing e vendas. O time começa a usar com método.' },
        {
          type: 'list',
          items: [
            'Treinar marketing para usar IA na criação de conteúdo',
            'Scripts de vendas gerados e otimizados com IA',
            'Primeiro fluxo de atendimento automatizado (WhatsApp ou e-mail)',
            'Integrar IA ao CRM para follow-up',
            'Definir responsáveis pela validação de cada tipo de conteúdo',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Marco: o time produz conteúdo, usa scripts e tem pelo menos 1 automação rodando — sem depender do empresário para cada entrega.' },

        { type: 'heading', level: 4, text: 'Fase 3 — Escala (A partir da semana 7)' },
        { type: 'paragraph', text: 'Objetivo: ampliar o impacto — mais automação, mais integração, uso estratégico da IA para decisões.' },
        {
          type: 'list',
          items: [
            'Automações completas de marketing e pós-venda',
            'IA para análise de métricas e sugestão de otimizações',
            'Chatbot inteligente de atendimento e qualificação',
            'Integrar todo o stack: CRM + automação + IA + canais',
            'Revisar e otimizar fluxos com base em resultados',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Marco: a empresa tem marketing, vendas e pós-venda rodando com IA consistentemente — o empresário foca em estratégia, não em execução.' },

        { type: 'heading', level: 3, text: 'Governança — verde, amarelo, vermelho' },
        { type: 'paragraph', text: 'Marque os processos que você quer automatizar. A IA classifica cada um em verde (pode automatizar), amarelo (humano supervisiona) ou vermelho (não automatizar) e entrega uma regra recomendada para o seu time.' },
        { type: 'activity', activity_key: 'ia-bloco-7-governanca-ia' },

        { type: 'heading', level: 3, text: 'Maturidade em IA — nível 0 a 4' },
        { type: 'paragraph', text: 'Responda 8 perguntas Sim/Não sobre uso de IA, biblioteca de prompts, automação e indicadores. A IA devolve seu nível atual, a descrição do estágio e o próximo passo concreto para avançar nos próximos 90 dias.' },
        { type: 'activity', activity_key: 'ia-bloco-7-maturidade-ia' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 9 — STACK E GOVERNANÇA
    // ═══════════════════════════════════════════════════
    {
      id: 9,
      title: 'Stack por Perfil e Governança',
      description: 'Qual stack para qual negócio — e as regras de governança que evitam o caos quando o time todo começa a usar IA.',
      blocks: [
        { type: 'heading', level: 3, text: 'Stack de IA por Perfil de Negócio' },
        { type: 'paragraph', text: 'Stack é o conjunto de ferramentas que a empresa vai usar. Não existe stack único — deve ser construído com base no tipo de negócio, tamanho do time e momento. Comece simples, valide e escale.' },
        {
          type: 'table',
          headers: ['Perfil', 'Stack mínimo', 'Investimento', 'Próxima evolução'],
          rows: [
            ['Prestador de serviços / solo', 'ChatGPT Plus + Canva Pro + Zapier gratuito + ManyChat gratuito', 'US$ 20–50/mês', 'ElevenLabs + Pipedrive'],
            ['Comércio / Varejo', 'ChatGPT Plus + Canva Pro + ManyChat + CRM com API', 'R$ 300–600/mês', 'Midjourney + Make'],
            ['Serviço com time (3–15)', 'ChatGPT + Claude + CRM + ManyChat + Zapier', 'R$ 600–1.200/mês', 'Runway ML + ActiveCampaign'],
            ['Empresa com marketing próprio', 'ChatGPT + Claude + Midjourney + Runway + ActiveCampaign + Make', 'R$ 1.000–2.500/mês', 'OpenClaw como agente autônomo 24/7'],
          ],
        },

        { type: 'heading', level: 3, text: 'Governança do Uso de IA' },
        { type: 'paragraph', text: 'Quando a IA começa a ser usada por todo o time, é preciso ter clareza sobre quem faz o quê. Sem governança, surgem inconsistências, erros publicados e uso sem critério — que podem comprometer reputação e resultados.' },

        { type: 'heading', level: 3, text: 'Tabela de Responsabilidades' },
        {
          type: 'table',
          headers: ['Responsabilidade', 'Quem define', 'Quem executa', 'Revisão'],
          rows: [
            ['System prompt dos Agents', 'Empresário/liderança aprova', 'Time usa e sugere alterações', 'Mensal'],
            ['Validação de conteúdo publicado', 'Responsável técnico da área', 'Quem gerou valida antes de publicar', 'A cada publicação — sem exceção'],
            ['Atualização de fluxos', 'Gestor da área', 'Quem implementou ajusta', 'Trimestral ou quando resultados caem'],
            ['Treinamento de novos colaboradores', 'Liderança', 'Novo colaborador treina com Agents validados', 'Na entrada de cada novo colaborador'],
            ['Revisão geral dos processos', 'Empresário + lideranças', 'Reunião com todo o time de IA', 'Mensal ou trimestral'],
          ],
        },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 10 — IA E TIME + LGPD
    // ═══════════════════════════════════════════════════
    {
      id: 10,
      title: 'IA e Time + LGPD e Compliance',
      description: 'Como introduzir a IA sem gerar resistência e como usar de forma responsável sob a LGPD.',
      blocks: [
        { type: 'heading', level: 3, text: 'IA e Time — Como Apresentar sem Gerar Resistência' },
        { type: 'paragraph', text: 'A introdução da IA no time precisa ser gerenciada com cuidado. O medo de substituição é real — e, se não for endereçado com transparência, gera resistência que trava a implementação. A forma como você apresenta define se o time abraça ou sabota.' },

        { type: 'heading', level: 4, text: '5 Princípios para Adoção Bem-sucedida' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Deixe claro o objetivo — a IA veio para tirar tarefas chatas, não o emprego. Seja direto desde o início',
            'Mostre antes de pedir — apresente resultados concretos com números antes de exigir que usem',
            'Envolva o time — peça para testarem, sugerirem prompts, identificarem onde a IA pode ajudar',
            'Comece pelos mais abertos — eles influenciam os resistentes com o exemplo, não com argumento',
            'Documente os sucessos — cada bom resultado (conteúdo aprovado, script que converteu) documente e compartilhe',
          ],
        },

        { type: 'heading', level: 4, text: 'Como Responder às Objeções' },
        {
          type: 'table',
          headers: ['Objeção', 'Resposta honesta'],
          rows: [
            ['"A IA vai tomar meu emprego"', 'Elimina tarefas mecânicas — não a função. Quem aprende a usar IA se torna mais valioso, não substituível'],
            ['"Eu não sei usar tecnologia"', 'A interface é mais simples que um WhatsApp. Em 30 min de treino qualquer um consegue'],
            ['"A IA erra muito"', 'Instrução vaga, resultado vago. Bom prompt = bom resultado'],
            ['"O conteúdo parece robótico"', 'Porque a maioria usa sem personalização. Com seu tom, parece que você escreveu'],
          ],
        },

        { type: 'heading', level: 3, text: 'Riscos e Compliance — LGPD' },
        { type: 'paragraph', text: 'A Lei Geral de Proteção de Dados (LGPD) se aplica ao uso de IA. Dados de clientes não devem ser compartilhados com ferramentas de IA sem avaliação prévia das políticas de privacidade de cada plataforma.' },

        { type: 'heading', level: 4, text: 'Boas Práticas de Compliance' },
        {
          type: 'list',
          items: [
            'Nunca cole dados pessoais identificáveis em ferramentas públicas (ChatGPT gratuito) sem anonimizar',
            'Prefira versões corporativas com políticas de não-treinamento com seus dados',
            'Seja transparente — informe quando o atendimento inicial é por IA',
            'Revise contratos com fornecedores: como armazenam, usam e por quanto tempo',
            'Mantenha sempre um humano como responsável final pelas decisões que impactam clientes',
          ],
        },

        { type: 'heading', level: 4, text: 'Situações de Risco e Mitigação' },
        {
          type: 'table',
          headers: ['Situação', 'Risco LGPD', 'Como mitigar'],
          rows: [
            ['Colar conversa de cliente no ChatGPT', 'Dados pessoais compartilhados externamente', 'Anonimize — substitua nome, CPF, contato por [CLIENTE], [CPF]'],
            ['Envio em massa para leads', 'Possível envio sem consentimento', 'Garanta que a base tem opt-in para comunicação digital'],
            ['Chatbot coletando dados sem avisar', 'Coleta sem consentimento explícito', 'Adicione aviso claro de coleta e finalidade'],
            ['Armazenar conversas indefinidamente', 'Retenção indefinida', 'Política: quanto tempo ficam e como são apagados'],
          ],
        },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 11 — PLANO DE 30 DIAS + IA EM CADA ÁREA
    // ═══════════════════════════════════════════════════
    {
      id: 11,
      title: 'Plano de 30 Dias + IA em Cada Área',
      description: 'O roteiro semana a semana para sair do zero ao primeiro resultado concreto, e as aplicações de IA em cada área do negócio.',
      blocks: [
        { type: 'heading', level: 3, text: 'Plano de 30 Dias — Roteiro Semana a Semana' },
        { type: 'paragraph', text: 'O roteiro de implementação para sair do zero ao primeiro resultado concreto com IA — sem sobrecarga, sem pular etapas e com foco em resultado real.' },
        {
          type: 'table',
          headers: ['Semana', 'Foco', 'Tarefas concretas', 'Resultado esperado'],
          rows: [
            ['Semana 1', 'Domínio pessoal', 'Abrir conta ChatGPT e Claude. Usar IA todo dia em 1 tarefa real. Criar os primeiros 10 prompts da Biblioteca', 'Fluência básica e primeiros resultados validados'],
            ['Semana 2', 'Conteúdo e scripts', 'Gerar 1 mês de pautas com IA. Criar/revisar script de vendas. 3 versões de copy para teste', 'Calendário editorial pronto. Script validado. Criativos para teste'],
            ['Semana 3', 'Atendimento', 'Resposta automática WhatsApp. FAQ com respostas por IA. 1º fluxo de qualificação', 'Nenhum lead sem resposta. Time livre de perguntas repetitivas'],
            ['Semana 4', 'Time e processos', 'Treinar time em prompts (2h). Biblioteca v1.0. Documentar os 3 prompts de maior resultado', 'Time usando IA com consistência. Biblioteca como referência'],
          ],
        },

        { type: 'heading', level: 3, text: 'Métricas para Medir o Resultado' },
        {
          type: 'table',
          headers: ['Métrica', 'O que mede', 'Como medir', 'Meta em 30 dias'],
          rows: [
            ['Horas economizadas/semana', 'Tempo liberado pela automação', 'Registrar antes/depois de cada processo automatizado', 'Redução de pelo menos 5h semanais'],
            ['Tempo de resposta ao lead', 'Velocidade do primeiro contato', 'CRM — tempo médio entrada → 1º contato', 'Menos de 5 min com automação'],
            ['Qualidade do conteúdo', 'Engajamento e performance do conteúdo gerado com IA', 'Taxa de engajamento vs. período anterior', 'Manter/superar performance com menos tempo'],
            ['Satisfação do time', 'Adoção real — está usando ou resistindo?', 'Pesquisa simples após 30 dias', 'Pelo menos 70% usando IA regularmente'],
          ],
        },

        { type: 'heading', level: 3, text: 'IA Aplicada em Cada Área do Negócio' },
        { type: 'paragraph', text: 'A IA não é ferramenta de um departamento — transforma todas as áreas. A seguir, as aplicações mais relevantes com ferramentas recomendadas e exemplos.' },

        { type: 'heading', level: 4, text: '📣 Marketing' },
        { type: 'callout', variant: 'info', text: 'Ferramentas: ChatGPT, Claude, Canva IA, Midjourney, Runway ML, ElevenLabs, ActiveCampaign. Exemplo: gerar 1 mês de pautas e captions para Instagram em 30 minutos.' },
        {
          type: 'list',
          items: [
            'Geração de pauta editorial mensal',
            'Criação de captions, e-mails, anúncios e roteiros',
            'Análise de concorrência',
            'Imagens e vídeos sem designer',
            'Testes A/B de copy',
            'Análise de métricas e sugestão de otimizações',
            'Personalização por segmento em escala',
          ],
        },

        { type: 'heading', level: 4, text: '💰 Vendas' },
        { type: 'callout', variant: 'info', text: 'Ferramentas: Claude, CRM com API, Zapier, ManyChat. Exemplo: briefing automático do lead antes de cada ligação — taxa de abertura +40%.' },
        {
          type: 'list',
          items: [
            'Scripts personalizados por perfil e objeção',
            'Qualificação automática com score',
            'Briefing do lead antes de cada contato',
            'Análise de gravações com padrões de perda',
            'Follow-up automático pós-proposta',
            'Previsão de receita baseada em pipeline',
            'Treinamento com simulações de objeções',
          ],
        },

        { type: 'heading', level: 4, text: '🎧 Atendimento ao Cliente' },
        { type: 'callout', variant: 'info', text: 'Ferramentas: ManyChat, ChatGPT, Claude, ElevenLabs, Zapier. Exemplo: chatbot resolve dúvidas 24h e, quando escala para humano, entrega resumo automático.' },
        {
          type: 'list',
          items: [
            'Chatbot inteligente — resposta em <1 min',
            'FAQ dinâmico atualizado pela IA',
            'Resumo automático do histórico antes do atendimento humano',
            'Triagem inteligente — IA direciona por urgência',
            'NPS enviado automaticamente no momento certo',
            'Respostas padronizadas para reclamações',
            'Análise de sentimento para identificar churn',
          ],
        },

        { type: 'heading', level: 4, text: '💼 Financeiro e Gestão' },
        { type: 'callout', variant: 'info', text: 'Ferramentas: Claude, Claude + Excel, Power BI + IA. Exemplo: empresário descreve os números e recebe análise, alertas e 3 ações em 5 minutos.' },
        {
          type: 'list',
          items: [
            'Análise de fluxo de caixa com alertas',
            'Previsão de faturamento em 3 cenários',
            'Relatórios em linguagem simples',
            'Categorização automática de despesas e receitas',
            'Alertas para vencimentos e inadimplência',
            'Simulação de cenários ("se contratar mais um vendedor...")',
            'Análise de rentabilidade por produto/serviço/cliente',
          ],
        },

        { type: 'heading', level: 4, text: '👥 RH e Gestão de Pessoas' },
        { type: 'callout', variant: 'info', text: 'Ferramentas: ChatGPT, Claude, Notion IA, Typeform + IA. Exemplo: 50 currículos triados em minutos com ranking — tempo de seleção cai 80%.' },
        {
          type: 'list',
          items: [
            'Triagem automática com ranking',
            'Descrições de vagas otimizadas',
            'Onboarding estruturado',
            'Avaliações de desempenho assistidas',
            'Comunicados, políticas e procedimentos',
            'Análise de engajamento com sugestões preventivas',
            'PDI personalizados por colaborador',
          ],
        },

        { type: 'heading', level: 4, text: '⚙️ Operações e Logística' },
        { type: 'callout', variant: 'info', text: 'Ferramentas: ChatGPT, Claude, Zapier, OpenClaw, Claude Cowork. Exemplo: pedidos 100% manuais → pedido → estoque → fornecedor → cliente notificado, tudo automático.' },
        {
          type: 'list',
          items: [
            'Mapeamento de processos com análise assistida',
            'Automação de fluxos — pedidos, estoque, notificações',
            'Relatórios operacionais automatizados',
            'Previsão de demanda baseada em histórico',
            'POPs gerados e atualizados com IA',
            'Monitoramento de fornecedores e alertas',
            'Documentação de processos para treinamento',
          ],
        },

        { type: 'heading', level: 2, text: 'Conclusão — A Máquina que Trabalha por Você' },
        { type: 'paragraph', text: 'Você chegou ao final com algo que vai além do conhecimento: um plano concreto, ferramentas identificadas e fluxos prontos. Falta apenas uma coisa — começar.' },
        { type: 'paragraph', text: 'A diferença entre as empresas que dominam o mercado e as que apenas sobrevivem não é tamanho nem capital. É velocidade de implementação. Cada semana que passa sem automação é uma semana em que o time faz manualmente o que a IA poderia fazer melhor.' },

        { type: 'heading', level: 3, text: 'Os 3 Primeiros Passos — Comece Esta Semana' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Defina seu nível de maturidade. Seja honesto — isso define o ponto de partida e evita pular etapas',
            'Escolha 1 fluxo para implementar esta semana. Só um. O que resolve a maior dor hoje',
            'Crie sua Biblioteca de Prompts com 5 prompts validados: conteúdo, vendas, atendimento, gestão e análise',
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'O mercado não premia quem sabe — premia quem faz. A IA é vantagem de quem implementa, não de quem entende. O plano está na mão. A decisão é agora.' },

      ],
    },
  ],
};
