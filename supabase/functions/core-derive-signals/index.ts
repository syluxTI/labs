/**
 * core-derive-signals
 *
 * Deriva os sinais §A4-§A7 do CORE_Ref_Calculo.md a partir das entrevistas
 * já extraídas (dono + líderes) e persiste no `core.matriz_decisao`. Depois
 * encadeia `core-compute-matriz` pra recomputar pilar_principal, classes,
 * travado, etc.
 *
 * Pipeline:
 *   1. Lê todas as meetings do cycle com extraction_status='ready'.
 *   2. Monta um pacote estruturado: respostas do dono por bloco/pergunta +
 *      respostas dos líderes por cargo.
 *   3. Manda pro Claude (Sonnet) com CORE_REF_CALCULO_PROMPT como system +
 *      instruções específicas pra preencher 4 estruturas:
 *         - pilarSignals: { [pilar]: { impacto_receita, impacto_entrega,
 *           dependencia_dono, efeito_dominio, filtro_financeiro } }
 *         - viabilidade: { clareza, acesso, decisao, execucao, aderencia }
 *         - sustentacao: { centralizacao[5], responsabilidade[5],
 *           capacidade_crescimento[5] }
 *         - donoOperador, liderancaReal (booleans pra §A8 — regra de corte)
 *   4. Chama core-compute-matriz internamente com esses signals.
 *   5. Em background (waitUntil), escreve os dois textos que o cliente lê na
 *      Fase 3: a justificativa por pilar + Síntese Estratégica (artifact
 *      `matriz_justificativa`) e a Árvore de Problema do pilar principal
 *      (artifact `arvore_problema`). Falha aqui é não-fatal.
 *
 * Auth: service_role ou CORE_POLL_CRON_SECRET.
 * Body: { cycle_id: string }
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/parse-ai-json.ts";
import {
  loadDocumentContext,
  type DocumentoContexto,
} from "../_shared/core-doc-context.ts";
import {
  CORE_TOM_DIAGNOSTICO,
  RECEITA_ESCOPO_NOTA,
} from "../_shared/core-consultores/index.ts";
import { CORE_REF_CALCULO_PROMPT } from "../_shared/core-ref-calculo.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "core-derive-signals";
const log = createLogger(FN);
const MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 4096;

const PILARES = ["receita", "operacao", "pessoas", "gestao"] as const;
type Pilar = typeof PILARES[number];

/** Teto da evidência reenviada na etapa 3 — ver comentário no userMessage. */
const EVIDENCIA_MAX_CHARS = 15_000;

// ───────────────────────────── Schema do output ─────────────────────────────

const NotaSchema = z.number().int().min(1).max(5);
// Array de exatamente 5 notas 1-5. Usa z.array().length() em vez de z.tuple
// porque tuple gera prefixItems (draft 2020-12) que o Anthropic ainda não
// aceita em tool input_schema.
const Bloco5Schema = z.array(NotaSchema).length(5);

const PilarSignalSchema = z.object({
  impacto_receita: NotaSchema,
  impacto_entrega: NotaSchema,
  dependencia_dono: NotaSchema,
  efeito_dominio: NotaSchema,
  filtro_financeiro: z.object({
    /** §A4 em prosa: o impacto financeiro REAL que este pilar causa hoje,
     * na situação concreta da empresa — é o "porquê" da validação. */
    impacto_financeiro: z.string().min(20).max(240),
    impacta_caixa: z.boolean(),
    comprime_margem: z.boolean(),
    libera_receita: z.boolean(),
  }),
});

const SignalsOutputSchema = z.object({
  pilarSignals: z.object({
    receita: PilarSignalSchema,
    operacao: PilarSignalSchema,
    pessoas: PilarSignalSchema,
    gestao: PilarSignalSchema,
  }),
  viabilidade: z.object({
    clareza: NotaSchema,
    acesso: NotaSchema,
    decisao: NotaSchema,
    execucao: NotaSchema,
    aderencia: NotaSchema,
  }),
  sustentacao: z.object({
    centralizacao: Bloco5Schema,
    responsabilidade: Bloco5Schema,
    capacidade_crescimento: Bloco5Schema,
  }),
  donoOperador: z.boolean(),
  liderancaReal: z.boolean(),
  notes: z.string().optional(),
});

type SignalsOutput = z.infer<typeof SignalsOutputSchema>;

// ──────────────── Schema da justificativa (etapa 3) ────────────────
//
// O `papel` de cada pilar NÃO é opinião do modelo: sai da decisão que o
// core-compute-matriz acabou de gravar. Ele vem no schema só pra amarrar o
// texto ao pilar certo — o valor é sobrescrito na persistência.

const PapelSchema = z.enum(["principal", "secundario", "excluido", "pausado"]);

const JustificativaSchema = z.object({
  pilares: z.array(
    z.object({
      pilar: z.enum(PILARES),
      papel: PapelSchema,
      /** "Por que Operação é o pilar principal" */
      titulo: z.string(),
      /** O argumento, citando as notas entre parênteses. */
      texto: z.string(),
      candidato_proximo_ciclo: z.boolean(),
    }),
  ),
  sintese: z.object({
    dados_revelam: z.string(),
    core_vai_atacar: z.string(),
    muda_como_consequencia: z.string(),
  }),
});

type JustificativaOutput = z.infer<typeof JustificativaSchema>;
type Papel = z.infer<typeof PapelSchema>;

// ──────────────── Schema da árvore de problema (etapa 4) ────────────────
//
// Um nó só, o do pilar principal, na forma do card do cliente: manchete em
// negrito (`titulo`) e a linha de evidência abaixo (`texto`).

const NivelSchema = z.object({
  titulo: z.string().min(10).max(80),
  texto: z.string().min(20).max(180),
});

const ArvoreSchema = z.object({
  sintoma: NivelSchema,
  estrutura: NivelSchema,
  causa_raiz: NivelSchema,
});

type ArvoreOutput = z.infer<typeof ArvoreSchema>;

const PILAR_LABELS: Record<Pilar, string> = {
  receita: "Receita",
  operacao: "Operação",
  pessoas: "Pessoas",
  gestao: "Gestão",
};

/**
 * Nome legível de cada componente do §A5. O modelo recebe as notas JÁ com estes
 * rótulos: se ele nunca vê `impacto_receita`, não tem como ecoar snake_case no
 * texto que o cliente lê.
 */
const NOTA_LABELS: Record<string, string> = {
  impacto_receita: "impacto em receita",
  impacto_entrega: "capacidade de entrega",
  dependencia_dono: "dependência do dono",
  efeito_dominio: "efeito dominó",
};

