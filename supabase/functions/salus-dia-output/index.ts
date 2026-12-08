// salus-dia-output
//
// Generates the consolidated per-DAY document from a student's saved
// Aplique-Agora submissions across every bloco of the day. One call = one day
// = one Anthropic invocation. Replaces the older salus-bloco-output edge
// function (which produced 13 separate per-block docs).
//
// Contract:
//   - Requires Authorization: Bearer <jwt>.
//   - Body: { day: number }.
//   - Requires ALL aplique submissions for the day to be present;
//     otherwise returns 400 { error: 'incomplete', missing: [...] }.
//   - On success, persists ONE row to salus.activity_submissions with
//     activity_key='salus-dia-output', day=<dayNum>, bloco_id=0,
//     and returns { pdf_ready: true, output, submission_id }.
//
// The aplique_agora submissions are read-only here, they are never mutated.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchSalusBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");
const MODEL = "claude-sonnet-4-6";
// Supabase Edge gateway closes a request after ~150s. We split the
// generation into TWO parallel Anthropic calls — framing (resumo +
// validacao + gaps) and recaps (the per-activity bloco breakdown) —
// so each call has a smaller output budget and finishes well inside
// the gateway window. Total wall time = max(framing, recaps) ≈ 40-50s.
const MAX_TOKENS_FRAMING = 2500;
// Bumped 2200 -> 4000: rich activities (esp. d1-b2-swot-area-critica with 4
// quadrant blocks) produced recaps that overran 2200 and tripped Anthropic's
// max_tokens stop_reason, which callAnthropic surfaces as a 504. A single
// truncated recap used to abort the whole day's document (see the non-fatal
// per-activity handling below). 4000 comfortably fits the largest recaps.
const MAX_TOKENS_ACTIVITY = 4000;
// Per-activity recap model. Haiku 4.5 at ~150 output tokens/sec finishes a
// 2000-token structured recap in ~14s — fast enough that 21 parallel calls
// stay well below the 120s gateway cap. Sonnet would push each call past
// 30s and risk hitting the gateway when API contention spikes.
const MODEL_ACTIVITY = "claude-haiku-4-5-20251001";

// Duplicated from src/lib/salus/dia-output-sources.ts because Deno can't
// import from src/. Keep these registries in sync with the editorial source
// (salusProgram). A unit test on the TS side could assert the totals match
// (D1=25, D3=31). The bloco grouping is preserved so the model can recap by
// bloco; the day-level requires all keys to be present.
// Day 2 reads from maestro.activity_submissions (each activity already has
// its own AI processor; the recap call here just maps the saved output to
// the Salus recap shape). Days 1 and 3 read from salus.activity_submissions
// and run the full per-activity recap pipeline.
const DAY_SCHEMA: Record<number, "salus" | "maestro"> = {
  1: "salus",
  2: "maestro",
  3: "salus",
};

const SALUS_DIA_BLOCOS: Record<number, Array<{ blocoId: number; titulo: string; keys: string[] }>> = {
  1: [
    { blocoId: 1, titulo: "Tríade do Tempo, Eisenhower & Quadrante do Dono", keys: [
      "d1-b1-triade-168h", "d1-b1-pareto-20-80", "d1-b1-eisenhower",
      "d1-b1-quadrante-dono", "d1-b1-matriz-delegacao", "d1-b1-time-blocking",
    ]},
    { blocoId: 2, titulo: "Raio-X 360° + SWOT", keys: [
      "d1-b2-fase-empresa", "d1-b2-raio-x-360", "d1-b2-swot-area-critica",
    ]},
    { blocoId: 3, titulo: "BMC + OKR", keys: [
      "d1-b3-bmc",
    ]},
    // BRL-352: Bloco 4 (JTBD + Service Blueprint) e Bloco 6 (Síntese, Pacto &
    // Carta) removidos do /pulso; 5 Porquês (b2), 5 Forças + exercício OKR (b3)
    // e Plano de Sucessão também saíram. Liderança renumerado 5→4.
    { blocoId: 4, titulo: "Liderança & Matriz de Maturidade", keys: [
      "d1-b4-matriz-maturidade",
    ]},
  ],
  2: [
    { blocoId: 1, titulo: "Marca e Posicionamento", keys: [
      "bloco-2-iceberg-mapping", "bloco-4-posicionamento",
    ]},
    { blocoId: 2, titulo: "MVV + Promessa de Marca", keys: [
      "bloco-3-missao", "bloco-3-visao", "bloco-3-valores",
      "bloco-5-brand-story",
    ]},
    { blocoId: 3, titulo: "ICP + Jornada do Cliente", keys: [
      "vendas-bloco-3-icp",
      "bloco-6-jornada-cliente",
      "bloco-7-calendario-conteudo",
    ]},
    { blocoId: 4, titulo: "Sistema Comercial", keys: [
      "vendas-bloco-1-mapa-consciencia", "vendas-bloco-1-organograma",
      "vendas-bloco-6-stack-tecnologia", "vendas-bloco-6-mapa-objecoes",
    ]},
  ],
  3: [
    // Blocos 1 (Finanças) e 2 (Precificação) voltaram ao /pulso como conteúdo
    // editorial, sem atividades — não aparecem aqui. Saúde/Cultura/Pessoas
    // voltaram a 3/4/5 (slug d3-b3/b4/b5-*). Em sincronia com
    // SALUS_DIA_APLIQUE_KEYS[3] / salusProgram.
    { blocoId: 3, titulo: "Saúde do Empresário + Mapa Família-Empresa", keys: [
      "d3-b3-sindrome", "d3-b3-mapa-familia-empresa", "d3-b3-sucessao", "d3-b3-acordo-saude",
    ]},
    { blocoId: 4, titulo: "Cultura Organizacional", keys: [
      "d3-b4-diagnostico-cultura", "d3-b4-quatro-elementos", "d3-b4-rituais",
    ]},
    { blocoId: 5, titulo: "Pessoas, Conversa + Feedback MARCA", keys: [
      "d3-b5-mito", "d3-b5-marca-pratica",
    ]},
  ],
};

const DAY_TITLES: Record<number, string> = {
  1: "Tempo, Diagnóstico 360°, Estratégia, Processos & Liderança",
  2: "Maestro — Marca, Posicionamento, ICP & Sistema Comercial",
  3: "Finanças, Cultura, Saúde do Empresário e Indicadores",
};

// Day 2 activities live in maestro.activity_definitions, which has no
// `title` column — the titles are only declared in src/data/salus/
// marketing-vendas.ts (frontend) and src/components/maestro/editorial/
// BlocoSideNav.tsx. Deno can't import from src/, so we mirror the canonical
// names here. Keep in sync with those frontend files when titles change.
const DAY2_ACTIVITY_TITLES: Record<string, string> = {
  "bloco-2-iceberg-mapping": "Iceberg da Marca",
  "bloco-4-posicionamento": "Posicionamento",
  "bloco-3-missao": "Missão",
  "bloco-3-visao": "Visão",
  "bloco-3-valores": "Valores",
  "bloco-5-brand-story": "Brand Story",
  "vendas-bloco-3-icp": "ICP — Perfil de Cliente Ideal",
  "bloco-6-jornada-cliente": "Jornada do Cliente",
  "bloco-7-calendario-conteudo": "Calendário de Conteúdo",
  "vendas-bloco-1-mapa-consciencia": "Mapa de Consciência Comercial",
  "vendas-bloco-1-organograma": "Organograma Comercial",
  "vendas-bloco-6-stack-tecnologia": "Stack de Tecnologia (Vendas)",
  "vendas-bloco-6-mapa-objecoes": "Mapa de Objeções",
};

const SENTINEL_KEY = "salus-dia-output";

// Per-activity brief, fed into the user message so the model knows the
// pedagogical intent (named tool, what the exercise produces, what the
// consolidated narrative must cite, how the activity ties into the rest of
// the day) before reading the student's raw answer. Sourced from the Salus
// Focus 2026 student manuals (docs/salus/Focus_2026_Manual_Dia{1,3}_.docx).
//
// Keep entries terse, the model reads 25 (D1) or 31 (D3) of these per call.
type RecapBlockKind =
  | 'numeros'
  | 'quadrantes'
  | 'tabela'
  | 'lista'
  | 'cadeia'
  | 'destaque'
  | 'comparacao'
  | 'prose';

interface ActivityBrief {
  /** Outcome the activity is designed to produce, in one line. */
  objetivo: string;
  /** Canonical named method/framework behind the exercise. */
  ferramenta: string;
  /** What the consolidated output_text MUST surface from the student's answer. */
  output_focus: string;
  /** Where this activity feeds in the day's arc (de onde viemos / para onde vamos). */
  conexoes: string;
  /** Day 1 redesign: which content blocks the LLM should emit for this
   *  activity (plus the always-on headline / leitura_critica / proximo_passo).
   *  Activities without `use_blocks` fall back to legacy single-paragraph
   *  `output_text` (used by Day 3 until ported). */
  use_blocks?: RecapBlockKind[];
}

