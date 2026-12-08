import type { ProgramDay } from './types';

// Atlas Day 2 — Marketing e Vendas. Modules group related activities with
// the full Maestro explanatory content (paragraphs, tables, callouts) so
// each module reads like its source Maestro bloco. Order mirrors the
// program shape defined by the Focus product side.
//
// UI styling for this day inherits Maestro tokens via the `maestro-theme
// dark` wrapper applied in AtlasBlockContent + AtlasDashboard when
// day.day === 2.

export const marketingVendas: ProgramDay = {
  day: 2,
  title: 'Maestro',
  subtitle: 'Marca, propósito, cliente ideal e sistema comercial',
  description:
    'Quatro módulos do Maestro embarcados no Focus: Branding, MVV, ICP+Jornada e Sistema Comercial.',
  tabLabel: 'Maestro',
  heroDescription:
    'Marca, propósito, cliente ideal e o sistema comercial que sustenta tudo. Quatro módulos guiados, com as atividades do Maestro rodando dentro do Atlas.',
  horario: 'A seu ritmo',
  foco: 'Branding, ICP e sistema comercial',
  available: true,
  modules: [
    { id: 1, title: 'Marca e Posicionamento', topics: ['Iceberg da marca', '9 elementos', 'Análise competitiva', 'Pesquisa de percepção', 'Framework de posicionamento', '5 formas de diferenciação'] },
    { id: 2, title: 'MVV + Promessa de Marca', topics: ['Missão', 'Visão', 'Valores', 'Golden Circle', 'Brand Story'] },
    { id: 3, title: 'ICP + Personas + Jornada do Cliente', topics: ['ICP', 'Persona', 'Touch Points', 'LTV', 'Jornada do Cliente', 'Ações de Branding'] },
    { id: 4, title: 'Sistema Comercial', topics: ['Consciência comercial', 'Organograma', 'Stack de tecnologia', 'Mapa de objeções', 'SLA marketing↔vendas', 'Churn e retenção'] },
  ],
  blocos: [
    // ═══════════════════════════════════════════════════════════════
    // MÓDULO 1 · MARCA E POSICIONAMENTO
    // (Maestro Branding bloco 2 + bloco 4)
    // ═══════════════════════════════════════════════════════════════
    {
      id: 1,
      title: 'Marca e Posicionamento',
      description: 'O Iceberg da marca, os 9 elementos fundamentais e o framework de posicionamento em 6 etapas. 2 atividades com Maestro.',
      blocks: [
        { type: 'paragraph', text: 'Branding é a forma como o mercado percebe sua empresa. Não é logotipo, não é cor, não é slogan. É o conjunto de sinais que fazem o cliente confiar, lembrar e escolher você antes mesmo de comparar preço.' },
        { type: 'callout', variant: 'highlight', text: 'Branding não é o que você fala sobre si mesmo. É o que o mercado sente quando pensa em você.' },

        { type: 'heading', level: 3, text: 'O Iceberg do Branding' },
        { type: 'paragraph', text: 'A maioria das empresas investe apenas no que está acima da superfície — a ponta do iceberg. Mas é o que está abaixo que sustenta tudo, que cria a diferença real e que nenhum concorrente consegue copiar rapidamente.' },
        {
          type: 'iceberg',
          visible: {
            label: 'Acima da superfície',
            percentage: '20%',
            description: 'O que o mercado vê — a ponta que chama atenção.',
            items: ['Logo', 'Fontes', 'Cores', 'Embalagens', 'Website', 'Redes sociais', 'Materiais de marketing'],
          },
          hidden: {
            label: 'Abaixo da superfície',
            percentage: '80%',
            description: 'O que sustenta a percepção — o que nenhum concorrente copia rápido.',
            items: ['Pesquisa', 'Oferta', 'Diferenciação', 'Personas', 'História', 'Exposição', 'Tom de voz', 'Missão', 'Visão', 'Valores'],
          },
        },

        { type: 'heading', level: 3, text: 'Os 9 Elementos Fundamentais' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Propósito — por que sua empresa existe além do lucro? É o norte permanente, não muda com tendências',
            'Visão — onde você quer chegar em 5-10 anos? Específica, inspiradora, temporal',
            'Missão — o que você faz, para quem e como? Opera o propósito no presente',
            'Valores — quais princípios guiam cada decisão? Filtro ético e cultural',
            'Posicionamento — qual espaço único você ocupa na mente do cliente? Escolha — para quem você é e não é',
            'Personalidade — se a marca fosse uma pessoa, quem seria? 5 adjetivos que tornam a comunicação reconhecível',
            'Tom de voz — como a marca fala, escreve, se comunica? Expressão verbal da personalidade',
            'Identidade visual — logo, cores, tipografia. Traduz a marca para linguagem visual',
            'Experiência de marca — cada ponto de contato reforça ou destrói. Soma de todas as interações',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Sem estratégia, você paga para existir. Com estratégia, o mercado puxa você.' },
        { type: 'activity', activity_key: 'bloco-2-iceberg-mapping' },

        { type: 'heading', level: 3, text: 'Posicionamento Estratégico' },
        { type: 'paragraph', text: 'Posicionamento não é o que você decide ser — é o espaço que você ocupa na mente do cliente. Esse espaço é conquistado com base em dados reais do mercado, da concorrência e do público. Sem pesquisa, é chute. Com pesquisa, é estratégia.' },

        { type: 'heading', level: 3, text: 'Análise Competitiva' },
        { type: 'paragraph', text: 'Entender a concorrência não é para copiá-la — é para encontrar os espaços que ela não ocupa. Analise ao menos 5 concorrentes diretos:' },
        {
          type: 'list',
          items: [
            'Como eles se posicionam? Qual linguagem? Quais promessas?',
            'Onde estão as lacunas? O que nenhum entrega com excelência?',
            'Quais pontos fortes deles você precisa superar?',
            'Ferramentas: análise de redes, Google Reviews, site, anúncios ativos',
          ],
        },

        { type: 'heading', level: 3, text: 'Pesquisa de Percepção com Clientes' },
        { type: 'paragraph', text: 'Ligue para 5-10 clientes ativos. As respostas revelarão o posicionamento real da marca — não o desejado.' },
        {
          type: 'table',
          headers: ['Pergunta', 'O que revela'],
          rows: [
            ['Como descreveria nossa empresa em 3 palavras?', 'A percepção real — o que fica na mente do cliente'],
            ['Por que nos escolheu e não o concorrente?', 'O real diferencial percebido — pode surpreender'],
            ['O que mais valoriza no que entregamos?', 'Atributos-base do posicionamento'],
            ['O que poderia ser melhor?', 'Gaps críticos de experiência'],
            ['Para quem indicaria nossa empresa?', 'Perfil do ICP na visão de quem já comprou'],
          ],
        },

        { type: 'heading', level: 3, text: 'Framework de Posicionamento (6 Etapas)' },
        {
          type: 'table',
          headers: ['Componente', 'Pergunta', 'Exemplo'],
          rows: [
            ['Para...', 'Qual público-alvo?', 'Donos de empresas'],
            ['Que precisa de...', 'Qual necessidade central?', 'Estruturar crescimento comercial com previsibilidade'],
            ['[Sua marca] é...', 'Qual categoria?', 'A BRL Educação é uma formação prática de gestão'],
            ['Que oferece...', 'Qual benefício diferenciado?', 'Método integrado de marketing, vendas e gestão'],
            ['Diferente de...', 'De quais concorrentes?', 'Consultorias tradicionais ou cursos genéricos'],
            ['Porque...', 'Qual razão para acreditar?', 'Combina frameworks validados com execução imediata'],
          ],
        },
        { type: 'callout', variant: 'info', text: 'Declaração de posicionamento não é slogan. É a âncora interna que orienta toda a comunicação, o produto e a experiência da marca.' },
        { type: 'activity', activity_key: 'bloco-4-posicionamento' },

      ],
    },

    // ═══════════════════════════════════════════════════════════════
    // MÓDULO 2 · MVV + PROMESSA DE MARCA
    // (Maestro Branding bloco 3 + Brand Story de bloco 5; sem tom de voz/personalidade)
    // ═══════════════════════════════════════════════════════════════
    {
      id: 2,
      title: 'MVV + Promessa de Marca',
      description: 'Missão, Visão, Valores e a narrativa que carrega tudo isso para o mundo. 4 atividades com Maestro.',
      blocks: [
        { type: 'heading', level: 3, text: 'Propósito e Identidade' },
        { type: 'paragraph', text: 'O propósito é o ponto de partida do crescimento. Define por que o negócio existe além de vender — e, principalmente, orienta como ele cresce. Não se trata de discurso institucional, mas de critério prático de decisão.' },
        { type: 'paragraph', text: 'Quando o propósito está claro, ele baliza escolhas estratégicas: quais produtos ou serviços oferecer, quais clientes priorizar, como se comunicar. Sem essa clareza, o negócio cresce desorganizado — aceita qualquer demanda, perde consistência.' },

        { type: 'heading', level: 3, text: 'Construindo a Missão' },
        { type: 'paragraph', text: 'A missão responde: o que fazemos, para quem e como? Seja específico — missão genérica não orienta nada.' },
        {
          type: 'table',
          headers: ['Componente', 'Pergunta', 'Exemplo'],
          rows: [
            ['O que faz', 'Qual transformação você provoca?', 'Formamos empresários em gestão comercial'],
            ['Para quem', 'Para qual público específico?', 'Para donos de pequenas e médias empresas'],
            ['Como', 'Qual o diferencial do método?', 'Através de metodologia prática e imersiva'],
          ],
        },
        { type: 'activity', activity_key: 'bloco-3-missao' },

        { type: 'heading', level: 3, text: 'Construindo a Visão' },
        { type: 'paragraph', text: 'A visão deve ser: inspiradora (motiva), específica (orienta) e temporal (tem horizonte). Evite visões genéricas.' },
        {
          type: 'table',
          headers: ['Inspiradora', 'Específica', 'Temporal'],
          rows: [
            ['Motiva o time e o mercado', 'Orienta decisões práticas', 'Tem horizonte de tempo claro'],
          ],
        },
        {
          type: 'list',
          items: [
            'Genérica (evite): "Ser referência no mercado"',
            'Poderosa (use): "Ser a empresa que transformou a gestão comercial de 10.000 empresas brasileiras até 2030"',
          ],
        },
        { type: 'activity', activity_key: 'bloco-3-visao' },

        { type: 'heading', level: 3, text: 'Construindo os Valores' },
        { type: 'paragraph', text: 'Valores não são palavras bonitas — são comportamentos esperados. Para cada valor, defina o comportamento associado. Isso evita que fique apenas na parede e passe a orientar decisões reais.' },
        {
          type: 'table',
          headers: ['Valor', 'Comportamento Gerado', 'Como violá-lo seria detectado'],
          rows: [
            ['Honestidade', 'Falamos o que o cliente precisa ouvir, mesmo que seja difícil', 'Vendedor que omite riscos para fechar mais rápido'],
            ['Excelência', 'Entregamos além do contratado quando há oportunidade', 'Serviço entregue no mínimo aceitável para "cumprir prazo"'],
            ['Pertencimento', 'Cada cliente e colaborador se sente parte de algo maior', 'Pós-venda frio e transacional, sem relação humana'],
          ],
        },
        { type: 'activity', activity_key: 'bloco-3-valores' },


        { type: 'heading', level: 3, text: 'Narrativa e Storytelling Estratégico' },
        { type: 'paragraph', text: 'Posicionamento define onde você está. Narrativa define por que as pessoas deveriam se importar. Dados informam. Histórias transformam.' },
        { type: 'callout', variant: 'highlight', text: 'Propaganda é um encontro casual. Marketing é um namoro. Branding é um casamento.' },

        { type: 'heading', level: 4, text: 'Por que Histórias Vendem Mais que Argumentos' },
        { type: 'paragraph', text: 'Estudos de neurociência mostram que quando ouvimos dados, apenas áreas de processamento de linguagem se ativam no cérebro. Quando ouvimos uma história, áreas de sensação, emoção e experiência também se ativam — como se o cérebro vivesse a história em tempo real.' },
        { type: 'paragraph', text: 'Uma lista de benefícios informa. Uma história move. Quando o cliente se vê dentro da narrativa — reconhece seu problema, sua aspiração ou sua jornada — ele não está mais avaliando um produto. Está se identificando com uma marca.' },

        { type: 'heading', level: 4, text: 'Framework de Brand Story — 5 Elementos' },
        {
          type: 'list',
          ordered: true,
          items: [
            'A Origem — como e por que o negócio nasceu? Qual momento de decisão? Qual problema você viu que ninguém resolvia bem?',
            'O Problema — qual dor você resolve? Descreva como o cliente sente, não como você vê tecnicamente',
            'A Transformação — o que o cliente SE TORNA depois de trabalhar com você (não o que você entrega)',
            'A Prova — resultados, cases, depoimentos. Emoção abre a porta, prova fecha a venda',
            'O Futuro — para onde você leva seus clientes? Qual o mundo que sua marca ajuda a construir?',
          ],
        },
        {
          type: 'example',
          title: 'Exemplo — BRL Educação',
          text: 'Origem: empresários com potencial enorme travados por falta de método comercial. Problema: o dono sabe fazer o produto mas não sabe vender com consistência — depende de indicação ou de "vendedor bom". Transformação: de empresário refém da operação para estrategista com sistema previsível. Prova: mais de X empresários que saíram da imprevisibilidade. Futuro: um Brasil com mais empresários que crescem com método, impactam famílias e geram empregos de qualidade.',
        },
        { type: 'activity', activity_key: 'bloco-5-brand-story' },
      ],
    },

    // ═══════════════════════════════════════════════════════════════
    // MÓDULO 3 · ICP + PERSONAS + JORNADA DO CLIENTE
    // (Vendas bloco 3 ICP + Persona + Branding bloco 6 + CAC/LTV + bloco 7)
    // ═══════════════════════════════════════════════════════════════
    {
      id: 3,
      title: 'ICP + Personas + Jornada do Cliente',
      description: 'Quem é o cliente, como ele decide e como você conduz a jornada que reforça a marca. 3 atividades com Maestro.',
      blocks: [
        // ─── ICP ───────────────────────────────────────────────────
        { type: 'heading', level: 3, text: 'ICP — Cliente Ideal' },
        { type: 'paragraph', text: 'O ICP define com precisão quem é o tipo de cliente que mais se beneficia da sua solução e, ao mesmo tempo, gera mais resultado para o seu negócio. Ele não representa "qualquer cliente que compra", mas aquele que se encaixa naturalmente na sua oferta, no seu modelo de entrega e no seu posicionamento.' },
        { type: 'callout', variant: 'info', text: 'O cliente ideal não é o cliente dos sonhos, é o cliente possível. É aquele que aceita sua proposta como ela é, porque ela já resolve o problema dele de forma adequada.' },

        { type: 'heading', level: 4, text: 'Cinco perguntas centrais do ICP' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Pode comprar? (capacidade financeira e hábito de consumo)',
            'Pode decidir? (autonomia ou influência de terceiros)',
            'Precisa de fato? (dor real e nível de consciência)',
            'Está no momento certo? (urgência e gatilho de compra)',
            'Vai se adaptar bem? (aderência à solução e potencial de continuidade)',
          ],
        },
        { type: 'paragraph', text: 'Além disso, é fundamental mapear as principais objeções e barreiras, como experiências negativas anteriores, dificuldade de mudança ou necessidade de validação externa.' },
        { type: 'activity', activity_key: 'vendas-bloco-3-icp' },

        // ─── Jornada do Cliente ────────────────────────────────────
        { type: 'heading', level: 3, text: 'Jornada do Cliente' },
        { type: 'paragraph', text: 'A jornada do cliente reúne os momentos críticos em que a percepção da marca é construída ou destruída. Cada etapa exige uma garantia diferente — e a regra do primeiro e do último contato manda.' },
        {
          type: 'table',
          headers: ['Momento', 'O que o cliente sente', 'O que garantir'],
          rows: [
            ['Descoberta', 'Curiosidade, ceticismo, comparação', 'Clareza de posicionamento, prova social visível'],
            ['Primeiro contato', 'Expectativa, julgamento inicial', 'Rapidez, acolhimento, profissionalismo'],
            ['Durante a compra', 'Ansiedade, busca por segurança', 'Transparência, processo claro, confirmação'],
            ['Entrega', 'Antecipação vs. promessa', 'Superar expectativa — entregar o prometido + algo inesperado'],
            ['Pós-venda', 'Satisfação ou decepção', 'Check, abertura para retorno, continuidade natural'],
          ],
        },
        { type: 'callout', variant: 'info', text: 'Regra do primeiro e último contato: as duas impressões mais duradouras são sempre a primeira e a última. Cuide especialmente da entrada (onboarding) e da saída (pós-venda).' },
        { type: 'activity', activity_key: 'bloco-6-jornada-cliente' },

        // ─── Ações de Branding ─────────────────────────────────────
        { type: 'heading', level: 3, text: 'Ações de Branding' },
        { type: 'paragraph', text: 'Branding se constrói em cada ação de comunicação da empresa. As ações abaixo são os principais veículos para construir posicionamento, autoridade e percepção de marca ao longo do tempo — de forma consistente e estratégica.' },

        { type: 'heading', level: 4, text: 'Produção de Conteúdo Posicionado' },
        { type: 'paragraph', text: 'Conteúdo posicionado não é apenas publicar com frequência — é comunicar com intenção estratégica. Cada peça deve reforçar posicionamento, autoridade e valores da marca.' },
        {
          type: 'list',
          items: [
            'Educativo — explica o problema que você resolve antes de falar da solução',
            'Autoridade — mostra seu método, seu processo, sua visão de mercado',
            'Prova social — clientes, resultados, depoimentos, antes e depois',
            'Bastidores — humaniza a marca, mostra o que está por trás da entrega',
          ],
        },

        { type: 'heading', level: 4, text: 'Calendário de Conteúdo — 30 Dias' },
        { type: 'paragraph', text: 'O erro mais comum é a irregularidade. Um calendário simples resolve isso — não precisa ser complexo, precisa ser seguido.' },
        {
          type: 'table',
          headers: ['Semana', 'Segunda', 'Quarta', 'Sexta'],
          rows: [
            ['Semana 1', 'Autoridade: visão ou tendência', 'Educativo: desmistificar algo entendido errado', 'Prova social: case ou depoimento'],
            ['Semana 2', 'Bastidores: processo ou metodologia', 'Autoridade: opinião sobre tema polêmico', 'Oferta: convite para diagnóstico'],
            ['Semana 3', 'Educativo: passo a passo de problema comum', 'Bastidores: equipe, cultura ou decisão', 'Prova social: resultado com número concreto'],
            ['Semana 4', 'Autoridade: comparação ou análise crítica', 'Educativo: erro mais comum que vê nos clientes', 'Oferta: CTA direto com urgência'],
          ],
        },
        { type: 'activity', activity_key: 'bloco-7-calendario-conteudo' },

        { type: 'heading', level: 4, text: 'Collabs e Parcerias Estratégicas' },
        { type: 'paragraph', text: 'Parcerias ampliam o alcance da marca e transferem autoridade. Quando uma marca reconhecida valida a sua, o cliente que confia nela passa a considerar a sua.' },
        {
          type: 'table',
          headers: ['Tipo de Collab', 'Objetivo', 'Exemplo'],
          rows: [
            ['Co-produção de conteúdo', 'Alcance e autoridade compartilhados', 'Live com especialista complementar'],
            ['Parceria de oferta', 'Expansão de portfólio', 'Bundle: seu produto + produto parceiro'],
            ['Indicação mútua', 'Geração de leads qualificados', 'Acordo entre empresas que atendem o mesmo cliente'],
            ['Collab de evento', 'Visibilidade presencial', 'Co-realização de workshop ou palestra'],
          ],
        },
        { type: 'heading', level: 4, text: 'Critérios para Escolher Parceiros' },
        {
          type: 'list',
          items: [
            'Mesmo público-alvo, serviço ou produto complementar (não concorrente)',
            'Posicionamento compatível — a parceria reforça ou ao menos não contradiz',
            'Reputação positiva — parceiro com marca fraca pode prejudicar a sua',
            'Audiência ativa — mais engajada vale mais que maior audiência passiva',
          ],
        },

        { type: 'heading', level: 4, text: 'Eventos — Presença que Posiciona' },
        {
          type: 'list',
          items: [
            'Palestrante — posiciona o empresário como autoridade. Comece em eventos menores e locais — a maioria aceita propostas bem estruturadas',
            'Patrocínio — associa a marca a contextos de credibilidade. Avalie: o público do evento é o seu ICP?',
            'Eventos próprios — workshops, imersões, formações. Posicionam a empresa como produtora de conhecimento',
          ],
        },
        { type: 'heading', level: 4, text: 'Como Propor uma Palestra — Estrutura' },
        {
          type: 'list',
          items: [
            'Tema — problema específico que você resolve e que é relevante para o público',
            'Você — quem é, qual autoridade, qual resultado já gerou',
            'Formato — tempo necessário, materiais, dinâmica',
            'Valor para o organizador — por que seu conteúdo agrega ao evento',
          ],
        },

        { type: 'heading', level: 4, text: 'Assessoria de Imprensa' },
        { type: 'paragraph', text: 'Aparecer em veículos relevantes é construção de autoridade que nenhum anúncio compra — é conquistada, não paga. Um único artigo em um portal de referência pode gerar mais credibilidade que meses de conteúdo nas redes.' },
        {
          type: 'list',
          items: [
            'Participação em matérias e entrevistas em veículos relevantes',
            'Artigos de opinião em portais e blogs de referência do setor',
            'Construção de lista de jornalistas e editores que cobrem seu mercado',
            'Pautas que funcionam: tendências, dados inéditos, posição contrária ao senso comum, casos de transformação',
          ],
        },
      ],
    },

    // ═══════════════════════════════════════════════════════════════
    // MÓDULO 4 · SISTEMA COMERCIAL
    // (Maestro Vendas bloco 1, 2, 6, 8, 9 + Churn)
    // ═══════════════════════════════════════════════════════════════
    {
      id: 4,
      title: 'Sistema Comercial',
      description: 'Consciência comercial, organograma, stack de tecnologia e mapa de objeções. 4 atividades com Maestro.',
      blocks: [
        { type: 'paragraph', text: 'Vendas não acontecem por acaso, elas são resultado de um sistema inteligente que conecta o que você vende, como você se comunica, quem você atrai e o que você entrega. Sem essa clareza, o time comercial se perde em ações soltas, a liderança decide por achismo e o faturamento vira um gráfico de altos e baixos sem explicação.' },
        { type: 'callout', variant: 'highlight', text: 'Vendas precisam sair do campo do esforço e entrar no campo do controle.' },

        { type: 'heading', level: 3, text: 'Consciência Comercial — Em qual estágio sua empresa está?' },
        { type: 'paragraph', text: 'Antes de construir uma máquina de vendas, é preciso entender o terreno onde ela vai operar e em qual estágio da evolução das vendas seu negócio está. Os quatro grandes estágios:' },
        {
          type: 'table',
          headers: ['Estágio', 'Característica', 'Sinal típico'],
          rows: [
            ['Vendas 1.0 — Intuição e Insistência', 'Carisma e improviso. Sem dados, sem processo.', 'Tudo depende do "vendedor estrela"'],
            ['Vendas 2.0 — Processos e CRM', 'Planilhas, scripts, metas. Foco interno.', 'Cliente tratado como número, não protagonista'],
            ['Vendas 3.0 — Marketing e Conteúdo', 'Funis, nutrição, autoridade. Venda consultiva.', 'Atrai bem mas tem gargalo de conversão'],
            ['Vendas 4.0 — Tecnologia e Comportamento', 'IA, automações, CRMs inteligentes, personalização em tempo real.', 'Integra pessoas, processos e tecnologia'],
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'Negócios que ainda vendem com a lógica de 2010 perdem competitividade para quem já pensa como 2025. Hoje, vender é ciência aplicada.' },
        { type: 'paragraph', text: 'Responda 10 perguntas sobre o seu sistema comercial atual. O Maestro classifica sua empresa em Vendas 1.0, 2.0, 3.0 ou 4.0 e devolve os movimentos para avançar para o próximo estágio.' },
        { type: 'activity', activity_key: 'vendas-bloco-1-mapa-consciencia' },

        { type: 'heading', level: 3, text: 'Organograma Comercial — Quem faz o quê' },
        { type: 'paragraph', text: 'O papel do empresário não é vender no dia a dia, mas garantir que o sistema comercial funcione. Isso envolve acompanhar etapas, identificar gargalos e cobrar resultados com base em dados. E começa por uma pergunta básica: quem qualifica, quem fecha e quem cuida do pós-venda hoje?' },
        {
          type: 'list',
          items: [
            'Cargos sem nome viram gaps — alguém precisa carregar essa responsabilidade',
            'Nomes repetidos em vários cargos indicam acúmulo de função — risco de gargalo e burnout',
            'Funções compartilhadas entre marketing e vendas precisam estar documentadas — senão viram zona cinza',
          ],
        },
        { type: 'paragraph', text: 'Preencha os cargos do seu time comercial com os nomes responsáveis. O Maestro devolve a estrutura diagnosticada, o maior gargalo e — se o papel estiver vago ou acumulado — o cargo prioritário a contratar.' },
        { type: 'activity', activity_key: 'vendas-bloco-1-organograma' },

        { type: 'heading', level: 3, text: 'Meu Stack de Tecnologia — IA, CRM e Automação' },
        { type: 'paragraph', text: 'O tempo de resposta é um dos fatores mais críticos na conversão de leads. Empresas que respondem em até 5 minutos têm taxas de conversão muito superiores às que demoram horas ou dias. É aqui que a tecnologia transforma o atendimento — não substituindo o humano, mas garantindo que nenhum lead espere sem resposta.' },

        { type: 'heading', level: 4, text: 'O que um stack comercial moderno cobre' },
        {
          type: 'list',
          items: [
            'Resposta imediata (chatbot com IA no WhatsApp) — nenhum lead sem resposta, mesmo às 2h da manhã',
            'Qualificação inicial automatizada — vendedor recebe só leads com real potencial',
            'CRM com pipeline visual — todo lead em seu estágio, controle total das oportunidades',
            'Automação de follow-up — sequências de e-mail e WhatsApp por etapa do funil',
            'IA na análise — colar métricas no chat e receber interpretação + próxima ação',
            'Integração CRM ↔ marketing — leads chegam com origem, histórico e tags',
          ],
        },
        { type: 'heading', level: 4, text: 'CRMs Recomendados por Estágio' },
        {
          type: 'table',
          headers: ['Ferramenta', 'Perfil ideal', 'Destaque principal'],
          rows: [
            ['Pipedrive', 'Times de vendas que precisam de pipeline visual simples e eficiente', 'Interface mais intuitiva do mercado — foco em gestão visual do funil'],
            ['HubSpot', 'Empresas em crescimento que precisam de CRM + Marketing + Service integrados', 'Versão gratuita robusta — escala naturalmente conforme o negócio cresce'],
            ['CRM brasileiro com Marketing', 'Empresas BR que querem funil unificado MKT + Vendas', 'Automação nativa em PT-BR'],
          ],
        },
        { type: 'paragraph', text: 'Mapeie o stack atual do seu comercial. O Maestro identifica gaps (canais sem cobertura), redundâncias (ferramentas pagas duplicando função) e o próximo investimento de maior impacto.' },
        { type: 'activity', activity_key: 'vendas-bloco-6-stack-tecnologia' },

        { type: 'heading', level: 3, text: 'Mapa de Objeções' },
        { type: 'paragraph', text: 'Negociar não é "vencer" o cliente — é ajudá-lo a tomar a decisão que ele já sabe que precisa tomar, mas que o medo o impede. Para o empresário, dominar a negociação significa garantir que a margem de lucro não se perca em descontos desnecessários.' },
        {
          type: 'table',
          headers: ['Objeção', 'O que o cliente realmente diz', 'Estratégia de Resposta'],
          rows: [
            ['"Está caro"', 'Não vi valor suficiente para esse preço.', 'Isolamento: "Além do valor, existe algo mais que te impede de fechar? Se o preço for o que você espera, fechamos agora?"'],
            ['"Vou pensar"', 'Tenho medo de errar ou não é prioridade.', 'Urgência/Custo da Inércia: "O que exatamente você precisa avaliar? Cada dia sem essa solução custa X para você."'],
            ['"Falar com sócio/esposo"', 'Não tenho autoridade ou não estou convencido.', 'Inclusão: "O que você acha que ele(a) perguntaria que eu ainda não respondi? Quer que façamos uma breve call com os três?"'],
          ],
        },
        { type: 'paragraph', text: 'Liste as 3 objeções que você ouve com mais frequência. O Maestro decodifica o que o cliente realmente quer dizer, devolve a melhor resposta consultiva e as perguntas de quebra que abrem a conversa antes de responder.' },
        { type: 'activity', activity_key: 'vendas-bloco-6-mapa-objecoes' },

      ],
    },
  ],
};