/**
 * Cliente admin do schema `core`. Passa pelo factory porque
 * `ReturnType<typeof createClient>` resolve os genéricos nos defaults e perde
 * o schema — aqui o tipo sai da chamada real.
 */
function adminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}
type AdminClient = ReturnType<typeof adminClient>;

/** O que o core-compute-matriz devolve em `result` (só o que usamos aqui). */
interface MatrizResult {
  pilar_principal: Pilar | null;
  pilar_secundario: Pilar | null;
  travado: boolean;
  corte: string | null;
  desempate_por_efeito_dominio: boolean;
  indice_core: number | null;
  indice_classificacao: string | null;
  pilar_scores: Record<string, number | null>;
  filtro_financeiro_by_pilar: Record<string, boolean>;
  impacto_by_pilar: Record<
    string,
    { total: number; components: Record<string, unknown> } | null
  >;
  viabilidade: { total: number; classification: string } | null;
  sustentacao: { total: number; classification: string } | null;
}

// ───────────────────────────── Helpers ─────────────────────────────

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isAuthorized(token: string | undefined): boolean {
  if (!token) return false;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (token === serviceRoleKey) return true;
  const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
  if (cronSecret && token === cronSecret) return true;
  return false;
}

interface MeetingRow {
  id: string;
  kind: string;
  pilar: string | null;
  leader_contact_id: string | null;
  extraction: Record<string, unknown> | null;
  extracted_at: string | null;
  /** Autor do artifact da justificativa — `artifacts.created_by` é NOT NULL. */
  consultant_user_id: string | null;
}

interface LeaderContact {
  id: string;
  full_name: string;
  cargo: string[] | string | null;
}

function buildInterviewPackage(
  donoMeeting: MeetingRow | undefined,
  liderMeetings: MeetingRow[],
  contactsById: Map<string, LeaderContact>,
): string {
  const parts: string[] = [];

  // Dono
  if (donoMeeting?.extraction) {
    parts.push("━━━━━━ ENTREVISTA DO DONO ━━━━━━");
    const blocks = (donoMeeting.extraction as { blocks?: Record<string, { answers?: Record<string, string>; notes?: string }> }).blocks ?? {};
    for (const [blockId, block] of Object.entries(blocks)) {
      parts.push(`\n[Bloco ${blockId}]`);
      const answers = block.answers ?? {};
      for (const [qid, ans] of Object.entries(answers)) {
        if (!ans?.trim()) continue;
        parts.push(`  • ${qid}: ${ans}`);
      }
      if (block.notes) parts.push(`  notas: ${block.notes}`);
    }
    const summary = (donoMeeting.extraction as { summary?: Record<string, unknown> }).summary;
    if (summary) {
      parts.push("\n[Síntese do dono]");
      parts.push(JSON.stringify(summary, null, 2));
    }
  } else {
    parts.push("(SEM ENTREVISTA DO DONO — calcule só com líderes; flag dono ausente.)");
  }

  // Líderes
  parts.push("\n━━━━━━ ENTREVISTAS DOS LÍDERES ━━━━━━");
  if (liderMeetings.length === 0) {
    parts.push("(SEM ENTREVISTAS DE LÍDERES — calcule só com o dono; flag B5 cobertura parcial.)");
  } else {
    for (const m of liderMeetings) {
      const contact = m.leader_contact_id ? contactsById.get(m.leader_contact_id) : undefined;
      const cargos = Array.isArray(contact?.cargo)
        ? contact.cargo.join("/")
        : (contact?.cargo ?? "sem cargo");
      parts.push(`\n--- Líder: ${contact?.full_name ?? "?"} (cargo: ${cargos}) ---`);
      const blocks = (m.extraction as { blocks?: Record<string, { answers?: Record<string, string> }> } | null)?.blocks ?? {};
      for (const [blockId, block] of Object.entries(blocks)) {
        parts.push(`[Bloco ${blockId}]`);
        const answers = block.answers ?? {};
        for (const [qid, ans] of Object.entries(answers)) {
          if (!ans?.trim()) continue;
          parts.push(`  • ${qid}: ${ans}`);
        }
      }
      const summary = (m.extraction as { summary?: Record<string, unknown> } | null)?.summary;
      if (summary) {
        parts.push(`[Síntese do líder]`);
        parts.push(JSON.stringify(summary, null, 2));
      }
    }
  }

  return parts.join("\n");
}

function buildSystemPrompt(): string {
  return [
    "Você é o agente CORE que extrai os SINAIS de decisão a partir das entrevistas (§A4-§A8). Seu trabalho NÃO é repontuar a maturidade dos pilares (isso já foi feito por core-score-pilar). Seu trabalho é derivar os SINAIS DE DECISÃO que alimentam a matriz final.",
    "",
    "━━━ REFERÊNCIA CANÔNICA — CORE_Ref_Calculo.md ━━━",
    CORE_REF_CALCULO_PROMPT,
    "━━━ FIM DA REFERÊNCIA ━━━",
    "",
    CORE_TOM_DIAGNOSTICO,
    "",
    RECEITA_ESCOPO_NOTA,
    "",
    "TAREFA:",
    "",
    "Pra cada um dos 4 pilares (receita, operacao, pessoas, gestao):",
    "  • pilarSignals[pilar].impacto_receita (1-5): quanto esse pilar afeta entrada de caixa hoje",
    "  • pilarSignals[pilar].impacto_entrega (1-5): quanto afeta entrega/qualidade hoje",
    "  • pilarSignals[pilar].dependencia_dono (1-5): quanto depende do dono pra rodar (5 = só o dono faz)",
    "  • pilarSignals[pilar].efeito_dominio (1-5): destravar esse pilar libera quantos outros gargalos (§A9 — usado pra desempate)",
    "  • pilarSignals[pilar].filtro_financeiro.impacto_financeiro: UMA frase com o impacto financeiro REAL que este pilar causa hoje na empresa, na situação concreta dela, com número das entrevistas quando existir (perda mensal, ociosidade, margem comida, custo de retrabalho). É a validação de receita do pilar: diga o que a falha DELE custa. Sem notas da matriz, sem jargão de critério; fale do negócio.",
    "  • pilarSignals[pilar].filtro_financeiro (3 booleans §A4):",
    "      - impacta_caixa: a falha do pilar impacta caixa/receita imediatamente?",
    "      - comprime_margem: a falha comprime margem de forma contínua?",
    "      - libera_receita: resolver libera receita ou eficiência mensurável?",
    "",
    "viabilidade (1-5 cada) — capacidade do cliente de executar mudanças §A6:",
    "  • clareza: o cliente sabe o que precisa mudar?",
    "  • acesso: o consultor tem acesso ao que precisa (dados, pessoas, processo)?",
    "  • decisao: o dono toma decisão quando preciso?",
    "  • execucao: o time executa o combinado?",
    "  • aderencia: o cliente segue o método ou contorna?",
    "",
    "sustentacao (3 blocos de 5 notas 1-5, §A7):",
    "  centralizacao (5 = muito centralizado = risco): [dep_decisoria, dep_operacional, dep_comercial, autonomia_equipe, continuidade_operacional]",
    "  responsabilidade: [ownership, clareza_funcao, capacidade_gestao, ritmo_operacional, resolucao_problemas]",
    "  capacidade_crescimento: [capacidade_entrega, padronizacao, eficiencia_estrutural, capacidade_financeira, estabilidade_operacional]",
    "",
    "Flags §A8 (regra de corte):",
    "  • donoOperador: true se dono executa tudo (centralizador total — 1 pilar / 3 KRs)",
    "  • liderancaReal: true se há líder operando com autonomia real (2 pilares / 5 KRs)",
    "",
    "Regras:",
    "  • Use APENAS as evidências das entrevistas. Não invente. Se faltar evidência, escolha o valor mais conservador (geralmente menor nota).",
    "  • §B5 cobertura: se faltar líder pra um setor, derive do que o dono disse + sinais transversais. Não trave o cálculo.",
    "  • §B4 dado manda: se a narrativa do dono diz X e o líder diz Y contrário, decida pelo lado com mais demonstração (processo, número, registro).",
    "  • notes: 2-3 frases explicando as decisões mais polêmicas, se houver.",
    "",
    "Chame a tool `submit_signals` com a estrutura completa. O schema enumera o formato exato — siga rigorosamente.",
  ].join("\n");
}