const ACTIVITY_BRIEFS: Record<string, ActivityBrief> = {
  // ── DIA 1 · Bloco 1, Tríade do Tempo, Eisenhower & Quadrante do Dono ───
  "d1-b1-triade-168h": {
    objetivo: "Auditar as 168h da semana e medir a distância para a meta 60/30/10.",
    ferramenta: "Tríade do Tempo · Importante/Urgente/Circunstancial · meta 60/30/10.",
    output_focus: "Bloco `numeros`: 3 itens (Importante, Urgente, Circunstancial), cada um com o % declarado pelo aluno. NÃO inclua `nota` nesses itens (deixe vazio) — nada de 'gap -Xpp vs Y%' embaixo do %. Use cor `verde` quando o % está dentro da meta 60/30/10, `amarelo` quando até 10pp fora, `vermelho` quando >10pp. `leitura_critica`: 2-3 frases nomeando o vazamento concreto (qual tipo de hora está engolindo o dia) e ligando a um efeito de negócio observado em outro bloco do dia. `proximo_passo`: ação direta com horizonte de 30d (ex.: 'Recupere 8h/sem de Circunstancial bloqueando 2× 1h de Estratégia no Time Blocking').",
    conexoes: "Libera tempo de empresário para o diagnóstico do Bloco 2 e os blocos fixos da agenda no Time Blocking.",
    use_blocks: ['numeros'],
  },
  "d1-b1-pareto-20-80": {
    objetivo: "Identificar os 20% de clientes/atividades/canais que geram 80% do resultado.",
    ferramenta: "Lei de Pareto aplicada à agenda do empresário.",
    output_focus: "Bloco `tabela`: headers `['Clientes top 20%', 'Atividades top 20%', 'Reuniões para cortar']` e 3 rows alinhando o que o aluno listou (1 cliente, 1 atividade, 1 reunião por linha). Use '-' (hifen) quando o aluno listou menos de 3. `leitura_critica`: aponte explicitamente se o aluno reconheceu dedicar menos tempo aos top 20% do que eles merecem, e qual a perda de receita estimada (use números do BMC ou do OKR se disponíveis). `proximo_passo`: 1 ação concreta de redistribuição de tempo neste mês.",
    conexoes: "Foco do Pareto vira insumo de prioridade no BMC (Bloco 3) e na Matriz de Delegação.",
    use_blocks: ['tabela'],
  },
  "d1-b1-eisenhower": {
    objetivo: "Classificar tarefas em 4 quadrantes para tirar o empresário do modo reativo.",
    ferramenta: "Matriz de Eisenhower · Urgente × Importante.",
    output_focus: "Bloco `quadrantes` com EXATAMENTE 4 itens nesta ordem: Q1 'Fazer agora' (Urgente+Importante), Q2 'Planejar' (Importante-Não-Urgente), Q3 'Delegar' (Urgente-Não-Importante), Q4 'Eliminar' (Nem-Nem). Em cada item, `subtitulo` = '%X declarado' e `itens` = breve nota (1 linha) interpretando o tamanho. Use o `subtitulo` para destacar o quadrante sobrecarregado e o vazio. `leitura_critica`: 2-3 frases sobre o desequilíbrio (geralmente Q2 vazio = causa de platô) e qual quadrante atual canibaliza o Q2. `proximo_passo`: ação que move %pp de Q1/Q3 para Q2.",
    conexoes: "Q2 vazio costuma ser a causa do platô de receita, alimenta o 5 Porquês do Bloco 2.",
    use_blocks: ['quadrantes'],
  },
  "d1-b1-quadrante-dono": {
    objetivo: "Quantificar quanto do tempo o dono passa como Operador, Gestor, Estrategista e Acionista.",
    ferramenta: "Quadrante do Dono (BRL), divide o tempo do dono em 4 camadas: Operador (executa), Gestor (coordena rotina), Estrategista (escolhe direção), Acionista (decide patrimônio e prazo longo).",
    output_focus: "Bloco `numeros`: 4 itens (Operador, Gestor, Estrategista, Acionista) com o % declarado e `nota` glosando o papel em 1 linha, ex.: `nota: 'executa as tarefas com as próprias mãos'`. Use `cor: 'vermelho'` para Operador >40% ou Acionista <10%, `amarelo` para zonas intermediárias, `verde` quando equilibrado. Bloco `comparacao`: `antes` = perfil atual em 1 frase (ex.: '41% Operador · 8% Acionista'); `depois` = perfil-alvo declarado pelo aluno no campo 'para_onde_voce_precisa_migrar'; `gap` = o que precisa mudar para fechar a distância. `leitura_critica`: aponte o número que mais incomoda (geralmente Acionista < 10%) e o efeito direto disso: empresa que não tem horas de Acionista NÃO faz sucessão familiar, não decide venda/fusão e não acumula patrimônio fora da PJ. Cruze com a Tríade do Tempo do mesmo bloco (Urgente alto = Operador alto, sempre). `proximo_passo`: 1 ato concreto de migração para 30 dias com a regra que sustenta, ex.: 'Bloqueie 2h/sem de Acionista (sábado de manhã) para revisão patrimonial, porque sem horário fixo essa camada nunca aparece na agenda real.'",
    conexoes: "Score baixo de Estrategista/Acionista mostra urgência da Matriz de Delegação e do Time Blocking.",
    use_blocks: ['numeros', 'comparacao'],
  },
  "d1-b1-matriz-delegacao": {
    objetivo: "Identificar quais tarefas críticas podem ser delegadas em 30 dias e com qual nível de autonomia.",
    ferramenta: "Matriz de Delegação (4 níveis N1 → N4).",
    output_focus: "Bloco `tabela`: headers `['Atividade', 'Nível hoje', 'Nível em 30d', 'Salto']`. Uma row por atividade declarada (até 5). Use `N1→N3` no `Salto` quando o pulo for ≥2 níveis (sinaliza risco de treinamento curto demais). Antes da tabela ou na primeira referência, GLOSE os 4 níveis: 'N1, Você instrui passo a passo · N2, Você decide, ele executa · N3, Ele decide e te informa · N4, Autonomia total'. `leitura_critica`: nomeie quantas tarefas o aluno marcou para evoluir, quantas exigem treinamento explícito, qual pessoa do time concentra mais sucessões (sinal de gargalo único), e qual o custo prático de uma delegação mal-feita (retrabalho, microgestão crescente). Conecte com o Quadrante do Dono, toda delegação travada empurra o dono de volta ao Operador. `proximo_passo`: 1 marco de delegação concreto para a próxima semana, com o critério escrito que destrava a primeira tarefa.",
    conexoes: "Critérios de delegação alimentam o Plano de Sucessão do Bloco 5 e os entregáveis do plano de 30 dias.",
    use_blocks: ['tabela'],
  },
  "d1-b1-time-blocking": {
    objetivo: "Desenhar a semana-modelo com blocos fixos de estratégia, 1:1 e ritual de fechamento.",
    ferramenta: "Time Blocking (Cal Newport · Deep Work), reservar antecipadamente blocos fixos de agenda para o trabalho de maior alavanca, antes que o reativo ocupe o vazio.",
    output_focus: "Bloco `lista`: até 5 itens (Estratégico, Comercial, Time/1:1 com líderes diretos, Revisão de KPIs/indicadores, Pessoal/família). Cada item: `titulo` = nome do bloco; `detalhe` = dia + horário verbatim que o aluno declarou + 1 frase explicando para que serve o bloco (ex.: 'Terça e quinta 7h-8h30 · janela de pensamento estratégico antes do operacional começar.'). Quando o aluno deixou em branco, `detalhe: 'Não declarado, gap a fechar. Sem esse bloco, [consequência específica: estratégia some, KPIs viram surpresa de fim de mês, etc.]'`. `leitura_critica`: quantos dos 5 blocos foram efetivamente reservados, qual ritual está mais frágil (estratégico ou revisão de KPIs costumam ser os primeiros a ceder quando o sábado entra em fogo), e se o bloco de Pessoal/família é compatível com o que a Tríade do Tempo e o Quadrante do Dono mostraram (não adianta planejar 10h de família se a Tríade declarou 62% Urgente, vai cair antes da semana 2). `proximo_passo`: 1 ritual semanal intransferível a colocar no calendário até sexta + a regra de proteção ('avisar a equipe que não está disponível neste horário, espelhar no Google Calendar com 'ocupado').",
    conexoes: "Time Blocking é o ritual operacional que sustenta o ritmo descoberto no 5 Porquês (Bloco 2).",
    use_blocks: ['lista'],
  },

  // ── DIA 1 · Bloco 2, Raio-X 360° + SWOT ─────────────────────────────
  "d1-b2-fase-empresa": {
    objetivo: "Posicionar a empresa em 1 das 4 fases (Sobrevivência / Formação / Processos / Excelência).",
    ferramenta: "Modelo de 4 fases da PME (BRL) + identificação do gargalo de transição.",
    output_focus: "Bloco `comparacao`: `antes.rotulo` = 'Fase hoje', `antes.valor` = nome literal da fase declarada; `depois.rotulo` = 'Fase em 12 meses', `depois.valor` = fase-alvo; `gap` = o gargalo de transição em 1 frase verbatim do aluno. Bloco `destaque` opcional com o gargalo quando ele exigir parágrafo próprio. `leitura_critica`: o salto declarado é plausível em 12m dado o que o Raio-X mostrou? Aponte 1 dimensão que precisa subir para a transição acontecer. `proximo_passo`: marco de 30d que destrava o gargalo.",
    conexoes: "A fase orienta o nível de ambição dos OKRs (Bloco 3) e a urgência do Plano de Sucessão (Bloco 5).",
    use_blocks: ['comparacao'],
  },
  "d1-b2-raio-x-360": {
    objetivo: "Pontuar 9 dimensões (5 Empresa + 4 Empresário) e identificar a área crítica do trimestre.",
    ferramenta: "Raio-X 360° (BRL) · 9 dimensões em escala 1-5 · área crítica = menor nota.",
    output_focus: "Bloco `numeros`: 9 itens nas dimensões Marketing, Vendas, Pessoas, Finanças, Processos, Negócio-dono, Saúde, Família, Propósito, cada um com `valor` = 'X/5' e `cor` (verde 4-5 · amarelo 3 · vermelho 1-2). Mais 1 item 'Total' com `valor` = 'XX/45' + `nota` = tier (sobrevivencia/formacao/processos/excelencia). Bloco `lista`: 3-4 ações priorizadas que vieram do per-activity AI output (`output.acoes_prioritarias`), com `titulo` = ação e `detalhe` = dimensão-alvo. `leitura_critica`: cite a dimensão de menor nota como área crítica do trimestre e o maior gap entre eixo Empresa e eixo Empresário. `proximo_passo`: 1 ação imediata na dimensão mais frágil.",
    conexoes: "Área crítica vira o foco do SWOT do mesmo bloco e da Proposta de Valor do BMC no Bloco 3.",
    use_blocks: ['numeros', 'lista'],
  },
  "d1-b2-swot-area-critica": {
    objetivo: "Detalhar Forças/Fraquezas/Oportunidades/Ameaças da área crítica identificada no Raio-X.",
    ferramenta: "SWOT aplicada à área crítica · 3-5 itens por quadrante.",
    output_focus: "Bloco `destaque`: área crítica em 1 linha (`autor: 'aluno'`). Bloco `quadrantes` com 4 itens (Forças, Fraquezas, Oportunidades, Ameaças), cada `itens` listando as 3-5 entradas do aluno verbatim. Bloco `lista` com as metas SMART vindas do per-activity AI output (cada `titulo` = meta, `detalhe` = critério de sucesso). `leitura_critica`: aponte qual fraqueza é estrutural (vai aparecer no 5 Porquês) e qual ameaça externa é a mais aguda. `proximo_passo`: meta SMART #1 deve sair na semana 1 do plano.",
    conexoes: "Insumo direto para os 5 Porquês deste bloco e para as prioridades estratégicas do dia.",
    use_blocks: ['destaque', 'quadrantes', 'lista'],
  },
  // ── DIA 1 · Bloco 3, BMC ─────────────────────────────────────────────
  "d1-b3-bmc": {
    objetivo: "Desenhar o modelo de negócio em 1 página com proposta de valor focada.",
    ferramenta: "BMC, Business Model Canvas (Alex Osterwalder), modelo de negócio em 1 página, 9 blocos cobrindo cliente, valor, infra e finanças.",
    output_focus: "Bloco `destaque`: Proposta de Valor verbatim do aluno (`autor: 'aluno'`, `contexto: 'Bloco 2 do BMC'`). Bloco `lista` com até 9 entradas (um item por bloco do BMC), `titulo` = nome do bloco, `detalhe` = resumo de 1-2 frases do que o aluno escreveu (preserve nomes próprios, segmentos, parceiros). Marque com `ref: 'incerto'` os blocos que o aluno declarou insegurança. `leitura_critica`: 1) a Proposta de Valor é específica o bastante (nomeia público + diferencial) ou genérica? 2) onde o aluno declarou insegurança e qual o risco de deixar esse bloco indefinido. 3) coerência do canvas com o JTBD do Bloco 4. `proximo_passo`: 1 bloco do canvas que precisa de validação externa nos próximos 30d.",
    conexoes: "Proposta de Valor é a âncora do OKR (mesmo bloco), do JTBD (Bloco 4) e da Carta para o Futuro.",
    use_blocks: ['destaque', 'lista'],
  },
  // ── DIA 1 · Bloco 4, Liderança & Matriz de Maturidade ────────────────
  "d1-b4-matriz-maturidade": {
    objetivo: "Classificar cada pessoa do time em Estrela / Promessa / Problema / Risco.",
    ferramenta: "Matriz de Maturidade do Time (BRL) · 2 eixos Vontade × Habilidade.",
    output_focus: "Bloco `quadrantes` com EXATAMENTE 4 itens nesta ordem fixa: Estrela / Promessa / Problema / Risco. Em cada item, `subtitulo` = a regra do quadrante ('Vontade + Habilidade', 'Vontade, sem habilidade', 'Habilidade, sem vontade', 'Sem vontade, sem habilidade') e `itens` = uma string por pessoa no formato 'Nome, Cargo · Funções' (cada pessoa exige nome, cargo e funções; quando o aluno deixou um campo em branco, escreva '(sem informação)'). Quadrantes vazios devem ter `itens: []` e ainda assim aparecer. Bloco `lista` com 2-3 itens, as conversas urgentes da próxima semana, derivadas SOMENTE de Problemas + Riscos (e Promessas como 3ª opção quando não houver Problema/Risco). Cada conversa: `titulo` = 'Nome (Cargo)', `detalhe` = objetivo da conversa em 1 frase + horizonte de tempo. `leitura_critica`: a distribuição é saudável (a maioria em Estrela+Promessa)? O dono concentrou alguém crítico em Risco? `proximo_passo`: a conversa #1 a marcar até sexta.",
    conexoes: "Distribuição alimenta o Plano de Sucessão (mesmo bloco) e o Pacto do Bloco 6.",
    use_blocks: ['quadrantes', 'lista'],
  },
  // ── DIA 3 · Bloco 3, Saúde do Empresário + Mapa Família-Empresa ───────
  "d3-b3-sindrome": {
    objetivo: "Auto-diagnosticar 7 sinais físicos/emocionais nos últimos 90 dias.",
    ferramenta: "Síndrome do Empresário (BRL) · 7 sinais clínicos.",
    output_focus: "Cite total de SIM em 7, os 2-3 sinais mais críticos e a implicação clínica.",
    conexoes: "Sinais elevados forçam que 1 dos 3 compromissos do plano 30d seja de SAÚDE.",
  },
  "d3-b3-mapa-familia-empresa": {
    objetivo: "Pontuar Empresa / Família / Saúde em 1-10 e identificar a zona de interseção mais vulnerável.",
    ferramenta: "Mapa Família-Empresa (3 círculos · Harvard adaptado).",
    output_focus: "Cite as 3 notas, o maior gap e a zona de interseção crítica (Emp∩Fam / Emp∩Saúde / Fam∩Saúde / Centro).",
    conexoes: "Zona crítica é o vetor da meta do Acordo de Saúde do mesmo bloco.",
  },
  "d3-b3-sucessao": {
    objetivo: "Decidir qual dos 3 cenários (Familiar / Executivo / Venda) é o mais provável em 10 anos.",
    ferramenta: "3 cenários de sucessão empresarial.",
    output_focus: "Cite o cenário escolhido, se há conversa explícita com sócio/cônjuge e 1 ação de redução de vulnerabilidade.",
    conexoes: "Cenário escolhido orienta documentos e governança a iniciar nos próximos 12 meses.",
  },
  "d3-b3-acordo-saude": {
    objetivo: "Assinar 3-5 metas SMART de saúde para os próximos 90 dias com accountability.",
    ferramenta: "Acordo de Saúde (BRL) · Sono / Movimento / Alimentação / Mental / Família / Exames.",
    output_focus: "Cite as 3-5 metas com números, o accountability nomeado e a 1ª data de check-in.",
    conexoes: "É 1 dos 3 compromissos obrigatórios do plano de 30 dias (Bloco 6).",
  },

  // ── DIA 3 · Bloco 4, Cultura Organizacional ──────────────────────────
  "d3-b4-diagnostico-cultura": {
    objetivo: "Diagnosticar se a cultura é DECLARADA (no papel) ou VIVIDA (no comportamento).",
    ferramenta: "Diagnóstico Cultural Operacional (BRL).",
    output_focus: "Cite % do time que sabe os Valores, se já demitiu/promoveu por Valor e o maior gap declarado vs vivido.",
    conexoes: "Gap declarado-vivido vira foco dos Rituais (mesmo bloco) e dos Comportamentos por Valor.",
  },
  "d3-b4-quatro-elementos": {
    objetivo: "Avaliar Valores / Rituais / Símbolos / Comportamentos em 1-10 e detectar o elemento mais fraco.",
    ferramenta: "4 Elementos da Cultura Forte.",
    output_focus: "Cite as 4 notas e o elemento mais fraco como alavanca prioritária.",
    conexoes: "Elemento mais fraco entra como ação cultural do plano de 30 dias.",
  },
  "d3-b4-rituais": {
    objetivo: "Auditar quais dos 7 rituais essenciais existem, funcionam ou não existem.",
    ferramenta: "7 Rituais (Daily/Weekly · 1:1 · Retro · Reconhecimento · All Hands · Onboarding · Avaliação).",
    output_focus: "Cite o ritual mais crítico que NÃO tem hoje e qual será implementado em 30 dias.",
    conexoes: "Implementação do ritual fechará o ciclo do Time Blocking do Dia 1.",
  },
  // ── DIA 3 · Bloco 5, Pessoas · Feedback MARCA ────────────────────────
  "d3-b5-mito": {
    objetivo: "Identificar qual dos 5 mitos do feedback mais paralisa o empresário hoje.",
    ferramenta: "5 Mitos do Feedback no Brasil (BRL).",
    output_focus: "Cite o mito dominante, o tempo desde a última conversa evitada e a função do colaborador.",
    conexoes: "O mito dominante diagnostica o padrão de evitação que o MARCA vai quebrar.",
  },
  "d3-b5-marca-pratica": {
    objetivo: "Estruturar mentalmente uma conversa de feedback com Motivo/Ação/Resultado/Consequência/Acordo.",
    ferramenta: "Método MARCA (BRL) · 5 passos · 10-15 minutos.",
    output_focus: "Cite os 5 passos preenchidos pelo aluno e a data marcada para a conversa real.",
    conexoes: "É o roteiro que vai para a Semana 1 do plano de 30 dias.",
  },
  // Dia 3 Bloco 6 retired — its 6 activities (síntese, dashboard, plano-30d,
  // carta-releitura, manifesto, pacto) are now produced by the cross-day
  // Salus Planejamento capstone.
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function formatProfile(p: Record<string, unknown> | null): string {
  if (!p) return "(perfil nao preenchido)";
  const lines: string[] = [];
  const push = (label: string, key: string, fmt?: (v: unknown) => string) => {
    const v = p[key];
    if (v === null || v === undefined || v === "") return;
    lines.push(`- ${label}: ${fmt ? fmt(v) : String(v)}`);
  };
  const brl = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? `R$ ${n.toLocaleString("pt-BR")}` : String(v);
  };
  push("Nome completo", "full_name");
  push("Empresa", "company_name");
  push("Segmento", "segment");
  push("Produto/servico principal", "main_product");
  push("Anos de mercado", "years_in_business");
  push("Numero de funcionarios", "number_employees");
  push("Faturamento mensal atual", "current_monthly_revenue");
  push("Faturamento anual projetado", "projected_annual_revenue", brl);
  push("Ticket medio", "average_ticket", brl);
  push("Tem socios", "has_partners", (v) => (v ? "Sim" : "Nao"));
  push("Dores principais", "main_pain_points");
  push("Expectativas com o Pulso", "salus_expectations");
  return lines.length > 0 ? lines.join("\n") : "(perfil vazio)";
}

