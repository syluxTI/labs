# Maestro — Catálogo de Atividades

Lista de todas as atividades interativas ("Aplique") do programa **Maestro**, organizadas por Dia (manual) e Bloco.

- **Fonte da estrutura:** `src/data/maestro/program.ts` (5 manuais → blocos → blocks)
- **Fonte dos componentes:** `src/components/maestro/activities/registry.ts` (`activity_key` → componente React)
- **47 atividades** estão embutidas no conteúdo do curso (abaixo).
- **54 atividades** estão registradas no `registry.ts`; as **7** que não aparecem em nenhum bloco do programa estão listadas em [Atividades registradas, mas fora do curso](#atividades-registradas-mas-fora-do-curso).

> O `activity_key` carrega um prefixo histórico (`bloco-N`, `mkt-bloco-N`, `vendas-bloco-N`, `ia-bloco-N`) que **nem sempre** corresponde ao número do bloco onde a atividade está de fato posicionada hoje. O Dia/Bloco abaixo reflete a posição real no programa.

---

## Dia 1 — Essenciais de IA
*Fundamentos, Ferramentas e Prompt Engineering*

| Atividade | Bloco | `activity_key` | Descrição |
|---|---|---|---|
| Prompt Inicial | 1 · A Virada de Chave | `bloco-1-prompt-inicial` | Primeiro contato com prompts — usar IA como ferramenta de produtividade pessoal. |
| Prompt Estruturado | 3 · Prompt: a Linguagem do Crescimento | `bloco-1-prompt-estruturado` | Os 5 elementos do prompt perfeito (papel, contexto, tarefa, formato, restrição) para resultados consistentes. |

## Dia 2 — Branding
*Identidade, Posicionamento e Percepção de Marca*

| Atividade | Bloco | `activity_key` | Descrição |
|---|---|---|---|
| Audit 10 Dimensões | 2 · O Iceberg da Marca | `bloco-2-audit-10-dimensoes` | Diagnóstico honesto da marca em 10 dimensões (propósito, posicionamento, visual, tom, experiência, etc.). |
| Iceberg Mapping | 2 · O Iceberg da Marca | `bloco-2-iceberg-mapping` | Mapeia o visível (logo, cores, site) vs. o que sustenta a marca (oferta, valores, missão, tom). |
| Missão | 3 · Propósito e Identidade | `bloco-3-missao` | Construção prática da Missão (o que você faz, para quem e como). |
| Visão | 3 · Propósito e Identidade | `bloco-3-visao` | Definição de uma Visão clara, inspiradora e temporal (5–10 anos). |
| Valores | 3 · Propósito e Identidade | `bloco-3-valores` | Estrutura os valores como comportamentos esperados, não palavras bonitas. |
| Golden Circle | 3 · Propósito e Identidade | `bloco-3-golden-circle` | Framework de Simon Sinek: Por quê → Como → O quê. |
| Posicionamento | 4 · Pesquisa e Posicionamento | `bloco-4-posicionamento` | Declaração de posicionamento em 6 etapas (Para… / Que precisa… / É… / Que oferece… / Diferente de… / Porque…). |
| Cinco Formas de Diferenciação | 4 · Pesquisa e Posicionamento | `bloco-4-cinco-formas` | Mapeia as 5 formas de diferenciação (produto, serviço, experiência, marca, preço) e a sustentabilidade de cada. |
| Brand Story | 5 · Narrativa e Storytelling | `bloco-5-brand-story` | Narrativa da marca em 5 elementos (Origem / Problema / Transformação / Prova / Futuro). |
| Tom de Voz | 5 · Narrativa e Storytelling | `bloco-5-tom-de-voz` | Define o tom em 5 eixos (Formal–Informal, Técnico–Acessível, Sério–Bem-humorado, etc.). |
| Personalidade | 5 · Narrativa e Storytelling | `bloco-5-personalidade` | Define a personalidade da marca (5 adjetivos que tornam a comunicação reconhecível). |
| Touchpoints | 6 · Identidade Visual e Experiência | `bloco-6-touchpoints` | Mapeia 15 pontos de contato onde a marca é vivenciada (online, offline, humano, produto). |
| Jornada do Cliente | 6 · Identidade Visual e Experiência | `bloco-6-jornada-cliente` | Mapeia os momentos críticos da jornada (Descoberta, 1º Contato, Durante, Entrega, Pós-venda). |
| Calendário de Conteúdo | 7 · Ações de Branding | `bloco-7-calendario-conteudo` | Monta um calendário de 30 dias com conteúdo posicionado (autoridade, educativo, bastidores, oferta). |
| ZMOT Reveal | 8 · Marca Pessoal do Empresário | `bloco-8-zmot-reveal` | Analisa o Zero Moment of Truth pessoal — o que aparece quando pesquisam seu nome. |
| Perfil Pessoal | 8 · Marca Pessoal do Empresário | `bloco-8-perfil-pessoal` | Estrutura a marca pessoal do empresário com a matriz de conteúdo 40/30/20/10. |
| Impacto do Branding | 9 · Branding + Vendas | `bloco-9-impacto-branding` | Analisa o impacto do branding em CAC, ciclo de venda, ticket médio e taxa de indicação. |

## Dia 3 — Marketing
*Geração de Demanda, Conversão e Performance*

| Atividade | Bloco | `activity_key` | Descrição |
|---|---|---|---|
| Diagnóstico do Empresário | 1 · Fundamentos de Marketing | `mkt-bloco-1-diagnostico-empresario` | Diagnostica as 4 dimensões de controle do empresário (direção, resultado, execução, alinhamento). |
| Atrito na Jornada | 2 · O Novo Consumidor e a Jornada | `mkt-bloco-2-atrito-jornada` | Identifica pontos de atrito ao longo da jornada de compra (da Descoberta ao Pós-venda). |
| SWOT de Marketing | 3 · Diagnóstico e Metas | `mkt-bloco-3-swot` | Análise SWOT aplicada ao marketing, convertida em metas SMART. |
| Canais e Mídia | 4 · Planejamento de Marketing | `mkt-bloco-4-canais-midia` | Planeja canais por objetivo (Google Ads, Instagram, YouTube, WhatsApp). |
| IA nos Anúncios | 4 · Planejamento de Marketing | `mkt-bloco-4-ia-anuncios` | Gera copies para Meta Ads, headlines de Google, criativos e análise de resultados com IA. |
| Stack de Marketing | 5 · Captação e Nutrição de Leads | `mkt-bloco-5-stack-marketing` | Define o stack de marketing (CRM, automação, e-mail, anúncios) por perfil de negócio. |
| E-mail de Nutrição | 5 · Captação e Nutrição de Leads | `mkt-bloco-5-email-nutricao` | Estrutura sequências de e-mail pós-isca e pós-oferta. |
| Isca Digital | 5 · Captação e Nutrição de Leads | `mkt-bloco-5-isca-digital` | Cria iscas digitais (ebook, aula, checklist, diagnóstico) e trilhas de nutrição. |
| Oferta Irresistível | 5 · Captação e Nutrição de Leads | `mkt-bloco-5-oferta-irresistivel` | Monta a oferta com value stack (headline, bônus, garantia, ancoragem, escassez). |
| Dashboard de Marketing | 7 · Monitoramento de Marketing | `mkt-bloco-7-dashboard` | Cria um dashboard com KPIs (alcance, tráfego, leads, conversão, CAC). |
| CAC e LTV | 8 · CAC e LTV | `mkt-bloco-8-cac-ltv` | Calcula CAC e LTV — os dois números que definem a sustentabilidade do negócio. |

## Dia 4 — Vendas
*Sistema Comercial de Alta Performance*

| Atividade | Bloco | `activity_key` | Descrição |
|---|---|---|---|
| Mapa de Consciência Comercial | 1 · Dominando o Jogo das Vendas | `vendas-bloco-1-mapa-consciencia` | Diagnostica o estágio de maturidade comercial (Vendas 1.0 → 4.0). |
| Organograma | 2 · Fundamentos do Sistema Comercial | `vendas-bloco-1-organograma` | Estrutura o time comercial com papéis, responsabilidades e gaps. |
| ICP — Perfil de Cliente Ideal | 4 · Planejamento Comercial | `vendas-bloco-3-icp` | Define o ICP em 5 dimensões (pode comprar, pode decidir, precisa, está no momento, vai se adaptar). |
| Eisenhower Comercial | 5 · Montando um Time de Vendas | `vendas-bloco-5-eisenhower` | Matriz de Eisenhower aplicada ao comercial (Faça / Agende / Delegue / Elimine). |
| Stack de Tecnologia | 6 · Tecnologia de Vendas | `vendas-bloco-6-stack-tecnologia` | Define o stack de vendas (CRM, automação, chatbot, integração). |
| Time Comercial | 7 · Times de Alta Performance | `vendas-bloco-5-time-comercial` | Estrutura as funções de vendas (Farmer, Hunter, SDR, Closer, CS). |
| Próxima Contratação | 7 · Times de Alta Performance | `vendas-bloco-5-proxima-contratacao` | Planeja a próxima contratação com perfil ideal (Soft Skills, Hard Skills, Fit). |
| Mapa de Objeções | 8 · Execução e Performance | `vendas-bloco-6-mapa-objecoes` | Mapeia as objeções mais comuns e estrutura respostas eficientes. |
| MQL / SQL / SLA | 9 · Integração com Marketing | `vendas-bloco-9-mql-sql-sla` | Define MQL e SQL com SLA entre marketing e vendas. |
| Régua de Relacionamento | 10 · Relacionamento e Pós-venda | `vendas-bloco-10-regua-relacionamento` | Estrutura a cadência de relacionamento para retenção e recorrência. |
| Playbook de Diagnóstico | 12 · Playbook de Vendas | `vendas-bloco-9-playbook-diagnostico` | Cria o playbook de vendas com processos documentados e validados. |

## Dia 5 — IA para Empresários
*Implementação Prática com Impacto Real*

| Atividade | Bloco | `activity_key` | Descrição |
|---|---|---|---|
| Radar de Gargalos | 2 · Diagnóstico de Gargalos | `ia-bloco-2-radar-gargalos` | Identifica os 10 gargalos mais comuns e prioriza por impacto × facilidade. |
| Blueprint de Automação | 3 · Automação Inteligente | `ia-bloco-3-blueprint-automacao` | Estrutura o primeiro fluxo de automação (Zapier, ManyChat, ActiveCampaign). |
| Raio-X do Pipeline | 5 · Chatbots e CRM com IA | `ia-bloco-5-raio-x-pipeline` | Análise inteligente do pipeline (leads em risco, receita travada, vazamento por etapa). |
| Teste de Turing — Chat ao Vivo | 6 · Teste de Turing | `turing-event-chat` | Exercício ao vivo (evento) para distinguir IA de humano em conversas reais. |
| Governança de IA | 8 · Limites, Maturidade e Fases | `ia-bloco-7-governanca-ia` | Define regras de governança (Verde/Amarelo/Vermelho) para processos de IA. |
| Maturidade em IA | 8 · Limites, Maturidade e Fases | `ia-bloco-7-maturidade-ia` | Diagnostica a maturidade em IA (Nível 0–4) e os próximos passos para evoluir. |

---

## Atividades registradas, mas fora do curso

Componentes presentes no `registry.ts`, porém **não embutidos** em nenhum bloco do `program.ts` — não há ponto de navegação para elas hoje (legado, ocultas ou pendentes de posicionamento).

| Atividade | `activity_key` | Componente | Descrição |
|---|---|---|---|
| Brand Book | `bloco-10-brand-book` | `BrandBookActivity` | Compila o Brand Book final, consolidando as atividades de branding em um documento único. |
| Churn e Retenção | `mkt-bloco-8-churn-retencao` | `ChurnRetencaoActivity` | Analisa churn e define estratégias de retenção para aumentar o LTV. |
| Persona | `mkt-bloco-8-persona` | `PersonaActivity` | Constrói personas com dados reais (comportamento, linguagem, motivação). |
| Script de Vendas | `vendas-bloco-3-script-vendas` | `ScriptVendasActivity` | Gera scripts com IA para 1º contato, qualificação, proposta e objeções. |
| Vendedor Ideal | `vendas-bloco-5-vendedor-ideal` | `VendedorIdealActivity` | Define o perfil do vendedor ideal por tipo de venda (consultivo, rápido, recorrente, B2B) e nível de autonomia. |
| SLA Marketing × Vendas | `vendas-bloco-7-sla-mkt-vendas` | `SlaMktVendasActivity` | Define o SLA de handoff de leads entre marketing e vendas (prazos, critérios de oportunidade). |
| Régua de Pós-venda | `vendas-bloco-8-regua-pos-venda` | `ReguaPosVendaActivity` | Estrutura a régua de pós-venda para retenção, upsell e reativação. |

---

## Ferramentas

Ferramentas standalone do Maestro (não vinculadas a um bloco — acessadas por rota própria). Fonte: `src/data/maestro/tools.ts` (`MAESTRO_TOOLS`).

| # | Ferramenta | Rota | Descrição |
|---|---|---|---|
| 1 | Biblioteca de Prompts | `/maestro/biblioteca-prompts` | Todos os prompts do curso em um só lugar, prontos para copiar e adaptar. |
| 2 | Script de Vendas | `/maestro/script-vendas` | Gera um script comercial em 5 etapas (abertura → fechamento) + respostas a objeções. |
| 3 | Perfil do Vendedor Ideal | `/maestro/vendedor-ideal` | Método Maestro — Soft / Hard / Fit, red flags, triagem e teste prático para contratar. |
| 4 | Análise de Instagram | `/maestro/instagram` | Analisa qualquer perfil do Instagram e devolve insights estratégicos. |
| 5 | Análise de Website | `/maestro/website` | Analisa o conteúdo e a mensagem do site — clareza, tom e foco. |
| 6 | Análise de LinkedIn | `/maestro/linkedin` | Otimiza perfil, headline e personal branding. |
| 7 | Análise de Google Reviews | `/maestro/google-reviews` | Busca uma empresa e devolve análise qualitativa das avaliações do Google. |
| 8 | Análise de TikTok | `/maestro/tiktok` | Analisa vídeos, sons, hashtags e duração ideal — foco em retenção. |
| 9 | Prospecção B2B-B2C | _(em breve)_ | Em breve — sem rota definida. |
| 10 | Benchmark de Concorrentes | _(em breve)_ | Em breve — sem rota definida. |
| 11 | Gestor de Tráfego | _(em breve)_ | Em breve — sem rota definida. |

> As ferramentas **Script de Vendas** e **Perfil do Vendedor Ideal** reaproveitam os mesmos componentes das atividades órfãs `vendas-bloco-3-script-vendas` e `vendas-bloco-5-vendedor-ideal` — ou seja, esses componentes vivem hoje como ferramentas, não dentro de um bloco do curso.

---

_Gerado a partir do código em `src/data/maestro/` e `src/components/maestro/activities/registry.ts`._
