// Pulso: Essenciais de IA module — ported from Maestro.
//
// Identical editorial content to src/data/maestro/essenciais-ia.ts. Three
// adaptations only:
//   - day: 0 (was 1) so URLs are /salus/dia/0/bloco/{1,2,3} and the existing
//     Day 1/2/3 unlock positions stay untouched. Day 0 is always unlocked
//     via the fast-path in unlock-utils.
//   - tabLabel: 'Essenciais' (was 'Essenciais de IA') so the sidebar tab fits.
//   - The two activities (`bloco-1-prompt-inicial`, `bloco-1-prompt-estruturado`)
//     get `kind: 'ia_tool'` so the bloco-output registry filter (!b.kind)
//     excludes them — Essenciais blocos have no consolidated per-bloco
//     document.

import type { ProgramDay } from '@/data/salus/types';

export const essenciaisIa: ProgramDay = {
  day: 0,
  title: 'Essenciais de IA',
  subtitle: 'Fundamentos, Ferramentas e Prompt Engineering',
  description:
    'O que todo empresário precisa entender sobre IA antes de implementar qualquer ferramenta.',
  available: true,
  tabLabel: 'Essenciais',
  heroDescription:
    'A IA é apresentada de forma técnica e distante da realidade de quem precisa vender, atender e crescer. Este manual cobre os três fundamentos que todo empresário precisa dominar antes de qualquer implementação: como a IA realmente funciona, quais ferramentas existem e como escrever prompts que entregam resultado.',
  horario: 'Carga horária ~3h',
  foco: 'Domínio dos fundamentos de IA',
  modules: [
    {
      id: 1,
      title: 'A Virada de Chave — O que Mudou no Jogo',
      topics: [
        'O que IA é (e o que não é) — o risco de alucinação',
        'Como os LLMs aprendem e geram respostas',
        'Mapa de maturidade — onde você está hoje',
      ],
    },
    {
      id: 2,
      title: 'Panorama de Ferramentas — Qual IA Usar e Quando',
      topics: [
        'Mapa de ferramentas por categoria',
        'As 3 IAs de texto essenciais — diferenças e uso',
        'Stack de IA por perfil de negócio',
      ],
    },
    {
      id: 3,
      title: 'Prompt — A Linguagem do Crescimento',
      topics: [
        'Os 5 elementos do prompt perfeito',
        'Técnicas avançadas e refinamento em diálogo',
        'Biblioteca de Prompts — construindo a sua',
      ],
    },
  ],
  blocos: [
    // ═══════════════════════════════════════════════════
    // BLOCO 1 — A VIRADA DE CHAVE
    // ═══════════════════════════════════════════════════
    {
      id: 1,
      title: 'A Virada de Chave — O que Mudou no Jogo',
      description:
        'O que IA é de verdade, como ela aprende, o risco de alucinação e onde você está hoje na curva de maturidade.',
      blocks: [
        { type: 'activity', kind: 'ia_tool', activity_key: 'bloco-1-prompt-inicial' },
        { type: 'paragraph', text: 'Existe um divisor de águas acontecendo agora no mundo dos negócios. De um lado, empresários que descobriram como usar IA para produzir mais, atender melhor e crescer com mais eficiência. Do outro, os que ainda olham para ela com desconfiança — ou curiosidade, sem ação.' },
        { type: 'paragraph', text: 'A diferença entre esses dois grupos não é tamanho de empresa, nem setor, nem capital. É velocidade de adaptação. E essa diferença, que hoje parece pequena, se tornará intransponível nos próximos 3 a 5 anos.' },
        { type: 'callout', variant: 'highlight', text: 'A IA não vai substituir o empresário. Mas o empresário que usa IA vai substituir o que não usa.' },

        { type: 'heading', level: 3, text: 'Por Que IA Agora — O Momento Que Não Volta' },
        { type: 'paragraph', text: 'Durante anos, automação e tecnologia avançada foram privilégio de grandes corporações com times de TI e orçamentos milionários. A IA mudou esse jogo: um empresário de pequeno porte tem acesso, por um custo mensal acessível, a ferramentas que antes exigiriam uma equipe de 10 profissionais.' },
        {
          type: 'table',
          headers: ['O que mudou', 'Antes da IA', 'Com IA', 'Ganho real'],
          rows: [
            ['Criação de conteúdo', 'Dias de trabalho de um redator', 'Minutos com o prompt certo', '-90% no tempo de produção'],
            ['Atendimento', 'Equipe em horário comercial', 'Respostas 24h', 'Nenhum lead sem resposta — nunca'],
            ['Análise de dados', 'Analista dedicado, horas de planilha', 'Interpretação em segundos', 'Decisões mais rápidas e embasadas'],
            ['Script de vendas', 'Manual, sem padrão', 'Gerado, testado e otimizado', 'Consistência e conversão melhores'],
            ['Imagens e criativos', 'Designer e orçamento de produção', 'Gerado em minutos', 'Custo reduzido a quase zero'],
            ['Planejamento estratégico', 'Consultor externo ou reuniões longas', 'IA como parceira de raciocínio', 'Mais clareza, menos dependência'],
          ],
        },

        { type: 'heading', level: 3, text: 'O que IA É — e o que NÃO É' },
        {
          type: 'table',
          headers: ['IA É', 'IA NÃO É'],
          rows: [
            ['Ferramenta de linguagem que gera texto, imagens e análises com base em padrões aprendidos', 'Onisciente — não sabe a verdade, gera respostas plausíveis com base em padrões estatísticos'],
            ['Acelerador de produtividade — tarefas repetitivas e criativas com velocidade sem precedentes', 'Autônoma — executa o que você manda; sem direção, o resultado é genérico'],
            ['Parceiro de raciocínio que estrutura ideias e gera múltiplas opções rapidamente', 'Infalível — pode alucinar (gerar informações incorretas com total confiança)'],
            ['Resultado proporcional à qualidade do comando', 'Substituta de estratégia — potencializa execução, não define direção'],
            ['Capaz de produzir em escala o que exigiria equipes inteiras', 'Mágica — sem prompt bem estruturado, resultado ruim ou prejudicial'],
          ],
        },
        { type: 'callout', variant: 'info', text: 'Empresário não executa IA. Empresário direciona IA. Empresário valida IA.' },

        { type: 'heading', level: 3, text: 'Como a IA Aprende — O Básico que Você Precisa Saber' },
        { type: 'paragraph', text: 'ChatGPT, Claude e Gemini são LLMs — Large Language Models — treinados com bilhões de textos. Quando você escreve um comando, a IA não "pensa" como um humano: ela identifica padrões e gera a resposta estatisticamente mais coerente com o que você pediu.' },
        {
          type: 'list',
          items: [
            'Quanto mais contexto você der, mais precisa a resposta',
            'Quanto mais claro o objetivo, menos genérico o resultado',
            'Quanto mais você interage e refina, melhor fica a entrega',
            'A IA de 2025 é radicalmente mais capaz que a de 2023 — e a de 2026 será ainda melhor',
          ],
        },

        { type: 'heading', level: 3, text: 'O Risco de Alucinação — O que Todo Empresário Precisa Saber' },
        { type: 'callout', variant: 'warning', text: '⚠️ Nunca publique conteúdo gerado por IA sem validação técnica. Em conteúdos públicos, erros podem comprometer reputação, confiança e até gerar problemas legais.' },
        { type: 'paragraph', text: 'A IA não sabe a verdade — gera o que parece mais plausível com base em padrões. Em alguns casos, ela pode: inventar dados e estatísticas, criar referências bibliográficas que não existem, afirmar fatos incorretos com confiança total, gerar informações desatualizadas sem sinalizar, adaptar respostas ao que percebe que você quer ouvir.' },
        {
          type: 'table',
          headers: ['Tipo de conteúdo', 'Risco', 'Como validar'],
          rows: [
            ['Copies, legendas, textos criativos', 'Baixo — erro de estilo', 'Revisar tom e alinhamento com marca'],
            ['Artigos educativos do setor', 'Médio — pode conter imprecisões', 'Validar dados com seu próprio conhecimento'],
            ['Dados, estatísticas, números', 'Alto — IA frequentemente alucina', 'Peça para citar fonte; se não souber, inventou'],
            ['Orientações jurídicas/contábeis/médicas', 'Muito alto — risco legal', 'Nunca usar sem revisão de profissional habilitado'],
            ['Análises estratégicas', 'Médio — base útil, sem contexto completo', 'Usar como ponto de partida, não conclusão'],
          ],
        },

        { type: 'heading', level: 3, text: 'Mapa de Maturidade — Onde Você Está Hoje' },
        {
          type: 'table',
          headers: ['Nível', 'Como é hoje', 'Próximo passo'],
          rows: [
            ['Nível 0 — Iniciante', 'Não usa IA. Tudo manual.', 'Abrir conta no ChatGPT hoje e usar para 1 tarefa real'],
            ['Nível 1 — Curioso', 'Usa pontualmente, sem processo', 'Aprender prompts eficientes (ver Bloco 3)'],
            ['Nível 2 — Em transição', 'Usa com alguma frequência, sem padrão no time', 'Biblioteca de Prompts e treinar o time'],
            ['Nível 3 — Operando', 'Integrada à rotina: conteúdo, atendimento e vendas', 'Escalar: automações, CRM+IA, análise estratégica'],
          ],
        },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 2 — PANORAMA DE FERRAMENTAS
    // ═══════════════════════════════════════════════════
    {
      id: 2,
      title: 'Panorama de Ferramentas — Qual IA Usar e Quando',
      description:
        'O mapa de ferramentas organizadas por categoria. O objetivo não é dominar todas — é saber qual acionar para cada necessidade.',
      blocks: [
        { type: 'paragraph', text: 'Existe uma vasta gama de ferramentas de IA disponíveis — e novas surgem a cada semana. O erro mais comum é tentar usar todas ao mesmo tempo, ou escolher pela popularidade em vez da adequação ao negócio.' },
        { type: 'callout', variant: 'highlight', text: 'A ferramenta certa, usada com o prompt certo, entrega resultado extraordinário. A ferramenta certa, usada sem método, entrega resultado medíocre. Comece pelo método — a ferramenta é consequência.' },

        { type: 'heading', level: 3, text: 'Mapa de Ferramentas por Categoria' },
        {
          type: 'category_cards',
          items: [
            {
              icon: '✍️',
              title: 'Geração de texto e estratégia',
              subtitle: 'Conteúdo, scripts, e-mails, planejamento',
              tags: ['ChatGPT', 'Claude', 'Gemini'],
            },
            {
              icon: '🎨',
              title: 'Design e imagens',
              subtitle: 'Posts, apresentações, criativos, identidade visual',
              tags: ['Canva IA', 'Midjourney', 'DALL-E', 'Adobe Firefly', 'Nano Banana'],
            },
            {
              icon: '🎬',
              title: 'Vídeo',
              subtitle: 'Criação, edição, narração',
              tags: ['Runway ML', 'Kling AI', 'Pika', 'Seedance', 'Veo'],
            },
            {
              icon: '🎙️',
              title: 'Áudio e voz',
              subtitle: 'Narração, podcasts, áudios',
              tags: ['ElevenLabs'],
            },
            {
              icon: '⚙️',
              title: 'Automação entre ferramentas',
              subtitle: 'Conectar sistemas, eliminar tarefas manuais',
              tags: ['Claude Cowork', 'OpenClaw', 'Zapier'],
            },
            {
              icon: '💬',
              title: 'Atendimento e chatbots',
              subtitle: 'Respostas automáticas, qualificação 24h',
              tags: ['ManyChat', 'uazapi', 'WA Business'],
            },
            {
              icon: '📊',
              title: 'CRM com IA',
              subtitle: 'Pipeline, gestão de leads, histórico',
              tags: ['Clint', 'Kommo', 'SalesForce'],
            },
            {
              icon: '📱',
              title: 'Gestão de redes sociais',
              subtitle: 'Agendamento, relatórios, múltiplos perfis',
              tags: ['MLabs', 'Meta Business Suite', 'Manus'],
            },
            {
              icon: '📋',
              title: 'Produtividade',
              subtitle: 'Documentação, gestão de projetos com IA',
              tags: ['Notion AI', 'ClickUp AI'],
            },
          ],
        },

        { type: 'heading', level: 3, text: 'As 3 IAs de Texto Essenciais' },
        { type: 'paragraph', text: 'ChatGPT, Claude e Gemini são as três principais IAs de texto. Embora pareçam similares, têm características distintas que as tornam mais adequadas para usos específicos. Entender essas diferenças evita frustração e melhora resultados.' },
        {
          type: 'feature_cards',
          columns: 3,
          items: [
            {
              icon: '💬',
              title: 'ChatGPT',
              badge: 'OpenAI',
              attributes: [
                { label: 'Ponto forte', value: 'Versatilidade geral' },
                { label: 'Melhor para', value: 'Conteúdo, scripts, brainstorming, planejamento' },
                { label: 'Versão grátis', value: 'Sim — com limitações' },
              ],
              highlight: 'Primeiro ponto de entrada — o que tem mais recursos e plugins.',
            },
            {
              icon: '🧠',
              title: 'Claude',
              badge: 'Anthropic',
              attributes: [
                { label: 'Ponto forte', value: 'Textos longos e análise crítica' },
                { label: 'Melhor para', value: 'Documentos longos, relatórios, análise estratégica' },
                { label: 'Versão grátis', value: 'Sim — limite diário de mensagens' },
              ],
              highlight: 'Quando você precisa de qualidade na escrita e análise crítica.',
            },
            {
              icon: '✨',
              title: 'Gemini',
              badge: 'Google',
              attributes: [
                { label: 'Ponto forte', value: 'Integração Google + dados em tempo real' },
                { label: 'Melhor para', value: 'Quem já usa Google Workspace' },
                { label: 'Versão grátis', value: 'Plano generoso, inclusive com API' },
              ],
              highlight: 'Dados em tempo real + Nano Banana sem custo extra.',
            },
          ],
        },

        { type: 'heading', level: 3, text: 'Ferramentas de Design e Criação Visual' },
        {
          type: 'feature_cards',
          items: [
            {
              icon: '🎨',
              title: 'Canva IA',
              badge: 'Fácil',
              subtitle: 'Posts, carrosséis, apresentações, vídeos curtos, logos.',
              highlight: 'Uso diário quando não há designer no time.',
            },
            {
              icon: '🖼️',
              title: 'DALL-E',
              badge: 'Fácil',
              subtitle: 'Imagens personalizadas a partir de texto, direto no ChatGPT.',
              highlight: 'Para imagens específicas que banco de fotos não tem.',
            },
            {
              icon: '🌌',
              title: 'Midjourney',
              badge: 'Médio',
              subtitle: 'Imagens de altíssima qualidade artística e fotorrealismo.',
              highlight: 'Branding premium e campanhas de alto impacto.',
            },
            {
              icon: '🔥',
              title: 'Adobe Firefly',
              badge: 'Médio',
              subtitle: 'Imagens com licença limpa para uso comercial.',
              highlight: 'Materiais comerciais onde a licença é crítica.',
            },
            {
              icon: '🎬',
              title: 'Runway ML',
              badge: 'Médio',
              subtitle: 'Edição e geração de vídeos com IA.',
              highlight: 'Reels e vídeos sem câmera ou editor.',
            },
            {
              icon: '📹',
              title: 'Kling AI / Pika / Veo',
              badge: 'Médio',
              subtitle: 'Vídeos curtos inovadores gerados por IA.',
              highlight: 'Conteúdo visual inovador para redes sociais.',
            },
            {
              icon: '🎙️',
              title: 'ElevenLabs',
              badge: 'Fácil',
              subtitle: 'Voz profissional gerada por IA a partir de texto.',
              highlight: 'Narração de vídeos, podcasts e stories.',
            },
          ],
        },

        { type: 'heading', level: 3, text: 'Ferramentas de Automação' },
        {
          type: 'feature_cards',
          items: [
            {
              icon: '⚡',
              title: 'Zapier',
              badge: 'Fácil',
              subtitle: 'Conecta apps e cria gatilhos automáticos entre sistemas.',
              highlight: 'Primeiro passo — centenas de integrações prontas.',
            },
            {
              icon: '🤖',
              title: 'Claude Cowork',
              badge: 'Médio',
              subtitle: 'Agente de IA que executa tarefas complexas dentro do seu fluxo.',
              highlight: 'Quando você quer tirar tarefas do humano, não só mover dados.',
            },
            {
              icon: '🪝',
              title: 'OpenClaw',
              badge: 'Médio',
              subtitle: 'Automação com IA para times brasileiros — foco em empresas.',
              highlight: 'Alternativa nacional para juntar IA + gatilhos de negócio.',
            },
            {
              icon: '💬',
              title: 'ManyChat',
              badge: 'Fácil',
              subtitle: 'Mensagens automáticas no WhatsApp e Instagram.',
              highlight: 'Atendimento e qualificação de leads 24h.',
            },
            {
              icon: '🔗',
              title: 'uazapi',
              badge: 'Médio',
              subtitle: 'API de WhatsApp não-oficial para conectar o Zap a qualquer sistema.',
              highlight: 'Quando precisa integrar o WhatsApp em um fluxo customizado.',
            },
            {
              icon: '📧',
              title: 'ActiveCampaign',
              badge: 'Fácil',
              subtitle: 'E-mail marketing com segmentação e automação.',
              highlight: 'Nutrição de leads em PT-BR com jornadas ativas.',
            },
          ],
        },

        { type: 'heading', level: 3, text: 'Ferramentas de Produtividade' },
        {
          type: 'feature_cards',
          items: [
            {
              icon: '📝',
              title: 'Notion AI',
              subtitle: 'Cria, resume e organiza documentos dentro do Notion.',
              highlight: 'SOPs, resumos de reunião e planos de ação.',
            },
            {
              icon: '✅',
              title: 'ClickUp AI',
              subtitle: 'Gera descrições, resume threads e cria subtarefas automaticamente.',
              highlight: 'Gestão de projetos — a IA desmembra o trabalho em tarefas.',
            },
            {
              icon: '📄',
              title: 'Gemini no Docs',
              subtitle: 'Escreve e melhora textos em tempo real dentro do Google Docs.',
              highlight: 'Refinar propostas e criar relatórios sem sair do editor.',
            },
            {
              icon: '📊',
              title: 'Claude + Excel',
              subtitle: 'Analisa planilhas coladas no chat e sugere interpretações.',
              highlight: 'Cole o resultado da campanha e peça uma leitura estratégica.',
            },
          ],
        },

        { type: 'heading', level: 3, text: 'Stack de IA por Perfil de Negócio' },
        { type: 'paragraph', text: 'Stack é o conjunto de ferramentas que a empresa vai usar. Não existe stack único — deve ser construído com base no tipo de negócio, tamanho do time e momento atual. Comece simples; escale conforme os resultados aparecem.' },
        {
          type: 'feature_cards',
          items: [
            {
              icon: '🧑‍💼',
              title: 'Prestador de serviços / solo',
              subtitle: 'Autônomos e pequenos escritórios sem equipe de marketing.',
              tracks: [
                { label: 'Stack mínimo', items: ['ChatGPT', 'Canva IA'] },
                { label: 'Próxima evolução', items: ['ManyChat', 'ElevenLabs'] },
              ],
            },
            {
              icon: '🛒',
              title: 'Comércio / Varejo',
              subtitle: 'Lojas físicas e e-commerce de pequeno porte.',
              tracks: [
                { label: 'Stack mínimo', items: ['Gemini', 'Canva IA'] },
                { label: 'Próxima evolução', items: ['Geração de imagens de produto'] },
              ],
            },
            {
              icon: '👥',
              title: 'Serviço com time (3–15)',
              subtitle: 'Negócios com time pequeno, processo em construção.',
              tracks: [
                { label: 'Stack mínimo', items: ['Gemini', 'Canva IA', 'CRM', 'ManyChat'] },
                { label: 'Próxima evolução', items: ['Claude para propostas', 'Runway ML'] },
              ],
            },
            {
              icon: '🚀',
              title: 'Empresa com marketing próprio',
              subtitle: 'Time de marketing interno, produção contínua de conteúdo.',
              tracks: [
                { label: 'Stack mínimo', items: ['Claude', 'ActiveCampaign', 'Midjourney', 'Seedance'] },
                { label: 'Próxima evolução', items: ['OpenClaw', 'ElevenLabs'] },
              ],
            },
            {
              icon: '🏢',
              title: 'empresa com processo estruturado',
              subtitle: 'Operação madura, múltiplas áreas funcionando com SLAs claros.',
              tracks: [
                { label: 'Stack mínimo', items: ['Stack completo integrado'] },
                {
                  label: 'Próxima evolução',
                  items: ['Análise estratégica com IA', 'Otimização contínua'],
                },
              ],
            },
          ],
        },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 3 — PROMPT ENGINEERING
    // ═══════════════════════════════════════════════════
    {
      id: 3,
      title: 'Prompt — A Linguagem do Crescimento',
      description:
        'Se a IA é o motor, o prompt é o volante. Os 5 elementos, os 7 erros mais comuns, técnicas avançadas e a Biblioteca de Prompts.',
      blocks: [
        { type: 'paragraph', text: 'Se a IA é o motor, o prompt é o volante. Sem saber dirigir, o motor não leva a lugar nenhum. Prompt é o comando que você dá para a IA — instrução, pedido, pergunta. Tudo que você escreve para gerar resposta.' },
        { type: 'callout', variant: 'highlight', text: 'Lixo entra, lixo sai. Instrução vaga, resultado genérico. Instrução precisa, resultado poderoso. O resultado que a IA entrega é diretamente proporcional à qualidade da instrução — não à ferramenta, não ao plano.' },

        { type: 'heading', level: 3, text: 'Prompt Fraco vs. Forte' },
        {
          type: 'table',
          headers: ['Prompt fraco', 'Prompt forte'],
          rows: [
            ['"Me ajuda a escrever um e-mail de vendas"', '"Você é especialista em copywriting. Crie e-mail de follow-up para lead que recebeu orçamento há 3 dias. Produto: consultoria de gestão para empresas. Tom: direto, não agressivo. Finalize com pergunta aberta."'],
            ['"Crie um post para o Instagram"', '"Crie post para loja de decoração minimalista. Público: mulheres 28–45, classe B. Objetivo: gerar interesse em luminária artesanal R$ 380. Tom: sofisticado e próximo. Inclua hashtags."'],
            ['"Analise meu negócio"', '"Você é consultor sênior. Com base nos dados abaixo, identifique os 3 principais gargalos do meu processo comercial e sugira ação específica para cada: [dados]"'],
          ],
        },

        { type: 'heading', level: 3, text: 'Os 5 Elementos do Prompt Perfeito' },
        { type: 'paragraph', text: 'Um prompt bem estruturado é composto por até 5 elementos. Não é obrigatório usar todos em todas as situações — mas quanto mais elementos, mais preciso o resultado.' },
        {
          type: 'table',
          headers: ['Elemento', 'O que é', 'Como usar', 'Impacto sem ele'],
          rows: [
            ['1. PAPEL (Role)', 'Define quem a IA deve ser', '"Você é um especialista em vendas B2B com 15 anos de experiência"', 'Responde como generalista — menos profundidade'],
            ['2. CONTEXTO', 'Informações para gerar algo específico', 'Tipo de empresa, produto, público, situação, dados', 'Sem contexto, resposta genérica'],
            ['3. TAREFA', 'O que exatamente fazer', 'Criar / analisar / reescrever / listar / comparar', 'Tarefa vaga = resultado vago'],
            ['4. FORMATO', 'Como quer receber a resposta', 'Lista, texto, tabela, e-mail, roteiro, script', 'IA escolhe — pode não ser o que precisa'],
            ['5. RESTRIÇÃO', 'Limites — o que não pode aparecer', 'Tamanho, tom, palavras proibidas', 'IA pode exagerar no tamanho, usar jargão, fugir do tom'],
          ],
        },

        { type: 'activity', kind: 'ia_tool', activity_key: 'bloco-1-prompt-estruturado' },

        { type: 'heading', level: 3, text: 'Os 7 Erros Mais Comuns' },
        {
          type: 'table',
          headers: ['Erro', 'Como corrigir'],
          rows: [
            ['Prompt vago, sem contexto', 'Inclua sempre: quem é o cliente, produto, objetivo'],
            ['Não definir o papel da IA', 'Comece com "Você é um especialista em..." — sempre'],
            ['Pedir tudo de uma vez', 'Quebre tarefas complexas em etapas — peça uma coisa de cada vez'],
            ['Aceitar a primeira resposta', 'Trate como rascunho. Refine, peça ajustes, melhore'],
            ['Não dar exemplos de tom', 'Cole um exemplo: "Escreva neste estilo: [exemplo]"'],
            ['Usar IA como fonte de dados', 'Nunca use dados/estatísticas sem verificar em fontes primárias'],
            ['Desistir após resultado ruim', 'Resultado ruim = prompt ruim. Refine e tente novamente'],
          ],
        },

        { type: 'heading', level: 3, text: 'Técnicas Avançadas' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Role Play específico — "estrategista de crescimento para empresas com experiência em B2B, que já ajudou 200+ empresas" gera resposta mais especializada que "especialista em marketing"',
            'Múltiplas versões — peça 3–5 variações com abordagens diferentes em vez de 1 só',
            'Iteração em diálogo — trate a 1ª resposta como rascunho e peça ajustes específicos',
            'Forneça exemplos — cole textos que você admira ("escreva como este") e rejeita ("evite este")',
            'Divida tarefas complexas em etapas — use a resposta de um prompt como contexto do próximo',
          ],
        },

        { type: 'heading', level: 3, text: 'Refinamento em Diálogo' },
        {
          type: 'table',
          headers: ['Situação', 'O que dizer para a IA'],
          rows: [
            ['Texto ficou genérico', '"Reescreva mais específico para [CONTEXTO]. Evite frases genéricas. Torne concreto e direto."'],
            ['Tom está errado', '"O tom ficou muito [formal/informal]. Reescreva em [tom desejado], como se fosse [referência]."'],
            ['Muito longo', '"Resuma em até [X] linhas mantendo só os pontos mais importantes e o CTA final."'],
            ['Faltou algo', '"Adicione [o que faltou] em [posição] sem alterar o restante."'],
            ['Quer abordagem diferente', '"Crie mais 3 versões com ganchos completamente diferentes."'],
          ],
        },

        { type: 'heading', level: 3, text: 'Biblioteca de Prompts por Área' },

        { type: 'heading', level: 3, text: 'Construa a Biblioteca da sua Empresa' },
        { type: 'paragraph', text: 'A Biblioteca de Prompts é o documento que registra os melhores prompts validados pela empresa, organizados por área. É o equivalente ao Playbook de IA do negócio. Quando alguém do time descobre um prompt que gera resultado excelente, ele vai para a Biblioteca — assim o conhecimento não fica na cabeça de uma pessoa, fica no sistema.' },
        {
          type: 'list',
          items: [
            'Nome do prompt (ex.: "Follow-up pós-proposta — Dia 3")',
            'Área: Marketing / Vendas / Gestão / Atendimento / Conteúdo',
            'Prompt completo pronto para copiar e usar',
            'Contexto necessário (variáveis em [COLCHETES])',
            'Resultado esperado e ferramenta recomendada',
            'Validado por quem e última atualização',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Meta dos primeiros 30 dias: criar Biblioteca com 20 prompts validados — 5 de marketing, 5 de vendas, 5 de atendimento, 5 de gestão. Esses 20 já transformam a operação.' },

        { type: 'callout', variant: 'highlight', text: 'O mercado não premia quem sabe — premia quem faz. Os fundamentos estão aqui. A vantagem competitiva começa no momento em que você fecha este conteúdo e abre o ChatGPT.' },
      ],
    },
  ],
};
