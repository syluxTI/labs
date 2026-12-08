/**
 * Standalone prompt library — prompts curated for entrepreneurs, independent
 * of the course content. Surfaced exclusively through the Biblioteca de
 * Prompts page (Ferramentas).
 *
 * Keep each prompt:
 *  - high-signal (solves a real recurring question a founder has)
 *  - self-contained (no implicit dependency on a specific bloco)
 *  - parametrized with `[PLACEHOLDER]` tokens so the reader knows exactly
 *    what to swap before sending to the model
 */

export type LibraryAreaId =
  | 'estrategia'
  | 'branding'
  | 'marketing'
  | 'vendas'
  | 'experiencia'
  | 'autoridade'
  | 'operacoes';

export interface LibraryPrompt {
  id: string;
  area: LibraryAreaId;
  title: string;
  template: string;
}

export const LIBRARY_PROMPTS: LibraryPrompt[] = [
  // ─── ESTRATÉGIA & DIAGNÓSTICO ──────────────────────────────────────
  {
    id: 'lib-estrat-gargalo-oculto',
    area: 'estrategia',
    title: 'Gargalo oculto do negócio',
    template: `Você é um consultor sênior de empresas. Vou descrever minha empresa e os números do último trimestre. Quero que você:

1. Identifique o gargalo mais provável — aquele que, se resolvido, libera mais receita com menos esforço
2. Justifique usando os números e três sinais secundários (comportamento do time, ciclo, retrabalho)
3. Liste as 3 hipóteses alternativas que descartou e por quê
4. Sugira uma primeira ação de 7 dias para testar o diagnóstico

Minha empresa: [SEGMENTO / PORTE / TEMPO DE MERCADO]
Como ganho dinheiro: [MODELO DE RECEITA]
Números do trimestre: [FATURAMENTO / MARGEM / CAC / LTV / TICKET MÉDIO]
Sintomas que me incomodam: [LISTE 3-5]`,
  },
  {
    id: 'lib-estrat-priorizacao',
    area: 'estrategia',
    title: 'Matriz de priorização — impacto × esforço',
    template: `Você é um estrategista. Vou te dar uma lista de iniciativas que quero executar. Classifique cada uma em:

— IMPACTO (1 a 5) na receita/margem dos próximos 90 dias
— ESFORÇO (1 a 5) em tempo/dinheiro/energia necessários
— QUADRANTE: ganho rápido / projeto estratégico / tarefa menor / armadilha

Depois me devolva:
1. As 3 para começar esta semana (quick wins)
2. A 1 iniciativa estratégica para sequenciar em 30-60-90 dias
3. As iniciativas que devo parar de pensar agora e por quê

Minhas iniciativas atuais: [LISTE DE 5 A 15]
Meu momento: [DESCREVA EM 2 LINHAS — receita, time, principal restrição]`,
  },
  {
    id: 'lib-estrat-concorrencia',
    area: 'estrategia',
    title: 'Análise de concorrência em 30 minutos',
    template: `Você é um analista de mercado. Atue como se fosse meu concorrente fictício por 20 minutos. Analise 3 concorrentes diretos e me entregue:

1. Posicionamento de cada um em 1 frase (como eles se vendem)
2. Público-alvo aparente e preço observado
3. Ponto forte e ponto fraco visíveis a partir do site/Instagram
4. Gap de mercado que nenhum deles está atacando direito
5. Minha recomendação de posicionamento para explorar esse gap

Meu negócio: [DESCREVA]
Concorrentes: [LISTE 3 COM LINK OU NOME]
O que preciso decidir esta semana: [DECISÃO]`,
  },
  {
    id: 'lib-estrat-hipoteses',
    area: 'estrategia',
    title: 'Mapa de hipóteses antes de investir',
    template: `Vou investir [VALOR] em [INICIATIVA — novo canal, produto, contratação, mercado]. Antes de gastar, atue como investidor cético e liste:

1. As 5 hipóteses que precisam ser verdadeiras para que essa decisão dê certo
2. Para cada hipótese: como testá-la em menos de 7 dias gastando menos de R$ 500
3. A hipótese mais frágil — aquela que, se for falsa, derruba tudo
4. O sinal mínimo que eu preciso ver antes de dar o próximo passo
5. Um mini-plano de validação de 14 dias

Contexto: [DESCREVA O QUE ESTOU QUERENDO FAZER E POR QUÊ]`,
  },
  {
    id: 'lib-estrat-diagnostico-financeiro',
    area: 'estrategia',
    title: 'Diagnóstico financeiro express',
    template: `Você é um CFO fracionado. Com base nos meus números do último trimestre, me responda em linguagem de empresário (sem jargão):

1. O meu negócio está saudável, travado ou sangrando? Justifique
2. Qual é o meu principal desperdício de margem hoje?
3. Quanto eu poderia crescer nos próximos 90 dias sem precisar captar?
4. Qual é a decisão financeira #1 que eu estou adiando (e deveria tomar)?
5. 3 indicadores que eu deveria olhar toda segunda de manhã

Faturamento mensal: [R$]
Custos fixos: [R$]
Custos variáveis (% da receita): [%]
Dívidas e contas a pagar: [R$]
Caixa atual: [R$]
Margem líquida estimada: [%]`,
  },
  {
    id: 'lib-estrat-okr-trimestre',
    area: 'estrategia',
    title: 'OKR do trimestre — 1 objetivo e 3 resultados',
    template: `Você é um coach de execução estilo Google/Intel. Com base no meu momento atual e no meu principal problema, proponha:

1. UM Objetivo qualitativo, inspirador e específico para os próximos 90 dias
2. TRÊS Key Results numéricos, verificáveis, que comprovam o objetivo
3. A rotina semanal de acompanhamento (qual dia olho, o que olho, quem participa)
4. O sinal de alerta precoce — se eu estiver off-track em 30 dias, o que mostra isso?

Meu momento: [DESCREVA]
Principal gargalo: [DESCREVA]
Recursos disponíveis: [TIME / CAPITAL / TEMPO]`,
  },

  // ─── BRANDING & MARCA ──────────────────────────────────────────────
  {
    id: 'lib-brand-coerencia',
    area: 'branding',
    title: 'Análise de coerência da marca',
    template: `Você é um consultor sênior de branding. Vou te dar 5 peças da minha comunicação — site, Instagram, e-mail de venda, proposta comercial e mensagem de WhatsApp. Analise:

1. Mensagem central — qual promessa aparece? É a mesma em todas as peças?
2. Tom de voz — o mesmo em todos os canais ou fragmentado?
3. Identidade visual — coerente ou "cada hora uma marca"?
4. Gap mais crítico — o que mais prejudica a percepção da marca hoje?
5. 3 ajustes de 1 dia cada que fariam diferença já na próxima semana

Minha empresa: [DESCREVA]
Peça 1 (site): [COLE O TEXTO OU RESUMA]
Peça 2 (bio do Instagram): [COLE]
Peça 3 (e-mail de vendas): [COLE]
Peça 4 (proposta comercial — 1ª página): [COLE]
Peça 5 (mensagem de WhatsApp padrão): [COLE]`,
  },
  {
    id: 'lib-brand-proposito-1-frase',
    area: 'branding',
    title: 'Propósito em 1 frase (sem clichê)',
    template: `Você é um copywriter sênior especializado em marca. Minha tentativa de propósito está genérica ("queremos transformar vidas", "ser referência"). Me entregue:

1. 5 versões do meu propósito em 1 frase (máx. 15 palavras), cada uma com um ângulo diferente: inimigo, crença, transformação, contraste, missão específica
2. Versão vencedora — qual você escolheria e por quê (em 2 linhas)
3. Teste prático — peça que eu imagine dizer em voz alta para um cliente ideal e responda: soa como eu? soa como marketing?

Minha empresa: [DESCREVA]
Por que eu comecei: [MOTIVAÇÃO REAL]
Quem eu não quero ser: [CONCORRENTE / ESTILO QUE REJEITO]
Resultado real que entrego: [DESCREVA]`,
  },
  {
    id: 'lib-brand-tom-de-voz-teste',
    area: 'branding',
    title: 'Teste de tom de voz — 3 cenários reais',
    template: `Você é um copywriter sênior. Vou te dizer como quero que minha marca soe. Reescreva as três mensagens abaixo no meu tom definido, em 3 versões cada (segura, ousada, bem-humorada):

Cenário 1 — cliente pede desconto
Cenário 2 — lead some depois da proposta
Cenário 3 — cliente vai cancelar

Depois, indique qual versão soa mais com a minha marca e explique em 1 linha por quê.

Adjetivos da minha marca (5): [LISTE]
Exemplos de marca que admiro pelo tom: [LISTE 2]
Exemplos de tom que quero evitar: [LISTE 2]`,
  },
  {
    id: 'lib-brand-diferenciacao',
    area: 'branding',
    title: 'Por que escolher você em 1 parágrafo',
    template: `Você é um estrategista. Meu mercado é comoditizado e todo mundo fala a mesma coisa ("qualidade", "atendimento", "experiência"). Escreva 3 parágrafos de 60 palavras cada respondendo "Por que eu?" — cada um explorando um ângulo diferente:

1. Método — tenho um jeito específico de entregar
2. Foco — atendo um nicho muito específico
3. Resultado — entrego um número que o mercado não promete

Depois indique qual parágrafo tem mais chance de virar headline do site e por quê.

Minha empresa: [DESCREVA]
3 coisas que todo concorrente promete: [LISTE]
O que eu realmente faço diferente na prática (não no discurso): [DESCREVA]`,
  },
  {
    id: 'lib-brand-checkup-visual',
    area: 'branding',
    title: 'Checkup de identidade visual',
    template: `Você é um diretor de arte sênior. Vou te descrever minha marca atual. Liste:

1. Os 5 sinais mais comuns de "marca amadora" e diga quais deles eu tenho hoje
2. Os 3 ajustes de maior impacto visual que eu consigo fazer em 1 semana sem refazer o logo
3. O que realmente precisa ser redesenhado (não arrumado) e por quê
4. Briefing de 6 linhas que eu posso dar para um designer amanhã

Minha marca: [DESCREVA]
Logo: [LINK OU DESCREVA]
Paleta atual: [CORES]
Tipografia: [FONTE / USO]
Onde a marca aparece: [SITE / INSTA / WHATSAPP / PROPOSTAS / EMBALAGEM]`,
  },
  {
    id: 'lib-brand-personas-cliente',
    area: 'branding',
    title: 'Persona real (não fictícia) do cliente',
    template: `Você é um pesquisador de mercado. Quero sair da persona genérica ("Maria, 35 anos, gosta de viajar") e chegar em uma persona funcional. Com base nos meus 3 melhores clientes reais, me devolva:

1. O que eles têm em comum (segmento, dor, gatilho de compra, objeção típica)
2. O que eles NÃO têm em comum — e por que isso não importa para mim
3. A frase que esse tipo de cliente diria no primeiro contato ("Eu queria saber se…")
4. O que eu deveria colocar na página "Para quem é" do meu site para atrair mais desses
5. 3 canais onde esse cliente já passa tempo hoje

Meus 3 melhores clientes: [DESCREVA CADA UM — segmento, dor, como chegou, resultado entregue]`,
  },

  // ─── MARKETING & CONTEÚDO ──────────────────────────────────────────
  {
    id: 'lib-mkt-30-dias-conteudo',
    area: 'marketing',
    title: 'Calendário de 30 dias de conteúdo',
    template: `Você é um estrategista de conteúdo. Crie um plano de 30 dias (10 posts) pensado para o meu público e alternando entre 4 tipos:

— Autoridade (prova de método ou resultado)
— Educativo (ensina algo específico)
— Conexão (bastidores, opinião, posicionamento)
— Oferta suave (desperta interesse sem vender direto)

Para cada post entregue: tema em 1 linha, formato (carrossel / reel / post único / stories), gancho da 1ª linha, CTA do final.

Minha marca: [DESCREVA]
Público: [DESCREVA]
Produto que quero vender nos próximos 60 dias: [DESCREVA]
Bandeiras/tabus do meu segmento: [LISTE 2 QUE EU QUERO DESAFIAR]`,
  },
  {
    id: 'lib-mkt-reescrever-copy',
    area: 'marketing',
    title: 'Reescrever um copy que não converteu',
    template: `Sou empresário, não copywriter. Abaixo está um texto (anúncio / página / bio / email) que não converteu como esperado. Me devolva:

1. Diagnóstico — 3 erros que a pessoa menos treinada comete (e eu cometi)
2. 3 reescritas completas, cada uma com um ângulo diferente: dor, desejo, contraste
3. A versão campeã na sua opinião e o que ela tem de melhor
4. Um teste A/B simples de 7 dias para validar

Contexto do copy: [ONDE APARECE E O QUE ESTOU VENDENDO]
Métrica atual: [CTR / CONVERSÃO / INDIFERENÇA]
Texto atual: """
[COLE AQUI]
"""
Meu público em 1 frase: [DESCREVA]`,
  },
  {
    id: 'lib-mkt-briefing-campanha',
    area: 'marketing',
    title: 'Briefing de campanha em 15 minutos',
    template: `Você é um estrategista de marketing. Vou descrever uma campanha que quero rodar. Me devolva um briefing pronto para passar para o time (ou agência) com:

1. Objetivo em 1 frase mensurável
2. Público-alvo (segmentação concreta, não "todos")
3. Proposta central — frase única que resume o que estou oferecendo
4. Mensagem principal + 3 variações de gancho
5. Canais recomendados e por quê
6. Oferta, urgência e prova
7. KPI principal e KPI secundário
8. Risco de parar a campanha (quando decidir que não está funcionando)

Produto: [DESCREVA]
Público: [DESCREVA]
Orçamento: [R$]
Prazo: [DIAS / SEMANAS]
Meta real: [CONVERSÕES / FATURAMENTO / ASSINATURAS]`,
  },
  {
    id: 'lib-mkt-post-engajamento',
    area: 'marketing',
    title: 'Análise de engajamento de um post',
    template: `Vou te passar um post que performou bem (ou mal). Me devolva:

1. Anatomia do post — gancho, meio, CTA — funcionou em cada parte?
2. Motivo mais provável do desempenho — conteúdo, ângulo, formato, horário, algoritmo
3. O que copiar para os próximos 3 posts
4. O que NÃO tentar replicar (por quê esse resultado pode ter sido sorte)
5. 3 ideias de continuação que aproveitam o embalo

Post: """
[COLE O TEXTO]
"""
Formato: [REEL / CARROSSEL / POST / STORY]
Métricas: [ALCANCE / CURTIDAS / COMENTÁRIOS / SALVAMENTOS / VENDAS SE HOUVE]
Quando postei: [HORÁRIO]
Contexto do perfil: [O QUE EU COSTUMO POSTAR]`,
  },
  {
    id: 'lib-mkt-lancamento-14-dias',
    area: 'marketing',
    title: 'Plano de lançamento em 14 dias',
    template: `Vou lançar um produto/serviço em 14 dias. Atue como diretor de marketing e me devolva o plano semana a semana:

— Pré-lançamento (dia 1-7): o que publicar, em qual canal, com qual gancho
— Lançamento (dia 8-10): mecânica da oferta, urgência, prova e CTAs
— Pós-lançamento (dia 11-14): quem comprou e ignorou, quem clicou e não comprou, quem nem viu
— Métricas que acompanho diariamente (ponto de decisão de ajuste)
— Resposta pronta para as 3 objeções que vou ouvir mais

Produto/serviço: [DESCREVA]
Preço: [R$]
Quem é o comprador: [DESCREVA]
Meu canal principal: [INSTA / LINKEDIN / LISTA DE EMAIL / WHATSAPP]
Meta de faturamento: [R$]`,
  },
  {
    id: 'lib-mkt-email-sequencia',
    area: 'marketing',
    title: 'Sequência de 5 e-mails que converte',
    template: `Escreva uma sequência de 5 e-mails para quem baixou minha [ISCA DIGITAL]. Cada e-mail com:

— Assunto (2 versões: curiosidade e benefício)
— Preview de 1 linha
— Corpo de 150-200 palavras em tom conversacional
— CTA único e claro
— Objetivo do e-mail na jornada (aquecer, ensinar, provar, ofertar, reativar)

Estrutura da sequência:
1. Entrega + boas-vindas
2. Ensina algo específico que prova método
3. Conta um caso real (meu ou de cliente)
4. Oferta principal com urgência leve
5. Última chamada + pergunta para quem não respondeu

Produto: [DESCREVA]
Oferta: [R$ / BENEFÍCIO / PRAZO]
Meu público: [DESCREVA]
Tom de voz: [CONSULTIVO / PROVOCADOR / EMPÁTICO / DIRETO]`,
  },

  // ─── VENDAS & COMERCIAL ────────────────────────────────────────────
  {
    id: 'lib-vendas-resposta-desconto',
    area: 'vendas',
    title: 'Resposta elegante a pedido de desconto',
    template: `Cliente pediu desconto. Atue como closer sênior e me devolva 3 respostas:

1. Resposta firme — mantém preço, reforça valor, dá opção de troca (escopo / prazo / forma de pagamento)
2. Resposta intermediária — mantém preço e oferece bônus em vez de desconto
3. Resposta flexível — aceita com contrapartida clara (quantidade, fechamento rápido, depoimento)

Para cada, escreva em tom natural de WhatsApp (sem "prezado") e indique qual usar em função do perfil do cliente.

Produto e preço cheio: [DESCREVA]
Margem típica: [%]
Fala do cliente: """
[COLE A MENSAGEM]
"""`,
  },
  {
    id: 'lib-vendas-reativacao-lead',
    area: 'vendas',
    title: 'Reativação de leads frios',
    template: `Tenho uma lista de leads que sumiram depois de uma conversa inicial. Me devolva:

1. 3 mensagens curtas (até 4 linhas) para WhatsApp/email, cada uma com um ângulo diferente: novidade, pergunta provocadora, conteúdo de valor
2. Qual enviar primeiro e por que
3. O que fazer com quem não responder em 3 dias
4. O erro mais comum ao tentar reativar (e como evitar)

Meu produto: [DESCREVA]
Por que acho que o lead sumiu (hipótese): [PREÇO / MOMENTO / CONCORRENTE / INDECISÃO]
Última interação: [QUANDO E O QUE FOI DITO]`,
  },
  {
    id: 'lib-vendas-discovery-5-perguntas',
    area: 'vendas',
    title: 'Discovery — 5 perguntas que qualificam rápido',
    template: `Você é um vendedor consultivo sênior. Escreva 5 perguntas de qualificação para o meu primeiro contato com um lead, ordenadas por ordem estratégica:

— Pergunta 1: situação atual (não começa com "qual o seu orçamento")
— Pergunta 2: impacto do problema (dinheiro, tempo, emoção)
— Pergunta 3: tentativas anteriores e por que não funcionaram
— Pergunta 4: quem mais decide / influencia
— Pergunta 5: o que aconteceria se ele não resolver isso nos próximos 90 dias

Para cada pergunta, indique o que a resposta revela e o sinal amarelo para desqualificar.

Meu produto/serviço: [DESCREVA]
Ticket médio: [R$]
ICP em 1 frase: [DESCREVA]`,
  },
  {
    id: 'lib-vendas-reuniao-fechamento',
    area: 'vendas',
    title: 'Roteiro da reunião de fechamento',
    template: `Vou para uma reunião de fechamento com um lead qualificado. Me devolva um roteiro de 30 minutos:

— Abertura (3 min): tom, primeira frase, pergunta que reconecta com a dor
— Recapitulação (5 min): o que entendi da dor dele e do cenário
— Proposta (10 min): estrutura, preço, prazo, prova
— Objeções (8 min): as 3 objeções mais prováveis + resposta pronta de até 30 segundos cada
— Fechamento (4 min): convite direto, próximos passos, o que acontece se ele disser sim agora

Ao final, escreva a frase de fechamento que eu devo falar em voz alta.

Produto: [DESCREVA]
Ticket: [R$]
Perfil do lead: [DESCREVA]
Dor central dele: [DESCREVA]`,
  },
  {
    id: 'lib-vendas-follow-up-3-ritmos',
    area: 'vendas',
    title: 'Follow-up em 3 ritmos (curta / média / longa)',
    template: `Mandei uma proposta e o lead não respondeu. Crie a sequência de follow-up com 3 ritmos diferentes para eu escolher:

— Ritmo curto: 1 mensagem única, direta, última chamada
— Ritmo médio: 3 mensagens (D+1, D+3, D+7) que sobem a intensidade
— Ritmo longo: 5 toques (D+1, D+3, D+7, D+14, D+30) combinando canal e ângulo

Para cada mensagem: texto pronto em linguagem natural + qual canal usar (WhatsApp, e-mail, ligação) + o que fazer se não responder.

Produto e proposta: [DESCREVA]
Perfil do lead: [DESCREVA]
Última interação: [QUANDO E O QUE FOI DITO]`,
  },
  {
    id: 'lib-vendas-preco-forma-pagamento',
    area: 'vendas',
    title: 'Apresentação de preço + formas de pagamento',
    template: `Vou apresentar preço. Atue como closer sênior e me devolva:

1. Como ancorar o preço antes de falar o número (frase pronta)
2. Estrutura do momento "dizer o valor" — o que dizer imediatamente antes e depois
3. 3 formas de pagamento para oferecer, em ordem estratégica (a que eu prefiro primeiro)
4. Como responder à pausa/silêncio após o preço sem baixar
5. A frase que fecha: convite claro para o próximo passo

Produto: [DESCREVA]
Preço cheio: [R$]
Parcelamento máximo aceito: [X]
Margem: [%]`,
  },

  // ─── EXPERIÊNCIA DO CLIENTE ────────────────────────────────────────
  {
    id: 'lib-exp-feedback-reclamacoes',
    area: 'experiencia',
    title: 'Análise de reclamações recorrentes',
    template: `Vou te passar as últimas 10-20 reclamações/feedbacks de clientes. Atue como head de CX e me devolva:

1. Os 3 padrões principais (mesma queixa escrita de forma diferente)
2. A raiz provável de cada padrão — é produto, atendimento, expectativa mal-definida ou processo interno?
3. O fix rápido (7 dias) e o fix estrutural (90 dias) para cada padrão
4. 1 mudança no discurso de vendas que evita metade das reclamações
5. Script pronto de resposta pública (se for review) para cada padrão

Feedbacks (cole como lista, um por linha):
[COLE AQUI]

Meu negócio: [DESCREVA]`,
  },
  {
    id: 'lib-exp-recuperacao-cliente',
    area: 'experiencia',
    title: 'Mensagem de recuperação — cliente insatisfeito',
    template: `Um cliente está insatisfeito e eu preciso recuperar a relação. Escreva 3 versões de mensagem (WhatsApp/e-mail), cada uma com um tom:

1. Assume responsabilidade sem culpar ninguém
2. Oferece reparo concreto (bônus, refazimento, reunião)
3. Convida para conversa antes de resolver

Para cada, escreva a mensagem final em no máximo 6 linhas, em linguagem natural, sem clichê corporativo. Diga qual usar em função do perfil do cliente.

Situação: [DESCREVA O QUE DEU ERRADO]
Que o cliente disse: """
[COLE A MENSAGEM DELE]
"""
Meu histórico com ele: [RELAÇÃO / TEMPO / VALOR GASTO]`,
  },
  {
    id: 'lib-exp-nps-5-perguntas',
    area: 'experiencia',
    title: 'Pesquisa de satisfação em 5 perguntas',
    template: `Quero mandar uma pesquisa de satisfação rápida (máx 5 perguntas) para clientes ativos. Me devolva:

1. Pergunta 1: NPS clássico (0-10) + razão em texto livre
2. Pergunta 2: a melhor coisa que eu entrego na opinião do cliente
3. Pergunta 3: a maior frustração na jornada
4. Pergunta 4: o que ele diria para um amigo sobre o serviço
5. Pergunta 5: o que faria ele indicar sem pensar duas vezes

Além das perguntas, escreva:
— A mensagem de convite (WhatsApp/e-mail) em 4 linhas
— O gatilho ideal para disparar (30 dias após compra / após 1 entrega / renovação)
— O que fazer com cada faixa de NPS (0-6 / 7-8 / 9-10)

Meu negócio: [DESCREVA]
Tipo de cliente: [DESCREVA]`,
  },
  {
    id: 'lib-exp-onboarding-call',
    area: 'experiencia',
    title: 'Ligação de onboarding de novo cliente',
    template: `Fechei venda com um novo cliente. Agora quero fazer uma ligação de onboarding de 20 minutos que reduza churn e gere indicação. Me devolva o roteiro:

— Abertura (2 min): frase de entrada, reforço da decisão, o que ele vai sentir nos próximos 30 dias
— Acordo (5 min): o que eu preciso dele, o que ele pode esperar de mim, SLA de resposta
— Primeira vitória (8 min): qual é a menor entrega que mostra valor e quando ele vai tê-la
— Expectativa (3 min): o que NÃO vou resolver / o que ele costumava esperar errado
— Fechamento (2 min): próximo passo com data, canal de contato, pergunta final que abre espaço para dúvida

Meu produto/serviço: [DESCREVA]
Ciclo típico do cliente: [DURAÇÃO]
Principais frustrações dos primeiros 30 dias: [LISTE]`,
  },
  {
    id: 'lib-exp-jornada-dor',
    area: 'experiencia',
    title: 'Mapa da jornada atual + pontos de dor',
    template: `Desenhe a jornada atual do meu cliente do primeiro contato até pós-venda. Para cada etapa, liste:

1. O que o cliente está sentindo/pensando
2. O que ele espera que aconteça
3. O que de fato acontece (baseado no que vou descrever)
4. Pontos de dor e fricção
5. O ajuste de maior impacto em 1 semana para essa etapa

Ao final, me diga:
— A etapa que está roubando mais clientes hoje
— A etapa que, se virar uma boa experiência, gera indicação
— 3 automações simples que melhorariam a jornada sem contratar ninguém

Etapas atuais (descreva cada uma em 2 linhas):
1. Descoberta: [DESCREVA]
2. Primeiro contato: [DESCREVA]
3. Proposta/orçamento: [DESCREVA]
4. Fechamento: [DESCREVA]
5. Entrega/onboarding: [DESCREVA]
6. Uso contínuo / pós-venda: [DESCREVA]`,
  },
  {
    id: 'lib-exp-mensagens-padrao',
    area: 'experiencia',
    title: 'Mensagens padrão de atendimento — 8 cenários',
    template: `Vou te dar 8 cenários recorrentes no meu atendimento. Escreva para cada um uma mensagem curta (máx 4 linhas), em tom humano, não-corporativo, pronta para o time colar e adaptar:

1. Boas-vindas após primeira compra
2. Confirmação de agendamento
3. Remarcação de horário
4. Pedido de avaliação depois de entrega
5. Cliente pergunta preço sem contexto
6. Lead em fase de qualificação pede "só um material"
7. Cliente reclama do prazo
8. Cliente quer cancelar

Depois liste os 3 erros de tom mais comuns no atendimento por mensagem.

Meu negócio: [DESCREVA]
Personalidade da marca: [ADJETIVOS]`,
  },

  // ─── MARCA PESSOAL & AUTORIDADE ────────────────────────────────────
  {
    id: 'lib-aut-headline-linkedin',
    area: 'autoridade',
    title: 'Headline de LinkedIn / bio que converte',
    template: `Escreva 5 versões da minha headline do LinkedIn (ou bio do Instagram), seguindo estas regras:

— Máximo 120 caracteres
— Nome da especialidade + para quem + resultado concreto
— Sem palavras clichê ("apaixonado por", "mentor", "transformador")
— Cada versão com um ângulo diferente: autoridade técnica, resultado numérico, nicho específico, contraste com o mercado, missão

Depois, escolha a versão campeã e diga por quê. Finalize com 3 linhas de "sobre" em primeira pessoa que eu posso colar abaixo.

Minha especialidade: [DESCREVA]
Para quem eu ajudo: [DESCREVA]
Resultado que eu costumo entregar: [NÚMERO OU BENEFÍCIO]
O que me diferencia de outros: [DESCREVA]`,
  },
  {
    id: 'lib-aut-posts-autorais',
    area: 'autoridade',
    title: '5 ideias de post autoral por semana',
    template: `Sou empresário, não criador de conteúdo. Gere 5 ideias de post autoral (um por dia útil) que:

— Mostram autoridade sem soar "eu sou o cara"
— Usam minha rotina real como matéria-prima (reuniões, decisões, erros)
— Têm ganchos que param o scroll
— Terminam com pergunta ou CTA suave

Para cada ideia: tema em 1 frase, gancho da primeira linha, estrutura do miolo (bullets), fecho, formato ideal (texto, carrossel, reel).

Meu segmento: [DESCREVA]
3 coisas que aconteceram no meu trabalho nas últimas 2 semanas: [LISTE]
O que meu público precisa ouvir mais (na minha opinião): [DESCREVA]`,
  },
  {
    id: 'lib-aut-resposta-comentario-dificil',
    area: 'autoridade',
    title: 'Resposta a comentário difícil em público',
    template: `Recebi um comentário hostil/provocador publicamente. Escreva 3 formatos de resposta:

1. Resposta de autoridade — concorda no que faz sentido e corrige com firmeza o que está errado
2. Resposta de curiosidade — faz uma pergunta genuína que força o outro a se posicionar melhor
3. Resposta de humor — descontrai sem desqualificar o outro

Para cada: versão pronta em até 4 linhas + explicação do por que funciona + quando NÃO usar.

O comentário:
"""
[COLE O COMENTÁRIO]
"""
Minha posição sobre o tema: [DESCREVA EM 2 LINHAS]
Meu tom habitual: [CONSERVADOR / PROVOCADOR / DIDÁTICO]`,
  },
  {
    id: 'lib-aut-pitch-30-segundos',
    area: 'autoridade',
    title: 'Pitch pessoal em 30 segundos',
    template: `Preciso me apresentar em 30 segundos em rodadas de networking / eventos / podcast / pitch para cliente. Me devolva 3 versões:

1. Versão empresário — foca no que minha empresa faz e para quem
2. Versão autoridade — foca no problema que eu ataco e no meu método
3. Versão conexão — foca em uma história curta que explica por que eu faço isso

Para cada: texto literal para falar em voz alta (sem adjetivos vazios) + a primeira frase já preparada para parar a distração do ouvinte.

O que eu faço: [DESCREVA]
Para quem: [DESCREVA]
Resultado real que entrego: [NÚMERO OU TRANSFORMAÇÃO]
Uma história pessoal curta que explica meu porquê: [DESCREVA EM 3 LINHAS]`,
  },
  {
    id: 'lib-aut-storytelling-pessoal',
    area: 'autoridade',
    title: 'Storytelling pessoal — de onde vim, para onde vou',
    template: `Quero escrever um post/vídeo contando minha história de forma autoral, sem soar auto-ajuda. Estruture em 4 capítulos curtos:

Cap. 1 — Ponto de partida (máx 60 palavras): de onde eu comecei, o que eu não tinha
Cap. 2 — O obstáculo (máx 60 palavras): o momento em que quase desisti / decidi mudar
Cap. 3 — A virada (máx 60 palavras): o insight, pessoa ou método que destravou
Cap. 4 — Onde estou (máx 60 palavras): o que faço hoje e qual missão carrego

Ao final, escreva 3 opções de gancho de abertura para esse post (sem frase genérica tipo "quando eu tinha 18 anos…").

Início da minha trajetória: [DESCREVA]
Obstáculo real: [DESCREVA]
Virada: [DESCREVA]
Hoje: [DESCREVA]`,
  },
  {
    id: 'lib-aut-pauta-podcast',
    area: 'autoridade',
    title: 'Pitch para aparecer em podcast do meu segmento',
    template: `Quero ser convidado em podcasts do meu segmento. Escreva:

1. Um e-mail de 8 linhas pronto para enviar, com: elogio específico ao podcast (não genérico), o que eu trago de diferente, 3 sugestões de pauta que interessam o ouvinte do programa, prova social concreta
2. Versão para DM de Instagram/LinkedIn (máx 5 linhas)
3. Lista de 10 pautas potentes que eu posso defender com autoridade
4. Bio curta (50 palavras) pronta para o apresentador ler no começo

Minha especialidade: [DESCREVA]
Meus resultados concretos: [NÚMEROS / CASOS]
Nome do podcast e anfitrião: [NOME]
Público do podcast: [DESCREVA]`,
  },

  // ─── IA, AUTOMAÇÃO & OPERAÇÕES ─────────────────────────────────────
  {
    id: 'lib-ops-processo-automatizar',
    area: 'operacoes',
    title: 'Qual processo automatizar primeiro',
    template: `Sou empresário, tenho 5-25 pessoas e muita rotina operacional. Vou te descrever 5-10 processos do meu dia a dia. Me devolva:

1. Classificação de cada processo em 3 eixos (volume, dor, risco de erro humano)
2. O processo que mais vale a pena automatizar primeiro — e a razão em 1 parágrafo
3. O processo que eu NÃO devo automatizar agora (e por que)
4. Ferramenta sugerida para o #1 (WhatsApp API, Zapier/Make, IA, n8n, etc.)
5. Passos concretos dos próximos 14 dias para colocar no ar

Processos (liste):
[COLE LISTA]

Minha operação: [SEGMENTO / Nº DE PESSOAS / SISTEMAS ATUAIS]`,
  },
  {
    id: 'lib-ops-chatbot-atendimento',
    area: 'operacoes',
    title: 'Instrução base para chatbot de atendimento',
    template: `Vou configurar um chatbot para atender no WhatsApp. Escreva o "system prompt" (instrução base) para ele, incluindo:

1. Persona — nome, personalidade, limites do que pode e não pode responder
2. Tom de voz — exemplos de como responder e como NÃO responder
3. Fluxo de triagem — 4 perguntas de qualificação que ele deve fazer
4. Regras de encaminhamento — quando passar para humano
5. Lista de respostas prontas para as 5 dúvidas mais frequentes
6. Como abrir e como encerrar uma conversa

Minha empresa: [DESCREVA]
Produto/serviço: [DESCREVA]
Dúvidas mais frequentes dos clientes: [LISTE 5]
O que o chatbot NUNCA pode fazer: [LISTE 3]`,
  },
  {
    id: 'lib-ops-script-entrevista',
    area: 'operacoes',
    title: 'Script de entrevista para contratar vendedor',
    template: `Vou entrevistar candidatos a vendedor/SDR/closer. Atue como head comercial experiente e me devolva:

1. Um bloco de 15 perguntas, dividido em: currículo/experiência, método de venda, comportamento, ambição, case real
2. Para cada pergunta, o que a resposta ideal mostra e o sinal amarelo para descartar
3. Uma simulação prática de 10 minutos que eu possa rodar no meio da entrevista
4. Os 3 red flags que, se aparecerem, eu desqualifico imediatamente
5. A pergunta final que revela se a pessoa vai se engajar ou só precisa de emprego

Cargo: [SDR / CLOSER / FARMER / GERENTE]
Produto/serviço: [DESCREVA]
Ticket médio: [R$]
Tipo de venda: [CONSULTIVA / TRANSACIONAL / B2B / B2C]`,
  },
  {
    id: 'lib-ops-rotina-segunda',
    area: 'operacoes',
    title: 'Rotina semanal do gestor — o que olhar toda segunda',
    template: `Quero uma rotina semanal de gestão que me mantenha no controle sem me afogar em planilha. Me devolva:

1. Os 7 indicadores que eu devo olhar toda segunda de manhã (máx 15 min)
2. Para cada indicador: qual é a faixa saudável, qual é o sinal de alerta, o que eu decido se sair do esperado
3. Uma agenda fixa de 90 min de segunda dividida em: revisão de números, planejamento semanal, conversa com lideranças
4. 3 rituais simples que, feitos toda segunda por 12 semanas, mudam o controle do negócio
5. O erro #1 que os empresários cometem nessas reuniões de segunda

Meu negócio: [SEGMENTO / PORTE]
Time comercial: [TAMANHO]
Minha dor atual em gestão: [DESCREVA]`,
  },
  {
    id: 'lib-ops-plano-treinamento',
    area: 'operacoes',
    title: 'Plano de treinamento do time em 30 dias',
    template: `Quero criar um programa interno de treinamento de 30 dias para o meu time comercial (ou atendimento). Me devolva:

— Objetivo do treinamento em 1 frase
— 4 semanas de conteúdo (uma sessão semanal de 60 min): tema, objetivo, entregável
— Para cada semana: 1 leitura/vídeo curto + 1 exercício prático + 1 métrica de checagem
— Como saber, em 30 dias, se o treinamento funcionou (3 sinais mensuráveis)
— O erro #1 que mata treinamento interno (e como evitar)

Tamanho do time: [X PESSOAS]
Nível atual (iniciante / intermediário / avançado): [DESCREVA]
Dor principal que motivou o treinamento: [DESCREVA]
Produto/serviço que o time vende ou entrega: [DESCREVA]`,
  },
  {
    id: 'lib-ops-sop-processo',
    area: 'operacoes',
    title: 'SOP — documentar um processo em 1 página',
    template: `Quero transformar um processo crítico do meu negócio em um SOP (Standard Operating Procedure) de 1 página. Me devolva:

1. Título + objetivo do processo (1 linha)
2. Gatilho (quando esse processo começa)
3. Responsável principal e back-up
4. Passo a passo numerado, cada passo em 1 linha, com quem executa e ferramenta
5. SLA por passo (quanto tempo é esperado)
6. Entregável final / como saber que o processo terminou
7. Os 3 erros mais comuns nesse processo e como evitar
8. Quando esse SOP deve ser revisado

Processo: [NOME E DESCRIÇÃO]
Quem executa hoje: [DESCREVA]
O que costuma dar errado: [DESCREVA]`,
  },
];