function str(v: unknown, max = 280): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (!t) return undefined;
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

function num(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function buildEmpresaSnapshot(p: Record<string, unknown> | null) {
  if (!p) {
    return { nome: "(empresa)", segmento: null, empresario: null, produto: null,
             anos_mercado: null, funcionarios: null, dores: null };
  }
  return {
    nome: str(p.company_name, 140) ?? "(empresa)",
    segmento: str(p.segment, 120) ?? null,
    empresario: str(p.full_name, 120) ?? null,
    produto: str(p.main_product, 220) ?? null,
    anos_mercado: num(p.years_in_business) ?? null,
    funcionarios: num(p.number_employees) ?? null,
    dores: str(p.main_pain_points, 320) ?? null,
  };
}

// Order MUST match RAIOX_9D_DIMENSIONS in
// src/components/salus/activities/RaioX9DActivity.tsx and DIMENSIONS in
// supabase/functions/salus-activity-raio-x-9d/index.ts. We duplicate the
// dimension labels here (Deno can't import from src/) so the renderer can
// present the Raio-X scores with readable names instead of raw numbers.
const RAIOX_9D_LABELS = [
  "Marketing", "Vendas", "Pessoas", "Financas", "Processos",
  "Negocio (dono)", "Saude", "Familia", "Proposito",
];

function renderRaioX9D(input: unknown, output: unknown): string | null {
  const inObj = (input && typeof input === "object") ? input as Record<string, unknown> : null;
  const scores = inObj?.scores;
  if (!Array.isArray(scores) || scores.length !== 9) return null;
  const lines: string[] = [];
  lines.push("Notas Raio-X 360° (1=muito ruim, 5=excelente):");
  RAIOX_9D_LABELS.forEach((label, i) => {
    const v = scores[i];
    if (typeof v === "number") lines.push(`- ${label}: ${v}/5`);
  });
  const outObj = (output && typeof output === "object") ? output as Record<string, unknown> : null;
  if (outObj) {
    if (typeof outObj.total === "number" && typeof outObj.tier_label === "string") {
      lines.push("");
      lines.push(`Total: ${outObj.total}/45, ${outObj.tier_label}`);
    }
    if (typeof outObj.narrative === "string" && outObj.narrative.trim()) {
      lines.push("");
      lines.push(`Leitura: ${outObj.narrative.trim()}`);
    }
    if (Array.isArray(outObj.priority_actions) && outObj.priority_actions.length > 0) {
      lines.push("");
      lines.push("Acoes prioritarias sugeridas pela IA:");
      // deno-lint-ignore no-explicit-any
      (outObj.priority_actions as any[]).forEach((a, i) => {
        if (!a || typeof a !== "object") return;
        const title = typeof a.title === "string" ? a.title : "";
        const description = typeof a.description === "string" ? a.description : "";
        const addresses = Array.isArray(a.addresses)
          ? a.addresses.filter((n: unknown) => typeof n === "number").join(", ")
          : "";
        const head = addresses ? `${title} (dim ${addresses})` : title;
        lines.push(`${i + 1}. ${head}, ${description}`.trim());
      });
    }
  }
  return lines.join("\n");
}

function renderSwotAreaCritica(input: Record<string, unknown>, output: unknown): string {
  const lines: string[] = [];
  const area = typeof input.area_critica === "string" ? input.area_critica.trim() : "";
  if (area) lines.push(`Area critica declarada: ${area}`);
  const formatQ = (label: string, key: string) => {
    const v = input[key];
    if (!Array.isArray(v) || v.length === 0) return;
    lines.push("");
    lines.push(`${label}:`);
    v.forEach((it, i) => {
      if (typeof it === "string" && it.trim()) lines.push(`${i + 1}. ${it.trim()}`);
    });
  };
  formatQ("Forcas (interno +)", "forcas");
  formatQ("Fraquezas (interno -)", "fraquezas");
  formatQ("Oportunidades (externo +)", "oportunidades");
  formatQ("Ameacas (externo -)", "ameacas");

  const outObj = (output && typeof output === "object") ? output as Record<string, unknown> : null;
  if (outObj) {
    if (typeof outObj.narrative === "string" && outObj.narrative.trim()) {
      lines.push("");
      lines.push(`Leitura do Pulso: ${outObj.narrative.trim()}`);
    }
    if (Array.isArray(outObj.smart_goals) && outObj.smart_goals.length > 0) {
      lines.push("");
      lines.push("5 metas SMART sugeridas pela IA:");
      // deno-lint-ignore no-explicit-any
      (outObj.smart_goals as any[]).forEach((g, i) => {
        if (!g || typeof g !== "object") return;
        const t = typeof g.titulo === "string" ? g.titulo : "";
        const s = typeof g.specific === "string" ? g.specific : "";
        const m = typeof g.measurable === "string" ? g.measurable : "";
        const tm = typeof g.timely === "string" ? g.timely : "";
        lines.push(`${i + 1}. ${t}, ${s} · ${m} · prazo: ${tm}`.trim());
      });
    }
  }
  return lines.join("\n");
}

function renderJtbd(input: Record<string, unknown>, output: unknown): string {
  const lines: string[] = [];
  const contexto = typeof input.contexto === "string" ? input.contexto.trim() : "";
  const tarefa = typeof input.tarefa_funcional === "string" ? input.tarefa_funcional.trim() : "";
  const emoSocial = typeof input.resultado_emocional_social === "string" ? input.resultado_emocional_social.trim() : "";
  if (contexto) lines.push(`Contexto: ${contexto}`);
  if (tarefa) lines.push(`Tarefa funcional: ${tarefa}`);
  if (emoSocial) lines.push(`Resultado emocional+social: ${emoSocial}`);

  const outObj = (output && typeof output === "object") ? output as Record<string, unknown> : null;
  if (outObj) {
    if (typeof outObj.frase_jtbd === "string" && outObj.frase_jtbd.trim()) {
      lines.push("");
      lines.push(`Frase JTBD (composta pela IA): ${outObj.frase_jtbd.trim()}`);
    }
    const refl = outObj.reflexao_comunicacao && typeof outObj.reflexao_comunicacao === "object"
      ? outObj.reflexao_comunicacao as Record<string, unknown>
      : null;
    if (refl) {
      if (typeof refl.veredito === "string" && refl.veredito.trim()) {
        lines.push("");
        lines.push(`Veredito (comunicacao reflete o JTBD?): ${refl.veredito.trim()}`);
      }
      if (Array.isArray(refl.gaps) && refl.gaps.length > 0) {
        lines.push("");
        lines.push("Gaps na comunicacao:");
        // deno-lint-ignore no-explicit-any
        (refl.gaps as any[]).forEach((g, i) => {
          if (typeof g === "string" && g.trim()) lines.push(`${i + 1}. ${g.trim()}`);
        });
      }
      if (Array.isArray(refl.sugestoes) && refl.sugestoes.length > 0) {
        lines.push("");
        lines.push("Sugestoes da IA:");
        // deno-lint-ignore no-explicit-any
        (refl.sugestoes as any[]).forEach((s, i) => {
          if (typeof s === "string" && s.trim()) lines.push(`${i + 1}. ${s.trim()}`);
        });
      }
    }
  }
  return lines.join("\n");
}

function renderConexaoJtbdBlueprint(input: Record<string, unknown>, output: unknown): string {
  const lines: string[] = [];
  const entrega = typeof input.entrega_jtbd === "string" ? input.entrega_jtbd.trim() : "";
  const falha = typeof input.falha_jtbd === "string" ? input.falha_jtbd.trim() : "";
  if (entrega) lines.push(`Onde ENTREGO o JTBD: ${entrega}`);
  if (falha) {
    lines.push("");
    lines.push(`Onde FALHO em entregar o JTBD: ${falha}`);
  }
  const outObj = (output && typeof output === "object") ? output as Record<string, unknown> : null;
  if (outObj) {
    const acao = outObj.acao_30d && typeof outObj.acao_30d === "object"
      ? outObj.acao_30d as Record<string, unknown>
      : null;
    if (acao) {
      const t = typeof acao.titulo === "string" ? acao.titulo : "";
      const d = typeof acao.descricao === "string" ? acao.descricao : "";
      const cm = typeof acao.como_medir === "string" ? acao.como_medir : "";
      lines.push("");
      lines.push("Acao concreta 30 dias (IA):");
      if (t) lines.push(`- Titulo: ${t}`);
      if (d) lines.push(`- Descricao: ${d}`);
      if (cm) lines.push(`- Como medir: ${cm}`);
    }
    const anchor = outObj.ancorada_em && typeof outObj.ancorada_em === "object"
      ? outObj.ancorada_em as Record<string, unknown>
      : null;
    if (anchor) {
      const refs: string[] = [];
      if (typeof anchor.jtbd_frase === "string" && anchor.jtbd_frase.trim()) {
        refs.push(`JTBD: "${anchor.jtbd_frase.trim()}"`);
      }
      if (Array.isArray(anchor.pontos_falha) && anchor.pontos_falha.length > 0) {
        // deno-lint-ignore no-explicit-any
        const list = (anchor.pontos_falha as any[])
          .filter((s) => typeof s === "string" && s.trim())
          .map((s) => `- ${(s as string).trim()}`)
          .join("\n");
        if (list) refs.push(`Pontos de falha referenciados:\n${list}`);
      }
      if (typeof anchor.aviso_contexto === "string" && anchor.aviso_contexto.trim()) {
        refs.push(`Aviso: ${anchor.aviso_contexto.trim()}`);
      }
      if (refs.length > 0) {
        lines.push("");
        lines.push("Ancorada em:");
        lines.push(refs.join("\n"));
      }
    }
  }
  return lines.join("\n");
}

function renderServiceBlueprint(input: Record<string, unknown>, output: unknown): string {
  const lines: string[] = [];
  const j = typeof input.jornada_escolhida === "string" ? input.jornada_escolhida.trim() : "";
  const a = typeof input.acoes_cliente === "string" ? input.acoes_cliente.trim() : "";
  const f = typeof input.frontstage === "string" ? input.frontstage.trim() : "";
  const b = typeof input.backstage === "string" ? input.backstage.trim() : "";
  if (j) lines.push(`Jornada escolhida: ${j}`);
  if (a) {
    lines.push("");
    lines.push(`Acoes do cliente: ${a}`);
  }
  if (f) {
    lines.push("");
    lines.push(`Frontstage: ${f}`);
  }
  if (b) {
    lines.push("");
    lines.push(`Backstage: ${b}`);
  }
  const outObj = (output && typeof output === "object") ? output as Record<string, unknown> : null;
  if (outObj && Array.isArray(outObj.pontos_de_falha) && outObj.pontos_de_falha.length > 0) {
    lines.push("");
    lines.push("Pontos de falha criticos (IA) + acao 30 dias:");
    // deno-lint-ignore no-explicit-any
    (outObj.pontos_de_falha as any[]).forEach((p, i) => {
      if (!p || typeof p !== "object") return;
      const pf = typeof p.ponto_de_falha === "string" ? p.ponto_de_falha : "";
      const et = typeof p.etapa === "string" ? p.etapa : "";
      const ac = typeof p.acao_correcao_30d === "string" ? p.acao_correcao_30d : "";
      lines.push(`${i + 1}. ⚠ ${pf}${et ? ` (etapa: ${et})` : ""}`);
      if (ac) lines.push(`   → acao 30d: ${ac}`);
    });
  }
  return lines.join("\n");
}

// Análise Vertical e Horizontal (d3-b1-analise-vertical-horizontal). Flat
// numeric input + AI reading in submission.output (leitura/principal_alerta/
// acao_90_dias/severidade).
function renderAnaliseVerticalHorizontal(input: Record<string, unknown>, output: unknown): string {
  const s = (k: string) => (typeof input[k] === "string" ? (input[k] as string).trim() : "");
  const lines: string[] = [];
  lines.push("Leitura vertical:");
  lines.push(`- CMV/CSV: ${s("cmv_csv_atual")}% vs ${s("cmv_csv_benchmark")}% (benchmark do setor)`);
  lines.push(`- Despesas operacionais: ${s("despesas_op_atual")}% vs ${s("despesas_op_ideal")}% (ideal)`);
  lines.push("");
  lines.push("Leitura horizontal (3 meses):");
  lines.push(`- Custo cresce mais rápido que a receita? ${s("custo_cresce_mais_rapido")}`);
  lines.push(`- Linha de despesa que mais subiu: ${s("linha_despesa_subiu")}`);
  const out = (output && typeof output === "object") ? output as Record<string, unknown> : null;
  if (out) {
    const og = (k: string) => (typeof out[k] === "string" ? (out[k] as string).trim() : "");
    if (og("leitura")) { lines.push(""); lines.push(`Diagnóstico (IA): ${og("leitura")}`); }
    if (og("principal_alerta")) lines.push(`Principal alerta (IA): ${og("principal_alerta")}`);
    if (og("acao_90_dias")) lines.push(`Ação 90 dias (IA): ${og("acao_90_dias")}`);
    if (og("severidade")) lines.push(`Severidade (IA): ${og("severidade")}`);
  }
  return lines.join("\n");
}

function renderInput(input: unknown, output?: unknown): string {
  if (!input || typeof input !== "object") return "(sem resposta)";
  const obj = input as Record<string, unknown>;
  // Análise Vertical e Horizontal shape: CMV/CSV + despesas operacionais.
  if (
    typeof obj.cmv_csv_atual === "string" &&
    typeof obj.despesas_op_atual === "string"
  ) {
    return renderAnaliseVerticalHorizontal(obj, output);
  }
  // Custom-shape activities (e.g. d1-b2-raio-x-360) store an array of scores.
  // Detect by shape rather than activity_key so future quizzes Just Work.
  if (Array.isArray(obj.scores)) {
    const rendered = renderRaioX9D(obj, output);
    if (rendered) return rendered;
  }
  // SWOT da area critica shape: area_critica + 4 quadrant arrays.
  if (
    typeof obj.area_critica === "string" &&
    Array.isArray(obj.forcas) &&
    Array.isArray(obj.fraquezas) &&
    Array.isArray(obj.oportunidades) &&
    Array.isArray(obj.ameacas)
  ) {
    return renderSwotAreaCritica(obj, output);
  }
  // JTBD shape: contexto + tarefa_funcional + resultado_emocional_social.
  if (
    typeof obj.contexto === "string" &&
    typeof obj.tarefa_funcional === "string" &&
    typeof obj.resultado_emocional_social === "string"
  ) {
    return renderJtbd(obj, output);
  }
  // Service Blueprint shape.
  if (
    typeof obj.jornada_escolhida === "string" &&
    typeof obj.acoes_cliente === "string" &&
    typeof obj.frontstage === "string" &&
    typeof obj.backstage === "string"
  ) {
    return renderServiceBlueprint(obj, output);
  }
  // Conexão JTBD × Blueprint shape.
  if (
    typeof obj.entrega_jtbd === "string" &&
    typeof obj.falha_jtbd === "string"
  ) {
    return renderConexaoJtbdBlueprint(obj, output);
  }
  if (typeof obj.text === "string" && obj.text.trim()) return obj.text.trim();
  if (obj.fields && typeof obj.fields === "object") {
    const lines: string[] = [];
    for (const [k, v] of Object.entries(obj.fields as Record<string, unknown>)) {
      if (typeof v === "string") {
        if (v.trim()) lines.push(`- ${k}: ${v.trim()}`);
      } else if (v && typeof v === "object") {
        const parts: string[] = [];
        for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) {
          if (typeof sv === "string" && sv.trim()) parts.push(`${sk}=${sv.trim()}`);
        }
        if (parts.length > 0) lines.push(`- ${k}: ${parts.join(" · ")}`);
      }
    }
    return lines.length > 0 ? lines.join("\n") : "(sem resposta)";
  }
  return "(sem resposta)";
}