// ─────────────────── Etapa 3 — justificativa da decisão ───────────────────

/**
 * Papel de cada pilar no ciclo, derivado da DECISÃO (não do modelo).
 *
 * Receita pausado chega aqui com `impacto_by_pilar.receita === null` porque o
 * decideMatriz pula o cálculo — vira "pausado", não "excluido". A diferença
 * importa: excluído perdeu a disputa, pausado nem entrou nela.
 */
/**
 * Tira travessão do texto gerado. A regra está no prompt, mas prompt não é
 * garantia: isto fecha a porta. Vira vírgula, e se já houver pontuação antes,
 * vira só espaço pra não sair ".," na tela.
 */
function semTravessao(s: string): string {
  return s
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/([.,;:!?])\s*,\s*/g, "$1 ")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function papelDoPilar(pilar: Pilar, matriz: MatrizResult): Papel {
  if (matriz.pilar_principal === pilar) return "principal";
  if (matriz.pilar_secundario === pilar) return "secundario";
  if (matriz.impacto_by_pilar?.[pilar] == null) return "pausado";
  return "excluido";
}

function buildJustificativaPrompt(): string {
  return [
    "Você é o consultor sênior da BRL Labs que assina o Diagnóstico Estrutural CORE. Você acabou de pontuar os sinais de decisão deste ciclo e a matriz já decidiu quais pilares entram. Sua tarefa agora é ESCREVER O ARGUMENTO: por que cada pilar entrou ou ficou de fora, e a síntese estratégica do diagnóstico.",
    "",
    "━━━ REFERÊNCIA CANÔNICA — CORE_Ref_Calculo.md ━━━",
    CORE_REF_CALCULO_PROMPT,
    "━━━ FIM DA REFERÊNCIA ━━━",
    "",
    "REGRAS ABSOLUTAS:",
    "  • NÃO invente. Cada afirmação precisa se apoiar nas evidências fornecidas (entrevistas, racionais dos subcritérios, feedback do consultor nos documentos).",
    "  • FOCO NO PRÓPRIO PILAR: a justificativa de um pilar fala SOMENTE da realidade DAQUELE pilar (campos `evidencia_do_pilar` e `documentos_do_pilar` dele). O `documentos_do_pilar` traz o que o CONSULTOR observou ao validar os documentos do pilar — evidência de alta confiança. É PROIBIDO justificar Gestão falando de leads ou funil; é PROIBIDO justificar Operação com evidência de Receita. Se a única frase que você tem usa evidência de outro pilar, descarte e escreva a partir da realidade do próprio pilar.",
    "  • NÃO CITE NOTAS NEM SCORES. Nada de (5/5), 14/20, índice, 'score de impacto' ou nome de critério de pontuação ('impacto em receita', 'efeito dominó', 'dependência do dono', 'capacidade de entrega'). Os números já aparecem na tela ao lado do texto; a justificativa é o PORQUÊ qualitativo. As notas no payload são contexto interno seu — use-as pra decidir O QUE dizer, nunca pra escrever aritmética.",
    "  • Argumente por FATO, não por placar: 'os três vínculos PJ não têm contrato' vale; 'perdeu a disputa por 14 a 16' não vale.",
    "  • " + RECEITA_ESCOPO_NOTA,
    "  • PROIBIDO usar travessão (—) ou hífen longo (–) em qualquer texto. Use vírgula, ponto, ponto e vírgula ou dois-pontos. Nenhuma exceção.",
    "  • NÃO prescreva solução. Diagnóstico nomeia o problema; a solução é da Fase 3.",
    "  • NÃO altere o papel de nenhum pilar. O papel já está decidido e vem informado abaixo.",
    "",
    CORE_TOM_DIAGNOSTICO,
    "Frase curta vale mais que frase completa. Corte adjetivo, repetição e qualquer preâmbulo do tipo 'é importante notar que'. Vá direto ao fato e ao que ele significa.",
    "",
    "PARA CADA PILAR (os 4, incluindo os que ficaram de fora):",
    "  • titulo: preencha com uma frase curta qualquer; ela É DESCARTADA. O título final é montado pelo sistema a partir do papel decidido pela matriz, pra nunca contradizer a decisão.",
    "  • texto: NO MÁXIMO 2 frases, teto de 45 palavras no total. Comece pelo fato mais concreto do PRÓPRIO pilar (evidência de entrevista, documento ou feedback do consultor) e diga o que ele significa na prática. Escolha UM argumento, o mais forte, e pare.",
    "      - principal: o gargalo real que ESTE pilar carrega e o que a empresa ganha ao resolvê-lo primeiro. Sem números.",
    "      - secundario: o que na realidade DESTE pilar sustenta a execução do principal (não é 'o segundo melhor').",
    "      - excluido: por que ESTE pilar pode esperar este ciclo, pela realidade DELE: o que nele está estável o suficiente pra aguentar, ou por que o problema dele não se resolve começando por ele. A relação com o pilar principal cabe em NO MÁXIMO uma oração final curta e SEM números.",
    "      - pausado: por que o pilar nem entrou na disputa neste ciclo, pela situação DELE.",
    "  • candidato_proximo_ciclo: true quando o pilar deve voltar à mesa no ciclo seguinte.",
    "",
    "SÍNTESE ESTRATÉGICA (3 blocos, NO MÁXIMO 2 frases e 40 palavras cada):",
    "  • dados_revelam: o retrato do negócio hoje, sem eufemismo.",
    "  • core_vai_atacar: onde o ciclo concentra esforço e por quê.",
    "  • muda_como_consequencia: o que melhora nos OUTROS pilares sem intervenção direta.",
    "",
    "Chame a tool `submit_justificativa` com a estrutura completa.",
  ].join("\n");
}

