import type { BrandDimension } from "@/types/brand-audit";

export const BRAND_AUDIT_DIMENSIONS: BrandDimension[] = [
  // ═══════════════════════════════════════════════════════════════════
  // DIMENSION 1: Estratégia Base (25%)
  // ═══════════════════════════════════════════════════════════════════
  {
    id: "d1",
    name: "Estratégia Base",
    criteria: [
      {
        id: "d1-c1",
        name: "Propósito",
        weight: 4.1667,
        indicators: [
          { id: "d1-c1-i1", label: "Existe declaração de propósito documentada" },
          { id: "d1-c1-i2", label: "O propósito é específico e ligado à transformação do cliente" },
          { id: "d1-c1-i3", label: "Time consegue explicar o propósito de forma consistente" },
          { id: "d1-c1-i4", label: "O propósito aparece nas decisões/ofertas (evidências)" },
          { id: "d1-c1-i5", label: "O público responde/entende o propósito (feedback/engajamento)" },
        ],
      },
      {
        id: "d1-c2",
        name: "Missão & Visão",
        weight: 4.1667,
        indicators: [
          { id: "d1-c2-i1", label: "Missão define claramente o que fazemos hoje" },
          { id: "d1-c2-i2", label: "Visão define futuro e horizonte (5–10 anos)" },
          { id: "d1-c2-i3", label: "Missão/visão são compatíveis com modelo de negócio e capacidades" },
          { id: "d1-c2-i4", label: "São usadas em planejamento e priorização (evidência)" },
          { id: "d1-c2-i5", label: "São comunicadas internamente e/ou externamente" },
        ],
      },
      {
        id: "d1-c3",
        name: "Valores",
        weight: 4.1667,
        indicators: [
          { id: "d1-c3-i1", label: "Valores (3–5) estão documentados" },
          { id: "d1-c3-i2", label: "Cada valor tem definição comportamental (o que significa na prática)" },
          { id: "d1-c3-i3", label: "Valores influenciam contratação/avaliação/decisão (processos)" },
          { id: "d1-c3-i4", label: "Valores aparecem na comunicação e na experiência do cliente" },
          { id: "d1-c3-i5", label: "Não há contradição entre valores declarados e comportamento observado" },
        ],
      },
      {
        id: "d1-c4",
        name: "Público-alvo & Segmentação",
        weight: 4.1667,
        indicators: [
          { id: "d1-c4-i1", label: "ICP/personas definidos (demográfico + psicográfico)" },
          { id: "d1-c4-i2", label: "Dores, desejos e JTBD estão mapeados" },
          { id: "d1-c4-i3", label: "Segmentos priorizados (primário/secundário) com proposta por segmento" },
          { id: "d1-c4-i4", label: "Insights baseados em pesquisa/dados (não só achismo)" },
          { id: "d1-c4-i5", label: "Oferta e mensagem adaptam por segmento sem perder consistência" },
        ],
      },
      {
        id: "d1-c5",
        name: "Posicionamento",
        weight: 4.1667,
        indicators: [
          { id: "d1-c5-i1", label: "Existe declaração de posicionamento (público + categoria + benefício + RTB)" },
          { id: "d1-c5-i2", label: "Frame competitivo definido (alternativas reais do cliente)" },
          { id: "d1-c5-i3", label: "Diferenciação clara e defensável" },
          { id: "d1-c5-i4", label: "Posicionamento aparece consistentemente em marketing e vendas" },
          { id: "d1-c5-i5", label: "Há validação (entrevistas, win/loss, resposta do mercado)" },
        ],
      },
      {
        id: "d1-c6",
        name: "Diferenciais & Proposta de Valor",
        weight: 4.1667,
        indicators: [
          { id: "d1-c6-i1", label: "Proposta de valor é clara (para quem, o quê, resultado)" },
          { id: "d1-c6-i2", label: "Diferenciais (top 1–3) são específicos e priorizados" },
          { id: "d1-c6-i3", label: "Existem provas/RTBs (cases, dados, credenciais)" },
          { id: "d1-c6-i4", label: "A promessa é entregável de forma consistente (produto/operação)" },
          { id: "d1-c6-i5", label: "Clientes reconhecem/repetem os diferenciais (reviews/feedback)" },
        ],
      },
    ],
    explanations: {
      REBRANDING:
        "A estratégia central da marca apresenta lacunas críticas. Propósito, missão, visão, valores e posicionamento precisam ser (re)definidos desde a base. Sem essa fundação, todas as outras camadas ficam comprometidas. Recomenda-se um workshop estratégico completo com stakeholders-chave.",
      BRAND_UPDATE:
        "A estratégia existe, mas falta consistência ou profundidade em alguns pilares. Possivelmente o posicionamento não está validado pelo mercado, ou os valores não são vividos na prática. Priorize fechar as lacunas nos indicadores mais fracos antes de investir em comunicação.",
      OK:
        "A fundação estratégica da marca está sólida. Propósito, posicionamento e proposta de valor são claros e vividos. Foque em validação contínua e refinamento com dados de mercado.",
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // DIMENSION 2: História da Marca (15%)
  // ═══════════════════════════════════════════════════════════════════
  {
    id: "d2",
    name: "História da Marca",
    criteria: [
      {
        id: "d2-c1",
        name: "História da Marca",
        weight: 3.75,
        indicators: [
          { id: "d2-c1-i1", label: "Existe narrativa estruturada (origem/porquê/transformação)" },
          { id: "d2-c1-i2", label: "A história tem tensão e transformação (não só cronologia)" },
          { id: "d2-c1-i3", label: "Consistência entre canais (site, pitch, social)" },
          { id: "d2-c1-i4", label: "A história reforça posicionamento e valores" },
          { id: "d2-c1-i5", label: "Gera conexão emocional/meaning (sinais qualitativos)" },
        ],
      },
      {
        id: "d2-c2",
        name: "Pilares de Mensagem",
        weight: 3.75,
        indicators: [
          { id: "d2-c2-i1", label: "Pilares (3–5) definidos e documentados" },
          { id: "d2-c2-i2", label: "Cada pilar possui mensagem + prova/RTB" },
          { id: "d2-c2-i3", label: "Cobrem benefícios funcionais e emocionais" },
          { id: "d2-c2-i4", label: "São usados no planejamento de conteúdo/campanhas (evidência)" },
          { id: "d2-c2-i5", label: "Adaptam por segmento sem perder o núcleo" },
        ],
      },
      {
        id: "d2-c3",
        name: "Personalidade & Arquétipo",
        weight: 3.75,
        indicators: [
          { id: "d2-c3-i1", label: "Arquétipo/traços de personalidade definidos" },
          { id: "d2-c3-i2", label: "Traços traduzidos em comportamento e estilo de comunicação" },
          { id: "d2-c3-i3", label: "Consistência da personalidade nos touchpoints" },
          { id: "d2-c3-i4", label: "A personalidade diferencia vs concorrentes" },
          { id: "d2-c3-i5", label: "Equipe usa a personalidade como filtro decisório" },
        ],
      },
      {
        id: "d2-c4",
        name: "Slogan/Tagline & Elevator Pitch",
        weight: 3.75,
        indicators: [
          { id: "d2-c4-i1", label: "Existe slogan/tagline alinhado ao posicionamento" },
          { id: "d2-c4-i2", label: "Existe elevator pitch (30s) claro e simples" },
          { id: "d2-c4-i3", label: "É memorável e não genérico" },
          { id: "d2-c4-i4", label: "É usado nos principais contextos (bio, deck, anúncios)" },
          { id: "d2-c4-i5", label: "Ajuda compreensão/conversão (sinais qualitativos/quant)" },
        ],
      },
    ],
    explanations: {
      REBRANDING:
        "A marca carece de narrativa estruturada. Sem uma história coerente, pilares de mensagem e personalidade definida, a comunicação se torna genérica e desconectada. É necessário construir o storytelling desde o zero, alinhado à estratégia central.",
      BRAND_UPDATE:
        "Há elementos de storytelling, mas faltam peças-chave ou consistência. A narrativa pode existir internamente sem se traduzir nos canais, ou os pilares de mensagem não cobrem benefícios emocionais. Reforce as conexões entre história, personalidade e posicionamento.",
      OK:
        "O storytelling da marca é coerente e gera conexão. Narrativa, pilares e personalidade estão alinhados e sendo usados ativamente. Oportunidade de aprofundar com dados qualitativos de percepção do público.",
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // DIMENSION 3: Identidade Verbal (15%)
  // ═══════════════════════════════════════════════════════════════════
  {
    id: "d3",
    name: "Identidade Verbal",
    criteria: [
      {
        id: "d3-c1",
        name: "Tom de Voz",
        weight: 3.75,
        indicators: [
          { id: "d3-c1-i1", label: "Tom definido (3 adjetivos + eixos) e documentado" },
          { id: "d3-c1-i2", label: "Há exemplos práticos (do/undo) de escrita" },
          { id: "d3-c1-i3", label: "Regras de adaptação por contexto (suporte x marketing)" },
          { id: "d3-c1-i4", label: "Aplicação consistente nos canais (auditoria)" },
          { id: "d3-c1-i5", label: "Reforça personalidade e posicionamento" },
        ],
      },
      {
        id: "d3-c2",
        name: "Regras de Linguagem (Do's & Don'ts)",
        weight: 3.75,
        indicators: [
          { id: "d3-c2-i1", label: "Vocabulário (usar/evitar) documentado" },
          { id: "d3-c2-i2", label: "Regras de estilo (formalidade, pontuação, inclusivo etc.)" },
          { id: "d3-c2-i3", label: "Terminologia alinhada ao produto e ao público" },
          { id: "d3-c2-i4", label: "Consistência terminológica entre canais e times" },
          { id: "d3-c2-i5", label: "Copy é clara, objetiva e fácil de ler" },
        ],
      },
      {
        id: "d3-c3",
        name: "Sistema de Naming",
        weight: 3.75,
        indicators: [
          { id: "d3-c3-i1", label: "Princípios de naming definidos (descritivo/evocativo etc.)" },
          { id: "d3-c3-i2", label: "Arquitetura de nomes para produtos/serviços/features definida" },
          { id: "d3-c3-i3", label: "Processo escalável (checagem, consistência, governança)" },
          { id: "d3-c3-i4", label: "Nomes suportam posicionamento e diferenciação" },
          { id: "d3-c3-i5", label: "Stakeholders seguem o processo (baixa entropia)" },
        ],
      },
      {
        id: "d3-c4",
        name: "Consistência Omnichannel (Copy)",
        weight: 3.75,
        indicators: [
          { id: "d3-c4-i1", label: "Mensagens-chave consistentes em site, social, anúncios e decks" },
          { id: "d3-c4-i2", label: "Voz e termos consistentes entre áreas (marketing, vendas, suporte)" },
          { id: "d3-c4-i3", label: "Fluxo coerente (anúncio → landing → onboarding)" },
          { id: "d3-c4-i4", label: "Baixa confusão do cliente (perguntas recorrentes, mal-entendidos)" },
          { id: "d3-c4-i5", label: "Há revisão periódica de conteúdo para manter consistência" },
        ],
      },
    ],
    explanations: {
      REBRANDING:
        "A identidade verbal está praticamente ausente. Tom de voz, regras de linguagem e sistema de naming precisam ser criados do zero. A inconsistência verbal compromete a percepção da marca em todos os canais.",
      BRAND_UPDATE:
        "Existem diretrizes verbais, mas a aplicação é inconsistente ou incompleta. Pode haver tom de voz definido que não é seguido, ou terminologia que varia entre equipes. Priorize documentação prática e treinamento.",
      OK:
        "A voz da marca é consistente e distintiva. Tom, linguagem e naming seguem padrões claros e são aplicados nos canais. Continue com auditorias periódicas para manter a coerência.",
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // DIMENSION 4: Experiência (20%)
  // ═══════════════════════════════════════════════════════════════════
  {
    id: "d4",
    name: "Experiência",
    criteria: [
      {
        id: "d4-c1",
        name: "Princípios de Experiência",
        weight: 5,
        indicators: [
          { id: "d4-c1-i1", label: "3 princípios definidos (como deve 'parecer' a experiência)" },
          { id: "d4-c1-i2", label: "São acionáveis (comportamentais)" },
          { id: "d4-c1-i3", label: "Influenciam desenho de jornada e touchpoints" },
          { id: "d4-c1-i4", label: "Existem treinamentos/rituais para aplicar princípios" },
          { id: "d4-c1-i5", label: "Há métricas de CX (CSAT/NPS) conectadas aos princípios" },
        ],
      },
      {
        id: "d4-c2",
        name: "Jornada & Touchpoints",
        weight: 5,
        indicators: [
          { id: "d4-c2-i1", label: "Mapa de touchpoints existe (pré/durante/pós)" },
          { id: "d4-c2-i2", label: "Consistência de experiência entre touchpoints" },
          { id: "d4-c2-i3", label: "Fricções principais mapeadas e tratadas" },
          { id: "d4-c2-i4", label: "Momentos de marca/rituais projetados (brand moments)" },
          { id: "d4-c2-i5", label: "Existe loop de feedback e melhoria contínua" },
        ],
      },
      {
        id: "d4-c3",
        name: "Comportamentos de Serviço",
        weight: 5,
        indicators: [
          { id: "d4-c3-i1", label: "Padrões de serviço definidos (tempo, resolução, tom)" },
          { id: "d4-c3-i2", label: "Templates/scripts de suporte alinhados à voz da marca" },
          { id: "d4-c3-i3", label: "Time tem autonomia para cumprir a promessa" },
          { id: "d4-c3-i4", label: "Feedback do cliente é coletado e acionado" },
          { id: "d4-c3-i5", label: "Serviço vira diferencial (sinais: reviews, retenção)" },
        ],
      },
      {
        id: "d4-c4",
        name: "Cultura Interna & Rituais",
        weight: 5,
        indicators: [
          { id: "d4-c4-i1", label: "Narrativa cultural alinhada a propósito e valores" },
          { id: "d4-c4-i2", label: "Rituais internos reforçam identidade (reconhecimento, reuniões etc.)" },
          { id: "d4-c4-i3", label: "Onboarding treina a marca (voz, valores, promessas)" },
          { id: "d4-c4-i4", label: "Liderança modela os comportamentos" },
          { id: "d4-c4-i5", label: "Alinhamento interno alto (sinais: pesquisa, turnover)" },
        ],
      },
    ],
    explanations: {
      REBRANDING:
        "A experiência da marca é fragmentada ou inexistente como sistema. Não há princípios de experiência, a jornada não está mapeada e a cultura interna não reflete a marca. É necessário desenhar a experiência de ponta a ponta.",
      BRAND_UPDATE:
        "A experiência tem pontos fortes, mas faltam conexões. Touchpoints podem estar mapeados sem tratar fricções, ou a cultura interna pode não estar alinhada com a promessa externa. Foque nos gaps entre promessa e entrega.",
      OK:
        "A experiência é consistente e reforça a marca em cada touchpoint. Cultura interna e serviço são diferenciais. Invista em métricas de CX e loops de feedback contínuo.",
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // DIMENSION 5: Identidade Visual (15%)
  // ═══════════════════════════════════════════════════════════════════
  {
    id: "d5",
    name: "Identidade Visual",
    criteria: [
      {
        id: "d5-c1",
        name: "Sistema Visual (Logo/Cor/Tipografia)",
        weight: 3.75,
        indicators: [
          { id: "d5-c1-i1", label: "Elementos visuais coerentes e documentados" },
          { id: "d5-c1-i2", label: "Funciona em múltiplos formatos (logo family, escalabilidade)" },
          { id: "d5-c1-i3", label: "Paleta coerente com emoções e com contraste adequado" },
          { id: "d5-c1-i4", label: "Tipografia consistente e alinhada ao tom" },
          { id: "d5-c1-i5", label: "Visual é distintivo vs concorrentes" },
        ],
      },
      {
        id: "d5-c2",
        name: "Layout, Grid & Hierarquia",
        weight: 3.75,
        indicators: [
          { id: "d5-c2-i1", label: "Regras de grid/layout existem" },
          { id: "d5-c2-i2", label: "Hierarquia consistente (títulos, corpo, CTAs)" },
          { id: "d5-c2-i3", label: "Aplicável em digital e impresso" },
          { id: "d5-c2-i4", label: "Melhora legibilidade e clareza" },
          { id: "d5-c2-i5", label: "Times aplicam corretamente (baixa variação)" },
        ],
      },
      {
        id: "d5-c3",
        name: "Imagem & Brand Assets",
        weight: 3.75,
        indicators: [
          { id: "d5-c3-i1", label: "Direção de imagem definida (foto/ilustra)" },
          { id: "d5-c3-i2", label: "Visual reforça narrativa e posicionamento" },
          { id: "d5-c3-i3", label: "Assets (ícones, padrões, texturas) são coesos" },
          { id: "d5-c3-i4", label: "Uso consistente em diferentes canais" },
          { id: "d5-c3-i5", label: "Qualidade de produção condiz com o nível da marca" },
        ],
      },
      {
        id: "d5-c4",
        name: "Acessibilidade & Coerência Visual",
        weight: 3.75,
        indicators: [
          { id: "d5-c4-i1", label: "Contraste e legibilidade (especialmente mobile) são adequados" },
          { id: "d5-c4-i2", label: "Consistência de espaçamento e componentes" },
          { id: "d5-c4-i3", label: "Sistema permite variar campanhas sem quebrar identidade" },
          { id: "d5-c4-i4", label: "Templates reduzem tempo e erros de produção" },
          { id: "d5-c4-i5", label: "Há revisão periódica do sistema para manter coerência" },
        ],
      },
    ],
    explanations: {
      REBRANDING:
        "O sistema visual está desatualizado, inconsistente ou inexistente. Logo, cores, tipografia e assets não formam um sistema coerente. É necessário redesenhar a identidade visual desde a fundação.",
      BRAND_UPDATE:
        "Elementos visuais existem mas falta sistematização ou consistência. Pode haver variação excessiva entre canais ou falta de acessibilidade. Priorize documentar e padronizar o sistema visual.",
      OK:
        "A identidade visual é coerente, distintiva e bem documentada. O sistema funciona em múltiplos formatos e é aplicado com consistência. Foque em evolução controlada e revisões periódicas.",
    },
  },

  // ═══════════════════════════════════════════════════════════════════
  // DIMENSION 6: Aplicações & Governança (10%)
  // ═══════════════════════════════════════════════════════════════════
  {
    id: "d6",
    name: "Aplicações & Governança",
    criteria: [
      {
        id: "d6-c1",
        name: "Aplicações-chave (Site, Social, Materiais)",
        weight: 3.3333,
        indicators: [
          { id: "d6-c1-i1", label: "Principais canais estão alinhados (site, social, etc.)" },
          { id: "d6-c1-i2", label: "Visual + verbal + experiência são consistentes" },
          { id: "d6-c1-i3", label: "UX/UI e conteúdo suportam a promessa e facilitam conversão" },
          { id: "d6-c1-i4", label: "Não há 'legado visual' conflitante em peças recentes" },
          { id: "d6-c1-i5", label: "Qualidade é consistente (copy, imagens, espaçamento)" },
        ],
      },
      {
        id: "d6-c2",
        name: "Templates & Asset Management",
        weight: 3.3333,
        indicators: [
          { id: "d6-c2-i1", label: "Conjunto de templates existe (social, pitch, e-mail, etc.)" },
          { id: "d6-c2-i2", label: "Templates são editáveis e à prova de erro (on-brand by default)" },
          { id: "d6-c2-i3", label: "Repositório central de ativos é acessível" },
          { id: "d6-c2-i4", label: "Controle de versão existe (evita duplicação/desatualização)" },
          { id: "d6-c2-i5", label: "Reduz produção off-brand" },
        ],
      },
      {
        id: "d6-c3",
        name: "Governança (Brand Book & Processos)",
        weight: 3.3333,
        indicators: [
          { id: "d6-c3-i1", label: "Brand book/guidelines existe e está atualizado" },
          { id: "d6-c3-i2", label: "Workflow de aprovação claro (quem aprova o quê)" },
          { id: "d6-c3-i3", label: "Treinamento/onboarding de marca para times e parceiros" },
          { id: "d6-c3-i4", label: "Cadência de revisão (trimestral/semestral) definida" },
          { id: "d6-c3-i5", label: "Alta aderência dos stakeholders (baixa taxa de desvio)" },
        ],
      },
    ],
    explanations: {
      REBRANDING:
        "Não há governança de marca efetiva. Brand book inexistente ou obsoleto, sem templates, sem processos de aprovação. A marca está vulnerável a uso incorreto e diluição. Construa a infraestrutura de governança imediatamente.",
      BRAND_UPDATE:
        "Existe alguma estrutura, mas com gaps. Templates podem ser limitados, o brand book pode estar desatualizado, ou o processo de aprovação pode ser informal. Formalize e escale a governança.",
      OK:
        "Governança robusta com brand book atualizado, templates funcionais e processos claros. A marca é protegida e escalável. Continue com revisões periódicas e treinamento de novos stakeholders.",
    },
  },
];