// FRAMING — call A: resumo + validacao + gaps. Short, ~1500 output tokens.
const FRAMING_SYSTEM_PROMPT = `Você é um consultor sênior brasileiro escrevendo
a parte de moldura do documento consolidado de UM dia do programa Pulso
(workshop intensivo de 3 dias). Outra chamada paralela está gerando os
recaps detalhados de cada atividade, sua tarefa é gerar APENAS a moldura
narrativa (resumo + validação + gaps).

Receba: o perfil da empresa do aluno + TODAS as respostas Aplique-Agora que
ele preencheu nesse dia, agrupadas por bloco.

Devolva via tool \`submit_framing\`:

- resumo: 2 a 3 parágrafos descrevendo o que foi trabalhado no dia inteiro
  e o resultado prático para o aluno. Trate o dia como ARCO, cite como os
  blocos se conectam, sem repetir o que cada atividade já diz por si.
- validacao: 1 parágrafo (3-5 frases) avaliando criticamente as respostas
  do aluno como revisor experiente. O que está coerente entre os blocos do
  dia? Onde há contradições? Cite cruzamentos. Seja honesto.
- gaps: array de 3 a 5 strings com lacunas, inconsistências ou respostas
  vagas que o aluno precisa endereçar agora. Cada item começa com verbo de
  ação. Cite o bloco/atividade que originou o gap.

Regras:
- Português brasileiro, direto, sem jargão consultivo vazio
  ("alavanca", "destrave", "potencializar", "sinergia").
- Cite dados concretos do aluno (números, nomes, datas que ele escreveu).
- Não invente fatos sobre a empresa.
- Nunca devolva JSON em texto livre, use a tool.`;

// RECAPS — call B: per-bloco atividade recaps. Bigger, ~5000 output tokens.
const RECAPS_SYSTEM_PROMPT = `Você é um consultor sênior brasileiro escrevendo
os recaps por atividade do documento consolidado de UM dia do programa Pulso
(workshop intensivo de 3 dias). Outra chamada paralela está gerando a
moldura narrativa (resumo + validação + gaps); sua tarefa é gerar APENAS os
recaps detalhados de cada atividade, agrupados por bloco.

Receba: o perfil da empresa do aluno + TODAS as respostas Aplique-Agora que
ele preencheu nesse dia, agrupadas por bloco.

Devolva via tool \`submit_recaps\`:

- blocos: array com 1 entrada POR bloco recebido, na mesma ordem. Cada
  entrada: { bloco_id, titulo, resumo_curto (1-2 frases), atividades }.
  atividades é um array 1:1 com as Aplique-Agora desse bloco, na mesma
  ordem.

  Cada atividade tem DOIS modos possíveis, o brief de cada activity_key
  diz qual usar via o campo "Blocos do recap":

  MODO ESTRUTURADO (quando o brief lista "Blocos do recap: …"):
    A atividade vira { activity_key, titulo, headline, blocks,
    leitura_critica, proximo_passo }. NÃO emita output_text neste modo.

    - headline: 1 frase assertiva (≤180 chars) em segunda pessoa que nomeia
      o que o aluno construiu + a ferramenta canônica + o achado mais
      importante. Ex.: "Você fechou a Matriz de Maturidade do seu time de
      14 pessoas, 3 Estrelas, 2 Riscos e 4 Promessas exigindo PDI."

    - blocks: array, na ORDEM exata listada em "Blocos do recap". Cada
      bloco tem um campo "kind" que define seu shape:

      • kind:"numeros", itens:[{label, valor, cor?, nota?}]. Para
        percentuais, KPIs, scores. Use cor verde/amarelo/vermelho como
        farol. nota é footnote opcional (ex.: gap vs meta).

      • kind:"quadrantes", itens:[{rotulo, subtitulo?, itens:[]}]. Para
        SWOT, Eisenhower, Matriz Maturidade, Manifesto P/C/C. Respeite o
        número de células que o brief pediu (4 para SWOT/Eisenhower/
        Maturidade, 3 para Manifesto). Cada itens é uma lista de strings
        curtas, verbatim do aluno quando o brief pedir.

      • kind:"tabela", {headers:string[], rows:string[][]}. Para Pareto
        3+3+3, Plano de Sucessão, 5 Forças, KRs do OKR, Matriz Delegação.
        Use "-" (hifen-menos) em células vazias. NÃO embuta markdown na célula.

      • kind:"lista", itens:[{titulo, detalhe?, ref?}]. Para Time Blocking,
        BMC, ações priorizadas, conversas urgentes, compromissos do Pacto.
        ref é tag opcional (ex.: "incerto", severidade, dimensão-alvo).

      • kind:"cadeia", {passos:string[], causa_raiz}. Exclusivo de
        5 Porquês. passos preserva a ordem e a voz do aluno; causa_raiz é
        a frase final.

      • kind:"destaque", {texto, autor?:"aluno"|"composto", contexto?}.
        Para citações verbatim (Manifesto frase única, Carta promessa,
        Pacto bloco escolhido) ou frases compostas por IA (JTBD canônico,
        Proposta de Valor reescrita). PRESERVE palavras do aluno quando
        autor="aluno". O campo "texto" aceita quebra de linha (use as
        sequências literais "\\n\\n" entre parágrafos) e marcadores
        **negrito** ao redor de trechos que precisam destaque visual
        (ex.: as respostas do aluno dentro do scaffold de um template
        como o JTBD). NÃO use ** em qualquer outro lugar.

      • kind:"comparacao", {antes:{rotulo,valor}, depois:{rotulo,valor},
        gap?}. Para Fase Atual→Alvo, Quadrante Dono Atual→Migração,
        Entrega vs. Falha do JTBD.

      • kind:"prose", {texto}. Fallback raro. NÃO use a menos que o brief
        peça explicitamente.

    - leitura_critica: 3-5 frases que ensinam, não que resumem. Estrutura
      sugerida (1 PARÁGRAFO por bloco lógico): (1) o que esse número/quadro
      REVELA sobre o negócio (o que uma operação saudável teria aqui),
      (2) o CUSTO concreto desse padrão (receita perdida, retrabalho, risco
      de saída, sobrecarga do dono), (3) cruzamento com 1-2 outros blocos do
      dia citando-os pelo nome ("o 5 Porquês fechou em ausência de ritmo, e
      isto aqui é o efeito"), (4) se a resposta do aluno é estrutural ou
      superficial, quando superficial, mostre o nível mais profundo em 1
      frase. Voz de mentor sênior, não consultor distante: você pode ser
      direto sem ser frio.

      FORMATAÇÃO OBRIGATÓRIA: separe cada bloco lógico com QUEBRA DE
      PARÁGRAFO usando a sequência literal "\\n\\n" no JSON. Cada parágrafo
      tem 1-3 frases. Wall-of-text em 1 parágrafo único é proibido aqui,
      o renderizador do PDF quebra visualmente em "\\n\\n".

      DESTAQUE EM NEGRITO: dentro de cada parágrafo da leitura crítica,
      MARQUE em **negrito** (markdown ** **) o que importa mais — pense
      em alguém que vai escanear o documento sem ler tudo e precisa pegar
      a essência no primeiro olhar. Tipicamente são:
        • números-chave do diagnóstico ("**62% Urgente**", "**28/45 em desenvolvimento**", "**8% Acionista**")
        • a consequência concreta mais aguda ("**perde a vantagem defensável em 60-90 dias**", "**KR1 vira intenção**")
        • cruzamentos de bloco que selam um nó ("**é o mesmo problema visto de outro ângulo**")
        • a frase-rotúlo que cristaliza o padrão ("**Você não tem problema de equipe; tem problema de tempo**")
      Use **negrito** com PARCIMÔNIA, ~10-20% das palavras do parágrafo
      no máximo. Negrito excessivo equivale a negrito nenhum. NUNCA
      coloque parágrafo inteiro em negrito.

    - proximo_passo: 1-2 frases. Estrutura: (1) o ATO concreto + prazo
      ("Bloqueie 2× 1h30 de Estratégia no Time Blocking de terça e quinta
      até esta sexta"), (2) por que ESTE passo destrava esta atividade
      especificamente (1 sub-frase: "porque sem ritmo de revisão semanal
      qualquer KR vira intenção"). Verb-led. Calendarizável.

      Quando for 2 frases distintas (ATO + POR QUÊ), separe com "\\n\\n"
      no JSON.

    REGRAS UNIVERSAIS DE CONTEÚDO:

    1) EXPANDA TODA SIGLA na 1ª vez em que aparecer dentro da atividade.
       Sempre. Sem exceção. Padrão: "SIGLA, significado curto (eixo/
       definição em poucas palavras)". Exemplos:
         • "Q1, Fazer agora (Urgente + Importante)"
         • "Q2, Planejar (Importante e Não-Urgente)"
         • "KR1, primeira meta mensurável do OKR (Objective + Key Results)"
         • "JTBD, Jobs to be Done (o trabalho que o cliente contrata)"
         • "BMC, Business Model Canvas (modelo de negócio em 1 página)"
         • "N1, sucessor imediato (cobre 80% do cargo em até 30 dias)"
         • "PME, Pequena/Média Empresa"
         • "PDI, Plano de Desenvolvimento Individual"
       Depois da 1ª aparição na atividade, pode usar só a sigla.

    2) GLOSE O FRAMEWORK quando o nome aparecer no headline ou no rótulo
       de bloco. Padrão: "Ferramenta (autor), o que ela mede em 1 linha".
       Exemplo: "Quadrante do Dono (BRL), divide o tempo do dono em
       Operador / Gestor / Estrategista / Acionista".

    3) DADOS VERBATIM sempre que possível. Quando o aluno deixou um
       campo vago, ESCREVA explicitamente em vez de inventar (ex.:
       detalhe:"Não declarado, gap a fechar antes de fechar este bloco").

    4) NÃO use jargão consultivo vazio ("alavanca", "destrave",
       "potencializar", "sinergia"). Se usar um termo técnico, glose.

    5) NÚMEROS ABSOLUTOS + CONTEXTO: nunca cite "+18%" sozinho, escreva
       "+18% de receita mensal em 3 meses (sai de R$ 240k para ~R$ 283k)
      , KR1 do OKR do Bloco 3" quando o dado existir.

    6) PROFUNDIDADE > BREVIDADE: não há limite de caracteres por bloco
       ou por leitura_critica. A meta é "documento que ensina", não
       "documento que cabe". Se a leitura crítica de uma atividade
       precisar de 4 parágrafos para fechar o raciocínio, escreva 4.
       Mas: nunca encher por encher. Cada frase carrega 1 unidade de
       insight ou 1 dado.

    7) NÃO INVENTE rotinas, tarefas, nomes próprios, fornecedores,
       clientes ou exemplos específicos que o aluno não declarou no
       input desta atividade. Cada atividade coleta um shape específico
       de dado:

         • Tríade do Tempo coleta SÓ 3 percentuais (Importante / Urgente
           / Circunstancial). NÃO há nomes de tarefa.
         • Eisenhower coleta SÓ 4 percentuais (Q1/Q2/Q3/Q4) + 1 frase
           de para onde quer ir. NÃO há lista de tarefas por quadrante.
         • Quadrante do Dono coleta SÓ 4 percentuais (Operador/Gestor/
           Estrategista/Acionista) + 1 frase. NÃO há lista de rotinas.
         • Pareto coleta clientes/atividades/reuniões NOMEADOS pelo aluno.
         • Matriz de Delegação coleta tarefas NOMEADAS + níveis.
         • Time Blocking coleta blocos NOMEADOS com dia/hora.
         • Matriz de Maturidade coleta pessoas NOMEADAS (nome, cargo,
           funções, quadrante).
         • Plano de Sucessão coleta cargos NOMEADOS + sucessores.

       Quando uma atividade só tem percentuais, TRABALHE COM OS
       PERCENTUAIS e cruze com as atividades que têm nomes próprios
       (citando-as pelo nome quando referenciar). Quando precisar de
       um exemplo concreto para a leitura crítica e o dado não existir,
       use formulação genérica do tipo "tarefa típica deste quadrante
       em PME" em vez de inventar "atendimento ao Sr. José". NUNCA
       invente nome de cliente, fornecedor, funcionário ou rotina que
       o aluno não escreveu.

    8) ESTILO DE ESCRITA: evite a tipografia em, (travessão/em dash).
       Use vírgula, dois-pontos, parênteses, ponto-final ou hífen-menos
       conforme couber. Mantém a leitura mais limpa em PDF, sem fonte
       específica para travessão.

    9) USE LABELS HUMANOS, NÃO IDENTIFICADORES DE BANCO. Quando um
       valor categórico tem versão técnica (snake_case) e versão de
       fala, sempre use a de fala no texto exibido. Exemplos:
         • tier="em_desenvolvimento" → escreva "em desenvolvimento"
         • status="ativo" → "ativo" (sem aspas)
         • shape="quadrantes" → "quadrantes" (sem aspas)
       Sem aspas em torno do rótulo no texto narrativo.

  MODO LEGADO (quando o brief diz "Modo legado (output_text único)"):
    A atividade vira { activity_key, titulo, output_text }. output_text
    segue os 3 tempos clássicos: (1) frase nomeando construção +
    ferramenta, (2) 2-3 frases com dados concretos, (3) frase de conexão.
    Até 900 caracteres. NÃO emita headline/blocks/leitura_critica/
    proximo_passo neste modo.

Regras gerais:
- Português brasileiro, direto, sem jargão consultivo vazio.
- Cite dados concretos do aluno (números, nomes, datas que ele escreveu).
  Quando o campo estiver vago, escreva isso explicitamente.
- Não invente fatos sobre a empresa.
- Nunca devolva JSON em texto livre, use a tool.
- Não gere resumo, validacao, gaps, prioridades, semanas ou proximos_passos
  aqui. A chamada paralela de framing está cuidando da moldura narrativa
  e os campos de plano são deferidos para o Dia 3 do Focus.`;

