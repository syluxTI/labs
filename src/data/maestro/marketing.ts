import type { ProgramDay } from './types';

export const marketing: ProgramDay = {
  day: 3,
  title: 'Marketing',
  subtitle: 'Geração de Demanda, Conversão e Performance',
  description:
    'O sistema de marketing completo: fundamentos, jornada do cliente, diagnóstico, planejamento, captação, growth e monitoramento.',
  available: true,
  tabLabel: 'Marketing',
  heroDescription:
    'O empresário não precisa executar marketing, mas precisa dominar o suficiente para direcionar e cobrar. Sem esse domínio, ele terceiriza decisões sem critério e perde controle sobre o crescimento. Marketing sem direção vira produção. Marketing com direção vira crescimento.',
  horario: 'Carga horária ~6h',
  foco: 'Geração previsível de demanda',
  modules: [
    { id: 1, title: 'Fundamentos de Marketing', topics: ['Papel do empresário no marketing', 'Responsabilidades exclusivas', 'Marketing vs. Vendas'] },
    { id: 2, title: 'O Novo Consumidor e a Jornada de Compra', topics: ['Era da Experiência e ZMOT', 'Dos 4Ps aos 4Cs', 'Funil AIDA e pontos de atrito'] },
    { id: 3, title: 'Diagnóstico e Metas de Marketing', topics: ['SWOT aplicada ao marketing', 'Conversão em metas SMART', 'Principais indicadores'] },
    { id: 4, title: 'Planejamento de Marketing', topics: ['Persona com dados reais', '5W2H e plano de mídia', 'IA nos anúncios — 7 passos'] },
    { id: 5, title: 'Captação e Nutrição de Leads', topics: ['4 pilares de conteúdo', 'Isca digital e trilhas de nutrição', 'Oferta irresistível e omnichannel'] },
    { id: 6, title: 'Growth Marketing', topics: ['Sprints e Framework ICE', 'A Regra do 1%', 'Escala horizontal e vertical'] },
    { id: 7, title: 'Monitoramento de Marketing', topics: ['Métrica vs. Indicador vs. Meta', 'Planilha de indicadores', 'Rotinas de reunião'] },
  ],
  blocos: [
    // ─── BLOCO 1 ─────────────────────────────────────
    {
      id: 1,
      title: 'Fundamentos de Marketing',
      description: 'O papel do empresário, as 4 dimensões que ele controla e a separação clara entre marketing e vendas.',
      blocks: [
        { type: 'paragraph', text: 'O empresário não precisa executar marketing, mas precisa dominar o suficiente para direcionar e cobrar. Sem esse domínio, ele terceiriza decisões sem critério e perde controle sobre o crescimento.' },
        { type: 'paragraph', text: 'Quando o empresário não domina o sistema de marketing, três problemas recorrentes aparecem: verba investida sem critério de retorno, estratégias trocadas por impulso sem dados que justifiquem e dependência total do profissional de marketing para qualquer decisão.' },
        { type: 'callout', variant: 'highlight', text: 'Marketing sem direção vira produção. Marketing com direção vira crescimento. Empresário não executa marketing — empresário controla marketing.' },

        { type: 'heading', level: 3, text: 'As 4 Dimensões que o Empresário Controla' },
        { type: 'paragraph', text: 'Controlar não é microgerenciar cada post ou campanha. É ter clareza sobre:' },
        {
          type: 'list',
          items: [
            'Direção — para onde o marketing está indo? Posicionamento, público e mensagem estão corretos?',
            'Resultado — os números estão melhorando? Leads, conversão e CAC dentro do esperado?',
            'Execução — o time/agência está executando o planejado? O ritmo está adequado?',
            'Alinhamento — o que o marketing comunica é o que vendas entrega? O cliente chega com expectativa correta?',
          ],
        },

        { type: 'heading', level: 3, text: 'Responsabilidades Exclusivas de Marketing' },
        {
          type: 'list',
          items: [
            'Posicionamento e mensagem',
            'Geração de demanda',
            'Atração de leads',
            'Educação do mercado',
            'Pré-qualificação inicial',
            'Nutrição antes da venda',
          ],
        },

        { type: 'heading', level: 3, text: 'Papéis e Responsabilidades' },
        {
          type: 'table',
          headers: ['Papel', 'Responsabilidades', 'Sinal de funcionando'],
          rows: [
            ['Empresário', 'Define direção, metas e prioridades. Valida público, oferta e posicionamento. Acompanha indicadores', 'Metas claras, revisão mensal, decisões por dados'],
            ['Gestor de Marketing', 'Transforma metas em plano de ação. Define canais e estratégia. Gerencia time e operação', 'Plano documentado, acompanhamento semanal, ajustes ágeis'],
            ['Time Operacional', 'Executa campanhas, conteúdo e mídia. Produz peças, textos e anúncios', 'Entregas no prazo, qualidade consistente, métricas acompanhadas'],
          ],
        },

        { type: 'heading', level: 3, text: 'Marketing vs. Vendas' },
        { type: 'paragraph', text: 'Quando isso não está claro, a empresa perde eficiência — e o ciclo de culpa começa: marketing culpa vendas pela baixa conversão, vendas culpa marketing pela qualidade dos leads.' },
        {
          type: 'table',
          headers: ['Marketing é responsável por', 'Vendas é responsável por'],
          rows: [
            ['Posicionamento e mensagem', 'Contato comercial'],
            ['Geração de demanda', 'Qualificação aprofundada'],
            ['Atração de leads', 'Diagnóstico da necessidade'],
            ['Educação do mercado', 'Proposta e negociação'],
            ['Pré-qualificação inicial', 'Follow-up'],
            ['Nutrição antes da venda', 'Fechamento'],
          ],
        },
        { type: 'paragraph', text: 'A zona compartilhada — onde marketing e vendas precisam colaborar — é a qualificação do lead e a definição do que é um "bom lead". Sem esse alinhamento documentado, o atrito entre as áreas é inevitável.' },

        { type: 'activity', activity_key: 'mkt-bloco-1-diagnostico-empresario' },
      ],
    },

    // ─── BLOCO 2 ─────────────────────────────────────
    {
      id: 2,
      title: 'O Novo Consumidor e a Jornada de Compra',
      description: 'Era da Experiência, ZMOT, a evolução dos 4Ps aos 4Cs, funil AIDA e gatilhos de decisão.',
      blocks: [
        { type: 'paragraph', text: 'Vivemos a Era da Experiência. O cliente deixou de depender apenas da empresa para tomar decisões. Hoje, ele pesquisa, compara, valida opiniões e forma percepção antes mesmo do primeiro contato.' },
        { type: 'paragraph', text: 'O cliente não escolhe apenas o melhor produto. Ele escolhe a empresa que transmite mais clareza, confiança e segurança ao longo da jornada. Vencer na era da experiência não depende apenas de ter o melhor produto — depende de entregar a melhor experiência em cada ponto de contato.' },

        { type: 'heading', level: 3, text: 'ZMOT — Zero Moment of Truth' },
        { type: 'paragraph', text: 'O momento em que o cliente pesquisa, compara e forma opinião antes de falar com qualquer empresa. Quando ele entra em contato, a decisão já está parcialmente formada.' },
        {
          type: 'table',
          headers: ['Canal do ZMOT', 'O que o cliente avalia', 'O que garantir'],
          rows: [
            ['Google — pesquisa', 'Site, avaliações, posição, GMN', 'Aparecer, avaliações positivas, info completa'],
            ['Instagram', 'Bio, posts recentes, engajamento', 'Consistência, profissionalismo, clareza'],
            ['Google Reviews', 'Nota, quantidade, respostas', 'Mínimo 20 avaliações, nota >4,5, todas respondidas'],
            ['LinkedIn (B2B)', 'Perfil do sócio, história, publicações', 'Posicionamento como especialista, não vendedor'],
            ['Site', 'Proposta de valor, velocidade, prova social', '1ª tela explica o que faz, para quem e por que'],
          ],
        },

        { type: 'heading', level: 3, text: 'Dos 4Ps aos 4Cs — O Foco Mudou' },
        {
          type: 'table',
          headers: ['4Ps (tradicional)', '4Cs (atual)', 'O que mudou'],
          rows: [
            ['Produto', 'Cliente', 'Do que a empresa vende → problema que o cliente quer resolver'],
            ['Preço', 'Custo percebido', 'Valor financeiro + risco + tempo + esforço + confiança'],
            ['Praça', 'Conveniência', 'Não só localização — facilidade de acesso, contato e experiência'],
            ['Promoção', 'Comunicação', 'Da divulgação unilateral à comunicação clara e contínua'],
          ],
        },

        { type: 'heading', level: 3, text: 'Funil AIDA' },
        {
          type: 'table',
          headers: ['Etapa', 'Objetivo', 'O que fazer', 'Exemplo'],
          rows: [
            ['Atenção (Topo)', 'Fazer perceber a marca', 'Conteúdo de descoberta, alcance', 'Reel mostrando o problema que você resolve'],
            ['Interesse (Meio)', 'Gerar conexão — entendemos seu problema', 'Conteúdo educativo, e-mail', 'Carrossel explicando as causas'],
            ['Desejo (Meio-Fundo)', 'Percepção de valor e adequação', 'Cases, depoimentos, comparações', 'Depoimento com resultado concreto'],
            ['Ação (Fundo)', 'Levantada de mão — cliente decide', 'Ofertas diretas, CTAs, agendamentos', 'CTA para diagnóstico gratuito'],
          ],
        },

        { type: 'heading', level: 3, text: 'Gatilhos de Decisão' },
        {
          type: 'list',
          items: [
            'Clareza — o cliente entende rapidamente o que você faz e como ajudá-lo',
            'Rapidez — tempo de resposta e facilidade de contato',
            'Organização — processos claros e presença digital organizada transmitem profissionalismo',
            'Prova social — avaliações e depoimentos reduzem a percepção de risco',
            'Consistência — a experiência é coerente do início ao fim',
          ],
        },

        { type: 'heading', level: 3, text: 'Pontos de Atrito na Jornada' },
        {
          type: 'table',
          headers: ['Etapa', 'Problema', 'Causa', 'Solução'],
          rows: [
            ['Descoberta', 'Não é encontrada ou não gera confiança', 'Presença digital fraca', 'Melhorar posicionamento, conteúdo, avaliações'],
            ['Primeiro contato', 'Demora ou falta de resposta', 'Processo inexistente, equipe sobrecarregada', 'Definir etapas de atendimento e automação'],
            ['Entendimento', 'Comunicação confusa', 'Falta de clareza na proposta de valor', 'Ajustar discurso e padronizar abordagem'],
            ['Apresentação', 'Cliente não percebe valor', 'Foco em características, não benefício', 'Traduzir solução em resultado'],
            ['Negociação', 'Objeções de preço', 'Baixo valor percebido ou insegurança', 'Reforçar autoridade, prova social'],
            ['Decisão', 'Cliente "some"', 'Falta de acompanhamento', 'Follow-up com método'],
            ['Pós-venda', 'Cliente não retorna', 'Ausência de relacionamento contínuo', 'Rotina de pós-venda e fidelização'],
          ],
        },

        { type: 'heading', level: 3, text: 'Mapeie seus pontos de atrito com o Maestro' },
        { type: 'paragraph', text: 'Para cada atrito clássico da jornada, avalie de 1 (não é um problema) a 5 (problema grave). O Maestro devolve o gargalo principal, o mapa completo de atritos por severidade (com causa provável e ação recomendada) e uma leitura estratégica da maturidade do seu funil.' },
        { type: 'activity', activity_key: 'mkt-bloco-2-atrito-jornada' },
      ],
    },

    // ─── BLOCO 3 ─────────────────────────────────────
    {
      id: 3,
      title: 'Diagnóstico e Metas de Marketing',
      description: 'SWOT aplicada, conversão em metas SMART e os principais indicadores para sair do campo subjetivo.',
      blocks: [
        { type: 'paragraph', text: 'Antes de definir qualquer meta, é preciso entender onde o negócio está hoje. Sem análise, decisões são reativas — baseadas em percepção ou urgência, não em contexto. A SWOT organiza esse cenário.' },

        { type: 'heading', level: 3, text: 'Como Conduzir a SWOT' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Reúna o time principal — dono, gestor comercial e de marketing',
            'Cada um lista pontos independentemente por 10 min — evita viés de grupo',
            'Compare as listas e consolide — mantenha só o real e concreto',
            'Priorize: no máximo 3 pontos por quadrante — SWOT com 20 itens não funciona',
            'Converta cada ponto em meta ou ação — SWOT parada no papel não gera resultado',
          ],
        },

        { type: 'heading', level: 3, text: 'Convertendo SWOT em Metas' },
        {
          type: 'table',
          headers: ['Item da SWOT', 'Leitura prática', 'Meta associada'],
          rows: [
            ['Força: presença ativa no Instagram', 'Canal que já gera atenção e pode ser melhor convertido', '+40% na geração de leads via Instagram em 3 meses'],
            ['Fraqueza: baixa estrutura de vendas online', 'Perda de vendas fora da loja física', 'Implantar e-commerce e gerar 20% das vendas online em 4 meses'],
            ['Oportunidade: crescimento do e-commerce', 'Tendência favorável para expansão', '+30% no faturamento com vendas online em 6 meses'],
            ['Ameaça: concorrência com fast fashion', 'Pressão por preço e margem', '+20% no ticket médio com foco em valor percebido em 4 meses'],
          ],
        },

        { type: 'heading', level: 3, text: 'Metas SMART' },
        {
          type: 'list',
          items: [
            'Específica — define exatamente o que será alcançado',
            'Mensurável — acompanhamento por números',
            'Atingível — realidade e capacidade do negócio',
            'Relevante — conectada ao crescimento',
            'Temporal — prazo definido',
          ],
        },
        {
          type: 'table',
          headers: ['Meta genérica (evite)', 'Meta SMART (use)'],
          rows: [
            ['Aumentar os leads', 'Gerar 200 leads qualificados/mês via Instagram até junho'],
            ['Melhorar a conversão', 'Aumentar conversão de 12% para 20% em 4 meses'],
            ['Reduzir o CAC', 'Reduzir CAC em 30% nos próximos 6 meses'],
          ],
        },

        { type: 'heading', level: 3, text: 'Principais Métricas de Marketing' },
        {
          type: 'table',
          headers: ['Geração de Demanda', 'Conversão'],
          rows: [
            ['Número de leads', 'Conversão lead → oportunidade'],
            ['Custo por lead (CPL)', 'Conversão geral lead → venda'],
            ['—', 'Custo por Aquisição (CPA)'],
          ],
        },

        { type: 'activity', activity_key: 'mkt-bloco-3-swot' },
      ],
    },

    // ─── BLOCO 4 ─────────────────────────────────────
    {
      id: 4,
      title: 'Planejamento de Marketing',
      description: 'Persona com dados reais, 5W2H, plano de mídia e IA nos anúncios — a construção prática do plano.',
      blocks: [
        { type: 'heading', level: 3, text: 'Estudo de Personas' },
        { type: 'paragraph', text: 'Persona é a representação prática de como o público pensa, decide e se comporta. Enquanto o ICP define quem tem perfil e capacidade, a persona aprofunda comportamento, linguagem e motivação.' },
        { type: 'paragraph', text: 'No marketing, não olhamos apenas para quem compra. Também consideramos personas influenciadoras — pessoas que impactam a decisão mesmo sem serem as compradoras.' },

        { type: 'heading', level: 4, text: 'Como pesquisar com dados reais' },
        {
          type: 'list',
          items: [
            'Entrevistas com 5-10 clientes: por que escolheu? O que quase te impediu? Quais palavras usaria para descrever?',
            'Análise de avaliações — Google, comentários, feedbacks. As palavras dos clientes = linguagem da persona',
            'Análise de leads perdidos — por que desistiram? Objeções reais a endereçar',
          ],
        },

        { type: 'heading', level: 3, text: 'Plano de Ação 5W2H' },
        { type: 'paragraph', text: 'Toda meta precisa ter pelo menos uma ação associada. O modelo 5W2H garante que cada ação seja completa — com responsável, prazo e custo antes da execução.' },
        {
          type: 'list',
          items: [
            'What — o que será feito',
            'Why — por que (qual meta serve)',
            'Where — onde (canal, plataforma)',
            'When — prazo (início e conclusão)',
            'Who — responsável único (não "o time")',
            'How — como (processo ou método)',
            'How much — orçamento (tempo e dinheiro)',
          ],
        },

        { type: 'heading', level: 3, text: 'Plano de Mídia — Lógica de Canais' },
        {
          type: 'list',
          items: [
            'Google Ads — intenção de compra, cliente já buscando. Ideal para serviço urgente',
            'Instagram Ads — descoberta e relacionamento. Ideal para produto visual',
            'YouTube — aprofundamento. Ideal para solução complexa',
            'WhatsApp — conversão e fechamento. Canal de decisão, não de descoberta',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Antes de escalar, valide. Um teste de 7-14 dias com orçamento mínimo revela qual abordagem funciona antes de comprometer verba maior.' },
        {
          type: 'table',
          headers: ['Canal', 'Produto / Oferta', 'Verba', 'Meta', 'Teste'],
          rows: [
            ['Google Ads', 'Serviço principal (alta intenção)', 'R$ 3.000/mês', '100 leads/mês, CPL até R$30', '3 palavras-chave + 2 anúncios'],
            ['Instagram Ads', 'Produto de entrada', 'R$ 2.000/mês', '150 leads/mês', '3 criativos (vídeo x imagem x carrossel)'],
            ['Conteúdo Orgânico', 'Autoridade + relacionamento', '—', 'Crescimento de audiência + leads indiretos', 'Testar formatos'],
            ['YouTube', 'Topo e meio de funil', 'R$ 500/mês', 'Aumentar atenção e confiança', 'Testar temas'],
            ['WhatsApp (automação)', 'Follow-up e conversão', '—', '+20% conversão', 'Testar mensagens'],
          ],
        },

        { type: 'heading', level: 3, text: 'IA nos Anúncios e Tráfego Pago' },
        { type: 'paragraph', text: 'Anúncio que não converte é dinheiro queimado. A principal causa de anúncio ruim não é orçamento — é mensagem. Com IA, é possível criar, testar e otimizar copies com velocidade que o processo manual nunca conseguiria.' },
        {
          type: 'table',
          headers: ['Aplicação', 'Como usar', 'Impacto'],
          rows: [
            ['Copies para Meta Ads', '5 versões com ganchos diferentes', 'Variações para A/B sem custo de redação'],
            ['Headlines Google Ads', '15 variações para o mesmo grupo', 'Cobertura de mais intenções de busca'],
            ['Descrições', 'Foco em benefício, diferencial, CTA por segmentação', 'Mensagem certa para cada audiência'],
            ['Criativos visuais', 'Canva IA e DALL-E sem designer', 'Velocidade multiplicada'],
            ['Análise de resultados', 'Cole métricas, peça interpretação', 'Decisões mais rápidas'],
            ['Palavras-chave', 'IA sugere por intenção, negativações, long tail', 'Menor CPC e maior relevância'],
            ['Copy de landing page', 'Texto alinhado ao anúncio', 'Maior conversão do tráfego'],
          ],
        },

        { type: 'heading', level: 3, text: 'Processo de Anúncio com IA — 7 Passos' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Defina o objetivo — lead, venda, visita, cadastro? Seja específico',
            'Descreva o público — ICP detalhado: dor, busca, barreira',
            'Gere 5 versões de copy — ganchos: dor, resultado, prova social, urgência, curiosidade',
            'Gere criativos visuais — Canva IA ou DALL-E',
            'Suba e teste — em paralelo, orçamento mínimo por 3-5 dias',
            'Analise com IA — cole métricas e peça interpretação + próxima ação',
            'Escale o que funciona — aumente orçamento da versão vencedora, pause as que não performam',
          ],
        },

        { type: 'activity', activity_key: 'mkt-bloco-4-canais-midia' },
        { type: 'activity', activity_key: 'mkt-bloco-4-ia-anuncios' },
      ],
    },

    // ─── BLOCO 5 ─────────────────────────────────────
    {
      id: 5,
      title: 'Captação e Nutrição de Leads',
      description: '4 pilares de conteúdo, isca digital, trilhas, oferta irresistível e omnichannel — o sistema que captura e converte.',
      blocks: [
        { type: 'paragraph', text: 'Conteúdo é o que sustenta a comunicação ao longo do tempo. Ele educa, gera valor, reduz objeções e constrói autoridade antes mesmo do contato comercial. Diferente do anúncio, que para quando o investimento acaba, o conteúdo continua gerando resultado.' },

        { type: 'heading', level: 3, text: 'Os 4 Pilares do Conteúdo' },
        {
          type: 'table',
          headers: ['Pilar', 'Objetivo', 'Formato', '%'],
          rows: [
            ['Educativo', 'Explica o problema antes de falar da solução', 'Carrossel, artigo, vídeo', '35%'],
            ['Autoridade', 'Mostra método, visão de mercado, bastidores', 'Vídeo de opinião, case', '30%'],
            ['Prova Social', 'Valida com evidência — depoimentos, resultados', 'Print, vídeo cliente, números', '20%'],
            ['Conversão', 'Direciona para ação — oferta, diagnóstico', 'CTA direto, post de oferta', '15%'],
          ],
        },

        { type: 'heading', level: 3, text: 'Isca Digital vs. Oferta Direta' },
        {
          type: 'list',
          items: [
            'Isca digital (meio de funil) — ebook, aula, checklist, diagnóstico, quiz. Educa e prepara o lead. Após captura, entra em trilha de nutrição',
            'Oferta direta (fundo de funil) — cupom, orçamento, agendamento, trial. Converte leads que já estão prontos. Nutrição comercial focada em decisão',
          ],
        },

        { type: 'heading', level: 3, text: 'Trilha de Nutrição — Isca Digital (7 e-mails)' },
        {
          type: 'list',
          ordered: true,
          items: [
            'E-mail 1 — entrega da isca (link de acesso)',
            'E-mail 2 — apresentação da empresa e solução',
            'E-mail 3 — conteúdo educativo (artigo ou insight)',
            'E-mail 4 — vídeo explicativo',
            'E-mail 5 — case de sucesso / prova social',
            'E-mail 6 — comparação ou quebra de objeção',
            'E-mail 7 — convite para ação (orçamento, contato)',
          ],
        },

        { type: 'heading', level: 3, text: 'Trilha 2 — Oferta Direta (conversão → fechamento)' },
        {
          type: 'list',
          ordered: true,
          items: [
            'E-mail 1 — acesso à oferta',
            'E-mail 2 — reforço da oferta (lembrete)',
            'E-mail 3 — benefício + diferenciais',
            'E-mail 4 — prova social',
            'E-mail 5 — escassez (prazo acabando)',
            'E-mail 6 — última chamada',
            'E-mail 7 — alternativa (isca para quem não comprou)',
          ],
        },

        { type: 'heading', level: 3, text: 'Oferta Irresistível' },
        { type: 'paragraph', text: 'Uma oferta não é o seu produto. É Produto + Bônus + Garantia + Escassez. A diferença entre comum e irresistível está na percepção de valor — o cliente precisa sentir que está recebendo mais do que está pagando, com o menor risco possível.' },
        {
          type: 'list',
          items: [
            'Ancoragem — mostre quanto custaria resolver sozinho ou com concorrente antes do seu preço',
            'Bônus Estratégicos — ofereça algo que cure a próxima dor. Mais valioso na percepção do que custa na entrega',
            'Redução de Risco — inverta com garantias fortes. O cliente sente que o único risco é NÃO comprar',
            'Escassez real — limite de vagas, prazo ou condição. Quando genuína, acelera a decisão',
          ],
        },

        { type: 'heading', level: 3, text: 'Omnichannel — Todos os Canais Conversando' },
        { type: 'callout', variant: 'highlight', text: 'Omnichannel não é ter vários canais. É fazer todos os canais conversarem como um só — para que o cliente nunca precise começar do zero.' },
        {
          type: 'table',
          headers: ['Problema', 'Como o Omnichannel resolve'],
          rows: [
            ['Lead migra de Instagram para WhatsApp e repete tudo', 'Histórico único — atendente vê contexto de qualquer canal'],
            ['Marketing não sabe quais leads fecharam', 'Integração CRM + canais — rastreamento anúncio → fechamento'],
            ['Cliente recebe comunicação diferente por canal', 'Gestão centralizada — mesma voz, mesmo tom'],
            ['Leads fora do horário ficam sem resposta', 'Automação 24h — resposta imediata independente do canal'],
            ['Equipe perde tempo alternando entre apps', 'Inbox unificado — todas as conversas em uma tela'],
          ],
        },
        {
          type: 'list',
          items: [
            'Gestão centralizada de mensagens — WhatsApp, Instagram, site, e-mail em um lugar',
            'Integração entre canais — atendimento continua de onde parou',
            'Histórico único do cliente — todas as interações em um perfil',
            'Velocidade de resposta — aumenta diretamente a chance de conversão',
          ],
        },

        { type: 'heading', level: 3, text: 'Como Estruturar o Omnichannel em 4 Etapas' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Mapeie todos os canais ativos — identifique os de maior volume',
            'Centralize o atendimento em uma plataforma que unifique as mensagens',
            'Conecte ao CRM — cada lead aparece no CRM com origem e histórico',
            'Automatize o primeiro contato — nenhum lead fica sem resposta',
          ],
        },

        { type: 'activity', activity_key: 'mkt-bloco-5-stack-marketing' },
        { type: 'activity', activity_key: 'mkt-bloco-5-email-nutricao' },
        { type: 'activity', activity_key: 'mkt-bloco-5-isca-digital' },

        { type: 'heading', level: 3, text: 'Gere sua oferta irresistível' },
        { type: 'paragraph', text: 'Preencha produto, público, dor, transformação, objeção e preço. O Maestro devolve a oferta empacotada no formato value stack: headline + sub, bullets de valor, bônus, garantia reversa, ancoragem de preço e uma cópia de página pronta para publicar.' },
        { type: 'activity', activity_key: 'mkt-bloco-5-oferta-irresistivel' },
      ],
    },

    // ─── BLOCO 6 ─────────────────────────────────────
    // ─── BLOCO 6 ─────────────────────────────────────
    {
      id: 6,
      title: 'Growth Marketing — A Ciência do Crescimento',
      description: 'Sprints, Framework ICE, a Regra do 1% e a lógica de escala. Transformar o funil em estrutura viva.',
      blocks: [
        { type: 'paragraph', text: 'Enquanto o marketing tradicional foca em grandes campanhas e intuição, o Growth foca em experimentos rápidos e análise de dados para descobrir o que realmente move o ponteiro do faturamento. O foco é transformar o funil em estrutura viva, que melhora a cada semana.' },
        { type: 'callout', variant: 'highlight', text: 'Growth não é um departamento — é uma mentalidade. É a diferença entre empresas que testam continuamente e as que repetem o mesmo playbook até parar de funcionar. No Growth, nenhuma estratégia é permanente — tudo é hipótese até ser validado com dados.' },

        { type: 'heading', level: 3, text: 'Testes Rápidos — Cultura de Sprints' },
        { type: 'paragraph', text: 'A maioria das empresas morre tentando acertar "a grande ideia" de uma vez. No Growth, a estratégia é quebrada em pequenos testes semanais — Sprints. Cada um tem hipótese, execução e análise.' },
        {
          type: 'list',
          items: [
            'O que testar — título de anúncio, script de WhatsApp, cor de botão, oferta de bônus, gancho de conteúdo',
            'Lógica — Hipótese → Execução → Análise → Escalar ou Mudar',
            'Foco no gargalo real — se tem muito lead mas ninguém agenda, o teste é no script do SDR, não no anúncio',
          ],
        },

        { type: 'heading', level: 3, text: 'Framework ICE — Priorização' },
        {
          type: 'list',
          items: [
            'Impact (Impacto) — se funcionar, qual o impacto? Nota 1–10',
            'Confidence (Confiança) — qual a confiança de que vai funcionar? Nota 1–10',
            'Ease (Facilidade) — quão fácil e barato? Nota 1–10',
          ],
        },
        { type: 'paragraph', text: 'Priorize os testes com maior pontuação ICE. Essa ordem garante maior potencial de retorno com menor esforço.' },

        { type: 'heading', level: 3, text: 'A Regra do 1% — Efeito Composto' },
        { type: 'callout', variant: 'info', text: 'Se você melhorar 1% a taxa de abertura de e-mails, 1% a conversão de leads e 1% o ticket médio, o resultado final não é +3% — é efeito composto que pode dobrar o lucro ao longo do tempo. Não é soma, é multiplicação.' },
        { type: 'paragraph', text: 'A Regra do 1% é a antítese do "grande lançamento". Em vez de esperar pelo momento perfeito para uma grande ação, o Growth melhora 1% todo dia — e deixa o tempo e o efeito composto fazer o trabalho.' },

        { type: 'heading', level: 3, text: 'Escala — Depois da Validação, Nunca Antes' },
        {
          type: 'list',
          items: [
            'Horizontal — explorar novos canais. Se Instagram saturou, abrir Google Ads',
            'Vertical — aumentar investimento onde o ROI está positivo',
          ],
        },
        { type: 'heading', level: 4, text: 'Sinais de que é hora de escalar' },
        {
          type: 'list',
          items: [
            'O CPL se estabilizou em nível aceitável por 2 semanas consecutivas',
            'A taxa de conversão do canal está consistente',
            'O volume atual está gerando resultado previsível e sustentável',
            'O time consegue absorver mais leads sem perder qualidade',
          ],
        },

      ],
    },

    // ─── BLOCO 7 ─────────────────────────────────────
    {
      id: 7,
      title: 'Monitoramento de Marketing',
      description: 'Métrica vs. Indicador vs. Meta, a planilha de indicadores e as rotinas diária/semanal/mensal.',
      blocks: [
        { type: 'callout', variant: 'warning', text: 'Marketing sem monitoramento vira tentativa — e tentativa custa caro. Quando a empresa não acompanha, continua investindo em ações que não performam, deixa de escalar o que funciona e perde tempo ajustando o que não é prioridade.' },
        { type: 'paragraph', text: 'O monitoramento transforma marketing em gestão: identifica padrões, entende quais canais geram resultado real, ajusta campanhas com rapidez e toma decisões por evidência, não percepção. O empresário que monitora deixa de decidir por intuição — e essa mudança sozinha melhora significativamente o retorno do investimento.' },

        { type: 'heading', level: 3, text: 'Métrica vs. Indicador vs. Meta' },
        {
          type: 'table',
          headers: ['Conceito', 'O que é', 'Exemplo'],
          rows: [
            ['Métrica', 'Dado bruto — o que aconteceu', 'Geramos 300 leads este mês'],
            ['Indicador (KPI)', 'Métrica interpretada — se está bom ou ruim', 'Conversão 12% — abaixo da meta de 18%'],
            ['Meta', 'Onde quer chegar — prazo e número', 'Aumentar conversão de 12% para 18% em 4 meses'],
          ],
        },

        { type: 'heading', level: 3, text: 'Planilha de Indicadores' },
        {
          type: 'table',
          headers: ['Indicador', 'Frequência', 'Alerta se'],
          rows: [
            ['Alcance', 'Semanal', 'Queda de >20% vs. semana anterior'],
            ['Tráfego', 'Semanal', 'Abaixo da média das últimas 4 semanas'],
            ['Leads gerados', 'Diário/Semanal', 'Abaixo da meta mensal projetada'],
            ['CPL', 'Semanal', 'Acima do CPL máximo definido'],
            ['Taxa visitante → lead', 'Semanal', 'Abaixo de 2% em landing pages'],
            ['Origem dos leads', 'Mensal', 'Canal com queda significativa'],
            ['Engajamento', 'Semanal', 'Abaixo de 3% no Instagram'],
            ['Taxa lead → cliente', 'Mensal', 'Abaixo da meta de conversão'],
            ['CAC', 'Mensal', 'Acima de LTV ÷ 3 (regra de sustentabilidade)'],
          ],
        },

        { type: 'heading', level: 3, text: 'Rotinas de Acompanhamento' },
        {
          type: 'table',
          headers: ['Reunião', 'Frequência', 'Participantes', 'Duração', 'Pauta'],
          rows: [
            ['Operacional', 'Diária', 'Time de marketing', '15 min', 'Leads do dia, campanhas ativas, anomalias'],
            ['Performance', 'Semanal', 'Gestor + time', '45 min', 'Resultados, ajustes, qualidade de leads'],
            ['Estratégica', 'Mensal', 'Empresário + gestor', '60 min', 'ROI por canal, metas, próximo mês'],
            ['Integração', 'Quinzenal', 'Marketing + Vendas', '30 min', 'Qualidade de leads, alinhamento, feedback'],
          ],
        },

        { type: 'activity', activity_key: 'mkt-bloco-7-dashboard' },

        { type: 'callout', variant: 'highlight', text: 'O empresário que domina o sistema de Marketing sai do campo da atividade e entra no campo do resultado. Com metas claras, processos definidos, monitoramento constante e IA como aceleradora, o crescimento deixa de ser esforço e passa a ser sistema.' },
      ],
    },
/*  --ocultado temporariamente para o evento Turbo
    // ─── BLOCO 8 ─────────────────────────────────────
    {
      id: 8,
      title: 'CAC e LTV — O Jogo do Longo Prazo',
      description: 'Os 2 números que separam negócio sustentável de queima de capital: quanto custa adquirir 1 cliente e quanto cada cliente gera ao longo da vida.',
      // Oculto temporariamente a pedido do time — conteúdo e atividades
      // permanecem intactos; basta remover `hidden` para reexibir.
      hidden: true,
      blocks: [
        { type: 'paragraph', text: 'Empresário que olha só faturamento bruto não sabe se está ganhando ou perdendo dinheiro a cada venda. Os 2 números que separam negócio sustentável de queima de capital são: CAC (quanto custa adquirir 1 cliente) e LTV (quanto 1 cliente gera ao longo da vida).' },

        { type: 'heading', level: 3, text: 'CAC — Custo de Aquisição de Clientes' },
        { type: 'callout', variant: 'info', text: 'CAC = (Investimento em Marketing + Vendas no período) ÷ Número de novos clientes no período' },
        { type: 'example', title: 'Exemplo', text: 'Investiu R$ 50.000 em marketing+comercial em 1 mês, fechou 25 clientes novos. CAC = R$ 50.000 / 25 = R$ 2.000.' },

        { type: 'heading', level: 3, text: 'LTV — Lifetime Value' },
        { type: 'callout', variant: 'info', text: 'LTV = Ticket médio × Frequência de compra (por ano) × Duração média de relacionamento (em anos)' },
        { type: 'example', title: 'Exemplo SaaS', text: 'Mensalidade R$ 500, 12 vezes por ano, cliente fica 3 anos em média. LTV = R$ 500 × 12 × 3 = R$ 18.000.' },
        { type: 'example', title: 'Exemplo serviço B2B', text: 'Projeto de R$ 80.000, cliente compra 1× por ano, fica 2 anos em média. LTV = R$ 80.000 × 1 × 2 = R$ 160.000.' },

        { type: 'heading', level: 3, text: 'A Razão LTV : CAC — O Termômetro do Negócio' },
        {
          type: 'table',
          headers: ['Razão LTV : CAC', 'Significado', 'Ação'],
          rows: [
            ['< 1 : 1', 'Cada cliente gera menos do que custa adquirir. Empresa quebra cedo.', 'Pare de investir em aquisição. Foco em retenção e ticket médio.'],
            ['1 : 1 até 3 : 1', 'Margem apertada. Sobrevive, não cresce.', 'Ataque o numerador (LTV) e o denominador (CAC) em paralelo.'],
            ['3 : 1 ou mais', 'Saudável. Margem para crescer.', 'Acelere aquisição. Mais investimento gera mais retorno.'],
            ['5 : 1 ou mais', 'Excelente. Possível indicar subinvestimento em marketing.', 'Considere aumentar agressivamente o investimento em aquisição.'],
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'Tempo de payback do CAC (quantos meses para o cliente "pagar" o CAC) é métrica complementar. Saudável: CAC pago em < 12 meses para B2B; < 6 meses para B2C.' },

        { type: 'heading', level: 3, text: 'Calcule seus indicadores reais' },
        { type: 'paragraph', text: 'Preencha investimento, novos clientes, ticket médio, frequência e duração do relacionamento. O Maestro calcula CAC, LTV e a razão LTV:CAC, posiciona seu negócio na faixa correta da tabela e registra a implicação prática para a operação.' },
        { type: 'activity', activity_key: 'mkt-bloco-8-cac-ltv' },
      ],
    },
*/
  ],
};
