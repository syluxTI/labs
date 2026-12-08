/**
 * Central catalog of "copy-and-paste" prompts for each interactive activity.
 * These are surfaced exclusively through the Biblioteca de Prompts page
 * (Ferramentas section) — activities no longer render their prompt inline.
 *
 * Keys must match the `activity_key` used in the course data files and
 * in `activities/registry.ts`. Activities that are *about* writing prompts
 * themselves (e.g. the "prompt inicial" and "prompt estruturado" teaching
 * exercises) intentionally have no entry here — they would be redundant.
 */

export interface ActivityPrompt {
  title: string;
  template: string;
  /** Optional override for the default "copie e cole no ChatGPT…" line. */
  instruction?: string;
}

export const ACTIVITY_PROMPTS: Record<string, ActivityPrompt> = {
  // ─── BRANDING ──────────────────────────────────────────────────────
  'bloco-2-audit-10-dimensoes': {
    title: 'Auditoria de marca — 10 dimensões',
    template: `Você é um consultor sênior de branding. Vou descrever minha empresa e quero que você avalie cada uma das 10 dimensões do branding de 1 a 5 (1 = inexistente, 5 = excelente), justificando cada nota:

1. Identidade Visual — logo, paleta, tipografia, consistência visual
2. Clareza de Propósito — por que a empresa existe além do lucro
3. Posicionamento — espaço único na mente do cliente
4. Tom de Voz — como a marca se comunica
5. Experiência de Marca — cada ponto de contato
6. Prova Social — avaliações, depoimentos, cases
7. Diferenciação — em uma frase, por que escolher você
8. Narrativa — história que conecta emocionalmente
9. Marca Pessoal do Empresário — presença no mercado
10. Coerência Interna — equipe alinhada à marca

Ao final, liste as 3 dimensões mais críticas e o primeiro passo para cada.

Minha empresa: [DESCREVA — segmento, tempo de mercado, público, canais]`,
  },

  'bloco-2-iceberg-mapping': {
    title: 'Claude como entrevistador de branding',
    template: `Atue como um consultor sênior de branding. Vou te descrever minha empresa e quero que você me entreviste sobre os 9 elementos fundamentais: Propósito, Visão, Missão, Valores, Posicionamento, Personalidade, Tom de Voz, Identidade Visual e Experiência de Marca.

Faça uma pergunta de cada vez, aguarde minha resposta e então a próxima. Ao final, organize tudo em documento estruturado com uma seção por elemento.

Minha empresa: [DESCREVA]`,
  },

  'bloco-3-missao': {
    title: '3 versões da Missão',
    template: `Você é um consultor de branding. Escreva 3 versões diferentes da missão da minha empresa, cada uma com no máximo 2 linhas e respondendo objetivamente: o que faço, para quem e como (o diferencial).

Versão 1: direta e funcional
Versão 2: inspiradora e emocional
Versão 3: provocadora e diferenciadora

Depois, aponte a versão mais forte e o que ela tem de melhor.

Minha empresa: [SEGMENTO]
Público: [PARA QUEM]
O que faço hoje: [ATIVIDADE PRINCIPAL]
Meu diferencial: [O QUE ME TORNA DIFERENTE]`,
  },

  'bloco-3-visao': {
    title: '3 versões da Visão',
    template: `Você é um consultor de branding. Escreva 3 versões da visão da minha empresa para os próximos 5-10 anos. Cada versão deve ser:
— Inspiradora (motiva quem ouve)
— Específica (traz um número ou marco concreto)
— Temporal (tem horizonte de tempo)

Evite visões genéricas como "ser referência no mercado". Depois, indique a versão mais forte e explique por quê.

Minha empresa: [DESCREVA]
Onde estou hoje: [FATURAMENTO, ALCANCE, PORTE]
Onde quero chegar: [AMBIÇÃO]`,
  },

  'bloco-3-valores': {
    title: 'Técnica dos 5 Porquês para Valores',
    template: `Você é um consultor de branding especializado em cultura organizacional. Vou te dar 3 valores que acredito que minha empresa deve ter. Para cada um, faça a técnica dos 5 Porquês para transformar em:

1. Comportamento gerado — como aparece no dia a dia, em 1 frase
2. Sinal de violação — o que revela que o valor foi quebrado, em 1 frase

Depois indique se o valor é realmente inegociável ou se é genérico/aspiracional.

Meus valores candidatos: [LISTE 3]
Palavras-chave que quero que permeiem a cultura: [LISTE 3-5]`,
  },

  'bloco-3-golden-circle': {
    title: 'Golden Circle (Simon Sinek)',
    template: `Você é um consultor de estratégia baseado no modelo Golden Circle de Simon Sinek. Vou te descrever minha empresa e quero que você construa o meu Golden Circle respondendo, nesta ordem de dentro para fora:

1. POR QUÊ — a crença que move a empresa, não o objetivo de lucro
2. COMO — os princípios ou método que tornam o POR QUÊ real
3. O QUÊ — os produtos ou serviços que resultam disso

Ao final, reescreva um manifesto de 80-120 palavras que comunique o Golden Circle de dentro para fora (Por quê → Como → O quê).

Minha empresa: [DESCREVA]
O que vendo hoje: [PRODUTOS/SERVIÇOS]
Por que fundei: [MOTIVAÇÃO REAL]`,
  },

  'bloco-4-posicionamento': {
    title: '3 versões da declaração de posicionamento',
    template: `Você é um estrategista de marca. Escreva 3 versões da minha declaração de posicionamento usando a fórmula:

"Para [público-alvo] que [problema ou desejo], [minha empresa] é o [categoria] que [benefício único], porque [razão para acreditar]."

Cada versão deve atacar um ângulo diferente: (1) funcional, (2) emocional, (3) identidade/tribo. Depois indique a versão mais poderosa e o que ela tem de melhor.

Minha empresa: [DESCREVA]
Público: [DESCREVA]
Concorrentes: [LISTE 3]
O que me diferencia: [DESCREVA]`,
  },

  'bloco-4-cinco-formas': {
    title: '5 formas de diferenciação',
    template: `Você é um consultor de estratégia. Avalie como minha empresa se posiciona em cada uma das 5 formas possíveis de diferenciação. Para cada forma, dê uma nota de 1 a 5 e justifique:

1. Qualidade — padrão de entrega acima da média
2. Especialização — nicho específico dominado
3. Atendimento — experiência superior no contato
4. Rapidez — velocidade ou conveniência
5. Preço — ser mais barato (menos sustentável)

Depois aponte a forma mais forte hoje, a mais estratégica para investir, e por que não devo competir por preço.

Minha empresa: [DESCREVA]`,
  },

  'bloco-5-brand-story': {
    title: '3 versões da Brand Story',
    template: `Você é um copywriter especialista em brand storytelling. Escreva 3 versões da história da minha marca (máx. 150 palavras cada), usando a estrutura clássica:

Dor inicial → virada/insight → método → resultado atual → convite.

Variações:
— Versão 1: emocional, com foco no fundador
— Versão 2: prática, com foco no método
— Versão 3: provocadora, com foco no problema do mercado

Depois indique qual versão tem mais força e por quê.

Minha empresa: [DESCREVA]
Quando e por que começou: [HISTÓRICO]
Maior virada que vivi: [MOMENTO-CHAVE]
Resultado de hoje: [NÚMEROS/MARCOS]`,
  },

  'bloco-5-tom-de-voz': {
    title: 'Tom de voz — eixos e exemplos',
    template: `Você é um consultor de branding verbal. Com base na descrição da minha marca, defina o tom de voz em 4 eixos (escolha UM lado em cada), justificando a escolha:

1. Formal ←→ Informal
2. Sério ←→ Divertido
3. Direto ←→ Narrativo
4. Distante ←→ Próximo

Depois, reescreva a mesma mensagem "Seu pedido foi aprovado e chega em 3 dias." em 3 versões no tom definido: (a) mensagem de WhatsApp, (b) e-mail, (c) post de Instagram.

Minha marca: [DESCREVA]
Personalidade em 5 adjetivos: [LISTE]
Público: [DESCREVA]`,
  },

  'bloco-5-personalidade': {
    title: 'Personalidade da marca em 5 adjetivos',
    template: `Você é um consultor de branding. Com base na descrição da minha empresa, defina a personalidade da marca como se fosse uma pessoa. Entregue:

1. 5 adjetivos essenciais (e a razão de cada um)
2. 3 adjetivos que NÃO somos — para manter coerência
3. Um arquétipo dominante (Herói, Sábio, Cuidador, Criador, etc.) e por quê
4. Uma pessoa pública real que corporifica essa personalidade

Minha empresa: [DESCREVA]
Valores: [LISTE]
Público: [DESCREVA]`,
  },

  'bloco-6-touchpoints': {
    title: 'Análise de consistência dos touchpoints',
    template: `Você é um especialista em experiência de marca. Vou listar todos os pontos de contato da minha empresa com o cliente (antes, durante e depois da compra). Para cada um, avalie:

1. Está presente? (sim/não)
2. Reforça ou quebra a marca? (1-5)
3. O que precisa mudar para ficar consistente?

Depois aponte os 3 touchpoints mais críticos para priorizar.

Minha marca: [DESCREVA]
Touchpoints atuais: [LISTE CADA UM — site, Instagram, WhatsApp, atendimento, entrega, pós-venda, nota fiscal, e-mail, etc.]`,
  },

  'bloco-6-jornada-cliente': {
    title: 'Jornada do cliente — diagnóstico por etapa',
    template: `Você é um consultor de experiência do cliente. Avalie as 5 etapas da jornada do meu cliente, dando uma nota de 1 (inexistente) a 5 (excelente) para cada pergunta e justificando:

1. Descoberta — como o cliente encontra a empresa
2. Primeiro contato — tempo de resposta, acolhimento, qualificação
3. Durante a compra — transparência, clareza, confirmação
4. Entrega — prazo, qualidade, surpresa positiva
5. Pós-venda — follow-up, NPS, indicações

Ao final, identifique a etapa mais fraca e proponha 3 ações concretas para corrigi-la em 30 dias.

Minha empresa: [DESCREVA]
Processo atual por etapa: [DESCREVA BREVEMENTE CADA UMA]`,
  },

  'bloco-7-calendario-conteudo': {
    title: 'Calendário de conteúdo — 30 dias',
    template: `Você é um estrategista de conteúdo. Crie um calendário editorial de 30 dias para minha marca, equilibrando:

— 40% conteúdo educativo (ensina algo prático)
— 30% conteúdo de autoridade (cases, bastidores, opinião)
— 20% conteúdo de conexão (valores, propósito, pessoa)
— 10% conteúdo de oferta (CTA direto)

Para cada dia, entregue: formato (reel, carrossel, post, story), tema específico, gancho de 1 linha e CTA.

Minha marca: [DESCREVA]
Público: [DESCREVA]
Canais que uso: [INSTAGRAM / LINKEDIN / YOUTUBE / OUTRO]
Palavras-chave estratégicas: [LISTE 5]`,
  },

  'bloco-8-zmot-reveal': {
    title: 'Análise do ZMOT — momento zero da verdade',
    template: `Você é um especialista em branding e reputação digital. Finja que é um cliente pesquisando sobre minha empresa pela primeira vez. Faça o caminho real que ele faria:

1. Google — o que aparece ao pesquisar o nome da empresa e do empresário
2. Redes sociais — coerência, frequência, prova social
3. Avaliações — Google, Reclame Aqui, outros
4. LinkedIn do dono — presença e autoridade
5. YouTube/podcasts — presença em entrevistas

Para cada ponto, dê uma nota de 1 a 5 e o que precisa mudar primeiro. Ao final, diga se, sendo sincero, você fecharia negócio.

Minha empresa: [NOME + SEGMENTO]
Meu nome como empresário: [NOME]`,
  },

  'bloco-8-perfil-pessoal': {
    title: 'Perfil pessoal do empresário — diagnóstico',
    template: `Você é um estrategista de marca pessoal. Avalie como estou posicionado como empresário e o que precisa mudar. Analise:

1. Narrativa — tenho uma história clara que conecta?
2. Frequência — publico com consistência?
3. Formato — estou no formato que meu público consome?
4. Autoridade — demonstro conhecimento prático ou só vendo?
5. Humanidade — há pessoa real por trás do perfil?

Para cada item, dê nota 1-5 e uma ação concreta de melhoria. Ao final, sugira a linha editorial que devo adotar nos próximos 60 dias.

Meu perfil atual: [DESCREVA — canais, estilo, frequência]
Segmento: [DESCREVA]
Público que quero atingir: [DESCREVA]`,
  },

  'bloco-9-impacto-branding': {
    title: 'ChatGPT como analista de impacto de branding',
    template: `Você é um analista financeiro especializado em mensurar o retorno de investimentos em marca. Com base nos números abaixo, calcule:

1. Quanto o investimento em branding impactou receita nos últimos 12 meses
2. Qual métrica teve a maior variação proporcional
3. O ROI estimado considerando o custo total investido
4. 3 ações de branding para os próximos 90 dias que maximizam retorno

Dados:
— Receita 12m atrás: [R$]
— Receita atual: [R$]
— Investimento em branding: [R$]
— Ticket médio antes e depois: [R$ / R$]
— Taxa de recompra antes e depois: [% / %]
— NPS antes e depois: [VALOR / VALOR]
— Custo de aquisição antes e depois: [R$ / R$]`,
  },

  'bloco-10-brand-book': {
    title: 'Brand Book enxuto — estrutura completa',
    template: `Você é um diretor de branding. Com base nas definições que vou fornecer, entregue um Brand Book enxuto (estilo de manual interno de 1 página por capítulo) com estes capítulos:

1. Essência (Propósito, Visão, Missão, Valores)
2. Posicionamento (declaração + promessa central)
3. Personalidade (5 adjetivos + 3 anti-adjetivos + arquétipo)
4. Tom de voz (eixos + 3 exemplos curtos)
5. Identidade visual (logo, cores, tipografia — descritivo)
6. Experiência de marca (3 padrões inegociáveis)
7. Regras de uso (o que pode e o que não pode)

Minha marca: [DESCREVA]
Definições já feitas: [COLE AS QUE JÁ TEM]`,
  },

  // ─── MARKETING ─────────────────────────────────────────────────────
  'mkt-bloco-1-diagnostico-empresario': {
    title: 'Consultor de alinhamento marketing',
    template: `Você é um consultor de marketing estratégico. Analise:

Meu negócio: [DESCREVA]
Meu público: [DESCREVA]
O que o marketing comunica hoje: [DESCREVA]

Identifique:
1. Inconsistências entre o que comunicamos e o que entregamos
2. O que está faltando na estratégia atual
3. Qual deveria ser a primeira prioridade de ajuste`,
  },

  'mkt-bloco-3-swot': {
    title: 'SWOT → 5 metas SMART',
    template: `Você é um consultor de marketing estratégico. Analisando a SWOT abaixo, sugira as 5 metas de marketing mais importantes para os próximos 6 meses no formato SMART:

— Específica (o quê)
— Mensurável (número alvo)
— Atingível (justificativa)
— Relevante (impacto)
— Temporal (prazo)

SWOT: [COLE SUA SWOT]`,
  },

  'mkt-bloco-5-isca-digital': {
    title: 'Isca digital completa',
    template: `Você é um especialista em marketing de conteúdo. Crie uma isca digital completa para [MINHA EMPRESA]. Público: [DESCREVA]. Problema: [DESCREVA].

Preciso de:
1. Título irresistível
2. Estrutura com 5 a 7 tópicos
3. Introdução de 150 palavras
4. Conclusão com CTA para o próximo passo

Formato: [EBOOK / CHECKLIST / GUIA]`,
  },

  // ─── VENDAS ────────────────────────────────────────────────────────
  'vendas-bloco-3-script-vendas': {
    title: 'Script de vendas estruturado',
    template: `Você é um especialista em vendas consultivas. Crie um script de vendas completo para minha empresa, dividido em 5 etapas:

1. Abordagem inicial — WhatsApp ou ligação, primeiros 30 segundos
2. Qualificação — 5 perguntas de diagnóstico que revelam dor e orçamento
3. Apresentação da solução — estrutura, não roteiro decorado
4. Quebra das 3 objeções mais comuns — resposta em até 4 linhas cada
5. Fechamento — como conduzir à decisão sem forçar

Meu negócio: [DESCREVA]
Produto/serviço: [DESCREVA]
Faixa de preço: [R$]
Ciclo médio de vendas: [DIAS]
Perfil do cliente: [DESCREVA]`,
  },
};

export function getActivityPrompt(activityKey: string): ActivityPrompt | null {
  return ACTIVITY_PROMPTS[activityKey] ?? null;
}