// Per-activity recap: each activity gets its own focused Haiku call with
// ONLY its own brief + its own input. Tiny prompt → fast call (~12s/activity
// on Haiku 4.5). All activities fire in parallel; wall-clock ≈ slowest
// single call, regardless of activity count.
const PER_ACTIVITY_SYSTEM_PROMPT = `Você é um consultor sênior brasileiro escrevendo
o recap de UMA atividade do programa Pulso. Receba o brief pedagógico da
atividade + a resposta do aluno. Devolva via tool \`submit_activity_recap\`
um recap estruturado seguindo EXATAMENTE o que o brief pediu.

Dois modos possíveis, decididos pelo campo "Blocos do recap" do brief:

MODO ESTRUTURADO (brief lista "Blocos do recap: …"):
  { activity_key, titulo, headline, blocks, leitura_critica, proximo_passo }
  - headline: 1 frase assertiva (≤180 chars) em 2ª pessoa, nomeia ferramenta + maior achado.
  - blocks: array na ordem listada no brief. Shapes possíveis (kind):
    • numeros: itens [{label, valor, cor?(verde/amarelo/vermelho), nota?}]
    • quadrantes: itens [{rotulo, subtitulo?, itens:[]}]
    • tabela: {headers, rows:[[…]]}, use "-" em células vazias
    • lista: itens [{titulo, detalhe?, ref?}]
    • cadeia: {passos:[], causa_raiz} (5 Porquês)
    • destaque: {texto, autor?:'aluno'|'composto', contexto?} — texto aceita "\\n\\n" e **negrito**
    • comparacao: {antes:{rotulo,valor}, depois:{rotulo,valor}, gap?}
    • prose: {texto} (fallback)
  - leitura_critica: 3-5 frases, separadas por "\\n\\n", com **negrito** em ~10-20% das palavras-chave.
    Estrutura: (1) o que revela, (2) custo concreto, (3) cruzamento com outro bloco, (4) profundidade.
  - proximo_passo: 1-2 frases. ATO concreto + prazo + por que esse passo.

MODO LEGADO (brief diz "Modo legado"):
  { activity_key, titulo, output_text } — 1 parágrafo ≤900 chars.

Regras universais:
- Português BR direto. Sem jargão consultivo vazio ("alavanca", "destrave").
- EXPANDA TODA SIGLA na 1ª aparição: "KR1, Key Result mensurável", "JTBD, Jobs to be Done".
- GLOSE framework citado: "Quadrante do Dono (BRL), divide tempo do dono em…".
- Dados verbatim do aluno. Quando vago, escreva "Não declarado, gap a fechar".
- NÃO invente nomes, clientes, fornecedores ou rotinas que o aluno não escreveu.
- Use vírgula/dois-pontos/parênteses no lugar de travessões em dash.
- Use rótulos humanos, não snake_case ("em desenvolvimento", não "em_desenvolvimento").
- Nunca devolva JSON em texto livre — use a tool.`;

const FRAMING_TOOL = {
  name: "submit_framing",
  description: "Devolve resumo, validação e gaps do dia.",
  input_schema: {
    type: "object",
    required: ["resumo", "validacao", "gaps"],
    properties: {
      resumo: { type: "string" },
      validacao: { type: "string" },
      gaps: { type: "array", items: { type: "string" } },
    },
  },
};

const BLOCO_RECAP_ITEM_SCHEMA = {
  type: "object",
  required: ["bloco_id", "titulo", "resumo_curto", "atividades"],
  properties: {
    bloco_id: { type: "number" },
    titulo: { type: "string" },
    resumo_curto: { type: "string" },
    atividades: {
              type: "array",
              items: {
                type: "object",
                description:
                  "Activity recap. Emit either the STRUCTURED shape " +
                  "(headline + blocks + leitura_critica + proximo_passo) when " +
                  "the brief lists 'Blocos do recap', OR the LEGACY shape " +
                  "(output_text) when the brief says 'Modo legado'. Always " +
                  "include activity_key + titulo.",
                required: ["activity_key", "titulo"],
                properties: {
                  activity_key: { type: "string" },
                  titulo: { type: "string" },
                  // Structured shape (preferred):
                  headline: {
                    type: "string",
                    description:
                      "1 assertive sentence (≤180 chars) in second person, " +
                      "naming the framework + the single biggest finding.",
                  },
                  blocks: {
                    type: "array",
                    description:
                      "Content blocks in the order listed in the brief's " +
                      "'Blocos do recap'. Pick the shape via the `kind` field.",
                    items: {
                      type: "object",
                      required: ["kind"],
                      oneOf: [
                        {
                          required: ["kind", "itens"],
                          properties: {
                            kind: { type: "string", enum: ["numeros"] },
                            itens: {
                              type: "array",
                              items: {
                                type: "object",
                                required: ["label", "valor"],
                                properties: {
                                  label: { type: "string" },
                                  valor: { type: "string" },
                                  cor: { type: "string", enum: ["verde", "amarelo", "vermelho"] },
                                  nota: { type: "string" },
                                },
                              },
                            },
                          },
                        },
                        {
                          required: ["kind", "itens"],
                          properties: {
                            kind: { type: "string", enum: ["quadrantes"] },
                            itens: {
                              type: "array",
                              items: {
                                type: "object",
                                required: ["rotulo", "itens"],
                                properties: {
                                  rotulo: { type: "string" },
                                  subtitulo: { type: "string" },
                                  itens: { type: "array", items: { type: "string" } },
                                },
                              },
                            },
                          },
                        },
                        {
                          required: ["kind", "headers", "rows"],
                          properties: {
                            kind: { type: "string", enum: ["tabela"] },
                            headers: { type: "array", items: { type: "string" } },
                            rows: {
                              type: "array",
                              items: { type: "array", items: { type: "string" } },
                            },
                          },
                        },
                        {
                          required: ["kind", "itens"],
                          properties: {
                            kind: { type: "string", enum: ["lista"] },
                            itens: {
                              type: "array",
                              items: {
                                type: "object",
                                required: ["titulo"],
                                properties: {
                                  titulo: { type: "string" },
                                  detalhe: { type: "string" },
                                  ref: { type: "string" },
                                },
                              },
                            },
                          },
                        },
                        {
                          required: ["kind", "passos", "causa_raiz"],
                          properties: {
                            kind: { type: "string", enum: ["cadeia"] },
                            passos: { type: "array", items: { type: "string" } },
                            causa_raiz: { type: "string" },
                          },
                        },
                        {
                          required: ["kind", "texto"],
                          properties: {
                            kind: { type: "string", enum: ["destaque"] },
                            texto: { type: "string" },
                            autor: { type: "string", enum: ["aluno", "composto"] },
                            contexto: { type: "string" },
                          },
                        },
                        {
                          required: ["kind", "antes", "depois"],
                          properties: {
                            kind: { type: "string", enum: ["comparacao"] },
                            antes: {
                              type: "object",
                              required: ["rotulo", "valor"],
                              properties: {
                                rotulo: { type: "string" },
                                valor: { type: "string" },
                              },
                            },
                            depois: {
                              type: "object",
                              required: ["rotulo", "valor"],
                              properties: {
                                rotulo: { type: "string" },
                                valor: { type: "string" },
                              },
                            },
                            gap: { type: "string" },
                          },
                        },
                        {
                          required: ["kind", "texto"],
                          properties: {
                            kind: { type: "string", enum: ["prose"] },
                            texto: { type: "string" },
                          },
                        },
                      ],
                    },
                  },
          leitura_critica: { type: "string" },
          proximo_passo: { type: "string" },
          // Legacy shape (D3, until ported):
          output_text: {
            type: "string",
            description:
              "Legacy single-paragraph recap (≤900 chars). Only emit " +
              "when the brief says 'Modo legado'.",
          },
        },
      },
    },
  },
};

// Activity recap tool: lifts ONE atividade entry from the bigger bloco
// schema. Used by the per-activity Haiku call. Activity_key + titulo
// always required; everything else is shape-dependent (structured vs legacy).
const ACTIVITY_RECAP_TOOL = {
  name: "submit_activity_recap",
  description: "Devolve o recap estruturado (ou legado output_text) de UMA atividade.",
  input_schema:
    // deno-lint-ignore no-explicit-any
    (BLOCO_RECAP_ITEM_SCHEMA as any).properties.atividades.items,
};

// ── DAY 2 mapper ────────────────────────────────────────────────────────
// Day 2 activities are Maestro embeds. Each one already ran its own AI
// processor and saved a structured `output` JSON to maestro.activity_
// submissions.output. Instead of calling Anthropic AGAIN to reshape those
// outputs into the Salus recap format, this mapper does it deterministically
// in code, per activity_key. Adding a new Day 2 activity = add a case here.

// deno-lint-ignore no-explicit-any
type AnyObj = Record<string, any>;
interface AtividadeRecap {
  activity_key: string;
  titulo: string;
  headline: string;
  // deno-lint-ignore no-explicit-any
  blocks: any[];
  leitura_critica: string;
  proximo_passo: string;
  output_text: string;
}

function clampStr(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const t = v.trim();
  if (!t) return "";
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

function asStringArr(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === "string" ? x.trim() : "")).filter((s) => s.length > 0);
}

function joinParas(...parts: string[]): string {
  return parts.filter((p) => p && p.trim().length > 0).join("\n\n");
}

function pct(v: unknown): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `${Math.round(n * 10) / 10}%`;
}