/**
 * Etapa 3: escreve a justificativa por pilar + a síntese e persiste como
 * artifact `matriz_justificativa`.
 *
 * Roda em background (EdgeRuntime.waitUntil) porque a etapa 1 já pode consumir
 * ~55s e somar uma segunda chamada em série estoura o wall-clock da função. A
 * resposta do derive-signals não espera por isso.
 *
 * Falha aqui é NÃO-FATAL: sinais e matriz já estão gravados. Só loga.
 */
/**
 * Evidência bruta do ciclo, agrupada por pilar. Serve as duas etapas de texto
 * (justificativa e árvore), então carrega uma vez só.
 *
 * Sem isto o modelo só conhece os 4 componentes de impacto e preenche o resto
 * com a narrativa da empresa inteira — foi assim que a justificativa de Gestão
 * saiu falando de leads.
 */
interface Evidencia {
  porPilar: Map<string, Array<Record<string, unknown>>>;
  documentos: DocumentoContexto[];
}

async function loadEvidencia(
  admin: AdminClient,
  cycleId: string,
): Promise<Evidencia> {
  const { data: subRows } = await admin
    .schema("core")
    .from("subcriterio_scores")
    .select("pilar, subcriterio, respondent_kind, nota, rationale")
    .eq("cycle_id", cycleId);
  // Feedback do consultor por documento, agrupável por pilar — evidência
  // de alta confiança que as entrevistas não trazem.
  const documentos: DocumentoContexto[] = await loadDocumentContext(
    admin,
    cycleId,
  );
  const porPilar = new Map<string, Array<Record<string, unknown>>>();
  for (const r of subRows ?? []) {
    const lista = porPilar.get(r.pilar as string) ?? [];
    if (lista.length < 12) {
      lista.push({
        subcriterio: r.subcriterio,
        nota: r.nota,
        fonte: r.respondent_kind,
        racional:
          typeof r.rationale === "string" ? r.rationale.slice(0, 220) : null,
      });
    }
    porPilar.set(r.pilar as string, lista);
  }
  return { porPilar, documentos };
}

