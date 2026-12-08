import type { ProgramDay } from './types';

export const branding: ProgramDay = {
  day: 2,
  title: 'Branding',
  subtitle: 'Identidade, Posicionamento e Percepção de Marca',
  description:
    'Por que branding é o ativo mais valioso do negócio: iceberg da marca, propósito, narrativa, marca pessoal e plano de 30 dias.',
  available: true,
  tabLabel: 'Branding',
  heroDescription:
    'A maioria dos empresários trata branding como custo opcional. Esse é o primeiro e mais custoso equívoco. Branding não é custo — é o motor estratégico que sustenta vendas, margem e previsibilidade. Sem ele, qualquer negócio vira commodity que só compete por preço.',
  horario: 'Carga horária ~10h',
  foco: 'Posicionamento e percepção de marca',
  modules: [
    { id: 1, title: 'Por que Branding É o Ativo Mais Valioso', topics: ['A armadilha da commodity', 'Brand equity e a matemática do ROI', 'Diagnóstico em 10 dimensões'] },
    { id: 2, title: 'O Iceberg da Marca — O que É Branding de Verdade', topics: ['Os 9 elementos fundamentais', 'Branding vs. Marketing', 'Mapeamento do iceberg da sua marca'] },
    { id: 3, title: 'Propósito e Identidade — A Base de Tudo', topics: ['Golden Circle', 'Missão, visão e valores na prática', '4 pilares da marca forte'] },
    { id: 4, title: 'Pesquisa e Posicionamento Estratégico', topics: ['Pesquisa de percepção com clientes', 'Framework de posicionamento em 6 etapas', '5 formas de diferenciação'] },
    { id: 5, title: 'Narrativa e Storytelling Estratégico', topics: ['Brand Story em 5 elementos', 'Tom de voz e personalidade', 'Vocabulário de marca'] },
    { id: 6, title: 'Identidade Visual e Experiência de Marca', topics: ['Psicologia das cores e tipografia', 'Touchpoints — 15 pontos de consistência', 'Jornada do cliente'] },
    { id: 7, title: 'Ações de Branding', topics: ['Conteúdo posicionado e calendário de 30 dias', 'Collabs e parcerias estratégicas', 'Eventos e assessoria de imprensa'] },
    { id: 8, title: 'Marca Pessoal do Empresário', topics: ['CPF valida CNPJ — ZMOT pessoal', 'Matriz de conteúdo 40/30/20/10', 'Rotina semanal sem sobrecarga'] },
    { id: 9, title: 'Branding + Vendas — A Integração que Multiplica', topics: ['Papel do branding em cada etapa do funil', 'Matemática: CAC, LTV e ciclo', 'Efeito composto ao longo do tempo'] },
    { id: 10, title: 'Plano de Implementação', topics: ['3 fases: Fundação, Ativação, Escala', 'OKRs de branding', 'Brand Book da sua empresa'] },
  ],
  blocos: [
    // ═══════════════════════════════════════════════════
    // BLOCO 1 — POR QUE BRANDING É O ATIVO MAIS VALIOSO
    // ═══════════════════════════════════════════════════
    {
      id: 1,
      title: 'Por que Branding É o Ativo Mais Valioso',
      description: 'A armadilha da commodity, brand equity, a matemática do ROI e o diagnóstico honesto da sua marca em 10 dimensões.',
      blocks: [
        { type: 'paragraph', text: 'A maioria dos empresários trata branding como um item opcional — algo para quando o negócio crescer, quando sobrar dinheiro. Esse é o primeiro e mais custoso equívoco. Branding não é custo — é o motor estratégico que sustenta vendas, margem e previsibilidade.' },

        { type: 'heading', level: 3, text: 'A Armadilha da Commodity' },
        { type: 'paragraph', text: 'Sem estratégia de branding, qualquer negócio entra no mercado como commodity. Commodity é quando o cliente não enxerga diferença entre você e o concorrente — e, sem diferença percebida, a única variável que resta é o preço.' },
        {
          type: 'list',
          items: [
            'O cliente não enxerga valor, só compara preço',
            'O tempo de decisão aumenta — você não ocupa posição clara na mente dele',
            'O CAC sobe: mais convencimento, mais mídia, mesma conversão',
            'Sua margem diminui — a única arma vira desconto',
            'Previsibilidade de receita desaparece — não existe marca, só transação',
          ],
        },
        { type: 'callout', variant: 'warning', text: 'Sem branding, você não compete por valor. Você compete por sobrevivência.' },

        { type: 'heading', level: 3, text: 'Sem Branding vs. Com Branding' },
        {
          type: 'table',
          headers: ['Sem Branding', 'Com Branding'],
          rows: [
            ['As pessoas não confiam', 'O mercado te puxa — você atrai em vez de perseguir'],
            ['As pessoas não lembram', 'O cliente já chega convencido — fricção reduzida'],
            ['As pessoas não retornam', 'CAC diminui — marca forte converte melhor e gera indicação'],
            ['Você persegue o cliente', 'O cliente te procura'],
            ['Desconto é a única alavanca', 'Valor percebido é a alavanca'],
          ],
        },

        { type: 'heading', level: 3, text: 'Brand Equity — O Valor Invisível' },
        { type: 'paragraph', text: 'Brand equity é o valor financeiro e estratégico que uma marca agrega ao negócio além dos seus ativos tangíveis. É o motivo pelo qual a Coca-Cola vale bilhões a mais do que suas fábricas, estoques e equipamentos. É o que faz um cliente pagar R$ 800 em um tênis Nike quando poderia comprar um equivalente funcional por R$ 150.' },
        { type: 'paragraph', text: 'Para empresas, brand equity se manifesta de formas práticas e mensuráveis:' },
        {
          type: 'list',
          items: [
            'Prêmio de preço — cobrar mais que a concorrência pelo mesmo nível de entrega funcional',
            'Preferência de compra — o cliente escolhe você antes de pesquisar alternativas',
            'Lealdade — o cliente não muda para o concorrente mesmo com desconto',
            'Capacidade de extensão — aceita novos produtos ou serviços da marca sem resistência',
            'Atração de talentos — profissionais bons preferem trabalhar em empresas com marca forte',
          ],
        },

        { type: 'heading', level: 3, text: 'A Matemática do Branding — ROI Real' },
        { type: 'paragraph', text: 'Branding tem retorno mensurável. Não em 30 dias — mas o custo de não investir aparece todos os dias: no desconto dado, no cliente perdido, na indicação que não veio.' },
        {
          type: 'table',
          headers: ['Cenário', 'Sem branding estruturado', 'Com branding estruturado'],
          rows: [
            ['CAC', 'Alto e crescente — depende de mídia paga', 'Cai ao longo do tempo — indicação e orgânico crescem'],
            ['Ciclo de venda', 'Longo — muita objeção, muito convencimento', 'Mais curto — cliente chega mais convencido'],
            ['Ticket médio', 'Pressionado — concorrência por preço', 'Sustentado ou crescente — valor percebido alto'],
            ['Taxa de indicação', 'Baixa — clientes não se identificam', 'Alta — clientes viram promotores espontâneos'],
            ['Margem', 'Comprimida por descontos', 'Preservada — menos negociação, mais valor'],
          ],
        },

        { type: 'heading', level: 3, text: 'Casos Reais — O que Marcas Fortes Fazem Diferente' },
        { type: 'paragraph', text: 'Nike não vende calçados — vende a crença de que "se você tem um corpo, você pode ser um atleta". Starbucks não vende café — vende um terceiro lugar entre casa e trabalho. Apple não vende tecnologia — vende identidade e pertencimento. Essas empresas constroem significado antes de oferecer o produto.' },
        { type: 'paragraph', text: 'Pequenos negócios que aplicam essa mesma lógica transformam sua posição no mercado: uma doceria que virou "experiências de afeto em forma de bolo" aumentou o ticket em 60%. Uma clínica nutricionista que passou a comunicar "cuidado humanizado" em vez de "tratamento dentário" reduziu CAC em 40%. Um contador que virou "parceiro de crescimento para empresas" triplicou o valor do contrato médio.' },
        { type: 'callout', variant: 'highlight', text: 'Marketing é um momento. Branding é uma memória.' },

        { type: 'activity', activity_key: 'bloco-2-audit-10-dimensoes' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 2 — O ICEBERG DA MARCA
    // ═══════════════════════════════════════════════════
    {
      id: 2,
      title: 'O Iceberg da Marca — O que É Branding de Verdade',
      description: 'Logo é design. Marca é significado. Os 9 elementos fundamentais e a diferença definitiva entre branding e marketing.',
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
            items: [
              'Logo',
              'Fontes',
              'Cores',
              'Embalagens',
              'Website',
              'Redes sociais',
              'Materiais de marketing',
            ],
          },
          hidden: {
            label: 'Abaixo da superfície',
            percentage: '80%',
            description: 'O que sustenta a percepção — o que nenhum concorrente copia rápido.',
            items: [
              'Pesquisa',
              'Oferta',
              'Diferenciação',
              'Personas',
              'História',
              'Exposição',
              'Tom de voz',
              'Missão',
              'Visão',
              'Valores',
            ],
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

        { type: 'heading', level: 3, text: 'Branding vs. Marketing — A Diferença Definitiva' },
        {
          type: 'table',
          headers: ['Marketing', 'Branding'],
          rows: [
            ['Promoção', 'Percepção'],
            ['Visibilidade', 'Emoção'],
            ['Atenção', 'Significado'],
            ['Engajamento', 'Confiança'],
            ['Te faz ser visto', 'Te faz ser escolhido'],
            ['Curto prazo', 'Longo prazo'],
            ['Marketing é ter seguidores', 'Branding é ter influência'],
            ['Marketing é chamar atenção', 'Branding é ser lembrado mesmo em silêncio'],
            ['Marketing é fazer o cliente comprar', 'Branding é fazer o cliente voltar, indicar e defender a marca'],
          ],
        },

        { type: 'activity', activity_key: 'bloco-2-iceberg-mapping' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 3 — PROPÓSITO E IDENTIDADE
    // ═══════════════════════════════════════════════════
    {
      id: 3,
      title: 'Propósito e Identidade — A Base de Tudo',
      description: 'Golden Circle, construção prática de Missão/Visão/Valores e os 4 pilares da marca forte.',
      blocks: [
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

        { type: 'heading', level: 3, text: 'Golden Circle (Simon Sinek)' },
        {
          type: 'table',
          headers: ['Nível', 'Pergunta', 'Exemplo'],
          rows: [
            ['O quê? (externo)', 'O que a empresa faz?', 'Oferecemos formações em gestão para empresários'],
            ['Como? (intermediário)', 'Como se destaca?', 'Método prático com aplicação imediata e acompanhamento estruturado'],
            ['Por quê? (centro)', 'Qual a missão?', 'Acreditamos que empresários com método mudam a realidade das famílias e comunidades'],
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'A maioria das empresas comunica de fora para dentro: O quê → Como → Por quê. Marcas que geram lealdade real comunicam de dentro para fora: Por quê → Como → O quê.' },
        { type: 'activity', activity_key: 'bloco-3-golden-circle' },

        { type: 'heading', level: 3, text: 'Os 4 Pilares da Marca Forte' },
        {
          type: 'table',
          headers: ['Pilar', 'O que define', 'Interseção gerada'],
          rows: [
            ['Público', 'Definir e entender profundamente o cliente ideal', 'Conectar — sua marca fala com quem importa'],
            ['História', 'Narrativa que gera conexão emocional autêntica', 'Emocionar — o cliente se vê na história'],
            ['Produto / Serviço', 'Oferta que atende e supera expectativas', 'Posicionar — o produto reforça o que a marca promete'],
            ['Personalidade', 'Identidade única, reconhecível e consistente', 'Aplicar — se manifesta em cada ponto de contato'],
          ],
        },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 4 — PESQUISA E POSICIONAMENTO
    // ═══════════════════════════════════════════════════
    {
      id: 4,
      title: 'Pesquisa e Posicionamento Estratégico',
      description: 'Pesquisa de percepção, ICP/persona/anti-persona, framework de 6 etapas e as 5 formas de diferenciação.',
      blocks: [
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

        { type: 'heading', level: 3, text: 'ICP, Persona e Anti-Persona' },
        { type: 'paragraph', text: 'ICP define quem tem perfil, capacidade financeira e necessidade real. Persona vai além — revela comportamento, motivação e linguagem. Anti-persona protege o negócio de clientes que consomem energia sem gerar resultado.' },
        {
          type: 'list',
          items: [
            'Persona — qual a maior dor? O que já tentou antes? O que diria sobre o problema? Quais palavras usa? Qual o gatilho de decisão?',
            'Anti-persona — não valoriza diferencial, decide só por preço, tem expectativa desalinhada, demanda customizações que comprometem, culpa a empresa pelos resultados',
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

        { type: 'heading', level: 3, text: 'As 5 Formas de Diferenciação' },
        {
          type: 'table',
          headers: ['Forma', 'Manifestação', 'Durabilidade'],
          rows: [
            ['Produto', 'Características, qualidade ou inovação superiores', 'Alta'],
            ['Serviço', 'Atendimento e experiência excepcionais', 'Alta — depende de cultura'],
            ['Experiência', 'Jornada completa do cliente', 'Muito alta — difícil replicar'],
            ['Marca', 'Identidade e significado que geram preferência', 'Muito alta — construída no tempo'],
            ['Preço', 'Ser a opção mais barata', 'Muito baixa — qualquer um copia amanhã'],
          ],
        },
        { type: 'callout', variant: 'warning', text: 'Preço é a PIOR forma de diferenciação. Construa diferenciação onde o concorrente não pode te copiar facilmente.' },
        { type: 'activity', activity_key: 'bloco-4-cinco-formas' },

      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 5 — NARRATIVA E STORYTELLING
    // ═══════════════════════════════════════════════════
    {
      id: 5,
      title: 'Narrativa e Storytelling Estratégico',
      description: 'Brand Story em 5 elementos, tom de voz, personalidade e vocabulário de marca.',
      blocks: [
        { type: 'paragraph', text: 'Posicionamento define onde você está. Narrativa define por que as pessoas deveriam se importar. Dados informam. Histórias transformam.' },
        { type: 'callout', variant: 'highlight', text: 'Propaganda é um encontro casual. Marketing é um namoro. Branding é um casamento.' },

        { type: 'heading', level: 3, text: 'Por que Histórias Vendem Mais que Argumentos' },
        { type: 'paragraph', text: 'Estudos de neurociência mostram que quando ouvimos dados, apenas áreas de processamento de linguagem se ativam no cérebro. Quando ouvimos uma história, áreas de sensação, emoção e experiência também se ativam — como se o cérebro vivesse a história em tempo real.' },
        { type: 'paragraph', text: 'Uma lista de benefícios informa. Uma história move. Quando o cliente se vê dentro da narrativa — reconhece seu problema, sua aspiração ou sua jornada — ele não está mais avaliando um produto. Está se identificando com uma marca.' },

        { type: 'heading', level: 3, text: 'Framework de Brand Story — 5 Elementos' },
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

        { type: 'heading', level: 3, text: 'Tom de Voz — 5 Dimensões' },
        { type: 'paragraph', text: 'Tom de voz é a personalidade expressa em palavras. Deve ser reconhecível em todos os canais e alinhado com posicionamento e valores.' },
        {
          type: 'table',
          headers: ['Dimensão', 'Escolha uma posição'],
          rows: [
            ['Formal ←→ Informal', 'Onde sua marca se posiciona?'],
            ['Técnico ←→ Acessível', 'Jargão especializado ou linguagem do cliente?'],
            ['Sério ←→ Bem-humorado', 'Postura profissional ou leveza?'],
            ['Direto ←→ Narrativo', 'Vai ao ponto ou constrói contexto?'],
            ['Distante ←→ Próximo', 'Institucional ou como amigo especialista?'],
          ],
        },
        { type: 'activity', activity_key: 'bloco-5-tom-de-voz' },

        { type: 'heading', level: 3, text: 'Vocabulário de Marca' },
        { type: 'paragraph', text: 'Toda marca forte tem palavras que usa e palavras que nunca usa. Definir esse vocabulário garante consistência mesmo quando pessoas diferentes produzem conteúdo.' },
        {
          type: 'list',
          items: [
            'Palavras que a marca usa — que reforçam o posicionamento',
            'Palavras que a marca nunca usa — que contradizem o posicionamento',
            'Termos proprietários — conceitos da própria marca que viram diferencial (ex.: "Método BRL Turbo", "Máquina de Vendas")',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Quando cada vendedor fala de um jeito e cada post tem um tom diferente, a marca perde identidade. Consistência de linguagem é um ativo estratégico — construído com definição, não com improvisação.' },
        { type: 'activity', activity_key: 'bloco-5-personalidade' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 6 — IDENTIDADE VISUAL E EXPERIÊNCIA
    // ═══════════════════════════════════════════════════
    {
      id: 6,
      title: 'Identidade Visual e Experiência de Marca',
      description: 'Psicologia das cores, tipografia, touchpoints e a jornada do cliente em momentos críticos de marca.',
      blocks: [
        { type: 'heading', level: 3, text: 'Logotipo — Tipos e Aplicações' },
        { type: 'paragraph', text: 'Existem três tipos principais: isologo (símbolo + texto juntos, como a Apple), logotipo (apenas tipografia, como a Google) e isotipo (apenas símbolo, como o Swoosh da Nike).' },
        {
          type: 'list',
          items: [
            'Critérios — legível em qualquer tamanho (favicon a outdoor), adaptável a fundos claros e escuros, memorável isoladamente',
            'Um logo que só funciona colorido é incompleto — sempre peça versão monocromática',
            'Teste em contextos reais antes de aprovar: uniforme, cartão de visita, stories, mockup de fachada',
          ],
        },

        { type: 'heading', level: 3, text: 'Psicologia das Cores' },
        { type: 'paragraph', text: 'Cores ativam associações emocionais antes que o cliente leia uma palavra. A escolha da paleta não deve ser estética — deve ser estratégica.' },
        {
          type: 'table',
          headers: ['Cor', 'Associações emocionais', 'Setores'],
          rows: [
            ['Vermelho', 'Urgência, energia, paixão, ação, força', 'Alimentação, varejo, esporte'],
            ['Azul', 'Confiança, segurança, profissionalismo, calma', 'Tecnologia, finanças, saúde'],
            ['Verde', 'Saúde, natureza, equilíbrio, crescimento', 'Alimentação saudável, finanças, bem-estar'],
            ['Amarelo / Laranja', 'Otimismo, criatividade, acessibilidade, calor', 'Educação, alimentação, inovação'],
            ['Preto', 'Luxo, sofisticação, exclusividade, poder', 'Moda premium, consultoria de alto nível'],
            ['Roxo', 'Criatividade, mistério, distinção', 'Beleza, bem-estar, produtos premium'],
            ['Branco', 'Pureza, simplicidade, clareza, espaço', 'Saúde, tecnologia, moda minimalista'],
          ],
        },

        { type: 'heading', level: 3, text: 'Tipografia — Personalidade em Fontes' },
        {
          type: 'table',
          headers: ['Estilo', 'Comunica', 'Uso'],
          rows: [
            ['Serifada (Times, Georgia)', 'Tradição, autoridade, confiança', 'Jornais, escritórios de advocacia, marcas com histórico'],
            ['Sem serifa (Helvetica, Montserrat)', 'Modernidade, clareza, tecnologia', 'Startups, apps, marcas contemporâneas'],
            ['Manuscrita / Script', 'Proximidade, artesanal, humano', 'Marcas premium artesanais, confeitaria'],
            ['Display / Expressiva', 'Impacto, criatividade, disrupção', 'Marcas jovens, entretenimento, moda alternativa'],
          ],
        },

        { type: 'heading', level: 3, text: 'Touchpoints da Marca' },
        {
          type: 'table',
          headers: ['Categoria', 'Pontos de contato'],
          rows: [
            ['Online', 'Site, redes sociais, e-mail, WhatsApp, GMN, anúncios, apps'],
            ['Offline', 'Fachada, recepção, uniforme, embalagem, cartão de visita, materiais impressos'],
            ['Humano', 'Atendimento, tom da equipe, follow-up, pós-venda, reuniões'],
            ['Produto / Serviço', 'Qualidade, apresentação, prazo, comunicação durante o processo'],
          ],
        },
        { type: 'activity', activity_key: 'bloco-6-touchpoints' },

        { type: 'heading', level: 3, text: 'Bônus Checklist de Consistência — 15 pontos para auditar sua marca hoje' },
        {
          type: 'list',
          items: [
            'Logo usado corretamente em todos os canais',
            'Cores iguais em digital e impresso',
            'Site transmite o posicionamento',
            'Redes sociais com identidade visual consistente',
            'Tom de voz dos posts = tom do atendimento',
            'GMN atualizado e com avaliações respondidas',
            'Embalagem/entrega reforça o posicionamento',
            'Uniforme/apresentação da equipe alinhado',
            'Respostas no WhatsApp com o tom definido',
            'E-mails de confirmação/boas-vindas reforçam a identidade',
            'Materiais de vendas (proposta, orçamento) com identidade visual',
            'Pós-venda mantém o padrão estabelecido',
            'Novos colaboradores treinados no tom e experiência',
            'Bio do Instagram reflete o posicionamento atual',
            'Pesquisar seu nome no Google transmite confiança',
          ],
        },

        { type: 'heading', level: 3, text: 'Jornada do Cliente — Momentos Críticos' },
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
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 7 — AÇÕES DE BRANDING (NEW)
    // ═══════════════════════════════════════════════════
    {
      id: 7,
      title: 'Ações de Branding',
      description: 'Como construir posicionamento na prática: conteúdo posicionado, collabs, eventos e assessoria de imprensa.',
      blocks: [
        { type: 'paragraph', text: 'Branding se constrói em cada ação de comunicação da empresa. As ações abaixo são os principais veículos para construir posicionamento, autoridade e percepção de marca ao longo do tempo — de forma consistente e estratégica.' },

        { type: 'heading', level: 3, text: 'Produção de Conteúdo Posicionado' },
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

        { type: 'heading', level: 3, text: 'Calendário de Conteúdo — 30 Dias' },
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

        { type: 'heading', level: 3, text: 'Collabs e Parcerias Estratégicas' },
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

        { type: 'heading', level: 3, text: 'Eventos — Presença que Posiciona' },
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

        { type: 'heading', level: 3, text: 'Assessoria de Imprensa' },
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

        { type: 'activity', activity_key: 'bloco-7-calendario-conteudo' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 8 — MARCA PESSOAL DO EMPRESÁRIO
    // ═══════════════════════════════════════════════════
    {
      id: 8,
      title: 'Marca Pessoal do Empresário',
      description: 'CPF valida CNPJ — por que o empresário é o maior ativo de branding. ZMOT pessoal, matriz 40/30/20/10 e rotina sem sobrecarga.',
      blocks: [
        { type: 'paragraph', text: 'Muitos empresários acreditam que devem ficar "escondidos" atrás da marca para que a empresa pareça maior ou mais profissional. A realidade é exatamente o oposto.' },
        { type: 'callout', variant: 'highlight', text: 'No cenário digital, o CPF (pessoa física) valida o CNPJ (empresa).' },
        { type: 'paragraph', text: 'Um empresário com marca forte atrai melhores talentos, melhores parceiros e clientes dispostos a pagar mais caro. Influência pessoal permite "furar a fila" da atenção do mercado. É mais fácil alguém assistir a um vídeo seu explicando um problema do que ler um post institucional.' },

        { type: 'heading', level: 3, text: 'ZMOT — Você Existe no Momento Zero?' },
        { type: 'paragraph', text: 'A decisão de compra começa antes do primeiro contato. Quando alguém pesquisa seu nome ou o da empresa, o que encontra? Esse é o ZMOT — e acontece sem você estar presente para interferir.' },
        {
          type: 'table',
          headers: ['Canal', 'O que o cliente encontra ao pesquisar você hoje?'],
          rows: [
            ['Google — seu nome', 'Resultados, matérias, LinkedIn, site pessoal'],
            ['Google — nome da empresa', 'Site, GMN, avaliações, redes'],
            ['Instagram — perfil pessoal', 'Bio, foto, posts recentes, engajamento'],
            ['LinkedIn', 'Foto, headline, about, experiências, recomendações'],
          ],
        },
        { type: 'activity', activity_key: 'bloco-8-zmot-reveal' },

        { type: 'heading', level: 3, text: 'Como Dominar o ZMOT do Seu Segmento' },
        {
          type: 'list',
          items: [
            'Produzir conteúdo sobre as dúvidas mais buscadas (use o Google para pesquisar)',
            'Solicitar avaliações no GMN e responder todas — inclusive as negativas',
            'Aparecer em podcasts, canais e publicações do setor',
            'LinkedIn ativo com posicionamento claro e recomendações de clientes',
            'Criar conteúdo evergreen — que continua sendo encontrado meses depois',
          ],
        },

        { type: 'heading', level: 3, text: 'Matriz de Conteúdo do Empresário — 40/30/20/10' },
        {
          type: 'table',
          headers: ['Tipo', '%', 'O que publicar', 'Por que funciona'],
          rows: [
            ['Autoridade', '40%', 'Expertise, cases, metodologia, opinião', 'Constrói percepção de especialista'],
            ['Conexão', '30%', 'História pessoal, valores, o humano por trás', 'Cliente compra de pessoas, não de empresas'],
            ['Oferta', '20%', 'Produto, serviço, promoções, CTA direto', 'Converte o desejo gerado pelos pilares anteriores'],
            ['Tendências', '10%', 'Mercado, inovação, notícias, posicionamento', 'Posiciona como atualizado e antenado'],
          ],
        },

        { type: 'heading', level: 3, text: 'Os 4 Pilares de Conteúdo do Empresário' },
        {
          type: 'table',
          headers: ['Pilar', 'Objetivo', 'Exemplo Prático'],
          rows: [
            ['Lifestyle Estratégico', 'Mostrar elementos da vida que reforçam autoridade — não exposição íntima', 'Rotina de estudos, disciplina, livros, equilíbrio'],
            ['Bastidores', 'Mostrar o "como" acontece — vende competência e transparência', 'Reunião de planejamento, problema sendo resolvido'],
            ['Prova Social', 'Validar autoridade com evidência concreta', 'Print de agradecimento, foto com cliente, resultado'],
            ['Ofertas Autorais', 'Converter com tom de convite pessoal', '"Selecionei 3 empresas para mentorar pessoalmente este mês..."'],
          ],
        },

        { type: 'heading', level: 3, text: 'Rotina de Execução — Consistência sem Sobrecarga' },
        {
          type: 'list',
          items: [
            '10 minutos de Stories por dia — bastidores, insights e vida pessoal estratégica',
            '1 post de autoridade por semana — texto ou vídeo com visão de mercado',
            '1 oferta direta por semana — CTA claro para produto principal',
          ],
        },
        {
          type: 'table',
          headers: ['Dia', 'Pilar', 'Execução'],
          rows: [
            ['Segunda', 'Autoridade / Visão', 'Lição do fim de semana ou meta estratégica'],
            ['Terça', 'Bastidores', 'Reunião, problema resolvido ou planejamento'],
            ['Quarta', 'Prova Social', 'Feedback positivo, antes/depois'],
            ['Quinta', 'Lifestyle Estratégico', 'Rotina, leitura, disciplina'],
            ['Sexta', 'Oferta Direta', 'Como a empresa ajuda + link comercial'],
            ['Sábado', 'Conexão / Valores', 'O humano por trás do dono'],
            ['Domingo', 'Preparação', 'Mentalidade para a semana'],
          ],
        },

        { type: 'activity', activity_key: 'bloco-8-perfil-pessoal' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 9 — BRANDING + VENDAS
    // ═══════════════════════════════════════════════════
    {
      id: 9,
      title: 'Branding + Vendas — A Integração que Multiplica',
      description: 'Como branding alimenta cada etapa do funil, reduz CAC e aumenta LTV — a matemática e o efeito composto.',
      blocks: [
        { type: 'paragraph', text: 'Branding e vendas não são mundos separados — são partes do mesmo sistema de crescimento. Branding prepara o terreno. Vendas colhe o que foi plantado. Quanto mais forte a marca, mais fácil e barato é vender.' },

        { type: 'heading', level: 3, text: 'Como Branding Alimenta o Funil' },
        {
          type: 'table',
          headers: ['Etapa do Funil', 'Papel do Branding', 'Sem branding forte'],
          rows: [
            ['Topo — Descoberta', 'Marca forte gera lembrança — cliente pensa em você antes de pesquisar', 'Cliente descobre você + 4 concorrentes — decisão vira comparação de preço'],
            ['Meio — Consideração', 'Posicionamento e prova social reduzem esforço de qualificação', 'Lead precisa de muito mais convencimento — ciclo longo'],
            ['Fundo — Decisão', 'Autoridade e consistência reduzem objeções', 'Muitas objeções — baixa conversão'],
            ['Pós-venda — Retenção', 'Experiência de marca gera fidelização e indicação', 'Cliente compra uma vez, não retorna, não indica'],
          ],
        },

        { type: 'heading', level: 3, text: 'A Matemática — Branding Reduz CAC e Aumenta LTV' },
        { type: 'paragraph', text: 'O efeito composto: quanto mais forte a marca, mais barato vender. Não é intuição — é lógica financeira mensurável.' },
        {
          type: 'table',
          headers: ['Indicador', 'O que branding forte faz', 'Como medir'],
          rows: [
            ['CAC', 'Cai — mais indicação, menos mídia paga necessária', 'Comparar mês a mês após 6 meses'],
            ['Ciclo de venda', 'Encurta — cliente chega mais convencido', 'Tempo médio do 1º contato ao fechamento'],
            ['Ticket médio', 'Sobe — marca referência cobra mais', 'Comparar antes e depois do reposicionamento'],
            ['Taxa de conversão', 'Aumenta — prospect qualificado converte mais', '% de leads que viram clientes'],
            ['LTV', 'Cresce — clientes fiéis compram mais vezes', 'Total gasto por cliente nos últimos 12 meses'],
            ['Taxa de indicação', 'Aumenta — clientes viram promotores', '% de novos clientes por indicação'],
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'Marketing é um momento. Branding é uma memória. E memória é o que faz o cliente te escolher quando a decisão acontece — mesmo que seja dias ou semanas depois do seu último conteúdo.' },

        { type: 'heading', level: 3, text: 'O Efeito Composto' },
        { type: 'paragraph', text: 'Ao contrário do marketing pago — que para de funcionar quando você para de pagar — o branding tem efeito cumulativo. Cada conteúdo, cliente satisfeito, avaliação positiva e aparição em evento adiciona uma camada.' },
        {
          type: 'list',
          items: [
            'Mês 1–3: semear — construção de base, resultados não visíveis ainda',
            'Mês 4–6: crescimento — primeiros sinais de reconhecimento e indicação orgânica',
            'Mês 7–12: aceleração — CAC cai, conversão sobe, marca gera atração',
            'Ano 2+: escala — a marca trabalha por você mesmo quando você não está publicando',
          ],
        },

        { type: 'activity', activity_key: 'bloco-9-impacto-branding' },
      ],
    },

    // ═══════════════════════════════════════════════════
    // BLOCO 10 — PLANO DE IMPLEMENTAÇÃO
    // ═══════════════════════════════════════════════════
    {
      id: 10,
      title: 'Plano de Implementação',
      description: 'As 3 fases (Fundação, Ativação, Escala), OKRs de branding e a construção do Brand Book da sua empresa.',
      blocks: [
        { type: 'callout', variant: 'highlight', text: 'Conhecimento sem execução é entretenimento. Branding se constrói na execução consistente — não na inspiração esporádica.' },

        { type: 'heading', level: 3, text: 'O Brand Book — Manual da Sua Marca' },
        { type: 'paragraph', text: 'O Brand Book registra a inteligência da marca e garante que qualquer pessoa (colaborador, designer, agência, parceiro) produza comunicação alinhada sem precisar perguntar ao dono. Não precisa ser de 80 páginas — um Brand Book simples e bem feito vale mais que um sofisticado nunca utilizado.' },
        {
          type: 'table',
          headers: ['Seção do Brand Book', 'O que incluir'],
          rows: [
            ['1. Identidade Estratégica', 'Propósito, Visão, Missão, Valores, Posicionamento, Declaração'],
            ['2. Personalidade e Tom de Voz', '5 adjetivos, tom definido, vocabulário (usa / nunca usa), exemplos certos e errados'],
            ['3. Narrativa', 'Brand Story, tagline, frases aprovadas'],
            ['4. Identidade Visual', 'Logo (todas as versões), paleta de cores com hex, tipografia, grid e espaçamentos'],
            ['5. Aplicações', 'Exemplos de uso em contextos diferentes: post, proposta, uniforme, fachada'],
            ['6. O que nunca fazer', 'Exemplos de uso incorreto do logo, cores proibidas, linguagem que contradiz'],
          ],
        },

        { type: 'heading', level: 3, text: 'OKRs de Branding — Objetivos e Resultados-Chave' },
        {
          type: 'table',
          headers: ['Objetivo', 'Key Results'],
          rows: [
            ['Construir posicionamento claro', '100% dos colaboradores explicam o posicionamento em 1 frase / Pesquisa com 10 clientes: 7+ descrevem com os atributos desejados'],
            ['Aumentar autoridade digital', '+30% de alcance orgânico em 90 dias / 50+ novas avaliações no GMN / 3 aparições em veículos ou eventos'],
            ['Fortalecer marca pessoal do empresário', '100 seguidores qualificados novos / 5 convites de parceria ou palestra / 1 aparição em podcast'],
            ['Melhorar experiência de marca', 'NPS médio > 8 / 15 pontos de contato avaliados, 80% "Forte" / 100% touchpoints consistentes'],
          ],
        },
        { type: 'callout', variant: 'info', text: 'O OKR trimestral, os 3 KRs e o cronograma de 30 dias passaram a viver no Playbook capstone — gerados a partir de tudo que você construiu nos Manuais 1-3. Conclua os manuais e abra o Playbook na sua dashboard para receber o plano de ação completo.' },

        { type: 'heading', level: 3, text: 'Fase 1 — Fundação' },
        {
          type: 'list',
          items: [
            'Definir ou revisar Propósito, Missão, Visão e Valores',
            'Construir Declaração de Posicionamento (framework 6 etapas, validar com 3 clientes)',
            'Escrever Brand Story (Origem / Problema / Transformação / Prova / Futuro)',
            'Definir Tom de Voz e Personalidade (5 adjetivos + vocabulário + exemplos)',
            'Briefar identidade visual (logo, paleta, tipografia, guidelines)',
            'Mapear pontos de contato (checklist de 15 pontos — Forte / Regular / Ausente)',
          ],
        },

        { type: 'heading', level: 3, text: 'Fase 2 — Ativação' },
        {
          type: 'list',
          items: [
            'Atualizar todos os pontos de contato (site, redes, materiais, WhatsApp, GMN)',
            'Treinar equipe no tom de voz e experiência de marca',
            'Lançar marca pessoal (10 min stories/dia + 1 autoridade/semana + 1 oferta/semana)',
            'Implementar rituais de consistência — checklist semanal',
            'Aplicar Matriz de Conteúdo 40/30/20/10',
          ],
        },

        { type: 'heading', level: 3, text: 'Fase 3 — Escala' },
        {
          type: 'list',
          items: [
            'Monitorar percepção — pesquisa com 10 clientes: posicionamento desejado está sendo percebido?',
            'Medir impacto em vendas: CAC antes/depois, conversão, ticket médio, ciclo',
            'Ajustar posicionamento com base em dados reais',
            'Documentar o Brand Book (6 seções)',
          ],
        },

        {
          type: 'table',
          headers: ['Fase', 'Entregável principal', 'Métrica de sucesso'],
          rows: [
            ['Fase 1 — Fundação', 'Posicionamento + Brand Story + Guidelines', 'Toda equipe descreve a marca da mesma forma'],
            ['Fase 2 — Ativação', 'Touchpoints atualizados + Equipe treinada + Marca pessoal no ar', 'Todos os canais transmitem o mesmo posicionamento'],
            ['Fase 3 — Escala', 'Brand Book + Relatório de impacto + Ajustes', 'CAC, conversão, ticket médio e percepção medidos'],
          ],
        },

        { type: 'heading', level: 3, text: 'Projeção de Impacto' },
        {
          type: 'table',
          headers: ['Métrica', 'Resultado esperado'],
          rows: [
            ['CAC', 'Redução de 10% a 25%'],
            ['Taxa de conversão', '+15% a 30%'],
            ['Ticket médio', '+10% a 20%'],
            ['Ciclo de venda', '-20% a 40%'],
            ['Taxa de indicação', '+20% a 50%'],
            ['NPS', '+1 a 2 pontos'],
          ],
        },

        { type: 'heading', level: 3, text: 'A Única Coisa que Pode Impedir os Resultados' },
        { type: 'callout', variant: 'warning', text: 'Não é o mercado. Não é a concorrência. Não é o orçamento. A ÚNICA coisa que impede os resultados do branding é a inconsistência.' },
        { type: 'paragraph', text: 'Branding não funciona em rajadas — funciona na consistência. Uma semana publicando muito seguida de três semanas de silêncio não constrói marca. Um mês de identidade visual impecável seguido de um mês de comunicação improvisada desfaz o que foi construído.' },
        {
          type: 'table',
          headers: ['O que destrói branding', 'O que constrói branding'],
          rows: [
            ['Inconsistência de linguagem e visual', 'Padrão mantido em todos os canais'],
            ['Prometer e não entregar', 'Entregar o prometido — e superar quando possível'],
            ['Posicionamento que muda a cada mês', 'Posicionamento consistente ao longo do tempo'],
            ['Conteúdo esporádico sem estratégia', 'Calendário seguido com regularidade'],
            ['Experiência abaixo da promessa', 'Cada touchpoint reforçando o que a marca comunica'],
            ['Empresário invisível no mercado', 'Dono presente, posicionado e gerando conteúdo de valor'],
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'Marcas fortes não são construídas por empresas com mais dinheiro. São construídas por empresas com mais consistência. O dinheiro acelera — a consistência sustenta.' },

        { type: 'paragraph', text: 'Você não precisa implementar tudo ao mesmo tempo. O melhor caminho é o que você consegue manter. Escolha uma ação de cada bloco e comece esta semana. Ao concluir as três fases, você terá posicionamento claro, comunicação consistente, equipe alinhada e os primeiros dados confirmando que a marca está trabalhando por você.' },
      ],
    },
  ],
};