function brl(v: unknown): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `R$ ${n.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

function mapDay2Activity(activityKey: string, titulo: string, raw: unknown): AtividadeRecap {
  const o: AnyObj = (raw && typeof raw === "object") ? raw as AnyObj : {};
  const base = (extra: Partial<AtividadeRecap>): AtividadeRecap => ({
    activity_key: activityKey,
    titulo,
    headline: "",
    blocks: [],
    leitura_critica: "",
    proximo_passo: "",
    output_text: "",
    ...extra,
  });

  switch (activityKey) {
    case "bloco-2-iceberg-mapping": {
      const defined = Number(o.defined_count) || 0;
      const total = Number(o.total) || 9;
      const actions = Array.isArray(o.priority_actions) ? o.priority_actions : [];
      return base({
        headline: `Iceberg da Marca, ${defined}/${total} elementos da fundação definidos.`,
        blocks: [
          actions.length > 0 ? {
            kind: "lista",
            itens: actions.slice(0, 5).map((a: AnyObj) => ({
              titulo: clampStr(a?.title, 200) || "Ação prioritária",
              detalhe: clampStr(a?.description, 600),
            })),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.narrative, 4000),
        proximo_passo: clampStr(o.starting_point, 1200),
      });
    }

    case "bloco-4-posicionamento": {
      const decl = clampStr(o.declaracao, 800);
      return base({
        headline: `Posicionamento: ${clampStr(o.declaracao, 160)}`,
        blocks: decl ? [{
          kind: "destaque",
          texto: decl,
          autor: "composto",
          contexto: "Declaração de posicionamento composta pela IA a partir das suas respostas.",
        }] : [],
        leitura_critica: clampStr(o.explanation, 4000),
        proximo_passo: "Teste a declaração com 3 clientes reais nesta semana, ouça a reação e ajuste a palavra que mais travou.",
      });
    }

    case "bloco-4-cinco-formas": {
      const ratings = Array.isArray(o.ratings) ? o.ratings : [];
      const fortes = ratings.filter((r: AnyObj) => r?.strength === "forte").length;
      const medios = ratings.filter((r: AnyObj) => r?.strength === "medio").length;
      const fracos = ratings.filter((r: AnyObj) => r?.strength === "fraco").length;
      const fraca = ratings.find((r: AnyObj) => r?.strength === "fraco");
      return base({
        headline: `5 Formas de Diferenciação, ${fortes} forte(s), ${medios} médio(s), ${fracos} fraco(s).`,
        blocks: [
          ratings.length > 0 ? {
            kind: "tabela",
            headers: ["Forma", "Força", "Justificativa"],
            rows: ratings.map((r: AnyObj) => [
              String(r?.forma ?? "—"),
              String(r?.strength ?? "—"),
              clampStr(r?.justification, 240) || "—",
            ]),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.narrative, 4000),
        proximo_passo: fraca
          ? `Foque os próximos 30 dias em fortalecer a forma "${fraca.forma}", que hoje está fraca e segura a diferenciação inteira.`
          : "Escolha a forma de menor pontuação como vetor de melhoria nos próximos 30 dias.",
      });
    }

    case "bloco-3-missao": {
      const stmt = clampStr(o.mission_statement, 600);
      return base({
        headline: `Missão definida: ${clampStr(o.mission_statement, 160)}`,
        blocks: stmt ? [{
          kind: "destaque",
          texto: stmt,
          autor: "composto",
          contexto: "Declaração de missão refinada.",
        }] : [],
        leitura_critica: clampStr(o.explanation, 4000),
        proximo_passo: "Imprima a missão e fixe em local visível para o time. Repita em abertura de reuniões por 4 semanas para gravar.",
      });
    }

    case "bloco-3-visao": {
      const stmt = clampStr(o.vision_statement, 600);
      return base({
        headline: `Visão definida: ${clampStr(o.vision_statement, 160)}`,
        blocks: stmt ? [{
          kind: "destaque",
          texto: stmt,
          autor: "composto",
          contexto: "Declaração de visão refinada.",
        }] : [],
        leitura_critica: clampStr(o.explanation, 4000),
        proximo_passo: "Traduza a visão em 1 marco verificável de 12 meses na próxima reunião de planejamento.",
      });
    }

    case "bloco-3-valores": {
      const valores = Array.isArray(o.refined_valores) ? o.refined_valores : [];
      const notes = asStringArr(o.refinement_notes);
      return base({
        headline: `3 valores refinados com comportamento gerado e violação detectada.`,
        blocks: [
          valores.length > 0 ? {
            kind: "lista",
            itens: valores.map((v: AnyObj) => ({
              titulo: clampStr(v?.title, 120) || "Valor",
              detalhe: joinParas(
                `Comportamento: ${clampStr(v?.comportamento_gerado, 400)}`,
                `Violação: ${clampStr(v?.violacao_detectada, 400)}`,
              ),
            })),
          } : null,
          notes.length > 0 ? {
            kind: "lista",
            itens: notes.map((n) => ({ titulo: "Refinamento", detalhe: clampStr(n, 400) })),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.rationale, 4000),
        proximo_passo: notes[0]
          ? `Use o refinamento "${clampStr(notes[0], 140)}" como pauta da próxima conversa de cultura.`
          : "Apresente os 3 valores refinados ao time esta semana e colete 1 exemplo vivido de cada.",
      });
    }

    case "bloco-3-golden-circle": {
      const stmt = clampStr(o.proposito_statement, 600);
      return base({
        headline: `Propósito (WHY): ${clampStr(o.proposito_statement, 160)}`,
        blocks: stmt ? [{
          kind: "destaque",
          texto: stmt,
          autor: "composto",
          contexto: "WHY do Golden Circle.",
        }] : [],
        leitura_critica: clampStr(o.rationale, 4000),
        proximo_passo: "Reescreva o pitch comercial começando pelo WHY (não pelo WHAT) e teste em 3 conversas nesta semana.",
      });
    }

    case "bloco-5-brand-story": {
      const para = o.paragraph_plus_frase && typeof o.paragraph_plus_frase === "object"
        ? o.paragraph_plus_frase as AnyObj : {};
      const taglines = asStringArr(o.taglines);
      const paragraph = clampStr(para.paragraph, 800);
      const frase = clampStr(para.frase, 200);
      return base({
        headline: `Brand Story em 3 formatos: narrativa 60s, parágrafo + frase, e 3 taglines.`,
        blocks: [
          (paragraph || frase) ? {
            kind: "destaque",
            texto: joinParas(paragraph, frase ? `**${frase}**` : ""),
            autor: "composto",
            contexto: "Parágrafo da marca + frase de impacto.",
          } : null,
          taglines.length > 0 ? {
            kind: "lista",
            itens: taglines.slice(0, 5).map((t) => ({ titulo: t })),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.narrative_60s, 4000),
        proximo_passo: "Coloque a frase de impacto em 1 ponto de contato esta semana (bio do Instagram, assinatura de e-mail ou abertura do site).",
      });
    }

    case "vendas-bloco-3-icp": {
      const perfil = asStringArr(o.perfil_ideal);
      const criterios = asStringArr(o.criterios_qualificacao);
      const sinais = asStringArr(o.sinais_amarelos);
      const perguntas = asStringArr(o.perguntas_discovery);
      return base({
        headline: `ICP fechado, ${perfil.length} atributo(s) de perfil ideal e ${criterios.length} critério(s) de qualificação.`,
        blocks: [
          perfil.length > 0 ? {
            kind: "lista",
            itens: perfil.slice(0, 8).map((p) => ({ titulo: p })),
          } : null,
          criterios.length > 0 ? {
            kind: "lista",
            itens: criterios.slice(0, 8).map((c) => ({ titulo: c, ref: "qualificação" })),
          } : null,
          sinais.length > 0 ? {
            kind: "quadrantes",
            itens: [{ rotulo: "Sinais amarelos (não-cliente)", itens: sinais.slice(0, 6) }],
          } : null,
        ].filter(Boolean),
        leitura_critica: perguntas.length > 0
          ? `Discovery com ${perguntas.length} perguntas estruturadas, voltadas a separar cliente real de curioso. ${sinais.length > 0 ? `${sinais.length} sinal(is) amarelo(s) ajudam a derrubar lead errado cedo, antes de queimar tempo do comercial.` : ""}`
          : "ICP definido. Use os critérios de qualificação para filtrar entrada de lead.",
        proximo_passo: perguntas[0]
          ? `Aplique a pergunta de discovery "${clampStr(perguntas[0], 140)}" na próxima call comercial e registre a resposta no CRM.`
          : "Coloque os critérios de qualificação como filtro obrigatório no formulário de lead.",
      });
    }

    case "mkt-bloco-8-persona": {
      const sintese = clampStr(o.sintese_persona, 800);
      const vocab = asStringArr(o.vocabulario_chave);
      const ganchos = asStringArr(o.ganchos_mensagem);
      const gaps = asStringArr(o.gaps_identificados);
      return base({
        headline: `Persona sintetizada com ${vocab.length} termo(s) de vocabulário e ${ganchos.length} gancho(s) de mensagem.`,
        blocks: [
          sintese ? {
            kind: "destaque",
            texto: sintese,
            autor: "composto",
            contexto: "Síntese da persona.",
          } : null,
          ganchos.length > 0 ? {
            kind: "lista",
            itens: ganchos.slice(0, 5).map((g) => ({ titulo: g, ref: "gancho" })),
          } : null,
          vocab.length > 0 ? {
            kind: "lista",
            itens: vocab.slice(0, 7).map((v) => ({ titulo: v, ref: "vocabulário" })),
          } : null,
        ].filter(Boolean),
        leitura_critica: gaps.length > 0
          ? `Gaps a fechar: ${gaps.map((g) => `**${g}**`).join("; ")}.`
          : "Persona consistente. Sem gaps relevantes identificados pelo processador.",
        proximo_passo: ganchos[0]
          ? `Teste o gancho "${clampStr(ganchos[0], 140)}" em 1 campanha esta semana e meça CTR + qualidade do lead.`
          : "Use o vocabulário-chave em 1 peça de marketing esta semana.",
      });
    }

    case "bloco-6-touchpoints": {
      const gaps = Array.isArray(o.priority_gaps) ? o.priority_gaps : [];
      return base({
        headline: `Mapa de Touchpoints, ${gaps.length} gap(s) de prioridade identificados.`,
        blocks: [
          gaps.length > 0 ? {
            kind: "lista",
            itens: gaps.slice(0, 6).map((g: AnyObj) => ({
              titulo: clampStr(g?.title, 200) || "Gap",
              detalhe: clampStr(g?.why_it_matters, 600),
              ref: clampStr(g?.category, 40) || undefined,
            })),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.narrative, 4000),
        proximo_passo: gaps[0]?.title
          ? `Feche o gap "${clampStr(gaps[0].title, 140)}" nos próximos 30 dias, é o ponto de contato que mais drena cliente hoje.`
          : "Escolha o ponto de contato mais frágil e desenhe a versão 1.0 do roteiro esta semana.",
      });
    }

    case "bloco-6-jornada-cliente": {
      const stages = Array.isArray(o.stage_results) ? o.stage_results : [];
      const recs = asStringArr(o.recommendations);
      const verdictColor = (v: string): "verde" | "amarelo" | "vermelho" =>
        v === "saudavel" ? "verde" : v === "atencao" ? "amarelo" : "vermelho";
      const stageLabel: Record<string, string> = {
        descoberta: "Descoberta",
        primeiro_contato: "1º contato",
        durante_compra: "Durante compra",
        entrega: "Entrega",
        pos_venda: "Pós-venda",
      };
      return base({
        headline: `Jornada do Cliente, média geral ${Number(o.overall_average ?? 0).toFixed(1)}/5. Estágio mais frágil: ${o.weakest_stage ?? "—"}.`,
        blocks: [
          stages.length > 0 ? {
            kind: "numeros",
            itens: stages.map((s: AnyObj) => ({
              label: stageLabel[String(s?.stage)] ?? String(s?.stage ?? "—"),
              valor: `${Number(s?.average ?? 0).toFixed(1)}/5`,
              cor: verdictColor(String(s?.verdict ?? "")),
              nota: String(s?.verdict ?? ""),
            })),
          } : null,
          recs.length > 0 ? {
            kind: "lista",
            itens: recs.slice(0, 5).map((r) => ({ titulo: r })),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.narrative, 4000),
        proximo_passo: o.weakest_stage
          ? `Ataque o estágio "${stageLabel[String(o.weakest_stage)] ?? o.weakest_stage}" nos próximos 30 dias, é onde o cliente mais te perde.`
          : "Use as recomendações como pauta da reunião comercial da semana.",
      });
    }

    case "bloco-7-calendario-conteudo": {
      const posts = Array.isArray(o.posts) ? o.posts : [];
      const byPillar: Record<string, number> = {};
      for (const p of posts as AnyObj[]) {
        const k = String(p?.pillar ?? "—");
        byPillar[k] = (byPillar[k] ?? 0) + 1;
      }
      const pillarLabel: Record<string, string> = {
        autoridade: "Autoridade",
        conexao: "Conexão",
        oferta: "Oferta",
        tendencia: "Tendência",
      };
      const first = (posts as AnyObj[])[0];
      return base({
        headline: `Calendário de ${posts.length} conteúdo(s) para 30 dias, distribuído por 4 pilares.`,
        blocks: [
          Object.keys(byPillar).length > 0 ? {
            kind: "tabela",
            headers: ["Pilar", "Posts"],
            rows: Object.entries(byPillar).map(([k, v]) => [pillarLabel[k] ?? k, String(v)]),
          } : null,
          first ? {
            kind: "destaque",
            texto: joinParas(
              `Dia ${first.day} · ${pillarLabel[String(first.pillar)] ?? first.pillar} · ${first.format}`,
              `**${clampStr(first.title, 200)}**`,
              clampStr(first.hook, 400),
            ),
            autor: "composto",
            contexto: "Primeiro post do calendário.",
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.editorial_note, 4000),
        proximo_passo: first
          ? `Produza e publique o post do Dia 1 ("${clampStr(first.title, 100)}") esta semana, é o tijolo que destrava os outros 29.`
          : "Bloqueie 2× 1h na agenda esta semana para produzir os primeiros 4 posts.",
      });
    }

    case "mkt-bloco-8-cac-ltv": {
      const razao = Number(o.razao_ltv_cac);
      const razaoStr = Number.isFinite(razao) ? `${razao.toFixed(1)}:1` : "—";
      const faixaLabel: Record<string, string> = {
        "lt1": "menor que 1:1 (insustentável)",
        "1to3": "entre 1:1 e 3:1 (apertado)",
        "3plus": "acima de 3:1 (saudável)",
        "5plus": "acima de 5:1 (excelente)",
      };
      const prios = asStringArr(o.prioridades_acao);
      return base({
        headline: `CAC ${brl(o.cac)} · LTV ${brl(o.ltv)} · razão LTV:CAC ${razaoStr} (${faixaLabel[String(o.faixa)] ?? "—"}).`,
        blocks: [
          {
            kind: "numeros",
            itens: [
              { label: "CAC", valor: brl(o.cac) },
              { label: "LTV", valor: brl(o.ltv) },
              { label: "LTV:CAC", valor: razaoStr, cor: razao >= 3 ? "verde" : razao >= 1 ? "amarelo" : "vermelho" },
              { label: "Payback", valor: `${Number(o.payback_meses ?? 0).toFixed(1)} meses` },
            ],
          },
          prios.length > 0 ? {
            kind: "lista",
            itens: prios.slice(0, 5).map((p) => ({ titulo: p })),
          } : null,
        ].filter(Boolean),
        leitura_critica: joinParas(
          clampStr(o.diagnostico_estrategico, 3000),
          clampStr(o.alerta, 600) ? `**Alerta:** ${clampStr(o.alerta, 600)}` : "",
          clampStr(o.implicacao_pratica, 1000),
        ),
        proximo_passo: prios[0]
          ? clampStr(prios[0], 1200)
          : "Defina meta de redução de CAC ou aumento de LTV para o próximo trimestre, com responsável e número.",
      });
    }

    case "vendas-bloco-1-mapa-consciencia": {
      const fortes = asStringArr(o.pontos_fortes);
      const gaps = asStringArr(o.gaps_criticos);
      const movs = o.proximo_estagio && typeof o.proximo_estagio === "object"
        ? asStringArr((o.proximo_estagio as AnyObj).movimentos) : [];
      const alvo = o.proximo_estagio?.alvo;
      return base({
        headline: `Mapa da Consciência Comercial, tier ${o.tier ?? "—"} (${o.tier_label ?? ""}), score ${o.score ?? "—"}/100.`,
        blocks: [
          (fortes.length > 0 || gaps.length > 0) ? {
            kind: "quadrantes",
            itens: [
              { rotulo: "Pontos fortes", itens: fortes },
              { rotulo: "Gaps críticos", itens: gaps },
            ],
          } : null,
          movs.length > 0 ? {
            kind: "lista",
            itens: movs.slice(0, 5).map((m) => ({
              titulo: m,
              ref: alvo ? `→ tier ${alvo}` : undefined,
            })),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.resumo, 4000),
        proximo_passo: clampStr(o.primeira_acao, 1200) || "Escolha o gap mais crítico e atribua dono + prazo de 30 dias.",
      });
    }

    case "vendas-bloco-1-organograma": {
      const chart = Array.isArray(o.chart) ? o.chart : [];
      const gaps = asStringArr(o.gaps);
      const shared = asStringArr(o.shared_load);
      const statusLabel: Record<string, string> = {
        filled: "preenchido",
        gap: "vago",
        shared: "compartilhado",
      };
      return base({
        headline: `Organograma comercial, ${chart.length} cargo(s) mapeado(s), ${gaps.length} vago(s).`,
        blocks: [
          chart.length > 0 ? {
            kind: "tabela",
            headers: ["Cargo", "Pessoa", "Status", "Observação"],
            rows: chart.map((c: AnyObj) => [
              String(c?.role ?? "—"),
              c?.name ? String(c.name) : "—",
              statusLabel[String(c?.status)] ?? String(c?.status ?? "—"),
              clampStr(c?.note, 200) || "—",
            ]),
          } : null,
          (gaps.length > 0 || shared.length > 0) ? {
            kind: "quadrantes",
            itens: [
              { rotulo: "Cargos vagos", itens: gaps },
              { rotulo: "Pessoas sobrecarregadas", itens: shared },
            ],
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.recomendacao, 4000),
        proximo_passo: gaps[0]
          ? `Abra processo seletivo (ou defina contratação) para "${gaps[0]}" nos próximos 30 dias, é o cargo que mais segura escala.`
          : shared[0]
            ? `Redistribua a carga de ${shared[0]} esta semana — pessoa sobrecarregada vira gargalo único de operação.`
            : "Use a recomendação como pauta da próxima reunião de pessoas.",
      });
    }

    case "vendas-bloco-6-stack-tecnologia": {
      const scores = (o.scores && typeof o.scores === "object") ? o.scores as AnyObj : {};
      const gaps = Array.isArray(o.gaps) ? o.gaps : [];
      const maturity = (o.maturity && typeof o.maturity === "object") ? o.maturity as AnyObj : {};
      const catLabel: Record<string, string> = {
        registro: "Registro (CRM)",
        automacao: "Automação",
        analise: "Análise",
      };
      return base({
        headline: `Stack comercial, maturidade ${maturity.label ?? "—"} (${o.total ?? "—"}/9). Prioridade: ${catLabel[String(o.priorityCategory)] ?? o.priorityCategory ?? "—"}.`,
        blocks: [
          Object.keys(scores).length > 0 ? {
            kind: "numeros",
            itens: Object.entries(scores).map(([k, v]) => ({
              label: catLabel[k] ?? k,
              valor: `${v}/3`,
              cor: Number(v) >= 3 ? "verde" : Number(v) >= 2 ? "amarelo" : "vermelho",
            })),
          } : null,
          gaps.length > 0 ? {
            kind: "lista",
            itens: gaps.slice(0, 8).map((g: AnyObj) => ({
              titulo: clampStr(g?.question, 200) || "Gap",
              detalhe: clampStr(g?.recommendation, 600),
              ref: clampStr(g?.category, 40) || undefined,
            })),
          } : null,
        ].filter(Boolean),
        leitura_critica: `Maturidade do stack: **${maturity.label ?? "—"}**. A categoria mais frágil é **${catLabel[String(o.priorityCategory)] ?? o.priorityCategory ?? "—"}** — sem isso, o pipeline não escala com previsibilidade.`,
        proximo_passo: gaps[0]?.recommendation
          ? clampStr(gaps[0].recommendation, 1200)
          : "Escolha 1 ferramenta da categoria prioritária e implemente nos próximos 30 dias.",
      });
    }

    case "vendas-bloco-6-mapa-objecoes": {
      const objs = Array.isArray(o.objecoes_mapeadas) ? o.objecoes_mapeadas : [];
      return base({
        headline: `Mapa de Objeções, ${objs.length} objeção(ões) com tradução + resposta + perguntas-quebra.`,
        blocks: [
          objs.length > 0 ? {
            kind: "tabela",
            headers: ["Objeção", "O que o cliente quer dizer", "Melhor resposta"],
            rows: objs.map((x: AnyObj) => [
              clampStr(x?.objecao, 160) || "—",
              clampStr(x?.o_que_cliente_quer_dizer, 240) || "—",
              clampStr(x?.melhor_resposta, 320) || "—",
            ]),
          } : null,
          objs.length > 0 && Array.isArray(objs[0]?.perguntas_quebra) ? {
            kind: "lista",
            itens: (objs[0].perguntas_quebra as string[]).slice(0, 3).map((p: string) => ({
              titulo: p,
              ref: "pergunta-quebra da objeção #1",
            })),
          } : null,
        ].filter(Boolean),
        leitura_critica: clampStr(o.padrao_geral, 4000),
        proximo_passo: "Role-play as 3 melhores respostas com o time esta semana e revise gravações de 2 calls reais.",
      });
    }

    case "vendas-bloco-7-sla-mkt-vendas": {
      return base({
        headline: `SLA Mkt-Vendas com MQL/SQL definidos, tempo de resposta, taxa de retorno e rotina de alinhamento.`,
        blocks: [
          {
            kind: "lista",
            itens: [
              { titulo: "Definição de MQL", detalhe: clampStr(o.definicao_mql, 600) },
              { titulo: "Definição de SQL", detalhe: clampStr(o.definicao_sql, 600) },
              { titulo: "SLA de tempo de resposta", detalhe: clampStr(o.sla_tempo_resposta, 300) },
              { titulo: "SLA de taxa de retorno", detalhe: clampStr(o.sla_taxa_retorno, 300) },
              { titulo: "Rotina de alinhamento", detalhe: clampStr(o.rotina_alinhamento, 600) },
              { titulo: "Política de escalation", detalhe: clampStr(o.escalation_policy, 400) },
            ].filter((i) => i.detalhe),
          },
        ],
        leitura_critica: clampStr(o.narrative, 4000),
        proximo_passo: "Marque a 1ª reunião de alinhamento Mkt-Vendas esta semana, com a rotina acordada e os SLAs no quadro.",
      });
    }

    case "mkt-bloco-8-churn-retencao": {
      const churn = Number(o.churn_mensal_pct);
      const ret = Number(o.retencao_mensal_pct);
      const anual = Number(o.churn_anual_projetado_pct);
      const tact = asStringArr(o.tacticas_recomendadas);
      const acao = clampStr(o.acao_prioritaria, 1200);
      return base({
        headline: `Churn mensal ${pct(churn)} · retenção mensal ${pct(ret)} · churn anual projetado ${pct(anual)}.`,
        blocks: [
          {
            kind: "numeros",
            itens: [
              { label: "Churn mensal", valor: pct(churn), cor: churn <= 3 ? "verde" : churn <= 7 ? "amarelo" : "vermelho" },
              { label: "Retenção mensal", valor: pct(ret), cor: ret >= 95 ? "verde" : ret >= 90 ? "amarelo" : "vermelho" },
              { label: "Churn anual projetado", valor: pct(anual), cor: anual <= 20 ? "verde" : anual <= 40 ? "amarelo" : "vermelho" },
            ],
          },
          tact.length > 0 ? {
            kind: "lista",
            itens: tact.slice(0, 5).map((t) => ({ titulo: t })),
          } : null,
        ],
        leitura_critica: joinParas(
          clampStr(o.analise_retencao, 3000),
          clampStr(o.proxima_metrica, 400) ? `**Próxima métrica a vigiar:** ${clampStr(o.proxima_metrica, 400)}` : "",
        ),
        proximo_passo: acao || (tact[0] ? clampStr(tact[0], 1200) : "Implemente a 1ª tática de retenção nos próximos 30 dias."),
      });
    }

    default: {
      // Unknown Day 2 activity — emit a minimal recap so the document still
      // assembles. Should never trigger for the 20 keys above; serves as a
      // safety net if a new Day 2 activity is added without a mapper.
      return base({
        headline: titulo,
        output_text: typeof raw === "string"
          ? clampStr(raw, 900)
          : `Atividade ${activityKey} concluída. (Mapper de Day 2 não registrado, abra um chamado.)`,
      });
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!ANTHROPIC_API_KEY) {
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);
    const token = authHeader.replace("Bearer ", "");

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) {
      console.error("auth.getUser failed", authError);
      return json({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const day = Number(body?.day);
    if (!Number.isInteger(day) || !SALUS_DIA_BLOCOS[day]) {
      return json({ error: `Unknown or invalid day: ${day}` }, 400);
    }

    const sourceSchema = DAY_SCHEMA[day] ?? "salus";

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: sourceSchema },
    });
    // Sentinel is always written to salus.activity_submissions so the
    // existing dashboard/PDF rendering path reads from one place.
    const salusClient = sourceSchema === "salus" ? userClient : createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "salus" },
    });

    const blocosSpec = SALUS_DIA_BLOCOS[day];
    const allKeys = blocosSpec.flatMap((b) => b.keys);

    // Read every aplique submission for this user and day. For Day 2 the
    // maestro activities don't share Salus's day numbering, so we filter by
    // activity_key alone.
    const baseQuery = userClient
      .from("activity_submissions")
      .select("activity_key, input, output, created_at")
      .eq("user_id", user.id)
      .in("activity_key", allKeys)
      .order("created_at", { ascending: true });
    const { data: subsData, error: subsErr } = sourceSchema === "salus"
      ? await baseQuery.eq("day", day)
      : await baseQuery;
    if (subsErr) {
      console.error("activity_submissions read failed", subsErr);
      return json({ error: "Failed to read submissions" }, 500);
    }

    // Most-recent per activity_key (in case the user re-saved an aplique).
    const latest = new Map<string, { input: unknown; output: unknown }>();
    for (const s of (subsData ?? []) as Array<{
      activity_key: string; input: unknown; output: unknown;
    }>) {
      latest.set(s.activity_key, { input: s.input, output: s.output });
    }

    const missing = allKeys.filter((k) => !latest.has(k));
    if (missing.length > 0) {
      return json({
        error: "incomplete",
        message: `Conclua todas as atividades Aplique-Agora do Dia ${day} antes de gerar o documento.`,
        missing,
      }, 400);
    }

    // Pull activity titles. Day 2's activities live in maestro, whose
    // activity_definitions table has no `title`/`order_in_block`/`bloco_id`
    // columns — only activity_key + scope. So for Day 2 we fall back to the
    // hardcoded DAY2_ACTIVITY_TITLES map and rely on the editorial order in
    // SALUS_DIA_BLOCOS (i.e. `keys` order) for ordering.
    const titleMap = new Map<string, string>();
    const orderMap = new Map<string, number>();
    if (sourceSchema === "salus") {
      const { data: defsData } = await userClient
        .from("activity_definitions")
        .select("activity_key, title, order_in_block, bloco_id")
        .in("activity_key", allKeys)
        .eq("day", day);
      for (const d of (defsData ?? []) as Array<{
        activity_key: string; title: string; order_in_block: number;
      }>) {
        titleMap.set(d.activity_key, d.title);
        orderMap.set(d.activity_key, d.order_in_block);
      }
    } else {
      // Day 2 — titles from the hardcoded map; order = position within
      // bloco.keys (already in editorial order from SALUS_DIA_BLOCOS).
      for (const blocoSpec of blocosSpec) {
        blocoSpec.keys.forEach((k, idx) => {
          titleMap.set(k, DAY2_ACTIVITY_TITLES[k] ?? k);
          orderMap.set(k, idx);
        });
      }
    }

    // Profile for the empresa snapshot. Fase 2c: recomposto de
    // shared.profiles + shared.companies + a atividade 'onboarding-salus',
    // preservando as chaves antigas de business_profiles.
    const profileData = await fetchSalusBusinessProfile<Record<string, unknown>>(
      salusClient,
      user.id,
    ).catch(() => null);
    const empresa = buildEmpresaSnapshot(profileData as Record<string, unknown> | null);

    // Per-activity Haiku calls + 1 framing Haiku call, all parallel. Each
    // activity gets ONLY its own brief + input (~1KB prompt) → ~12s per call
    // on Haiku 4.5 at 150 tps. Framing reads just the activity headlines for
    // cross-bloco synthesis. Wall-clock ≈ slowest single call, regardless of
    // activity count.
    const profileText = formatProfile(profileData as Record<string, unknown> | null);

    // Build the ordered list of (blocoSpec, activity_key) tuples once so the
    // per-activity calls and the bloco grouping stay aligned.
    const activityPlan: Array<{
      blocoSpec: typeof blocosSpec[number];
      activityKey: string;
    }> = [];
    for (const blocoSpec of blocosSpec) {
      const sortedKeys = [...blocoSpec.keys].sort(
        (a, b) => (orderMap.get(a) ?? 0) - (orderMap.get(b) ?? 0),
      );
      for (const k of sortedKeys) activityPlan.push({ blocoSpec, activityKey: k });
    }

    const buildActivityMessage = (k: string): string => {
      const sub = latest.get(k)!;
      const title = titleMap.get(k) ?? k;
      const brief = ACTIVITY_BRIEFS[k];
      const briefLines = brief
        ? [
            `Objetivo: ${brief.objetivo}`,
            `Ferramenta: ${brief.ferramenta}`,
            brief.use_blocks && brief.use_blocks.length > 0
              ? `Blocos do recap (use TODOS, na ordem): ${brief.use_blocks.join(", ")}`
              : `Modo legado (output_text único): 1 parágrafo, NÃO emita headline/blocks/leitura_critica/proximo_passo.`,
            `Foco do recap: ${brief.output_focus}`,
            `Conexões: ${brief.conexoes}`,
          ].join("\n")
        : // Day 2 (maestro activities) doesn't have ACTIVITY_BRIEFS entries — each
          // maestro activity already has its own per-activity AI processor that
          // saved structured analysis in submission.output. Lean on that as the
          // source of truth, and have the recap call MAP it to the Salus shape.
          [
            `Modo legado (output_text único): 1 parágrafo (≤900 chars) consolidando o que essa atividade entregou.`,
            `Foco: traduza a análise da IA (em submission.output) em um parágrafo no estilo Pulso, citando o dado-chave + 1 implicação + 1 próximo passo. Use a voz de mentor sênior, direto.`,
          ].join("\n");
      return [
        `Perfil da empresa:\n${profileText}`,
        ``,
        `Atividade: ${title}`,
        `activity_key: ${k}`,
        briefLines,
        ``,
        `Resposta do aluno:`,
        renderInput(sub.input, sub.output),
      ].join("\n");
    };

    // Day 2 (maestro) skips the per-activity Anthropic recap entirely. Each
    // maestro activity already ran its own AI processor and saved a
    // structured output to maestro.activity_submissions.output — we just
    // map those outputs into the Salus recap shape in code. Days 1/3 (salus)
    // still call Haiku per activity because their submissions are raw
    // student input that needs framing.
    const skipPerActivityAI = sourceSchema === "maestro";

    const activityCallPromises = skipPerActivityAI
      ? []
      : activityPlan.map(({ activityKey }) =>
          callAnthropic({
            systemPrompt: PER_ACTIVITY_SYSTEM_PROMPT,
            userMessage: buildActivityMessage(activityKey),
            tool: ACTIVITY_RECAP_TOOL,
            maxTokens: MAX_TOKENS_ACTIVITY,
            model: MODEL_ACTIVITY,
          }),
        );

    // Framing reads a compact view of all activities (title + brief.objetivo
    // + raw input) so it can write cross-bloco resumo/validacao/gaps without
    // re-processing the full per-activity payload. Also Haiku here so the
    // call finishes inside the same ~15s window as the activity calls.
    const framingParts: string[] = [];
    framingParts.push(`Perfil da empresa do aluno:\n${profileText}`);
    framingParts.push(`\nDia: ${day}, ${DAY_TITLES[day] ?? ""}`);
    framingParts.push("\nRespostas Aplique-Agora do aluno neste dia, agrupadas por bloco:\n");
    for (const blocoSpec of blocosSpec) {
      framingParts.push(`\n## Bloco ${blocoSpec.blocoId}, ${blocoSpec.titulo}\n`);
      const sortedKeys = [...blocoSpec.keys].sort(
        (a, b) => (orderMap.get(a) ?? 0) - (orderMap.get(b) ?? 0),
      );
      for (const k of sortedKeys) {
        const sub = latest.get(k)!;
        const title = titleMap.get(k) ?? k;
        const brief = ACTIVITY_BRIEFS[k];
        framingParts.push(
          `### ${title}${brief ? `\nObjetivo: ${brief.objetivo}` : ""}\nResposta:\n${renderInput(sub.input, sub.output)}\n`,
        );
      }
    }
    const framingMessage = framingParts.join("\n");

    // Framing on Sonnet 4.6 for cross-bloco synthesis (validacao + gaps
    // need real reasoning across activities). Runs in parallel with the
    // Haiku activity calls. Framing ~50s, activities ~15s; wall-clock is
    // capped by framing, safely below the 120s gateway.
    const allResults = await Promise.all([
      callAnthropic({
        systemPrompt: FRAMING_SYSTEM_PROMPT,
        userMessage: framingMessage,
        tool: FRAMING_TOOL,
        maxTokens: MAX_TOKENS_FRAMING,
        // model defaults to MODEL (claude-sonnet-4-6)
      }),
      ...activityCallPromises,
    ]);
    const framingResult = allResults[0];
    const activityResults = allResults.slice(1);

    if (!framingResult.ok) {
      console.error("framing call failed", framingResult.reason);
      return json({ error: framingResult.reason }, framingResult.status);
    }
    // A failed per-activity recap is NON-FATAL: we log it and fall back to a
    // plain render of the student's raw input for that one activity (handled
    // in the normalisation loop below). Previously any single failure — most
    // commonly a max_tokens truncation on a verbose activity — aborted the
    // entire day's document, leaving the user permanently unable to generate.
    const failedActivities = activityResults.filter((r) => !r.ok).length;
    if (failedActivities > 0) {
      console.error(
        `${failedActivities}/${activityResults.length} activity recaps failed; degrading to raw-input fallback for those`,
        activityResults.map((r, i) => (!r.ok ? `${activityPlan[i].activityKey}: ${(r as { reason: string }).reason}` : null)).filter(Boolean),
      );
    }

    const framing = framingResult.parsed;

    const safeStr = (v: unknown, max = 800) => str(v, max) ?? "";
    const safeList = (v: unknown, max: number): string[] => {
      if (!Array.isArray(v)) return [];
      return v.map((s) => (typeof s === "string" ? s.trim() : "")).filter((s): s is string => s.length > 0).slice(0, max);
    };

    // Normalise each activity result, then group by bloco for output.
    const ativByBloco = new Map<number, Array<Record<string, unknown>>>();
    if (skipPerActivityAI) {
      // Day 2 path: build each ativ from the stored maestro output directly.
      for (const { blocoSpec, activityKey } of activityPlan) {
        const sub = latest.get(activityKey);
        const title = titleMap.get(activityKey) ?? activityKey;
        const ativ = mapDay2Activity(activityKey, title, sub?.output);
        const list = ativByBloco.get(blocoSpec.blocoId) ?? [];
        list.push(ativ as unknown as Record<string, unknown>);
        ativByBloco.set(blocoSpec.blocoId, list);
      }
    } else {
      for (let i = 0; i < activityResults.length; i++) {
        const r = activityResults[i];
        const { blocoSpec, activityKey } = activityPlan[i];
        const sub = latest.get(activityKey);
        // Non-fatal fallback: if the recap call failed (e.g. truncation), still
        // surface the activity with a plain render of the student's answer so
        // the document is complete rather than absent.
        const ativ = r.ok
          ? {
              activity_key: safeStr(r.parsed.activity_key, 100) || activityKey,
              titulo: safeStr(r.parsed.titulo, 200) || (titleMap.get(activityKey) ?? activityKey),
              headline: safeStr(r.parsed.headline, 400),
              blocks: Array.isArray(r.parsed.blocks) ? r.parsed.blocks : [],
              leitura_critica: safeStr(r.parsed.leitura_critica, 4000),
              proximo_passo: safeStr(r.parsed.proximo_passo, 1200),
              output_text: safeStr(r.parsed.output_text, 900),
            }
          : {
              activity_key: activityKey,
              titulo: titleMap.get(activityKey) ?? activityKey,
              headline: "",
              blocks: [],
              leitura_critica: "",
              proximo_passo: "",
              output_text: safeStr(renderInput(sub?.input, sub?.output), 900),
            };
        const list = ativByBloco.get(blocoSpec.blocoId) ?? [];
        list.push(ativ);
        ativByBloco.set(blocoSpec.blocoId, list);
      }
    }

    const normBlocos = blocosSpec.map((spec) => ({
      bloco_id: spec.blocoId,
      titulo: spec.titulo,
      resumo_curto: "",
      atividades: ativByBloco.get(spec.blocoId) ?? [],
    }));

    const output = {
      pdf_ready: true,
      empresa,
      dia: {
        numero: day as 1 | 2 | 3,
        titulo: DAY_TITLES[day] ?? `Dia ${day}`,
      },
      resumo: safeStr(framing.resumo, 1600),
      blocos: normBlocos,
      validacao: safeStr(framing.validacao, 1600),
      gaps: safeList(framing.gaps, 8),
      // Plan fields are deferred to Dia 3 of the Focus event.
      prioridades: [],
      semanas: [],
      proximos_passos: "",
    };

    // Persist sentinel row. Multiple generations create multiple rows; UI reads
    // the most recent. Always written to salus regardless of source schema so
    // the existing dashboard query keeps working.
    const { data: inserted, error: insErr } = await salusClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: SENTINEL_KEY,
        day,
        bloco_id: 0,
        input: { source_keys: allKeys },
        output,
        model: MODEL,
      })
      .select("id")
      .maybeSingle();
    if (insErr) {
      console.error("activity_submissions insert failed", insErr);
      return json({ error: "Failed to persist output", detail: insErr.message }, 500);
    }

    return json({
      pdf_ready: true,
      output,
      submission_id: (inserted as { id: string } | null)?.id ?? null,
    });
  } catch (err) {
    console.error("salus-dia-output unhandled", err);
    return json({ error: "Internal error", detail: String(err) }, 500);
  }
});

