import type { ProgramDay } from './types';

export const vendas: ProgramDay = {
  day: 4,
  title: 'Vendas',
  subtitle: 'Sistema Comercial de Alta Performance',
  description:
    'O sistema completo de vendas: jogo das vendas, fundamentos, funil, ICP, time, tecnologia, execução, integração e pós-venda.',
  available: true,
  tabLabel: 'Vendas',
  heroDescription:
    'Vender não é sorte, não é carisma e não deve ser um mistério para o dono. Se sua empresa depende de um "vendedor estrela" ou de indicações esporádicas, você não tem uma máquina de vendas — tem um negócio vulnerável. Este manual transforma esforço em controle e vendas em previsibilidade.',
  horario: 'Carga horária ~8h',
  foco: 'Estrutura e previsibilidade de receita',
  modules: [
    { id: 1, title: 'Dominando o Jogo das Vendas', topics: ['O que é vender hoje', 'Linha do tempo: Vendas 1.0 → 4.0', 'Onde sua empresa está agora'] },
    { id: 2, title: 'Fundamentos do Sistema Comercial', topics: ['Etapas do processo comercial', 'Papéis e responsabilidades', 'Funil consolidado marketing + vendas', 'Metas e rotina de acompanhamento'] },
    { id: 3, title: 'Diagnóstico e Metas', topics: ['Dashboard de performance', 'Metas SMART', 'Análise de funil com IA'] },
    { id: 4, title: 'Planejamento Comercial', topics: ['Esteira de produtos', 'ICP e qualificação', 'Follow-up estruturado', 'Script e rotinas de monitoramento'] },
    { id: 5, title: 'Montando um Time de Vendas de Alta Performance', topics: ['Matriz de Eisenhower comercial', 'Funções do time', 'Contratações inteligentes', 'Onboarding em 30 dias'] },
    { id: 6, title: 'Tecnologia de Vendas', topics: ['IA no atendimento e qualificação', 'CRM e pipeline', 'Automação comercial', 'IA na análise e decisão'] },
    { id: 7, title: 'Times de Alta Performance', topics: ['Modelos de contratação', 'Inside Sales — SDR, BDR, Closer, Farmer, CS', 'MBTI, processo seletivo e treinamento'] },
    { id: 8, title: 'Execução e Performance', topics: ['Negociação e quebra de objeções', 'IA em scripts, propostas e follow-up', 'Banco de objeções do seu negócio'] },
    { id: 9, title: 'Integração com Marketing', topics: ['Metas individuais e compartilhadas', 'SLA entre marketing e vendas', 'Definição de MQL e SQL'] },
    { id: 10, title: 'Relacionamento e Pós-venda', topics: ['IA no pós-venda', 'Régua de relacionamento', 'NPS, upsell e indicação', 'Cenários práticos de IA'] },
    { id: 11, title: 'Educação Continuada do Time Comercial', topics: ['Principais treinamentos', 'Role play e cronograma trimestral', 'Aprendizado como cultura'] },
    { id: 12, title: 'Playbook de Vendas', topics: ['Passaporte para a escala', 'Playbook como organismo vivo', 'Aplicação do Modelo Turbo', 'Estrutura e diagnóstico'] },
  ],
  blocos: [
    // ─── BLOCO 1 ─────────────────────────────────────
    {
      id: 1,
      title: 'Dominando o Jogo das Vendas',
      description: 'Antes de construir uma máquina de vendas, é preciso entender o terreno onde ela vai operar — e em qual estágio da evolução das vendas seu negócio está.',
      blocks: [
        { type: 'paragraph', text: 'Antes de construir uma máquina de vendas, é preciso entender o terreno onde ela vai operar. Isso vale tanto para quem está começando quanto para negócios maduros que querem escalar.' },
        { type: 'paragraph', text: 'Vendas não acontecem por acaso, elas são resultado de um sistema inteligente que conecta o que você vende, como você se comunica, quem você atrai e o que você entrega no final. Sem essa clareza, o time comercial se perde em ações soltas, a liderança toma decisões baseadas em achismo e o faturamento vira um gráfico de altos e baixos sem explicação.' },
        { type: 'paragraph', text: 'Muitos empresários ainda veem a venda como uma arte dominada por poucos: geralmente os "bons de lábia" ou os mais extrovertidos. Mas a verdade é que os negócios que crescem com lucro têm algo em comum: estrutura comercial. Isso significa ter um processo claro, replicável, mensurável e adaptável à realidade do cliente.' },
        { type: 'callout', variant: 'highlight', text: 'Você só precisa entender onde está, o que está travando sua máquina e qual é o próximo passo mais estratégico para destravá-la.' },

        { type: 'heading', level: 3, text: 'Mas, afinal: o que é vender?' },
        { type: 'paragraph', text: 'Vender é ajudar alguém a tomar uma boa decisão. Pode parecer simples, mas essa definição muda tudo. Diferente do que ainda se pratica por aí, vender não é empurrar. Não é convencer a qualquer custo. Não é manipular uma situação para fechar no impulso.' },
        { type: 'paragraph', text: 'Os negócios que crescem com lucro sustentado fazem vendas com base em clareza, valor e confiança. A venda acontece quando o cliente entende por que aquela solução resolve a dor dele melhor, mais rápido ou com menos risco do que as demais opções.' },
        { type: 'paragraph', text: 'Vendas, hoje, são sobre conduzir com autoridade e encantar com experiência. Entramos na era da transparência digital. Em segundos, qualquer cliente pode buscar avaliações, encontrar concorrentes e expor frustrações em redes sociais. Isso transformou completamente o papel do vendedor — de "dono do discurso" para consultor de confiança.' },
        { type: 'paragraph', text: 'No centro dessa nova abordagem está um vendedor (ou um time) que entende o contexto, ouve com atenção, entrega argumentos relevantes e conduz a tomada de decisão com naturalidade. A boa venda é aquela que resolve um problema real, gera satisfação e abre portas para a próxima venda.' },

        { type: 'heading', level: 3, text: 'Linha do Tempo: Evolução das Vendas' },
        { type: 'paragraph', text: 'Antes mesmo de existir a palavra "vendas", já havia troca. O comércio nasce da necessidade: um agricultor com grãos em excesso trocava com um criador de cabras. Era direto, olho no olho, baseado em escassez, oferta, demanda e confiança. Com o surgimento das moedas e das cidades, surge o comerciante. A partir da Revolução Industrial, o jogo muda — produção em larga escala, concorrência, vendedores profissionais, técnica e estratégia.' },
        { type: 'paragraph', text: 'A seguir, os quatro grandes estágios da evolução das vendas. Compreendê-los é fundamental para diagnosticar o estágio atual da sua empresa e direcionar seus próximos movimentos com mais precisão.' },

        { type: 'heading', level: 4, text: 'Vendas 1.0 — Intuição e Insistência (Pós-Revolução Industrial até meados do século XX)' },
        { type: 'paragraph', text: 'Fase marcada por vendedores porta a porta, feiras e comércios locais. Vender era questão de sobrevivência. Não havia dados, processos ou planejamento — tudo dependia do carisma, da persistência e da capacidade de improviso. Apesar de ainda funcionar em alguns microempreendimentos, esse modelo é limitado e não sustenta crescimento consistente.' },

        { type: 'heading', level: 4, text: 'Vendas 2.0 — Processos e CRM (Anos 80 a 2000)' },
        { type: 'paragraph', text: 'Com a profissionalização, surgem planilhas, metas e softwares de CRM. Vendas ganham lógica empresarial: criam-se departamentos, surgem scripts, metas e previsibilidade. Ainda assim, o foco era mais interno do que no cliente. O comprador era tratado como um número, e não como protagonista da jornada.' },

        { type: 'heading', level: 4, text: 'Vendas 3.0 — Marketing e Conteúdo (Década de 2000 em diante)' },
        { type: 'paragraph', text: 'A internet muda tudo. Agora é o cliente quem pesquisa, compara e decide. As empresas passam a investir em marketing de conteúdo, funis de nutrição e construção de autoridade. A venda se torna consultiva. Mas muitos se iludem achando que atrair basta, esquecendo que visibilidade não fecha negócio sozinha.' },

        { type: 'heading', level: 4, text: 'Vendas 4.0 — Tecnologia e Comportamento (Presente e futuro imediato)' },
        { type: 'paragraph', text: 'Vivemos a era da personalização, velocidade e inteligência de dados. Ferramentas de IA, automações e CRMs inteligentes permitem entender o comportamento do lead em tempo real. A experiência do cliente se torna o grande diferencial competitivo. O desafio agora é integrar pessoas, processos e tecnologia para transformar cliques, dúvidas e objeções em ações comerciais mais inteligentes.' },
        { type: 'callout', variant: 'highlight', text: 'Negócios que ainda vendem com a lógica de 2010 perdem competitividade para quem já pensa como 2025. Hoje, vender é ciência aplicada. Quem trata como sorte segue apagando incêndios enquanto vê o concorrente escalar.' },

        { type: 'heading', level: 3, text: 'Exemplos por tipo de negócio' },
        { type: 'heading', level: 4, text: 'Varejo físico' },
        { type: 'paragraph', text: 'Uma loja que ainda depende apenas de vendedores carismáticos está ancorada no modelo 1.0. Quando adota uma jornada de atendimento estruturada, com CRM, scripts e pós-venda automatizado via WhatsApp, avança rapidamente para os modelos 3.0 e 4.0 com reflexos diretos no faturamento por metro quadrado.' },
        { type: 'heading', level: 4, text: 'Prestação de serviços (consultorias, tecnologia, B2B)' },
        { type: 'paragraph', text: 'Negócios que dependem exclusivamente de indicação e operam sem um funil estruturado tendem a estagnar no modelo 2.0. Ao mapear ICPs, criar propostas personalizadas, nutrir leads e automatizar follow-ups, essas empresas ganham tração e previsibilidade.' },
        { type: 'heading', level: 4, text: 'Modelos de assinatura (SaaS, clubes, cursos)' },
        { type: 'paragraph', text: 'Vendas por assinatura exigem foco em LTV (valor do cliente no tempo). Empresas que investem apenas na conversão inicial, sem jornadas de onboarding ou acompanhamento pós-venda, sofrem com cancelamentos. O modelo 4.0 exige construção de jornadas automatizadas e análise contínua do comportamento do usuário.' },

        { type: 'heading', level: 3, text: 'Como saber onde sua empresa está agora?' },
        { type: 'paragraph', text: 'Antes de traçar planos de crescimento, é essencial diagnosticar com precisão sua realidade atual. Os blocos a seguir formam o Mapa de Consciência Comercial: começam pelos fundamentos, passam por diagnóstico e metas, planejamento, time, tecnologia, execução, integração com marketing e relacionamento — para mostrar em qual nível de maturidade comercial sua empresa se encontra e o que precisa mudar para avançar com consistência.' },

        { type: 'heading', level: 3, text: 'Diagnóstico — Mapa de Consciência Comercial' },
        { type: 'paragraph', text: 'Responda 10 perguntas sobre o seu sistema comercial atual. O Maestro classifica sua empresa em Vendas 1.0, 2.0, 3.0 ou 4.0 e devolve os movimentos para avançar para o próximo estágio.' },
        { type: 'activity', activity_key: 'vendas-bloco-1-mapa-consciencia' },
      ],
    },

    // ─── BLOCO 2 ─────────────────────────────────────
    {
      id: 2,
      title: 'Fundamentos do Sistema Comercial',
      description: 'Vender é conduzir decisão com clareza. Sem método, vira improviso. Com método, vira previsibilidade.',
      blocks: [
        { type: 'heading', level: 3, text: 'O que é Vender e qual o Papel do Empresário' },
        { type: 'paragraph', text: 'Vender não é sorte, não é carisma e definitivamente não deve ser um mistério para o dono do negócio. Se a sua empresa hoje depende de um "vendedor estrela", de indicações esporádicas ou da esperança de que o marketing "traga algum resultado", você não tem uma máquina de vendas, você tem um negócio vulnerável.' },
        { type: 'paragraph', text: 'Vender é conduzir decisão com clareza. Quanto mais organizado e consistente for o processo, maior a confiança e a conversão. Sem método, vira improviso. Com método, vira previsibilidade.' },
        { type: 'paragraph', text: 'O papel do empresário não é vender no dia a dia, mas garantir que o sistema comercial funcione. Isso envolve acompanhar etapas, identificar gargalos e cobrar resultados com base em dados. Quanto mais simples e visível for o processo, mais fácil fica melhorar a performance.' },
        { type: 'callout', variant: 'highlight', text: 'Vendas precisam sair do campo do esforço e entrar no campo do controle.' },

        { type: 'heading', level: 3, text: 'Etapas do Processo Comercial' },
        { type: 'paragraph', text: 'Organiza a jornada da venda em fases claras, facilitando a gestão e a melhoria contínua. Sem etapas definidas, não existe controle.' },
        {
          type: 'list',
          items: [
            'Entrada de lead (origem e volume)',
            'Qualificação (faz sentido ou não)',
            'Abordagem (entendimento da necessidade)',
            'Proposta (apresentação da solução)',
            'Negociação (ajustes e objeções)',
            'Fechamento (decisão)',
            'Pós-vendas (relacionamento e evolução da esteira de produtos)',
          ],
        },

        { type: 'heading', level: 3, text: 'Responsabilidades Exclusivas de Vendas' },
        {
          type: 'list',
          items: [
            'Contato comercial',
            'Qualificação aprofundada',
            'Diagnóstico da necessidade',
            'Proposta e negociação',
            'Follow-up',
            'Fechamento',
          ],
        },

        { type: 'heading', level: 3, text: 'Papéis e Responsabilidades no Comercial' },
        {
          type: 'table',
          headers: ['Papel', 'Responsabilidade'],
          rows: [
            ['Empresário', 'Define metas, direciona estratégia e cobra resultado'],
            ['Gestor Comercial', 'Organiza processo, acompanha equipe e garante execução'],
            ['Vendedor', 'Executa o atendimento, conduz negociações e fecha vendas'],
          ],
        },

        { type: 'heading', level: 3, text: 'Funil de Vendas' },
        { type: 'paragraph', text: 'O funil de vendas é um modelo simples e visual que organiza todo o processo comercial em etapas e traduz isso em números. Ele permite que o empresário entenda, de forma clara, quantas oportunidades entram, quantas avançam e quantas realmente se transformam em faturamento.' },
        { type: 'paragraph', text: 'Na prática, o funil funciona como um painel de controle: mostra onde estão os gargalos, ajuda a definir metas por etapa e permite acompanhar o desempenho no dia a dia.' },
        {
          type: 'table',
          headers: ['Etapa', 'Descrição'],
          rows: [
            ['Entrada de Leads', 'Quantidade de novos contatos que entram no sistema'],
            ['Leads Qualificados', 'Leads que realmente têm perfil e interesse'],
            ['Proposta / Orçamento', 'Apresentação da solução e negociação'],
            ['Fechamento', 'Conversão em venda'],
          ],
        },

        { type: 'heading', level: 3, text: 'Funil Consolidado — Marketing + Vendas' },
        { type: 'paragraph', text: 'Quando marketing e vendas operam como um único sistema, o funil ganha outra camada: cada etapa tem área responsável, métricas próprias e pontos de passagem claros.' },
        {
          type: 'table',
          headers: ['Etapa', 'Área Responsável'],
          rows: [
            ['Topo de Funil — Atração', 'Marketing'],
            ['Meio de Funil — Interesse / Entrada de Leads / Pré-qualificação', 'Marketing'],
            ['Meio-Fundo — Desejo / Qualificação de Leads', 'Marketing + Vendas'],
            ['Ação — Orçamento / Negociação', 'Marketing + Vendas'],
            ['Fechamento', 'Vendas'],
            ['Cliente Conquistado + Pós-venda', 'Vendas'],
          ],
        },

        { type: 'heading', level: 3, text: 'Problemas do Cotidiano — Quem Resolve' },
        {
          type: 'table',
          headers: ['Problema', 'Área envolvida', 'Solução mais provável'],
          rows: [
            ['Muitos leads, poucas vendas', 'Marketing + Vendas', 'Revisar qualidade do lead e abordagem comercial'],
            ['Pouco volume de oportunidades', 'Marketing', 'Ajustar canais, mensagem e oferta'],
            ['Leads bons que esfriam', 'Vendas', 'Melhorar tempo de resposta e follow-up'],
            ['Cliente chega com expectativa errada', 'Marketing', 'Ajustar comunicação e promessa'],
            ['Comercial diz que "lead não serve"', 'Marketing + Vendas', 'Definir critério de lead qualificado'],
            ['Baixa conversão de proposta', 'Vendas', 'Melhorar argumentação e negociação'],
            ['Campanhas geram leads, mas não faturamento', 'Marketing + Vendas', 'Integrar indicadores até receita'],
          ],
        },

        { type: 'heading', level: 3, text: 'Metas e Rotina de Acompanhamento' },
        { type: 'paragraph', text: 'Metas definem o resultado que precisa ser alcançado dentro de um período. Diferente de uma métrica isolada, que apenas mostra um número, a meta estabelece um objetivo claro, com direção e responsabilidade.' },
        { type: 'callout', variant: 'info', text: '"Geramos 50 leads" é uma métrica. "Precisamos gerar 80 leads por mês para atingir o faturamento desejado" é uma meta.' },
        {
          type: 'list',
          items: [
            'Meta de geração de leads — quantos novos contatos precisam entrar no funil mensalmente para sustentar o crescimento',
            'Meta de conversão (%) — qual percentual dos leads precisa virar cliente para o modelo ser sustentável e lucrativo',
            'Meta de faturamento — quanto a empresa precisa vender no período para atingir seus objetivos financeiros',
          ],
        },

        { type: 'heading', level: 4, text: 'Rotina semanal — visão operacional' },
        {
          type: 'list',
          items: [
            'Volume de leads',
            'Velocidade de atendimento',
            'Conversão por etapa',
            'Gargalos no processo',
          ],
        },
        { type: 'heading', level: 4, text: 'Rotina mensal — visão de resultado' },
        {
          type: 'list',
          items: [
            'Faturamento total',
            'Custo de aquisição',
            'Taxa de conversão geral',
            'Performance por canal',
          ],
        },

        { type: 'heading', level: 3, text: 'Monte o organograma do seu time comercial' },
        { type: 'paragraph', text: 'Preencha os cargos do seu time comercial com os nomes responsáveis. Cargos sem nome viram gaps e nomes repetidos indicam acúmulo de funções — ambos são sinais para o Maestro priorizar contratações.' },
        { type: 'activity', activity_key: 'vendas-bloco-1-organograma' },
      ],
    },

    // ─── BLOCO 3 ─────────────────────────────────────
    {
      id: 3,
      title: 'Diagnóstico e Metas',
      description: 'Sem diagnóstico, o empresário entra em um ciclo perigoso: muda o que funciona, ignora o que trava e toma decisões por percepção, não por dados.',
      blocks: [
        { type: 'heading', level: 3, text: 'Diagnóstico de Performance' },
        { type: 'paragraph', text: 'Antes de decidir o que fazer, é preciso entender com clareza o que já está acontecendo. Sem diagnóstico, o empresário entra em um ciclo perigoso: muda o que já funciona, ignora o que está travando resultado e toma decisões baseadas em percepção, não em dados.' },
        {
          type: 'table',
          headers: ['Quando você não mede, você tende a:', 'Quando você mede, você consegue:'],
          rows: [
            ['Investir mais em marketing quando o problema é conversão', 'Priorizar com clareza'],
            ['Trocar estratégia quando o problema é execução', 'Agir com precisão'],
            ['Aumentar esforço quando o problema é processo', 'Melhorar resultado com menos esforço'],
          ],
        },

        { type: 'heading', level: 3, text: 'Dashboard de Performance — Visão Geral do Funil' },
        { type: 'paragraph', text: 'A ideia é consolidar todos os indicadores em uma única planilha que funcione como um painel de acompanhamento do negócio.' },
        {
          type: 'table',
          headers: ['Etapa do Funil', 'Nº Atual', 'Meta', 'Principal Gargalo', 'Ação Prioritária'],
          rows: [
            ['Alcance', '10.000', '15.000', 'Baixo investimento ou conteúdo fraco', 'Ajustar mídia e conteúdo'],
            ['Leads', '300', '500', 'Baixa conversão de tráfego', 'Melhorar landing page'],
            ['Leads Qualificados', '120', '250', 'Público desalinhado', 'Ajustar segmentação'],
            ['Oportunidades / Orçamentos', '60', '120', 'Falha na qualificação ou abordagem', 'Revisar script'],
            ['Vendas', '30', '70', 'Objeções e falta de follow-up', 'Estruturar follow-up'],
            ['Ciclo de Compra (dias)', '25', '15', 'Lentidão no processo', 'Acelerar etapas'],
            ['Taxa de Recorrência', '20%', '35%', 'Falta de pós-venda', 'Criar régua de relacionamento'],
            ['Satisfação Média (NPS)', '7,5', '9', 'Experiência inconsistente', 'Padronizar atendimento'],
          ],
        },

        { type: 'heading', level: 3, text: 'Definição de Metas SMART' },
        { type: 'paragraph', text: 'Depois de analisar o cenário do negócio, o próximo passo é transformar a leitura em direção. Métricas são dados brutos. Indicadores são métricas interpretadas — taxa de conversão, CPL, ticket médio. Metas são o que direciona o negócio: onde se quer chegar, em quanto tempo e com base em quais números.' },
        {
          type: 'list',
          items: [
            'S — Specific (Específica): define exatamente o que será alcançado',
            'M — Measurable (Mensurável): permite acompanhamento por números',
            'A — Achievable (Atingível): considera a realidade e a capacidade do negócio',
            'R — Relevant (Relevante): está conectada ao crescimento da empresa',
            'T — Time-bound (Temporal): tem prazo definido',
          ],
        },
        {
          type: 'table',
          headers: ['Ação', 'Direção (Aumentar/Reduzir)', '%', 'Prazo'],
          rows: [
            ['Geração de Leads', 'Aumentar', '+50%', '3 meses'],
            ['Taxa de conversão de Leads em Vendas', 'Aumentar', 'de 12% para 20%', '4 meses'],
            ['Tempo médio de resposta comercial', 'Reduzir', '50%', '6 meses'],
          ],
        },
      ],
    },

    // ─── BLOCO 4 ─────────────────────────────────────
    {
      id: 4,
      title: 'Planejamento Comercial',
      description: 'Esteira de produtos, ICP, critérios de qualificação, follow-up estruturado, script e rotinas de monitoramento — a espinha dorsal do planejamento.',
      blocks: [
        { type: 'heading', level: 3, text: 'Esteira de Produtos' },
        { type: 'paragraph', text: 'A esteira organiza como o cliente entra, evolui e permanece no negócio. Ela conecta diferentes ofertas em uma lógica de crescimento de valor.' },
        {
          type: 'list',
          items: [
            'Produto de entrada — facilita a primeira compra',
            'Produto principal — gera faturamento',
            'Produto de continuidade — aumenta recorrência',
          ],
        },

        { type: 'heading', level: 3, text: 'ICP — Perfil de Cliente Ideal' },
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

        { type: 'heading', level: 3, text: 'Critérios de Qualificação de Leads' },
        { type: 'paragraph', text: 'Critérios de qualificação são filtros objetivos usados para separar quem tem real potencial de compra de quem ainda não está pronto. Eles existem para proteger o tempo do time comercial, aumentar a taxa de conversão e garantir que o esforço esteja concentrado em oportunidades com maior probabilidade de fechamento.' },
        {
          type: 'table',
          headers: ['Critério', 'Varejo', 'Prestação de Serviços', 'B2B'],
          rows: [
            ['Perfil financeiro', 'Está dentro da faixa de preço dos produtos', 'Tem capacidade de investir no serviço', 'Empresa com faturamento compatível'],
            ['Necessidade', 'Interesse claro no tipo de produto', 'Problema que o serviço resolve está presente', 'Dor alinhada à solução oferecida'],
            ['Momento de Compra', 'Intenção de compra imediata ou próxima', 'Busca ativa por solução', 'Projeto em andamento ou necessidade definida'],
            ['Autonomia de Decisão', 'Decide sozinho', 'Decide ou envolve poucas pessoas', 'Tem poder de decisão ou acesso ao decisor'],
            ['Urgência', 'Quer comprar agora ou em breve', 'Precisa resolver em curto prazo', 'Tem prazo ou pressão por resultado'],
          ],
        },

        { type: 'heading', level: 3, text: 'Follow-up — Acompanhamento Estruturado' },
        { type: 'paragraph', text: 'Follow-up é o processo estruturado de acompanhamento dos leads e oportunidades ao longo da jornada de compra. Ele garante que nenhuma negociação se perca por falta de contato, esquecimento ou ausência de condução. A maioria das vendas não acontece no primeiro contato, e é justamente no acompanhamento que a decisão amadurece.' },
        { type: 'callout', variant: 'highlight', text: 'Na prática, follow-up é disciplina. Significa ter prazos definidos, múltiplas tentativas e mensagens com objetivo claro: retomar a conversa, esclarecer dúvidas e conduzir o próximo passo.' },

        { type: 'heading', level: 4, text: 'Fluxo de entrada do lead' },
        {
          type: 'flow_timeline',
          nodes: [
            { label: 'Lead entrou', hint: 'responder em até 30 min' },
            { label: '3 horas', hint: 'sem resposta → retomar' },
            { label: '1 dia', hint: 'nova tentativa' },
            { label: '2 dias', hint: 'nova tentativa' },
            { label: '3 dias', hint: 'nova tentativa' },
            { label: '5 dias', hint: 'última tentativa' },
            { label: 'Perdido / Nutrição', hint: 'sem retorno — reativar futuramente', terminal: true },
          ],
        },

        { type: 'heading', level: 4, text: 'Fases do follow-up' },
        {
          type: 'phase_cards',
          items: [
            {
              number: 1,
              title: 'Primeiro atendimento',
              objective: 'Gerar conexão e avançar para qualificação',
              steps: [
                'Resposta imediata (até 30 min)',
                'Se não houver resposta: 3h → 1 dia → 2 dias',
                'Última tentativa com abordagem diferente (nova proposta ou pergunta direta)',
                'Sem retorno → classificar e seguir',
              ],
            },
            {
              number: 2,
              title: 'Após envio de orçamento/proposta',
              objective: 'Conduzir decisão e reduzir objeções',
              steps: [
                '1 dia após envio → confirmar recebimento',
                '2 dias → reforçar valor / tirar dúvidas',
                '3 a 5 dias → nova abordagem (benefício, urgência, prova social)',
                '7 dias → última tentativa estruturada',
                'Sem retorno → classificar como perdido ou em nutrição',
              ],
            },
            {
              number: 3,
              title: 'Fechamento do negócio',
              objective: 'Garantir conclusão e evitar desistência',
              steps: [
                'Após aceite → confirmação imediata',
                'Envio de instruções claras (pagamento, próximos passos)',
                'Follow-up em até 24h se não concluir',
                'Reforço de segurança e organização',
              ],
            },
            {
              number: 4,
              title: 'Pós-venda',
              objective: 'Gerar retenção, indicação e novas oportunidades',
              steps: [
                '1 a 3 dias após entrega → verificar satisfação',
                'Solicitar feedback ou avaliação',
                'Identificar oportunidades de continuidade (upsell ou recorrência)',
                'Manter contato periódico (relacionamento)',
              ],
            },
          ],
        },

        { type: 'heading', level: 3, text: 'Script de Vendas' },
        { type: 'paragraph', text: 'Script de vendas é a estrutura que organiza como a conversa com o cliente deve acontecer em cada etapa do processo comercial. Ele define o que perguntar, como conduzir, como apresentar a solução e como avançar para o próximo passo. O objetivo não é robotizar o atendimento, mas garantir clareza, consistência e eficiência na comunicação.' },
        { type: 'paragraph', text: 'Todas as interações com o cliente devem ser previamente estruturadas: mensagens de WhatsApp, ligações, respostas a objeções e follow-ups. Quando cada vendedor fala de um jeito, a empresa perde padrão, gera ruído e compromete a experiência. Quando existe um script validado, o atendimento se torna mais profissional e a conversão aumenta.' },
        { type: 'paragraph', text: 'Hoje, a tecnologia facilita muito esse processo. Com bons prompts, é possível usar ferramentas de inteligência artificial para criar, testar e otimizar scripts rapidamente. Mais velocidade, mais consistência e melhor qualidade na abordagem.' },
        { type: 'callout', variant: 'highlight', text: 'Para gerar o seu script comercial com IA, abra a ferramenta Script de Vendas na Caixa de Ferramentas. Se você já rodou o Perfil de Cliente Ideal (ICP), ele entra preenchido automaticamente.' },

        { type: 'heading', level: 3, text: 'Monitoramento e Rotinas de Acompanhamento' },
        { type: 'paragraph', text: 'Planejamento sem acompanhamento vira intenção. É a rotina de monitoramento que transforma metas em resultado real. Quando a empresa acompanha seus números com frequência definida, ela consegue identificar desvios rapidamente, corrigir o caminho e evitar que pequenos problemas virem grandes perdas.' },

        {
          type: 'phase_cards',
          columns: 3,
          items: [
            {
              number: 1,
              title: 'Diária',
              objective: 'Gerente com vendedores — foco em volume e execução',
              steps: [
                'Leads recebidos',
                'Leads atendidos',
                'Leads qualificados',
                'Orçamentos enviados',
                'Vendas fechadas',
                'Tempo de resposta',
              ],
            },
            {
              number: 2,
              title: 'Semanal',
              objective: 'Gestão de marketing e vendas — foco em eficiência do processo',
              steps: [
                'Taxa de leads qualificados',
                'Conversão por etapa do funil',
                'Origem dos leads mais qualificados',
                'Gargalos no processo',
              ],
            },
            {
              number: 3,
              title: 'Mensal',
              objective: 'Gerente de vendas com empresário — foco em resultado e direção',
              steps: [
                'VGV — Valor Geral de Vendas',
                'Vendas por produto',
                'Metas atingidas',
              ],
            },
          ],
        },
      ],
    },

    // ─── BLOCO 5 ─────────────────────────────────────
    {
      id: 5,
      title: 'Montando um Time de Vendas de Alta Performance',
      description: 'Nenhuma estratégia comercial se sustenta sem pessoas bem posicionadas. Crescer com consistência exige um time alinhado, com funções definidas e perfis preparados para executar.',
      blocks: [
        { type: 'paragraph', text: 'Nenhuma estratégia comercial se sustenta sem pessoas bem posicionadas. Crescer com consistência exige mais do que esforço individual. Exige um time alinhado, com funções bem definidas, responsabilidades claras e perfis preparados para executar. O que diferencia empresas que escalam com leveza das que travam no operacional é simples: a estrutura do time comercial.' },
        { type: 'paragraph', text: 'Neste capítulo, você vai aprender como montar um time de vendas eficiente e orientado a resultados — definição das funções comerciais mais estratégicas, perfis ideais para cada cargo, contratações inteligentes, organização baseada em produtividade e ferramentas práticas como o Mapa Comercial Ideal, modelos de Job Description e a Matriz de Eisenhower adaptada ao comercial.' },

        { type: 'heading', level: 3, text: 'Matriz de Eisenhower Comercial' },
        { type: 'paragraph', text: 'Delegar com estratégia é tão importante quanto vender. Muitos empresários se sobrecarregam porque não sabem o que priorizar e o que pode (e deve) ser delegado. A Matriz de Eisenhower ajuda a resolver isso de forma visual e prática.' },
        { type: 'heading', level: 4, text: 'O que é?' },
        { type: 'paragraph', text: 'É uma ferramenta de tomada de decisão baseada em dois critérios: urgência e importância. Ela ajuda a organizar as atividades do time e do gestor, evitando que o comercial fique apagando incêndio e esquecendo do estratégico.' },
        { type: 'heading', level: 4, text: 'Para que serve?' },
        {
          type: 'list',
          items: [
            'Delegar com inteligência',
            'Priorizar tarefas de impacto',
            'Evitar desperdício de tempo',
            'Concentrar energia onde realmente há retorno',
          ],
        },
        { type: 'heading', level: 4, text: 'Como funciona?' },
        { type: 'paragraph', text: 'A matriz divide as tarefas em 4 quadrantes:' },
        {
          type: 'table',
          headers: ['Urgente', 'Não Urgente'],
          rows: [
            ['Importante → Faça agora', 'Importante → Agende com data e foco'],
            ['Não Importante → Delegue com clareza', 'Não Importante → Elimine ou repense'],
          ],
        },
        { type: 'heading', level: 4, text: 'Exemplo aplicado' },
        {
          type: 'list',
          items: [
            'Importante e Urgente: proposta para lead quente com prazo curto',
            'Importante e Não Urgente: treinamento do time / revisão de funil',
            'Não importante e Urgente: responder dúvida frequente que poderia ser automatizada',
            'Não importante e Não urgente: reuniões sem pauta ou pedidos que poderiam ser resolvidos por outro setor',
          ],
        },

        { type: 'heading', level: 3, text: 'Sua Matriz de Eisenhower Comercial' },
        { type: 'paragraph', text: 'Liste as tarefas que tomam o seu tempo na operação comercial. O Maestro distribui cada uma nos 4 quadrantes (faça agora / agende / delegue / elimine) e indica para qual papel delegar.' },
        { type: 'activity', activity_key: 'vendas-bloco-5-eisenhower' },

        { type: 'heading', level: 3, text: 'Funções do Time de Vendas' },
        { type: 'paragraph', text: 'Uma operação comercial de alta performance exige que cada pessoa jogue na sua posição ideal. Ter um time completo não significa ter mais gente, mas sim ter os papéis certos bem distribuídos. Isso reduz sobrecarga, aumenta a conversão e traz mais previsibilidade.' },
        {
          type: 'table',
          headers: ['Função', 'Papel na Jornada Comercial', 'Habilidades Chave'],
          rows: [
            ['Farmer', 'Cuida da base de clientes ativos. Trabalha retenção, expansão e recompra.', 'Escuta ativa, foco em relacionamento, organização'],
            ['Hunter', 'Caçador de novas oportunidades. Atua com prospecção ativa e conversão de novos clientes.', 'Comunicação persuasiva, resiliência, alta energia'],
            ['SDR (Sales Development Representative)', 'Primeiro contato com o lead. Qualifica oportunidades e agenda reuniões.', 'Capacidade de análise, empatia, objetividade'],
            ['Closer', 'Responsável por fechar negócio. Assume leads qualificados e conduz até a assinatura.', 'Argumentação, autoridade, domínio do produto'],
            ['Customer Success (CS)', 'Garante a entrega de valor no pós-venda. Foco em retenção, expansão e satisfação.', 'Visão analítica, empatia, organização de processos'],
            ['Pré-venda Técnica (B2B)', 'Suporte consultivo em vendas técnicas. Participa em propostas mais complexas.', 'Capacidade técnica, clareza de explicação, domínio de produto/serviço'],
            ['Assistente Comercial', 'Apoio operacional ao time de vendas. Prepara documentos, atualiza CRM, organiza agenda.', 'Agilidade, atenção aos detalhes, organização'],
          ],
        },
        { type: 'callout', variant: 'info', text: 'Em empresas pequenas, uma pessoa pode acumular mais de um papel. O segredo está em entender qual perfil é mais estratégico para a fase atual do seu negócio e mapear lacunas que precisam ser preenchidas.' },

        { type: 'heading', level: 3, text: 'Contratações Comerciais Inteligentes' },
        { type: 'paragraph', text: 'Contratar para vendas não é sobre contratar o "mais simpático". É sobre encontrar quem tem perfil para aprender rápido, se adaptar ao processo e entregar resultado com consistência.' },
        { type: 'heading', level: 4, text: 'Perfil do Vendedor Ideal — Método Maestro' },
        { type: 'paragraph', text: 'O vendedor ideal para uma operação estruturada precisa unir três grandes blocos — Soft Skills, Hard Skills e Fit com o modelo comercial da empresa.' },
        {
          type: 'phase_cards',
          columns: 3,
          items: [
            {
              number: 1,
              title: 'Soft Skills',
              objective: 'Habilidades comportamentais',
              steps: [
                'Comunicação clara e direta',
                'Escuta ativa e empatia',
                'Persistência e resiliência emocional',
                'Proatividade e autonomia',
                'Capacidade de aprender com feedback',
              ],
            },
            {
              number: 2,
              title: 'Hard Skills',
              objective: 'Habilidades técnicas',
              steps: [
                'Domínio do produto/serviço',
                'Organização e disciplina no uso de CRM',
                'Noções básicas de automação e ferramentas digitais',
                'Capacidade de análise de funil e performance',
                'Expertise no segmento de atuação da empresa',
              ],
            },
            {
              number: 3,
              title: 'Fit',
              objective: 'Alinhamento com o modelo comercial da empresa',
              steps: [
                'Estilo de venda e comunicação com o cliente (consultiva? rápida? B2B? recorrente?)',
                'Nível de autonomia exigido',
                'Ritmo e modelo de remuneração',
              ],
            },
          ],
        },

        { type: 'callout', variant: 'highlight', text: 'Para construir o perfil do seu vendedor ideal com IA, abra a ferramenta Perfil do Vendedor Ideal na Caixa de Ferramentas — ela monta a tríade Soft / Hard / Fit, red flags, perguntas de triagem e um teste prático de 30 minutos.' },

        { type: 'heading', level: 3, text: 'Mapeamento de Perfil Comportamental' },
        { type: 'paragraph', text: 'Colocar a pessoa certa na função certa economiza meses de frustração, tanto para o gestor quanto para o colaborador. O mapeamento de perfis ajuda a alinhar comportamentos esperados com as exigências da função.' },
        { type: 'heading', level: 4, text: 'Por que isso é importante?' },
        {
          type: 'list',
          items: [
            'Aumenta a chance de contratação acertada',
            'Reduz rotatividade',
            'Ajuda a desenvolver planos de carreira',
            'Traz mais performance e satisfação no trabalho',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Ferramenta recomendada: Teste das 16 Personalidades (MBTI) — gratuito, fácil de aplicar, oferece insights úteis sobre comunicação, tomada de decisão e estilo de trabalho. https://www.16personalities.com/br' },

        { type: 'heading', level: 3, text: 'Processo Seletivo — Agilidade com Qualidade' },
        { type: 'paragraph', text: 'Contratar bem não precisa ser demorado, só precisa ser estruturado.' },
        { type: 'heading', level: 4, text: 'Principais etapas' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Criação da vaga com base no Job Description',
            'Divulgação em canais estratégicos (LinkedIn, grupos de vendas, redes de networking)',
            'Formulário de triagem no Google Forms (escolaridade, experiência, cursos, upload de currículo)',
            'Dinâmica prática ou simulação de atendimento (role play)',
            'Entrevista final com o líder da área',
          ],
        },

        { type: 'heading', level: 3, text: 'Checklist de Onboarding e Primeiros 30 Dias' },
        { type: 'paragraph', text: 'O sucesso de um novo vendedor começa antes mesmo da primeira ligação ou reunião com cliente. Um onboarding bem estruturado acelera o aprendizado, evita erros, reduz o tempo até os primeiros resultados e aumenta a retenção do colaborador.' },
        { type: 'heading', level: 4, text: 'Cronograma das primeiras 4 semanas' },
        {
          type: 'table',
          headers: ['Período', 'Objetivo'],
          rows: [
            ['Semana 1', 'Entender empresa, cultura e função'],
            ['Semana 2', 'Aprender processos e ferramentas'],
            ['Semana 3', 'Começar execução com supervisão'],
            ['Semana 4', 'Ganhar autonomia inicial'],
          ],
        },
        { type: 'heading', level: 4, text: 'O que o onboarding deve conter' },
        {
          type: 'list',
          ordered: true,
          items: [
            'Apresentação da empresa — propósito, cultura, história, diferenciais, time, líderes, códigos de conduta',
            'Treinamento sobre produtos/serviços — catálogo detalhado, benefícios, objeções comuns, casos de sucesso',
            'Processo comercial e uso do CRM — etapas do funil, campos, relatórios, fluxos de automação',
            'Script de vendas e argumentação — Kit de Scripts, role play, análise de objeções frequentes',
            'Metas e acompanhamento — metas dos primeiros 30 dias, cronograma de feedbacks (7, 15, 30 dias), checkpoints',
          ],
        },
        { type: 'heading', level: 4, text: 'Boas práticas para um onboarding de alta performance' },
        {
          type: 'list',
          items: [
            'Tenha um responsável claro pela integração (gestor direto ou líder comercial)',
            'Documente o processo em um manual interno ou trilha de vídeos curtos',
            'Evite sobrecarga no início. Combine teoria com prática real',
            'Dê feedbacks constantes nos primeiros dias para corrigir e orientar com agilidade',
            'Celebre pequenas conquistas e primeiros resultados — isso reforça confiança e engajamento',
          ],
        },
        { type: 'callout', variant: 'highlight', text: 'Um bom onboarding não é só uma recepção: é a construção de um vendedor alinhado com a cultura, seguro no processo e comprometido com as metas. E isso começa com clareza, acolhimento e estrutura.' },
      ],
    },

    // ─── BLOCO 6 ─────────────────────────────────────
    {
      id: 6,
      title: 'Tecnologia de Vendas',
      description: 'IA no atendimento, CRM, automação e análise de pipeline — o stack que acelera resultado.',
      blocks: [
        { type: 'paragraph', text: 'O tempo de resposta é um dos fatores mais críticos na conversão de leads. Empresas que respondem em até 5 minutos têm taxas de conversão muito superiores às que demoram horas ou dias. É aqui que a IA transforma o atendimento — não substituindo o humano, mas garantindo que nenhum lead espere sem resposta.' },

        { type: 'heading', level: 3, text: 'IA no Atendimento e Qualificação de Leads' },
        {
          type: 'table',
          headers: ['Aplicação', 'Como implementar', 'Resultado esperado'],
          rows: [
            ['Resposta imediata no WhatsApp', 'Chatbot com IA recebe o lead, confirma interesse e coleta informações básicas', 'Nenhum lead sem resposta — mesmo às 2h da manhã'],
            ['FAQ automatizado', 'IA responde perguntas frequentes sem depender do time — disponível 24h', 'Redução de 60% no tempo do time com dúvidas repetitivas'],
            ['Qualificação inicial', 'Chatbot faz perguntas de qualificação e classifica o lead antes de passar para o vendedor', 'Vendedor recebe só leads com real potencial de compra'],
            ['Agendamento automático', 'IA integrada à agenda para marcar reunião diretamente no atendimento', 'Eliminação da troca de mensagens para agendar — 1 clique'],
            ['Triagem por canal e perfil', 'IA direciona o lead para o setor ou vendedor correto com base na dor identificada', 'Atendimento especializado desde o primeiro contato'],
            ['Atendimento fora do horário', 'Respostas automáticas inteligentes que mantêm o lead ativo até o próximo dia útil', 'Zero leads perdidos por demora de resposta fora do horário'],
          ],
        },

        { type: 'heading', level: 3, text: 'O que um Chatbot com IA Faz — e o que Não Faz' },
        {
          type: 'table',
          headers: ['O chatbot com IA FAZ', 'O chatbot com IA NÃO FAZ'],
          rows: [
            ['Responde perguntas frequentes com precisão', 'Negocia condições complexas que exigem sensibilidade'],
            ['Qualifica o lead com perguntas inteligentes', 'Fecha vendas de alto valor ou alto relacionamento'],
            ['Agenda reuniões diretamente no calendário', 'Resolve situações de crise ou insatisfação profunda do cliente'],
            ['Envia materiais, propostas e links automaticamente', 'Toma decisões estratégicas pelo negócio'],
            ['Funciona 24 horas, 7 dias por semana', 'Substitui o toque humano em momentos críticos da jornada'],
            ['Coleta informações e alimenta o CRM automaticamente', 'Gera relacionamento genuíno de longo prazo sem supervisão humana'],
          ],
        },

        { type: 'heading', level: 3, text: 'CRM — Customer Relationship Management' },
        { type: 'paragraph', text: 'O CRM é o sistema que organiza o relacionamento com leads e clientes ao longo de toda a jornada comercial. Ele registra interações, acompanha negociações e permite visualizar o funil de vendas em tempo real. Sem CRM, o controle fica disperso em mensagens, planilhas e memória. Com CRM, o processo ganha organização, histórico e previsibilidade.' },
        { type: 'heading', level: 4, text: 'Funções Essenciais do CRM' },
        {
          type: 'list',
          items: [
            'Registro centralizado — todos os leads e clientes em um único lugar, com histórico completo de cada interação',
            'Organização por etapas do funil — cada lead em seu estágio correto, visibilidade total do pipeline em tempo real',
            'Controle de oportunidades — qual proposta está aberta, qual esfriou, qual precisa de follow-up urgente',
            'Integração com automação — gatilhos automáticos disparados conforme o lead avança ou para no funil',
            'Histórico para o time — qualquer vendedor retoma a conversa com contexto completo, sem o cliente repetir nada',
          ],
        },

        { type: 'heading', level: 3, text: 'Pipeline de Vendas no CRM — Etapas, Responsáveis e Prazos' },
        {
          type: 'table',
          headers: ['Etapa', 'O que acontece', 'Responsável', 'Prazo máximo'],
          rows: [
            ['Lead Novo', 'Acabou de entrar — ainda não foi contatado ou qualificado', 'SDR', '30 minutos para primeiro contato'],
            ['Em Qualificação', 'SDR está coletando informações e avaliando fit', 'SDR', 'Até 48h para classificar'],
            ['Reunião Agendada', 'Qualificado — reunião com Closer marcada', 'SDR → Closer', 'Em até 5 dias úteis'],
            ['Proposta Entregue', 'Closer apresentou e enviou proposta formal', 'Closer', 'Follow-up em 24h após envio'],
            ['Em Negociação', 'Cliente avalia, pede ajustes, levanta objeções', 'Closer', 'Resolução em até 7 dias'],
            ['Oferta Aceita', 'Cliente aprovou — em processo de formalização', 'Closer → CS', 'Formalização em 48h'],
            ['Cliente Conquistado', 'Venda fechada — entra na régua de pós-venda', 'CS', 'Onboarding em 24h'],
          ],
        },

        { type: 'heading', level: 4, text: 'CRM + IA — O que a Integração Permite' },
        {
          type: 'list',
          items: [
            'Classificação automática de leads com base no comportamento e perfil',
            'Alerta para leads que estão esfriando e precisam de follow-up urgente',
            'Sugestão da próxima ação para cada negociação com base no histórico',
            'Análise de probabilidade de fechamento por oportunidade — foco no que tem mais chance',
            'Geração automática de tarefas para o time com base no estágio do lead',
            'Resumo inteligente do histórico do lead antes de cada contato',
          ],
        },

        { type: 'heading', level: 3, text: 'CRMs Recomendados — Por Estágio do Negócio' },
        {
          type: 'table',
          headers: ['Ferramenta', 'Perfil ideal', 'Destaque principal'],
          rows: [
            ['CRM com AP', 'Empresas brasileiras: especialmente de Marketing', 'Funil unificado marketing + vendas com automação nativa em PT-BR'],
            ['Pipedrive', 'Times de vendas que precisam de pipeline visual simples e eficiente', 'Interface mais intuitiva do mercado — foco em gestão visual do funil'],
            ['HubSpot', 'Empresas em crescimento que precisam de CRM + Marketing + Service integrados', 'Versão gratuita robusta — escala naturalmente conforme o negócio cresce'],
          ],
        },

        { type: 'heading', level: 3, text: 'Automação Aplicada ao Processo Comercial' },
        { type: 'paragraph', text: 'A automação garante que o processo comercial avance mesmo quando o time não está disponível. Mensagens, e-mails, lembretes e follow-ups acontecem no momento certo, com base em comportamento e estágio do lead.' },
        { type: 'heading', level: 4, text: 'Aplicações práticas' },
        {
          type: 'list',
          items: [
            'Sequências de e-mails automáticos a partir de comportamento específico (baixar e-book ou solicitar orçamento)',
            'Mensagens de WhatsApp programadas por etapa do funil',
            'Envio de conteúdo segmentado (exemplo: apenas para clientes sem compra há mais de 60 dias)',
            'Lembretes e follow-ups automáticos',
          ],
        },
        { type: 'heading', level: 4, text: 'Segmentação e personalização' },
        {
          type: 'list',
          items: [
            'Leads por interesse — segmentar por produto, tema ou conteúdo consumido',
            'Leads por estágio no funil — mensagens diferentes para quem acabou de entrar vs. quem está próximo de decidir',
            'Leads por comportamento — ações tomadas pelo lead (abriu e-mail, clicou em link, visitou página de preços)',
          ],
        },

        { type: 'heading', level: 3, text: 'IA na Análise e Tomada de Decisão' },
        { type: 'paragraph', text: 'Uma das funções mais subestimadas da IA nas vendas é a análise. Você pode colar dados, relatórios e métricas diretamente no chat e pedir para a IA interpretar, identificar padrões e sugerir ações — em segundos, o que antes levava horas de planilha.' },
        { type: 'heading', level: 4, text: 'Aplicações práticas' },
        {
          type: 'list',
          items: [
            'Métricas do funil — taxa de conversão por etapa, volume de leads, ciclo de venda médio',
            'Dados de vendas — tendências, sazonalidade, variação por vendedor e por produto',
            'Motivos de perda — analisar as razões mais frequentes e identificar padrões',
            'Feedback de clientes — reclamações, sugestões e padrões de satisfação',
            'Performance do time — comparação entre vendedores, identificação de gaps de habilidade',
            'Previsão de faturamento — forecast baseado no pipeline atual e nas taxas históricas',
          ],
        },

        { type: 'activity', activity_key: 'vendas-bloco-6-stack-tecnologia' },
      ],
    },

    // ─── BLOCO 7 ─────────────────────────────────────
    {
      id: 7,
      title: 'Times de Alta Performance',
      description: 'Modelos de contratação, cargos de Inside Sales (SDR, BDR, Closer, Farmer, CS), MBTI, processo seletivo, onboarding e treinamento contínuo.',
      blocks: [
        { type: 'heading', level: 3, text: 'Modelos de Contratação' },
        { type: 'paragraph', text: 'Montar um time não é apenas contratar pessoas — é definir qual estrutura faz sentido para o momento do negócio. Cada modelo tem vantagens, limitações e aplicações específicas. O erro mais comum é contratar no formato errado para a necessidade atual.' },
        {
          type: 'table',
          headers: ['Modelo', 'Quando usar', 'Vantagem', 'Ponto de atenção'],
          rows: [
            ['Equipe interna', 'Operação constante e estratégica', 'Controle e alinhamento', 'Custo fixo e necessidade de gestão'],
            ['Freelancers', 'Demandas específicas', 'Flexibilidade e agilidade', 'Dependência individual'],
            ['Consultorias', 'Direcionamento e estruturação', 'Clareza e visão técnica', 'Execução depende da equipe'],
            ['Agências', 'Execução completa', 'Estrutura pronta', 'Necessidade de acompanhamento próximo'],
          ],
        },

        { type: 'heading', level: 3, text: 'Cargos e Funções — Inside Sales' },
        { type: 'paragraph', text: 'Montar um time de Inside Sales é como montar um motor: cada peça tem um encaixe perfeito para que o combustível (leads) vire energia (receita).' },

        {
          type: 'phase_cards',
          columns: 3,
          items: [
            {
              icon: '🎯',
              title: 'SDR',
              objective: 'Sales Development Representative — motor de tração que qualifica contatos e agenda reuniões para o Closer.',
              steps: [
                'O que faz: qualifica todos os novos contatos, atende leads de marketing e faz prospecção ativa. Foco em identificar a dor, validar o fit e agendar a reunião.',
                'Produtividade: 55 a 75 atividades diárias (ligações, WhatsApp e e-mails).',
                'Benchmark: 10 a 16 reuniões agendadas por mês.',
              ],
            },
            {
              icon: '🔍',
              title: 'BDR',
              objective: 'Business Development Representative — foca em outbound, caça quem ainda não conhece a empresa.',
              steps: [
                'O que faz: prospecção ativa, lista de contatos frios e abertura de portas em contas estratégicas.',
                'Produtividade: 50 a 70 atividades diárias (exige mais pesquisa que o SDR).',
                'Benchmark: 8 a 12 reuniões agendadas por mês.',
              ],
            },
            {
              icon: '🤝',
              title: 'Closer / AE',
              objective: 'Account Executive — recebe a bola redonda do SDR/BDR para marcar o gol.',
              steps: [
                'O que faz: demonstração do produto, negociação, quebra de objeções e fechamento.',
                'Produtividade: 4 a 6 reuniões (demos) por dia.',
                'Proporção: 1 Closer para cada 2-3 SDRs. Taxa de fechamento de 20% a 30%.',
              ],
            },
            {
              icon: '🌱',
              title: 'Farmer / AM',
              objective: 'Account Manager — enquanto o Closer caça, o Farmer cultiva a terra.',
              steps: [
                'O que faz: gerencia a carteira de clientes ativos, com foco em Upsell e Cross-sell.',
                'Produtividade: 50 a 100 contas (High Touch) ou até 300+ (Low Touch).',
                'Meta: LTV (Lifetime Value) e expansão de receita na base.',
              ],
            },
            {
              icon: '💚',
              title: 'Customer Success',
              objective: 'Garante que o cliente extraia valor e não cancele — do onboarding à retenção.',
              steps: [
                'O que faz: implementação (Onboarding) e retenção — previne o Churn.',
                'Produtividade: monitora o Health Score da base e roda QBRs trimestrais.',
              ],
            },
            {
              icon: '🧭',
              title: 'Gerente Comercial',
              objective: 'Sales Manager — lidera, faz coaching e garante previsibilidade do pipeline.',
              steps: [
                'O que faz: coaching 1:1, análise de pipeline, forecast e ajuste de estratégia.',
                'Produtividade: no máximo 8 liderados diretos por gerente.',
              ],
            },
          ],
        },

        { type: 'heading', level: 3, text: 'Benchmarks por Cargo' },
        {
          type: 'table',
          headers: ['Cargo', 'Atividades / Dia (Toques)', 'Benchmark de Entrega (Mês)'],
          rows: [
            ['SDR', '60–80', '15+ Reuniões Qualificadas'],
            ['Closer', '5–8 reuniões', 'Taxa de fechamento de 20% a 30%'],
            ['Farmer', '10–15 contatos de base', 'Retenção > 90% e Expansão de Base'],
          ],
        },

        { type: 'heading', level: 3, text: 'Perfil Comportamental — MBTI' },
        { type: 'paragraph', text: 'Pessoas diferentes performam melhor em funções diferentes. O MBTI (Myers-Briggs Type Indicator) é uma metodologia que classifica perfis comportamentais com base em como as pessoas pensam, decidem e interagem.' },
        {
          type: 'list',
          items: [
            'Mapeamento de perfil — entender como a pessoa trabalha',
            'Fit cultural — avaliar se combina com o ambiente da empresa',
            'Desempenho — alocar melhor cada pessoa na função correta',
            'Perfil analítico → melhor em processos e dados',
            'Perfil comunicador → melhor em vendas e relacionamento',
          ],
        },

        { type: 'heading', level: 3, text: 'Processo Seletivo e Onboarding' },
        { type: 'paragraph', text: 'Contratar errado custa caro — em tempo, dinheiro e energia. Um processo seletivo estruturado reduz esse risco e aumenta a chance de acerto.' },
        { type: 'heading', level: 4, text: 'Estrutura do processo seletivo' },
        {
          type: 'list',
          items: [
            'Definição clara de função e habilidades (Job Description)',
            'Etapas de seleção: triagem, entrevista, teste prático',
            'Avaliação técnica e comportamental',
            'Validação de alinhamento com a empresa',
          ],
        },
        { type: 'heading', level: 3, text: 'Treinamento e Desenvolvimento' },
        { type: 'paragraph', text: 'Performance não vem de talento isolado, vem de método. Empresas que treinam criam padrão, consistência e evolução contínua. Treinamento precisa ser constante — não é evento pontual, é rotina.' },
        {
          type: 'list',
          items: [
            'Capacitação contínua — aprendizado constante',
            'Padronização de processos — todos executam da mesma forma',
            'Aperfeiçoamento — ajustes com base em performance',
          ],
        },
        { type: 'heading', level: 4, text: 'Rotina de desenvolvimento' },
        {
          type: 'list',
          items: [
            'Treinamento semanal (técnico ou comportamental)',
            'Revisão de atendimentos e vendas',
            'Atualização de scripts e processos',
            'Feedback individual',
          ],
        },

        { type: 'heading', level: 3, text: 'Diagnóstico do seu time comercial' },
        { type: 'paragraph', text: 'Mapeie quem qualifica, quem fecha e quem cuida do pós hoje. O Maestro devolve a estrutura diagnosticada, o maior gargalo, o próximo passo e — se o papel estiver vago ou acumulado — o cargo prioritário a contratar.' },
        { type: 'activity', activity_key: 'vendas-bloco-5-time-comercial' },

        { type: 'heading', level: 3, text: 'Sua próxima contratação comercial' },
        { type: 'paragraph', text: 'Depois do diagnóstico, decida quem entra em seguida. O Maestro monta Job Description, 5 perguntas STAR e um teste prático de 1 hora para avaliar a habilidade mais importante.' },
        { type: 'activity', activity_key: 'vendas-bloco-5-proxima-contratacao' },
      ],
    },

    // ─── BLOCO 8 ─────────────────────────────────────
    {
      id: 8,
      title: 'Execução e Performance',
      description: 'Negociação, quebra de objeções e IA em scripts, propostas e follow-up — o que diferencia o bom vendedor do excelente.',
      blocks: [
        { type: 'heading', level: 3, text: 'Mapa de objeções do seu negócio' },
        { type: 'paragraph', text: 'Liste as 3 objeções que você ouve com mais frequência. O Maestro decodifica o que o cliente realmente quer dizer, devolve a melhor resposta consultiva e as perguntas de quebra que abrem a conversa antes de responder.' },
        { type: 'activity', activity_key: 'vendas-bloco-6-mapa-objecoes' },

        { type: 'heading', level: 3, text: 'Negociação e Quebra de Objeções' },
        { type: 'paragraph', text: 'Negociar não é "vencer" o cliente, é ajudá-lo a tomar a decisão que ele já sabe que precisa tomar, mas que o medo o impede. Para o empresário, dominar a negociação significa garantir que a margem de lucro não se perca em descontos desnecessários.' },
        {
          type: 'table',
          headers: ['Objeção', 'O que o cliente realmente diz', 'Estratégia de Resposta'],
          rows: [
            ['"Está caro"', 'Não vi valor suficiente para esse preço.', 'Isolamento: "Além do valor, existe algo mais que te impede de fechar? Se o preço for o que você espera, fechamos agora?"'],
            ['"Vou pensar"', 'Tenho medo de errar ou não é prioridade.', 'Urgência/Custo da Inércia: "O que exatamente você precisa avaliar? Cada dia sem essa solução custa X para você."'],
            ['"Falar com sócio/esposo"', 'Não tenho autoridade ou não estou convencido.', 'Inclusão: "O que você acha que ele(a) perguntaria que eu ainda não respondi? Quer que façamos uma breve call com os três?"'],
            ['"O concorrente é mais barato"', 'Não entendi por que você é diferente.', 'Foco em Valor: "Você está buscando o menor preço ou o resultado X? O concorrente entrega [Diferencial Único]?"'],
          ],
        },

        { type: 'heading', level: 3, text: 'Postura e Poder do Silêncio' },
        {
          type: 'list',
          items: [
            'Postura de Consultor: quem precisa mais da venda? Se você demonstra desespero, o cliente pede desconto. Se você demonstra autoridade, o cliente pede ajuda',
            'O Poder do Silêncio: após falar o preço ou responder uma objeção, cale-se. Quem fala primeiro após o preço geralmente entrega o desconto',
          ],
        },

        { type: 'heading', level: 3, text: 'IA nas Vendas — Script, Proposta e Negociação' },
        { type: 'paragraph', text: 'A IA não fecha a venda — o vendedor fecha. Mas a IA elimina as tarefas que consomem o tempo do vendedor antes, durante e depois da venda. Script personalizado, proposta estruturada, resposta à objeção, follow-up — tudo isso em minutos, com consistência e qualidade.' },
        {
          type: 'table',
          headers: ['Etapa', 'Aplicação da IA', 'Ganho real'],
          rows: [
            ['Script de abordagem', 'Gera script personalizado para cada perfil de lead, canal e estágio', 'Consistência — cada vendedor aborda com qualidade, não com improviso'],
            ['Qualificação aprofundada', 'Gera perguntas de diagnóstico certeiras baseadas no perfil do lead', 'Mais dor identificada, mais proposta alinhada, menos objeção'],
            ['Proposta comercial', 'Monta estrutura da proposta com base nas informações coletadas', 'Velocidade — proposta em 30 minutos, não em 2 dias'],
            ['Quebra de objeções', 'Gera 3 a 5 respostas para cada objeção com abordagens diferentes', 'Vendedor com mais argumentos, mais segurança, mais conversão'],
            ['Follow-up estruturado', 'Gera sequências de mensagens de acompanhamento para cada cenário', 'Nenhum lead esfria por falta de acompanhamento'],
            ['Treinamento do time', 'Cria simulações de atendimento para o time treinar sem depender de clientes reais', 'Time mais preparado sem custos de consultoria de vendas'],
            ['Análise de perda', 'Analisa os motivos de perda e sugere ajustes no processo', 'Ciclo de melhoria contínua baseado em dados reais'],
          ],
        },
      ],
    },

    // ─── BLOCO 9 ─────────────────────────────────────
    {
      id: 9,
      title: 'Integração com Marketing',
      description: 'SLA entre marketing e vendas, definição de MQL/SQL e rotinas de alinhamento — o sistema que elimina o ciclo de culpa.',
      blocks: [
        { type: 'heading', level: 3, text: 'Metas Individuais e Compartilhadas' },
        { type: 'paragraph', text: 'Marketing e vendas precisam operar como um único sistema, com metas individuais e metas compartilhadas claramente definidas. Quando cada área entende seu papel — marketing gerando demanda qualificada e vendas convertendo em faturamento — o processo flui.' },
        { type: 'paragraph', text: 'Além das metas próprias, é fundamental existir metas em comum, como faturamento e taxa de conversão geral. Isso força a colaboração e elimina a cultura de "empurrar" a responsabilidade.' },

        { type: 'heading', level: 3, text: 'Rotina de Integração' },
        { type: 'heading', level: 4, text: 'Semanal — tático (Marketing + Vendas)' },
        {
          type: 'list',
          items: [
            'Avaliação da qualidade dos leads',
            'Conversão por etapa',
            'Principais objeções levantadas pelo comercial',
            'Ajustes rápidos em campanhas e abordagem',
          ],
        },
        { type: 'heading', level: 4, text: 'Mensal — estratégico (gestão + empresário)' },
        {
          type: 'list',
          items: [
            'Análise do funil completo (marketing + vendas)',
            'Canais mais eficientes',
            'Ajuste de metas',
            'Priorização de novas ações',
          ],
        },

        { type: 'heading', level: 3, text: 'Boas Práticas de Integração' },
        {
          type: 'list',
          items: [
            'Feedback estruturado de leads — comercial classifica leads (bom/médio/ruim) para ajustar campanhas',
            'Alinhamento de linguagem — o que é prometido no marketing precisa ser o mesmo falado na venda',
            'Definição conjunta de metas — marketing e vendas participam da construção das metas compartilhadas',
            'Análise de perdas — por que os clientes não fecharam? (preço, timing, proposta, concorrência)',
            'Ajuste de funil — identificar onde os leads estão travando e agir diretamente no ponto crítico',
          ],
        },

        { type: 'heading', level: 3, text: 'Documente o seu MQL, SQL e SLA' },
        { type: 'paragraph', text: 'Preencha os 10 campos para formalizar o acordo entre marketing e vendas da sua empresa. O Maestro devolve um documento pronto para compartilhar com os dois times — a referência que encerra o ciclo de culpa.' },
        { type: 'activity', activity_key: 'vendas-bloco-9-mql-sql-sla' },

      ],
    },

    // ─── BLOCO 10 ─────────────────────────────────────
    {
      id: 10,
      title: 'Relacionamento e Pós-venda',
      description: 'A venda não termina no fechamento. IA no pós-venda, régua de relacionamento, NPS e upsell — o sistema que gera retenção e indicação.',
      blocks: [
        { type: 'paragraph', text: 'A venda não termina no fechamento. É no pós-venda que o negócio se torna sustentável. Empresas que estruturam relacionamento aumentam retenção, geram novas vendas, reduzem custo de aquisição e constroem reputação de forma consistente.' },
        { type: 'paragraph', text: 'O cliente satisfeito compra novamente, indica e fortalece a marca — sem necessidade de novo investimento em aquisição. Negligenciar o pós-venda é um dos erros mais caros: a empresa gasta para conquistar o cliente, mas não aproveita o potencial de continuidade.' },
        { type: 'callout', variant: 'highlight', text: 'Sem relacionamento, cada venda é isolada. Com relacionamento, cada cliente vira um ativo. Clientes que se sentem acompanhados no pós-venda têm 4x mais chance de indicar e 3x mais chance de comprar novamente.' },

        { type: 'heading', level: 3, text: 'IA no Pós-venda e Relacionamento' },
        { type: 'paragraph', text: 'A IA estrutura o relacionamento pós-venda de forma consistente, sem depender da memória ou disponibilidade do time — garantindo que cada cliente receba atenção no momento certo, com a mensagem certa.' },
        {
          type: 'table',
          headers: ['Aplicação', 'Como usar', 'Resultado esperado'],
          rows: [
            ['Mensagem de boas-vindas e onboarding', 'IA cria sequência de onboarding personalizada para o produto/serviço adquirido', 'Cliente começa bem — primeira impressão pós-compra excelente'],
            ['Check de satisfação inicial', 'IA gera a mensagem de check no dia 7 e analisa a resposta', 'Problemas identificados antes de virarem churn'],
            ['Pesquisa NPS automatizada', 'IA gera perguntas e analisa respostas classificando promotores, neutros e detratores', 'Termômetro de satisfação sem esforço operacional'],
            ['Reativação de clientes inativos', 'IA cria mensagens personalizadas com referência ao histórico do cliente', 'Recuperação de clientes que sumiram sem o time perceber'],
            ['Upsell e cross-sell', 'IA identifica oportunidades e gera abordagens baseadas no perfil de compra', 'Receita adicional sem novo CAC'],
            ['Pedido de indicação e depoimento', 'IA cria mensagens naturais para solicitar depoimento no momento de maior satisfação', 'Prova social gerada de forma sistemática e escalável'],
            ['Régua de relacionamento', 'IA monta sequência completa de contatos ao longo do tempo', 'Presença contínua sem sobrecarga do time'],
          ],
        },

        { type: 'heading', level: 3, text: 'Régua de Relacionamento — Sequência Completa' },
        { type: 'paragraph', text: 'A régua de relacionamento é a sequência planejada de contatos com o cliente ao longo do tempo. Ela garante presença contínua, reforça valor e mantém o cliente conectado com a marca.' },
        {
          type: 'table',
          headers: ['Momento', 'Ação', 'Objetivo'],
          rows: [
            ['Dia 1', 'Mensagem de boas-vindas e confirmação dos próximos passos', 'Gerar segurança — o cliente sente que está sendo acompanhado'],
            ['Dia 3', 'Conteúdo útil relacionado ao produto/serviço adquirido', 'Gerar valor imediato além da entrega — reduz arrependimento pós-compra'],
            ['Dia 7', 'Check de satisfação inicial — como está sendo a experiência?', 'Identificar problemas cedo — antes de virarem churn ou reclamação pública'],
            ['Dia 15', 'Dica prática ou insight que potencializa o resultado do cliente', 'Mostrar que você está investindo no sucesso dele, não apenas na entrega'],
            ['Dia 30', 'NPS — "De 0 a 10, o quanto você indicaria nossa empresa para alguém?"', 'Medir satisfação e identificar promotores para solicitar depoimento'],
            ['Dia 45', 'Abordagem de upsell ou produto complementar', 'Ampliar o valor do cliente no momento de maior satisfação'],
            ['Dia 90', 'Nova abordagem de relacionamento — conteúdo, novidade ou oferta exclusiva', 'Manter presença e reforçar que o cliente não é apenas uma transação'],
          ],
        },

        { type: 'heading', level: 3, text: 'Construa a Sua Régua de Pós-venda' },
        { type: 'paragraph', text: 'Agora é a hora de sair do genérico e documentar a régua de pós-venda do seu negócio. Defina o canal, o responsável e a mensagem-chave para cada momento — do Dia 1 ao Dia 45 — e escolha a ferramenta que vai automatizar os envios.' },
        { type: 'activity', activity_key: 'vendas-bloco-10-regua-relacionamento' },

        { type: 'heading', level: 3, text: 'Pesquisa de Satisfação — NPS' },
        { type: 'paragraph', text: 'O NPS (Net Promoter Score) é uma forma simples e eficaz de medir a satisfação do cliente. A pergunta central é: "De 0 a 10, o quanto você indicaria nossa empresa para alguém?"' },
        {
          type: 'table',
          headers: ['Classificação', 'Pontuação', 'Ação recomendada'],
          rows: [
            ['Promotores (satisfeitos)', '9 a 10', 'Solicitar depoimentos, avaliações e oferecer novo produto ou upgrade'],
            ['Neutros', '7 a 8', 'Nutrir com conteúdo educativo'],
            ['Detratores (insatisfeitos)', '0 a 6', 'Tratar o problema e recuperar a experiência antes de vender novamente'],
          ],
        },

        { type: 'heading', level: 3, text: 'Upsell — Novas Ofertas' },
        { type: 'paragraph', text: 'Clientes que já compraram e tiveram uma boa experiência são os mais propensos a comprar novamente. O upsell consiste em oferecer novos produtos ou serviços para esses clientes, aumentando o valor gerado por cada relacionamento.' },
        {
          type: 'list',
          items: [
            'Nota alta (9–10): solicitar depoimento e oferecer novo produto ou upgrade',
            'Nota média (7–8): nutrir e educar antes de ofertar',
            'Nota baixa (0–6): resolver o problema antes de vender novamente',
          ],
        },

      ],
    },

    // ─── BLOCO 11 ─────────────────────────────────────
    {
      id: 11,
      title: 'Educação Continuada do Time Comercial',
      description: 'Times comerciais de alta performance são movidos por uma cultura de aprendizado constante. Eles estudam, testam, ajustam e evoluem todos os dias.',
      blocks: [
        { type: 'paragraph', text: 'Nenhuma ferramenta funciona sozinha. Nenhuma estratégia entrega resultado sem gente preparada para executá-la. É por isso que times comerciais de alta performance são movidos por uma cultura de aprendizado constante. Eles estudam, testam, ajustam e evoluem todos os dias, não só quando as vendas caem ou quando entra alguém novo na equipe.' },
        { type: 'paragraph', text: 'Neste capítulo, você vai estruturar um plano de desenvolvimento contínuo para o seu time de vendas, com trilhas técnicas, comportamentais e ferramental. Vai entender como usar simulações práticas (role play), definir uma agenda realista de treinamentos e transformar o aprendizado em rotina, sem travar a operação e sem depender de grandes investimentos.' },
        { type: 'callout', variant: 'highlight', text: 'Um vendedor que aprende mais, vende melhor. E uma equipe que cresce junta constrói resultados sólidos, duradouros e replicáveis.' },

        { type: 'heading', level: 3, text: 'Principais Treinamentos Comerciais' },

        { type: 'heading', level: 4, text: '1. Atualização Técnica — Produtos e Serviços' },
        { type: 'paragraph', text: 'Vender bem começa com domínio profundo daquilo que se vende. Toda vez que há lançamento, atualização ou mudança de posicionamento nos produtos e serviços, o time precisa ser treinado.' },
        { type: 'paragraph', text: 'Como aplicar:' },
        {
          type: 'list',
          items: [
            'Crie um quadro de necessidades técnicas por vendedor',
            'Faça reuniões mensais de alinhamento técnico',
            'Use materiais de apoio como fichas técnicas, vídeos e FAQs (listas de perguntas frequentes)',
          ],
        },

        { type: 'heading', level: 4, text: '2. Uso de Ferramentas Tecnológicas' },
        { type: 'paragraph', text: 'Não adianta contratar novas soluções se o time não sabe usá-las. A cada nova ferramenta ou atualização relevante, é essencial capacitar todos os envolvidos.' },
        { type: 'paragraph', text: 'Quando treinar:' },
        {
          type: 'list',
          items: [
            'Ao implantar uma nova ferramenta',
            'Após grandes atualizações',
            'Sempre que identificar baixa adesão ou dificuldade de uso',
          ],
        },
        { type: 'paragraph', text: 'Como avaliar:' },
        {
          type: 'list',
          items: [
            'Crie um miniquiz prático após cada ferramenta nova',
            'Acompanhe indicadores de uso dentro das plataformas',
          ],
        },

        { type: 'heading', level: 4, text: '3. Role Play — Simulações de Vendas Reais' },
        { type: 'paragraph', text: 'É no ensaio que o time aprende o que dizer, como argumentar, quando pausar e como contornar objeções. O role play é uma das técnicas mais eficazes de capacitação em vendas.' },
        { type: 'paragraph', text: 'Como fazer:' },
        {
          type: 'list',
          items: [
            'Crie um roteiro com cenário, produto e objeções típicas',
            'Faça duplas entre vendedores ou entre líder e colaborador',
            'Grave as simulações (se possível) e revise em conjunto',
            'Dê feedbacks construtivos e destaque pontos fortes',
          ],
        },

        { type: 'heading', level: 3, text: 'Cronograma de Treinamentos' },
        { type: 'heading', level: 4, text: 'Por que ter uma agenda fixa?' },
        { type: 'paragraph', text: 'Porque se o aprendizado não estiver na agenda, ele será sempre adiado. Estabelecer datas fixas cria ritmo, mostra comprometimento e ajuda na organização da equipe.' },
        { type: 'heading', level: 4, text: 'Sugestão de frequência' },
        {
          type: 'list',
          items: [
            'Treinamento leve semanal (30–40 min)',
            'Encontros mais profundos mensais (role play, atualizações técnicas, cases e novidades)',
            'Revisões trimestrais com acompanhamento de indicadores, feedback individual e plano de desenvolvimento',
          ],
        },

        { type: 'heading', level: 3, text: 'Exemplo de Cronograma Trimestral' },
        {
          type: 'table',
          headers: ['Treinamento', 'Quem participa', 'Assunto', 'Tempo estimado', 'Frequência'],
          rows: [
            ['Boas práticas de atendimento', 'Todos do time comercial', 'Padrão de abordagem, linguagem, empatia e escuta ativa', '45 min', 'Semanal'],
            ['Atualização sobre produtos e serviços', 'SDRs e Closers', 'Lançamentos, diferenciais competitivos e objeções comuns', '1h', 'Mensal'],
            ['Ferramentas e automações comerciais', 'Comercial + Marketing', 'CRM, automação de mensagens e novas integrações', '1h', 'Mensal'],
            ['Role Play com simulação de vendas reais', 'Vendedores selecionados', 'Treinamento prático com feedback estruturado', '1h30', 'Quinzenal'],
            ['Oficina de objeções e fechamento', 'Closers', 'Quebra de objeções, negociação e condução ao sim', '1h', 'Trimestral'],
            ['Avaliação geral + Certificados', 'Toda a equipe', 'Teste de retenção, performance e premiações', '30 min', 'Trimestral'],
          ],
        },

        { type: 'heading', level: 4, text: 'Quem organiza e conduz?' },
        {
          type: 'list',
          items: [
            'Líder comercial ou responsável pelo setor de RH',
            'Pode ser também um vendedor mais experiente ou um convidado externo',
          ],
        },

        { type: 'heading', level: 4, text: 'Dica para não perder produtividade' },
        {
          type: 'list',
          items: [
            'Realize os treinamentos em horários de menor movimento',
            'Divida o time em turmas (turnos alternados)',
            'Grave e disponibilize os conteúdos para acesso assíncrono',
            'Ofereça conteúdos complementares via e-book, vídeo e podcast',
          ],
        },

        { type: 'heading', level: 3, text: 'Transformando o Aprendizado em Cultura' },
        { type: 'paragraph', text: 'Empresas que mais crescem tratam aprendizado como pilar, não como exceção. Para que o time leve isso a sério, o exemplo deve vir de cima e o ambiente precisa valorizar quem se desenvolve.' },
        { type: 'heading', level: 4, text: 'Estratégias que funcionam' },
        {
          type: 'list',
          items: [
            'Criar testes simples após os treinamentos e emitir certificados',
            'Monitorar a participação do time com planilhas ou sistemas internos',
            'Criar um ranking dos "vendedores mais estudiosos"',
            'Premiar quem mais participa com brindes, bônus ou destaque público',
            'Convidar os melhores para compartilharem aprendizados com o time',
            'Usar esses cases nos canais internos (grupo de WhatsApp, mural, jornal interno)',
            'Com autorização, divulgar nas redes sociais da empresa',
          ],
        },
        { type: 'callout', variant: 'info', text: 'Tudo isso reforça o senso de pertencimento, valoriza o esforço e cria um ambiente onde o estudo é um diferencial competitivo, e não só uma obrigação.' },
      ],
    },

    // ─── BLOCO 12 ─────────────────────────────────────
    {
      id: 12,
      title: 'Playbook de Vendas',
      description: 'O documento que guarda a inteligência do negócio — padronização, replicabilidade e escala.',
      blocks: [
        { type: 'heading', level: 3, text: 'O que é o Playbook e por que é o Passaporte para a Escala' },
        { type: 'paragraph', text: 'Muitas empresas morrem porque o conhecimento está apenas na cabeça do dono ou de um funcionário talentoso. Se essa pessoa sair, o processo vai embora com ela. O Playbook é a solução definitiva para esse risco — é o documento que guarda a inteligência do negócio, permitindo que a operação seja previsível, treinável e escalável.' },
        {
          type: 'list',
          items: [
            'Padronização — sem um Playbook, cada vendedor atende de um jeito. Com ele, existe uma "voz da empresa" — o cliente tem a mesma experiência de excelência, não importa quem o atenda',
            'Replicabilidade — se um SDR encontrou uma forma incrível de quebrar uma objeção, isso vai para o Playbook e todos os outros passam a usar a mesma técnica. Talento individual vira performance coletiva',
            'Escala — você só consegue escalar o que consegue medir e repetir. O Playbook é a base para o crescimento',
          ],
        },

        { type: 'heading', level: 3, text: 'Playbook como Organismo Vivo' },
        { type: 'paragraph', text: 'Um dos maiores erros é escrever um manual, guardá-lo na gaveta e nunca mais abrir. O mercado muda, o comportamento do cliente evolui e novas ferramentas surgem. O Playbook deve ser um documento dinâmico.' },
        {
          type: 'list',
          items: [
            'Ajustes constantes — rotina mensal ou trimestral para revisar os processos. Um script que convertia bem pode precisar de um novo gancho',
            'Aprendizado contínuo (Feedback Loop) — o time de vendas está na linha de frente. Novas dores identificadas devem retroalimentar o marketing e ser registradas no Playbook',
            'Evolução do sistema — o Playbook deve registrar não apenas o que deu certo, mas também o que deu errado. Memória institucional do crescimento',
          ],
        },

        { type: 'heading', level: 3, text: 'Aplicação do Modelo Turbo no Playbook' },
        {
          type: 'table',
          headers: ['Etapa do Modelo', 'O que registrar no Playbook', 'Como adaptar'],
          rows: [
            ['Direção e Diagnóstico', 'Onde queremos chegar e nossos números atuais (Baseline)', 'Revisar mensalmente para ver se o norte mudou'],
            ['Metas SMART', 'O que o time deve entregar (Leads, Vendas, Conversão)', 'Ajustar conforme a sazonalidade do negócio'],
            ['Planejamento', 'ICP, esteira de produtos e scripts de vendas', 'Mudar se o perfil do cliente que chega estiver desalinhado'],
            ['Execução', 'Rotinas diárias de vendas (Checklists)', 'Otimizar se o time estiver perdendo tempo em tarefas manuais'],
            ['Integração', 'Regras de passagem de lead do Marketing para Vendas (SLA)', 'Refinar se o Comercial reclamar da qualidade dos leads'],
            ['Retenção', 'Régua de pós-venda, NPS e estratégias de Upsell', 'Fortalecer se a taxa de cancelamento (Churn) subir'],
          ],
        },

        { type: 'heading', level: 3, text: 'Como Preencher e Utilizar' },
        {
          type: 'list',
          items: [
            'Comece pelo simples — não tente criar um manual de 200 páginas hoje. Comece documentando o processo que mais gera resultado (ex: script de vendas ou fluxo de follow-up)',
            'Use formatos práticos — playbooks modernos usam vídeos curtos, prints de tela e áudios, além de texto. Muito mais fácil o time assistir a um vídeo de 2 minutos do que ler um PDF denso',
            'Dê acesso a todos — o Playbook deve estar em um local fácil: Google Drive, Notion ou o próprio CRM. Deve ser a "Bíblia" consultada em caso de dúvida',
          ],
        },

        { type: 'heading', level: 3, text: 'Diagnóstico do seu Playbook hoje' },
        { type: 'paragraph', text: 'Marque cada seção como E (existe e está documentada), P (parcial) ou N (não existe). O Maestro devolve um score de completude de 0 a 100, o nível atual (inexistente → vivo), os gaps mais urgentes e os próximos passos para transformar esses gaps em seções prontas nos próximos 30 a 60 dias.' },
        { type: 'activity', activity_key: 'vendas-bloco-9-playbook-diagnostico' },

        { type: 'callout', variant: 'highlight', text: 'O empresário que domina o sistema de Vendas deixa de ser um "bombeiro" que apaga incêndios e se torna um estrategista que constrói legado. O Método BRL Turbo não é sobre trabalhar mais — é sobre fazer o esforço certo gerar o resultado máximo.' },
      ],
    },
  ],
};