async function runJustificativa(opts: {
  apiKey: string;
  admin: AdminClient;
  evidencia: Evidencia;
  cycleId: string;
  cycleNumber: number | null;
  empresaNome: string;
  createdBy: string | null;
  signals: SignalsOutput;
  matriz: MatrizResult;
  matrizComputedAt: string | null;
  interviewPackage: string;
}): Promise<void> {
  const {
    apiKey, admin, evidencia, cycleId, cycleNumber, empresaNome, createdBy,
    signals, matriz, matrizComputedAt, interviewPackage,
  } = opts;
  const { porPilar: evidenciaPorPilar, documentos: documentosCtx } = evidencia;

  try {
    if (!createdBy) {
      log.warn("justificativa_skipped_no_author", { cycleId });
      return;
    }

    const papeis = PILARES.map((p) => {
      const sig = signals.pilarSignals[p] as unknown as Record<string, unknown>;
      const notas: Record<string, unknown> = {};
      for (const [key, label] of Object.entries(NOTA_LABELS)) {
        if (typeof sig?.[key] === "number") notas[label] = sig[key];
      }
      return {
        pilar: p,
        label: PILAR_LABELS[p],
        papel: papelDoPilar(p, matriz),
        score_maturidade: matriz.pilar_scores?.[p] ?? null,
        impacto_total: matriz.impacto_by_pilar?.[p]?.total ?? null,
        notas,
        evidencia_do_pilar: evidenciaPorPilar.get(p) ?? [],
        documentos_do_pilar: documentosCtx
          .filter((d) => d.pilar === p)
          .slice(0, 5)
          .map((d) => ({
            documento: d.label,
            feedback_consultor: d.feedback_consultor,
            notas_cliente: d.notas_cliente,
          })),
        qualificou_filtro_financeiro: matriz.filtro_financeiro_by_pilar?.[p] ?? null,
        impacto_financeiro_do_filtro:
          ((matriz.impacto_by_pilar?.[p]?.components as
            | { filtro_financeiro?: { impacto_financeiro?: string } }
            | undefined)?.filtro_financeiro?.impacto_financeiro) ?? null,
      };
    });

    const proximoCiclo = (cycleNumber ?? 1) + 1;
    const userMessage = [
      `Empresa: ${empresaNome}`,
      `Ciclo: ${cycleNumber ?? "?"} (o próximo é o Ciclo ${proximoCiclo})`,
      "",
      "━━━ DECISÃO JÁ TOMADA (não altere) ━━━",
      JSON.stringify(
        {
          pilar_principal: matriz.pilar_principal,
          pilar_secundario: matriz.pilar_secundario,
          travado: matriz.travado,
          corte: matriz.corte,
          desempate_por_efeito_dominio: matriz.desempate_por_efeito_dominio,
          indice_core: matriz.indice_core,
          indice_classificacao: matriz.indice_classificacao,
          viabilidade: matriz.viabilidade,
          sustentacao: matriz.sustentacao,
        },
        null,
        2,
      ),
      "",
      "━━━ NOTAS POR PILAR (cite estas — cada componente é 1-5, impacto total 4-20) ━━━",
      JSON.stringify(papeis, null, 2),
      "",
      "━━━ EVIDÊNCIA DAS ENTREVISTAS ━━━",
      // O pacote inteiro passa de 60k chars em ciclos com vários líderes. Aqui
      // ele é só apoio — as notas e a decisão acima já carregam o argumento —
      // e mandar tudo empurrava a geração pra além do timeout.
      interviewPackage.length > EVIDENCIA_MAX_CHARS
        ? `${interviewPackage.slice(0, EVIDENCIA_MAX_CHARS)}\n\n[…evidência truncada…]`
        : interviewPackage,
    ].join("\n");

    const jSchema = zodToJsonSchema(JustificativaSchema, "Justificativa") as Record<
      string,
      unknown
    >;
    const jResolved =
      (jSchema.definitions as Record<string, unknown>)?.Justificativa ?? jSchema;

    const result = await callAnthropicTool<JustificativaOutput>({
      apiKey,
      model: MODEL,
      system: buildJustificativaPrompt(),
      messages: [{ role: "user", content: userMessage }],
      tool: {
        name: "submit_justificativa",
        description:
          "Submete a justificativa por pilar (por que entrou ou ficou de fora, citando as notas) e a Síntese Estratégica do Diagnóstico.",
        input_schema: jResolved as Record<string, unknown>,
      },
      // Texto curto por design (45 palavras por pilar, 40 por bloco da síntese);
      // 2000 sobra e ainda corta o tempo de geração.
      maxTokens: 2000,
      // A primeira versão estourou 40s medindo exatamente aqui. Como isto roda
      // depois da resposta (waitUntil), o orçamento maior não atrasa ninguém.
      timeoutMs: 90_000,
    });

    if (!result.ok || !result.parsed) {
      log.warn("justificativa_ai_failed", {
        cycleId,
        detail: result.ok ? "empty" : result.detail,
      });
      return;
    }

    // O papel volta a ser o da decisão: o modelo não decide isso.
    const pilares = result.parsed.pilares
      .filter((p) => PILARES.includes(p.pilar))
      .map((p) => {
        // O TÍTULO é derivado da DECISÃO, não do modelo. Ele já vinha
        // contradizendo o papel ("Por que Pessoas foi excluído" com Pessoas
        // sendo o pilar principal), e esse título é impresso tanto na tela
        // quanto no documento. Regra da casa: decisão vem do banco, prosa
        // vem da IA — o título é decisão.
        const papel = papelDoPilar(p.pilar, matriz);
        const nome = PILAR_LABELS[p.pilar];
        const titulo =
          papel === "principal"
            ? `Por que ${nome} é o pilar principal`
            : papel === "secundario"
              ? `Por que ${nome} entra como pilar secundário`
              : papel === "pausado"
                ? `Por que ${nome} está pausado neste ciclo`
                : `Por que ${nome} ficou fora do Ciclo ${cycleNumber ?? 1}`;
        return {
          ...p,
          papel,
          titulo,
          texto: semTravessao(p.texto),
        };
      });

    const s = result.parsed.sintese;
    const sintese = {
      dados_revelam: semTravessao(s.dados_revelam),
      core_vai_atacar: semTravessao(s.core_vai_atacar),
      muda_como_consequencia: semTravessao(s.muda_como_consequencia),
    };

    const content = {
      version: 1,
      generated_at: new Date().toISOString(),
      model: MODEL,
      /** Qual cálculo da matriz este texto explica — a UI compara pra detectar texto velho. */
      matriz_computed_at: matrizComputedAt,
      pilares,
      sintese,
    };

    const base = {
      cycle_id: cycleId,
      fase: "diagnostico",
      artifact_type: "matriz_justificativa",
      title: "Justificativa da decisão + Síntese Estratégica",
      content,
      status: "approved",
    };

    const { data: existing } = await admin
      .schema("core")
      .from("artifacts")
      .select("id")
      .eq("cycle_id", cycleId)
      .eq("artifact_type", "matriz_justificativa")
      .maybeSingle();

    if (existing) {
      await admin
        .schema("core")
        .from("artifacts")
        .update(base)
        .eq("id", (existing as { id: string }).id);
    } else {
      await admin
        .schema("core")
        .from("artifacts")
        .insert({ ...base, created_by: createdBy });
    }

    log.info("justificativa_persisted", {
      cycleId,
      pilares: pilares.length,
      principal: matriz.pilar_principal,
    });
  } catch (err) {
    log.warn("justificativa_failed", {
      cycleId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ───────────── Etapa 4: Árvore de Problema ─────────────

function buildArvorePrompt(pilarPrincipal: Pilar): string {
  const label = PILAR_LABELS[pilarPrincipal];
  return [
    `Você é o consultor sênior da BRL Labs que assina o Diagnóstico Estrutural CORE. A decisão do ciclo já está tomada e ${label} é o pilar principal. Sua tarefa é montar a ÁRVORE DE PROBLEMA de ${label}: descer do que a empresa vê até a origem do que ela vê.`,
    "",
    "━━━ REFERÊNCIA CANÔNICA — CORE_Ref_Calculo.md ━━━",
    CORE_REF_CALCULO_PROMPT,
    "━━━ FIM DA REFERÊNCIA ━━━",
    "",
    "A ÁRVORE TEM 3 NÍVEIS, NESTA ORDEM CAUSAL:",
    `  1. sintoma: o que a empresa VÊ no dia a dia por causa de ${label}. O incômodo concreto, do jeito que aparece na operação.`,
    "  2. estrutura: o mecanismo ausente ou quebrado que PRODUZ esse sintoma. Processo não documentado, papel não definido, rotina que não existe, critério que ninguém escreveu.",
    "  3. causa_raiz: a origem que, se removida, DISSOLVE o sintoma. É o nível mais fundo, não uma reformulação da estrutura.",
    "",
    "TESTE DE VALIDADE, aplique antes de responder: leia de baixo pra cima. A causa raiz produz a estrutura comprometida? A estrutura comprometida produz o sintoma? Se qualquer elo não fecha, refaça. E se remover a causa raiz não faz o sintoma desaparecer, ela não é a causa raiz.",
    "",
    `A CAUSA RAIZ PODE MORAR EM OUTRO PILAR, e frequentemente mora. Sintoma de Operação com causa raiz em Gestão é o caso mais comum: sem indicador não há desvio, sem desvio não há correção. O sintoma é obrigatoriamente de ${label}; a causa raiz é onde a evidência mandar. Use a evidência dos outros pilares para isso.`,
    "",
    "FORMA DE CADA NÍVEL, dois campos:",
    "  • titulo: a manchete. Curta, nominal, sem verbo conjugado, no máximo 8 palavras. Dois fatos separados por ' · ' funcionam bem. Exemplos de forma: 'Entrega inconsistente · Dependência do dono', 'Sem processos · Sem papéis definidos', 'Gestão sem indicadores · Decisão por percepção'.",
    "  • texto: a evidência que sustenta a manchete. De 2 a 3 fatos separados por ' · ', no máximo 20 palavras no total. Exemplos de forma: 'Retrabalho ~40% · Prazo estourado ~38% · Qualidade varia por quem executa'.",
    "",
    "REGRAS ABSOLUTAS:",
    "  • NÃO invente. Todo fato sai das evidências fornecidas: entrevistas, racionais dos subcritérios, feedback do consultor nos documentos. Número que não estiver na evidência não entra.",
    "  • NÃO CITE NOTAS NEM SCORES. Nada de (5/5), 14/20, índice, 'score de impacto', nem nome de critério de pontuação ('impacto em receita', 'efeito dominó', 'dependência do dono', 'capacidade de entrega'). As notas no payload são contexto seu pra decidir O QUE dizer, nunca pra escrever aritmética.",
    "  • NÃO prescreva solução. A árvore nomeia o problema; a solução é da Fase 4 (Arquitetura). Nada de 'precisa documentar', 'deve implementar', 'é necessário criar'.",
    "  • PROIBIDO usar travessão (—) ou hífen longo (–). Use ' · ', vírgula ou ponto. Nenhuma exceção.",
    "  • NÃO repita o mesmo fato em dois níveis. Cada nível diz algo que os outros não dizem.",
    "  • " + RECEITA_ESCOPO_NOTA,
    "",
    "TOM: cirúrgico, executivo, DENSO. É legenda de diagrama, não parágrafo. Corte artigo, adjetivo e qualquer preâmbulo.",
    "",
    "Chame a tool `submit_arvore_problema` com os três níveis.",
  ].join("\n");
}

/**
 * Etapa 4: escreve a Árvore de Problema do pilar principal e persiste como
 * artifact `arvore_problema` — o mesmo que o editor manual da Fase 3 usa.
 *
 * Roda no mesmo background da etapa 3, depois dela, e com a mesma política:
 * falha aqui é NÃO-FATAL, sinais e matriz já estão gravados.
 *
 * Duas guardas importam:
 *   - sem `pilar_principal` (ciclo travado ou decisão em aberto) não há árvore
 *     pra escrever, e a seção corretamente não renderiza;
 *   - a IA grava `status: "approved"`. O editor manual grava draft/review/
 *     signed. Se o artifact existente não estiver em "approved", o consultor
 *     assumiu a autoria e nós não sobrescrevemos.
 */
async function runArvoreProblema(opts: {
  apiKey: string;
  admin: AdminClient;
  evidencia: Evidencia;
  cycleId: string;
  empresaNome: string;
  createdBy: string | null;
  matriz: MatrizResult;
  matrizComputedAt: string | null;
  interviewPackage: string;
}): Promise<void> {
  const {
    apiKey, admin, evidencia, cycleId, empresaNome, createdBy,
    matriz, matrizComputedAt, interviewPackage,
  } = opts;

  try {
    if (!createdBy) {
      log.warn("arvore_skipped_no_author", { cycleId });
      return;
    }
    const principal = matriz.pilar_principal;
    if (!principal) {
      log.info("arvore_skipped_sem_principal", {
        cycleId,
        travado: matriz.travado,
      });
      return;
    }

    // Trabalho humano manda. O editor salva em draft/review/signed; só
    // "approved" (ou artifact inexistente) é território da IA.
    const { data: existing } = await admin
      .schema("core")
      .from("artifacts")
      .select("id, status")
      .eq("cycle_id", cycleId)
      .eq("artifact_type", "arvore_problema")
      .maybeSingle();
    const existingRow = existing as { id: string; status: string } | null;
    if (existingRow && existingRow.status !== "approved") {
      log.info("arvore_skipped_editada_por_humano", {
        cycleId,
        status: existingRow.status,
      });
      return;
    }

    const userMessage = [
      `Empresa: ${empresaNome}`,
      `Pilar principal (o sintoma é DELE): ${PILAR_LABELS[principal]}`,
      "",
      "━━━ DECISÃO JÁ TOMADA (não altere) ━━━",
      JSON.stringify(
        {
          pilar_principal: matriz.pilar_principal,
          pilar_secundario: matriz.pilar_secundario,
          travado: matriz.travado,
          indice_classificacao: matriz.indice_classificacao,
        },
        null,
        2,
      ),
      "",
      `━━━ EVIDÊNCIA DE ${PILAR_LABELS[principal].toUpperCase()} (base do sintoma e da estrutura) ━━━`,
      JSON.stringify(
        {
          evidencia_do_pilar: evidencia.porPilar.get(principal) ?? [],
          documentos_do_pilar: evidencia.documentos
            .filter((d) => d.pilar === principal)
            .slice(0, 5)
            .map((d) => ({
              documento: d.label,
              feedback_consultor: d.feedback_consultor,
              notas_cliente: d.notas_cliente,
            })),
        },
        null,
        2,
      ),
      "",
      "━━━ EVIDÊNCIA DOS DEMAIS PILARES (a causa raiz pode estar aqui) ━━━",
      JSON.stringify(
        Object.fromEntries(
          PILARES.filter((p) => p !== principal).map((p) => [
            PILAR_LABELS[p],
            evidencia.porPilar.get(p) ?? [],
          ]),
        ),
        null,
        2,
      ),
      "",
      "━━━ EVIDÊNCIA DAS ENTREVISTAS ━━━",
      interviewPackage.length > EVIDENCIA_MAX_CHARS
        ? `${interviewPackage.slice(0, EVIDENCIA_MAX_CHARS)}\n\n[…evidência truncada…]`
        : interviewPackage,
    ].join("\n");

    // `$refStrategy: "none"` é obrigatório aqui: os três níveis compartilham o
    // NivelSchema e, no modo padrão, o zod-to-json-schema troca as repetições
    // por `$ref: "#/definitions/Arvore/properties/sintoma"`. Como mandamos só
    // o `definitions.Arvore` como raiz do input_schema, esses refs ficam
    // pendurados no vazio e o modelo devolve `estrutura`/`causa_raiz` sem
    // forma. Inline resolve.
    const aSchema = zodToJsonSchema(ArvoreSchema, {
      name: "Arvore",
      $refStrategy: "none",
    }) as Record<string, unknown>;
    const aResolved =
      (aSchema.definitions as Record<string, unknown>)?.Arvore ?? aSchema;

    const result = await callAnthropicTool<ArvoreOutput>({
      apiKey,
      model: MODEL,
      system: buildArvorePrompt(principal),
      messages: [{ role: "user", content: userMessage }],
      tool: {
        name: "submit_arvore_problema",
        description:
          "Submete a Árvore de Problema do pilar principal: sintoma observado, estrutura comprometida que o produz e causa raiz que o dissolve.",
        input_schema: aResolved as Record<string, unknown>,
      },
      // Legenda de diagrama: ~120 palavras no total. 1200 sobra.
      maxTokens: 1200,
      timeoutMs: 90_000,
    });

    if (!result.ok || !result.parsed) {
      log.warn("arvore_ai_failed", {
        cycleId,
        detail: result.ok ? "empty" : result.detail,
      });
      return;
    }

    // Valida a forma antes de usar: sem isto um output torto vira um
    // "Cannot read properties of undefined" no catch, que não diz nada.
    const validated = ArvoreSchema.safeParse(result.parsed);
    if (!validated.success) {
      log.warn("arvore_ai_shape_invalid", {
        cycleId,
        issues: validated.error.issues.slice(0, 4).map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      });
      return;
    }

    const a = validated.data;
    const content = {
      version: 1,
      generated_at: new Date().toISOString(),
      model: MODEL,
      /** Qual cálculo da matriz esta árvore explica — a UI compara pra detectar texto velho. */
      matriz_computed_at: matrizComputedAt,
      nodes: [
        {
          // Determinístico: regerar substitui o nó em vez de duplicá-lo.
          id: `ai-${principal}`,
          pilar: principal,
          sintoma_titulo: semTravessao(a.sintoma.titulo),
          sintoma: semTravessao(a.sintoma.texto),
          estrutura_titulo: semTravessao(a.estrutura.titulo),
          estrutura: semTravessao(a.estrutura.texto),
          causa_raiz_titulo: semTravessao(a.causa_raiz.titulo),
          causa_raiz: semTravessao(a.causa_raiz.texto),
        },
      ],
      notas: "",
    };

    const base = {
      cycle_id: cycleId,
      fase: "priorizacao",
      artifact_type: "arvore_problema",
      title: "Árvore de Problema",
      content,
      status: "approved",
    };

    if (existingRow) {
      await admin
        .schema("core")
        .from("artifacts")
        .update(base)
        .eq("id", existingRow.id);
    } else {
      await admin
        .schema("core")
        .from("artifacts")
        .insert({ ...base, created_by: createdBy });
    }

    log.info("arvore_persisted", { cycleId, pilar: principal });
  } catch (err) {
    log.warn("arvore_failed", {
      cycleId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * As duas etapas de texto, em série, com a evidência carregada uma vez só.
 *
 * Cada uma tem seu próprio try/catch: a árvore falhar não pode custar a
 * justificativa, e vice-versa.
 */
async function runNarrativas(opts: {
  apiKey: string;
  cycleId: string;
  cycleNumber: number | null;
  empresaNome: string;
  createdBy: string | null;
  signals: SignalsOutput;
  matriz: MatrizResult;
  matrizComputedAt: string | null;
  interviewPackage: string;
}): Promise<void> {
  // Cliente próprio: a tarefa roda depois da resposta (waitUntil), então não
  // divide estado com o handler.
  const admin = adminClient();
  const evidencia = await loadEvidencia(admin, opts.cycleId);

  await runJustificativa({ ...opts, admin, evidencia });
  await runArvoreProblema({ ...opts, admin, evidencia });
}

// ───────────────────────────── Handler ─────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();

  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;
    if (!isAuthorized(token)) return json({ error: "Unauthorized" }, 401);

    const body = (await req.json().catch(() => ({}))) as {
      cycle_id?: string;
      /** Regenera SÓ os textos (justificativa + síntese + árvore de problema)
       * a partir da matriz já gravada, sem re-derivar sinais nem recomputar a
       * decisão. */
      justificativa_only?: boolean;
    };
    const cycleId = body.cycle_id;
    if (!cycleId) return json({ error: "cycle_id is required" }, 400);

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      log.error("missing_anthropic_api_key");
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // 1. Carrega cycle pra pegar engagement
    const { data: cycle, error: cycleErr } = await admin
      .schema("core")
      .from("cycles")
      .select("id, engagement_id, cycle_number, cs_user_id")
      .eq("id", cycleId)
      .maybeSingle();
    if (cycleErr || !cycle) {
      log.error("cycle_not_found", { cycleId, error: cycleErr?.message });
      return json({ error: "Cycle not found" }, 404);
    }

    // 2. Carrega meetings extraidas do ciclo
    const { data: meetings, error: mErr } = await admin
      .schema("core")
      .from("meetings")
      .select("id, kind, pilar, leader_contact_id, extraction, extracted_at, extraction_status, consultant_user_id")
      .eq("cycle_id", cycleId)
      .eq("extraction_status", "ready");
    if (mErr) {
      return json({ error: `Failed to load meetings: ${mErr.message}` }, 500);
    }
    const rows = (meetings ?? []) as MeetingRow[];
    const donoMeeting = rows.find((r) => r.kind === "entrevista_dono");
    const liderMeetings = rows.filter((r) => r.kind === "entrevista_lider");

    if (!donoMeeting && liderMeetings.length === 0) {
      return json(
        { error: "Nenhuma entrevista extraída pra esse ciclo." },
        400,
      );
    }

    // 3. Carrega leader_contacts pra dar nome/cargo aos líderes
    const contactIds = liderMeetings
      .map((m) => m.leader_contact_id)
      .filter((id): id is string => !!id);
    let contactsById = new Map<string, LeaderContact>();
    if (contactIds.length > 0) {
      const { data: contacts } = await admin
        .schema("core")
        .from("leader_contacts")
        .select("id, full_name, cargo")
        .in("id", contactIds);
      contactsById = new Map(
        (contacts ?? []).map((c) => [c.id as string, c as LeaderContact]),
      );
    }

    // 4. Monta pacote pro Claude
    const interviewPackage = buildInterviewPackage(
      donoMeeting,
      liderMeetings,
      contactsById,
    );

    // ── Caminho curto: só reescrever a justificativa ────────────────
    if (body.justificativa_only) {
      const { data: mRow } = await admin
        .schema("core")
        .from("matriz_decisao")
        .select("*")
        .eq("cycle_id", cycleId)
        .maybeSingle();
      if (!mRow) return json({ error: "Matriz não calculada" }, 400);

      // Sinais reconstruídos da própria matriz: impacto_by_pilar guarda os
      // componentes exatamente como a etapa 1 os emitiu.
      const pilarSignals: Record<string, unknown> = {};
      for (const p of PILARES) {
        const comp = (mRow.impacto_by_pilar as Record<string, { components?: unknown } | null> | null)?.[p]?.components;
        if (comp) pilarSignals[p] = comp;
      }

      const { data: engagementRow } = await admin
        .schema("core")
        .from("engagements")
        .select("company_id")
        .eq("id", cycle.engagement_id)
        .maybeSingle();
      const { data: companyRow } = engagementRow
        ? await admin
          .schema("shared")
          .from("companies")
          .select("name, trading_name")
          .eq("id", (engagementRow as { company_id: string }).company_id)
          .maybeSingle()
        : { data: null };
      const company = companyRow as { name?: string; trading_name?: string } | null;

      await runNarrativas({
        apiKey,
        cycleId,
        cycleNumber: (cycle as { cycle_number?: number }).cycle_number ?? null,
        empresaNome: company?.trading_name || company?.name || "Empresa",
        createdBy:
          donoMeeting?.consultant_user_id ??
          liderMeetings.find((m) => m.consultant_user_id)?.consultant_user_id ??
          (cycle as { cs_user_id?: string | null }).cs_user_id ??
          null,
        signals: { pilarSignals } as unknown as SignalsOutput,
        matriz: mRow as unknown as MatrizResult,
        matrizComputedAt: (mRow.computed_at as string | null) ?? null,
        interviewPackage,
      });

      log.info("justificativa_only_done", { cycleId });
      return json({ success: true, cycle_id: cycleId, justificativa_only: true });
    }

    const systemPrompt = buildSystemPrompt();
    // Feedback do consultor na validação dos documentos + observações do
    // cliente no upload: evidência que as entrevistas não trazem.
    const documentContext = await loadDocumentContext(admin, cycleId);

    const userMessage = [
      `Cycle ID: ${cycleId}`,
      `Engagement ID: ${cycle.engagement_id}`,
      "",
      "Pacote de entrevistas extraídas:",
      "",
      interviewPackage,
      ...(documentContext.length > 0
        ? [
          "",
          "━━━ DOCUMENTOS VALIDADOS (feedback_consultor = o que o consultor observou ao validar; notas_cliente = observação do cliente no upload) ━━━",
          JSON.stringify(documentContext),
        ]
        : []),
    ].join("\n");

    log.info("calling_anthropic", {
      cycleId,
      donoPresent: !!donoMeeting,
      liderCount: liderMeetings.length,
    });

    const schema = zodToJsonSchema(SignalsOutputSchema, "SignalsOutput") as Record<
      string,
      unknown
    >;
    const resolvedSchema = (schema.definitions as Record<string, unknown>)?.SignalsOutput ?? schema;

    const aiResult = await callAnthropicTool<SignalsOutput>({
      apiKey,
      model: MODEL,
      system: comRegrasDeEstilo(systemPrompt),
      messages: [{ role: "user", content: userMessage }],
      tool: {
        name: "submit_signals",
        description:
          "Submete os sinais de decisão CORE (§A4-§A8) derivados das entrevistas: pilarSignals (impacto, dependencia_dono, efeito_dominio, filtro_financeiro) + viabilidade + sustentacao + donoOperador + liderancaReal.",
        input_schema: resolvedSchema as Record<string, unknown>,
      },
      maxTokens: MAX_TOKENS,
      timeoutMs: 55_000,
    });

    if (!aiResult.ok) {
      log.error("ai_call_failed", { cycleId, error: aiResult.detail });
      return json({ error: "AI signal derivation failed", detail: aiResult.detail }, 502);
    }

    const signals = aiResult.parsed;
    if (!signals) {
      return json({ error: "AI returned empty signals" }, 502);
    }

    // 5. Chama core-compute-matriz com os sinais derivados
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const computeResp = await fetch(`${supabaseUrl}/functions/v1/core-compute-matriz`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        cycle_id: cycleId,
        pilarSignals: signals.pilarSignals,
        viabilidade: signals.viabilidade,
        sustentacao: signals.sustentacao,
        donoOperador: signals.donoOperador,
        liderancaReal: signals.liderancaReal,
      }),
    });

    const computeBody = await computeResp.json().catch(() => ({}));
    if (!computeResp.ok) {
      log.error("compute_matriz_failed", {
        cycleId,
        status: computeResp.status,
        body: computeBody,
      });
      return json(
        {
          error: "Signals derived but core-compute-matriz failed",
          computeStatus: computeResp.status,
          computeBody,
          signals,
        },
        502,
      );
    }

    // 6. Etapas 3 e 4 — justificativa por pilar + Síntese Estratégica, depois
    // a Árvore de Problema do pilar principal.
    //
    // Só agora a decisão existe: `computeBody.result` traz pilar_principal /
    // secundário / travado. Quem atribuiu as notas na etapa 1 é quem escreve o
    // argumento aqui — por isso a justificativa cita as notas certas.
    //
    // Roda em background: a etapa 1 já pode gastar ~55s e somar outra chamada em
    // série estoura o wall-clock. `waitUntil` mantém a instância viva depois da
    // resposta; sem ele (dev local sem EdgeRuntime) cai no await direto.
    const matrizResult = (computeBody as { result?: MatrizResult }).result;
    if (matrizResult) {
      const { data: engagementRow } = await admin
        .schema("core")
        .from("engagements")
        .select("company_id")
        .eq("id", cycle.engagement_id)
        .maybeSingle();
      const { data: companyRow } = engagementRow
        ? await admin
          .schema("shared")
          .from("companies")
          .select("name, trading_name")
          .eq("id", (engagementRow as { company_id: string }).company_id)
          .maybeSingle()
        : { data: null };
      const company = companyRow as { name?: string; trading_name?: string } | null;

      const task = runNarrativas({
        apiKey,
        cycleId,
        cycleNumber: (cycle as { cycle_number?: number }).cycle_number ?? null,
        empresaNome: company?.trading_name || company?.name || "Empresa",
        createdBy:
          donoMeeting?.consultant_user_id ??
          liderMeetings.find((m) => m.consultant_user_id)?.consultant_user_id ??
          (cycle as { cs_user_id?: string | null }).cs_user_id ??
          null,
        signals,
        matriz: matrizResult,
        matrizComputedAt:
          (computeBody as { computed_at?: string }).computed_at ?? null,
        interviewPackage,
      });

      const runtime = (globalThis as {
        EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void };
      }).EdgeRuntime;
      if (runtime?.waitUntil) runtime.waitUntil(task);
      else await task;
    }

    log.info("success", {
      cycleId,
      durationMs: performance.now() - t0,
    });
    return json({
      success: true,
      cycle_id: cycleId,
      signals,
      compute: computeBody,
    });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(err), durationMs: performance.now() - t0 });
    await flush();
    return json(
      {
        error: "Erro interno em core-derive-signals",
        detail: err instanceof Error ? err.message : String(err),
      },
      500,
    );
  }
});