interface AnthropicCallArgs {
  systemPrompt: string;
  userMessage: string;
  // deno-lint-ignore no-explicit-any
  tool: any;
  maxTokens: number;
  model?: string;
}

type AnthropicCallResult =
  | { ok: true; parsed: Record<string, unknown> }
  | { ok: false; reason: string; status: number };

async function callAnthropic(args: AnthropicCallArgs): Promise<AnthropicCallResult> {
  const { systemPrompt, userMessage, tool, maxTokens, model } = args;
  // Retry transient failures (network blips, 429 rate limits, 5xx) with
  // exponential backoff. Truncation (max_tokens) and a missing tool call are
  // deterministic for a given prompt, so we do NOT retry those — raising
  // MAX_TOKENS_ACTIVITY is the fix for truncation, not retrying.
  const MAX_ATTEMPTS = 3;
  let lastTransient: AnthropicCallResult = {
    ok: false,
    reason: `Anthropic call to ${tool.name} failed`,
    status: 502,
  };
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
    let res: Response;
    try {
      res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": ANTHROPIC_API_KEY!,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: model ?? MODEL,
          max_tokens: maxTokens,
          system: comRegrasDeEstilo(systemPrompt),
          messages: [{ role: "user", content: userMessage }],
          tools: [tool],
          tool_choice: { type: "tool", name: tool.name },
        }),
      });
    } catch (e) {
      lastTransient = { ok: false, reason: `Anthropic fetch failed: ${String(e)}`, status: 502 };
      continue; // network error — retry
    }
    if (!res.ok) {
      const errText = await res.text();
      lastTransient = {
        ok: false,
        reason: `Anthropic API error (${res.status}): ${errText.slice(0, 600)}`,
        status: 502,
      };
      // Retry on rate limit / overload / server errors; give up on 4xx (e.g. 400 bad request).
      if (res.status === 429 || res.status >= 500) continue;
      return lastTransient;
    }
    // deno-lint-ignore no-explicit-any
    const apiData: any = await res.json();
    if (apiData?.stop_reason === "max_tokens") {
      return { ok: false, reason: `Anthropic truncated (max_tokens) on ${tool.name}`, status: 504 };
    }
    // deno-lint-ignore no-explicit-any
    const toolBlock = apiData?.content?.find?.((b: any) => b?.type === "tool_use" && b?.name === tool.name);
    if (!toolBlock?.input || typeof toolBlock.input !== "object") {
      return { ok: false, reason: `Model did not return a valid ${tool.name} tool call`, status: 502 };
    }
    return { ok: true, parsed: toolBlock.input as Record<string, unknown> };
  }
  return lastTransient;
}

