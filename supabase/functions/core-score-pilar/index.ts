/**
 * core-score-pilar
 *
 * Phase 4 of the CORE Diagnostic Pipeline. Reads all interview
 * extractions for a cycle, builds an evidence pack scoped to one pilar,
 * asks the corresponding agent consultant to assign notes 1-5 per
 * subcritério per respondent, persists to core.subcriterio_scores.
 *
 * Payload: { cycle_id: string, pilar: 'receita'|'operacao'|'pessoas'|'gestao'|'financeiro' }
 *
 * Skips when the agent is `paused` (currently only receita) — returns
 * { skipped: true, reason: 'agent paused' } with HTTP 200 so callers
 * can treat it as a clean no-op.
 *
 * Auth: env service_role OR shared cron secret (mirrors the Phase-2
 * functions). UI calls go through the user JWT path of useExtractInterview
 * which already requires staff; this function is meant to be invoked
 * directly by staff scripts or from another edge function.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/parse-ai-json.ts";
import {
  AGENT_PROMPT_BY_PILAR,
  AGENT_STATUS,
  SUBCRITERIOS_BY_PILAR,
  type SubcriterioPilar,
} from "../_shared/core-consultores/index.ts";
import { buildScorePilarSchema } from "../_shared/core-score-pilar-schema.ts";
import { CORE_REF_CALCULO_PROMPT } from "../_shared/core-ref-calculo.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "core-score-pilar";
const log = createLogger(FN);
// Sonnet 4.6 — scoring follows an explicit rubric (CORE_Ref_Calculo §A1
// + the agent's reading rules in docs/core/consultores/<pilar>.md). The
// hard work is in the prompt and the Zod schema (subcritério enum,
// nota 1-5, leader_id constraint). Sonnet is the right tool here.
const MODEL = "claude-sonnet-4-6";
// Worst case: 5 subcritérios × (1 dono + 5 leaders) = 30 score entries,
// each ~150-250 tokens (nota + rationale + confidence). ~7-9k tokens.
// 12k is comfortable headroom without burning budget on Sonnet pricing.
const MAX_TOKENS = 12000;

const VALID_PILARES: SubcriterioPilar[] = ["receita", "operacao", "pessoas", "gestao", "financeiro"];

interface Body {
  cycle_id?: string;
  pilar?: string;
  /** Override the default `AGENT_STATUS.receita === 'paused'` gate. Lets staff
   * score Receita for a single cycle (e.g. a test engagement) without
   * un-pausing the agent globally. Ignored for the other pilares. */
  receitaPaused?: boolean;
}

interface MeetingRow {
  id: string;
  kind: "entrevista_dono" | "entrevista_lider";
  leader_contact_id: string | null;
  extraction: ExtractionShape | null;
  extraction_status: string | null;
}

interface ExtractionShape {
  blocks?: Record<
    string,
    {
      answers?: Record<string, string>;
      subcriterio_assignments?: Record<string, Record<string, string>>;
      inconsistencies?: string[];
      notes?: string;
    }
  >;
  summary?: Record<string, unknown>;
}

interface LeaderContactRow {
  id: string;
  full_name: string;
  cargo: string | null;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isAuthorized(token: string): boolean {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (token === serviceRoleKey) return true;
  const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
  if (cronSecret && token === cronSecret) return true;
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();

  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    if (!token || !isAuthorized(token)) return json({ error: "Unauthorized" }, 401);

    const body = (await req.json().catch(() => ({}))) as Body;
    const { cycle_id, pilar } = body;

    if (!cycle_id) return json({ error: "cycle_id is required" }, 400);
    if (!pilar || !VALID_PILARES.includes(pilar as SubcriterioPilar)) {
      return json({ error: "pilar must be one of " + VALID_PILARES.join(", ") }, 400);
    }
    const pilarKey = pilar as SubcriterioPilar;

    const isPaused =
      pilarKey === "receita"
        ? (body.receitaPaused ?? (AGENT_STATUS.receita === "paused"))
        : AGENT_STATUS[pilarKey] === "paused";
    if (isPaused) {
      log.info("agent_paused", { cycle_id, pilar });
      return json({ skipped: true, reason: "agent paused", pilar });
    }

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      log.error("missing_anthropic_api_key");
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // 1. Gather all interview extractions for this cycle.
    const { data: meetingsRaw, error: meetingsErr } = await admin
      .schema("core")
      .from("meetings")
      .select("id, kind, leader_contact_id, extraction, extraction_status")
      .eq("cycle_id", cycle_id)
      .in("kind", ["entrevista_dono", "entrevista_lider"])
      .eq("extraction_status", "ready");
    if (meetingsErr) {
      log.error("meetings_query_failed", { error: String(meetingsErr) });
      return json({ error: "Failed to load meetings" }, 500);
    }

    const meetings = (meetingsRaw ?? []) as MeetingRow[];
    if (meetings.length === 0) {
      return json({ skipped: true, reason: "no extracted interviews", cycle_id, pilar });
    }

    // 2. Build the leader contact lookup so the prompt + persistence can
    //    refer to leaders by id + cargo.
    const leaderIds = Array.from(
      new Set(
        meetings
          .filter((m) => m.kind === "entrevista_lider" && m.leader_contact_id)
          .map((m) => m.leader_contact_id as string),
      ),
    );
    let leaderById = new Map<string, LeaderContactRow>();
    if (leaderIds.length > 0) {
      const { data: lcs } = await admin
        .schema("core")
        .from("leader_contacts")
        .select("id, full_name, cargo")
        .in("id", leaderIds);
      leaderById = new Map(((lcs ?? []) as LeaderContactRow[]).map((r) => [r.id, r]));
    }

    // 3. Build the evidence pack — only the answers + subcriterio_assignments
    //    that touch this pilar's subcritérios. Includes the question id so
    //    the agent can cross-reference, and the respondent metadata.
    const allowedSubs = new Set(SUBCRITERIOS_BY_PILAR[pilarKey]);
    type Evidence = {
      respondent_kind: "dono" | "leader";
      respondent_id: string | null;
      respondent_name?: string;
      respondent_cargo?: string | null;
      block_id: string;
      question_id: string;
      answer?: string;
      subcriterios: Record<string, string>;
    };
    const evidencePack: Evidence[] = [];

    for (const m of meetings) {
      const ex = m.extraction;
      if (!ex?.blocks) continue;
      const isDono = m.kind === "entrevista_dono";
      const leader = !isDono && m.leader_contact_id
        ? leaderById.get(m.leader_contact_id)
        : undefined;
      for (const [blockId, block] of Object.entries(ex.blocks)) {
        const assignments = block?.subcriterio_assignments ?? {};
        const answers = block?.answers ?? {};
        // Take only questions whose subcriterio_assignments mention a
        // subcritério belonging to this pilar.
        for (const [questionId, perQ] of Object.entries(assignments)) {
          const matching: Record<string, string> = {};
          for (const [sub, evText] of Object.entries(perQ)) {
            if (allowedSubs.has(sub)) matching[sub] = evText;
          }
          if (Object.keys(matching).length === 0) continue;
          evidencePack.push({
            respondent_kind: isDono ? "dono" : "leader",
            respondent_id: isDono ? null : m.leader_contact_id ?? null,
            respondent_name: leader?.full_name,
            respondent_cargo: leader?.cargo,
            block_id: blockId,
            question_id: questionId,
            answer: answers[questionId],
            subcriterios: matching,
          });
        }
      }
    }

    if (evidencePack.length === 0) {
      log.info("no_evidence_for_pilar", { cycle_id, pilar });
      return json({ skipped: true, reason: "no subcriterio evidence", cycle_id, pilar });
    }

    // 4. Call the agent via Anthropic tool calling. The schema enumerates
    //    exactly the valid subcritérios + leader_ids for this cycle, so
    //    the model can't return invented subcritérios or wrong leader ids.
    const systemPrompt = buildSystemPrompt(pilarKey);
    const userMessage = buildUserMessage(pilarKey, evidencePack);

    const zodSchema = buildScorePilarSchema(pilarKey, { validLeaderIds: leaderIds });
    // zodToJsonSchema's parameter type from esm.sh expects a slightly
    // different ZodEffects shape than the one our local zod produces;
    // it's a versioning artifact, not a real issue. Cast to bypass.
    // deno-lint-ignore no-explicit-any
    const inputSchema = zodToJsonSchema(zodSchema as any, {
      name: "ScorePilarInput",
      $refStrategy: "none",
    });
    const resolvedInputSchema =
      (inputSchema as { definitions?: Record<string, unknown> }).definitions
        ?.ScorePilarInput ?? inputSchema;

    interface AgentScore {
      subcriterio: string;
      respondent_kind: "dono" | "leader";
      respondent_id: string | null;
      nota: number;
      rationale: string;
      confidence: "high" | "medium" | "low";
    }
    const aiResult = await callAnthropicTool<{ scores: AgentScore[] }>({
      apiKey,
      model: MODEL,
      system: comRegrasDeEstilo(systemPrompt),
      messages: [{ role: "user", content: userMessage }],
      tool: {
        name: "submit_scores",
        description:
          "Submete as notas 1-5 por (subcritério, respondente) com rationale e confidence. O schema enumera os subcritérios válidos para este pilar + os leader_ids deste ciclo.",
        input_schema: resolvedInputSchema as Record<string, unknown>,
      },
      maxTokens: MAX_TOKENS,
      timeoutMs: 55_000,
    });

    if (!aiResult.ok) {
      log.error("ai_call_failed", { cycle_id, pilar, error: aiResult.detail });
      return json({ error: "AI scoring failed", detail: aiResult.detail }, 502);
    }

    const parsed = aiResult.parsed;
    if (!parsed?.scores || !Array.isArray(parsed.scores) || parsed.scores.length === 0) {
      log.warn("agent_returned_no_scores", { cycle_id, pilar });
      return json({ ok: true, persisted: 0, message: "No scores returned" });
    }

    // The schema guarantees: subcriterio is one of the pilar's 5, nota is
    // int 1-5, leader respondent_id is in the cycle's leader set, confidence
    // is one of the enum values. Just map to row shape and enforce the
    // dono → respondent_id=null invariant (the schema permits any leader_id
    // even for dono respondent_kind; we normalize here).
    type ScoreRow = {
      cycle_id: string;
      pilar: SubcriterioPilar;
      subcriterio: string;
      respondent_kind: "dono" | "leader";
      respondent_id: string | null;
      nota: number;
      rationale: string | null;
      confidence: "high" | "medium" | "low";
      scored_by_model: string;
    };
    const rows: ScoreRow[] = parsed.scores.map((s) => ({
      cycle_id,
      pilar: pilarKey,
      subcriterio: s.subcriterio,
      respondent_kind: s.respondent_kind,
      respondent_id: s.respondent_kind === "dono" ? null : s.respondent_id,
      nota: s.nota,
      rationale: s.rationale?.trim() || null,
      confidence: s.confidence,
      scored_by_model: MODEL,
    }));

    if (rows.length === 0) {
      log.warn("agent_returned_no_valid_scores", { cycle_id, pilar });
      return json({ ok: true, persisted: 0, message: "No valid scores returned" });
    }

    // Replace, don't accumulate. The old upsert couldn't dedup the dono row
    // (respondent_id IS NULL, and NULLs are DISTINCT in the unique index), so
    // every re-scoring INSERTed a fresh dono row and the aggregate averaged
    // stale duplicates. Delete this pilar's narrative (dono+leader) rows, then
    // insert fresh. Document rows (from core-analyze-document) are managed
    // separately and left intact.
    const { error: delErr } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .delete()
      .eq("cycle_id", cycle_id)
      .eq("pilar", pilarKey)
      .in("respondent_kind", ["dono", "leader"]);
    if (delErr) {
      log.error("delete_stale_failed", { cycle_id, pilar, error: String(delErr) });
      return json({ error: "Persistence failed (delete)", detail: String(delErr) }, 500);
    }

    const { error: insErr } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .insert(rows);
    if (insErr) {
      log.error("insert_failed", { cycle_id, pilar, error: String(insErr) });
      return json({ error: "Persistence failed", detail: String(insErr) }, 500);
    }

    log.info("scored", {
      cycle_id,
      pilar,
      evidenceItems: evidencePack.length,
      persisted: rows.length,
      durationMs: performance.now() - t0,
    });

    return json({ ok: true, pilar, persisted: rows.length, rows });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Internal error scoring pilar" }, 500);
  }
});

// ───────────────────────────── Prompt builders ─────────────────────────────

function buildSystemPrompt(pilar: SubcriterioPilar): string {
  const agentPrompt = AGENT_PROMPT_BY_PILAR[pilar];
  const subs = SUBCRITERIOS_BY_PILAR[pilar];
  return [
    agentPrompt,
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "REFERÊNCIA CANÔNICA — CORE_Ref_Calculo.md",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    CORE_REF_CALCULO_PROMPT,
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "TAREFA — Pontuação por subcritério",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    `Você está pontuando o pilar **${pilar}**. Os 5 subcritérios canônicos são:`,
    ...subs.map((s) => `  • ${s}`),
    "",
    "Receberá um pacote de evidências da entrevista (dono + líderes do setor) já mapeadas por subcritério. Cada item tem o trecho extraído da entrevista + a resposta completa da pergunta para contexto.",
    "",
    "Para CADA combinação (subcritério, respondente) com pelo menos uma evidência, atribua nota inteira 1-5 conforme a escala CORE:",
    "  1 — Crítico: inexistente ou desestruturado",
    "  2 — Baixo: existe de forma informal, alta dependência do dono",
    "  3 — Médio: funciona parcialmente, sem consistência ou indicadores",
    "  4 — Bom: estruturado, com indicadores e responsáveis",
    "  5 — Alta performance: maduro, previsível, escalável",
    "",
    "Regras de leitura (CORE_Ref_Calculo §B3-B5):",
    "  • Vale o que a empresa FAZ, MEDE e CONTROLA — não o que declara.",
    "  • Em conflito entre narrativa e dado, o DADO MANDA.",
    "  • Confidence='low' quando a evidência é vaga ou só percepção; 'medium' quando há descrição clara mas sem números/processo; 'high' quando há prática + medição + responsável definidos.",
    "  • Se um subcritério não tem evidência de um respondente, não invente — omita a entrada do array.",
    "",
    "Chame a tool `submit_scores` com o array de notas. O schema da tool enumera exatamente os subcritérios e os leader_ids válidos — siga rigorosamente.",
  ].join("\n");
}

function buildUserMessage(
  pilar: SubcriterioPilar,
  evidence: Array<{
    respondent_kind: "dono" | "leader";
    respondent_id: string | null;
    respondent_name?: string;
    respondent_cargo?: string | null;
    block_id: string;
    question_id: string;
    answer?: string;
    subcriterios: Record<string, string>;
  }>,
): string {
  // Group by respondent to make the agent's job easier.
  const byRespondent = new Map<string, typeof evidence>();
  for (const ev of evidence) {
    const key = ev.respondent_kind === "dono" ? "dono:_" : `leader:${ev.respondent_id}`;
    const list = byRespondent.get(key) ?? [];
    list.push(ev);
    byRespondent.set(key, list);
  }

  const sections: string[] = [];
  for (const [key, items] of byRespondent.entries()) {
    const first = items[0];
    let header: string;
    if (first.respondent_kind === "dono") {
      header = "═══ DONO ═══";
    } else {
      const name = first.respondent_name ?? "líder";
      const cargo = first.respondent_cargo ?? "?";
      header = `═══ LÍDER — ${name} (cargo: ${cargo}, id: ${first.respondent_id}) ═══`;
    }
    sections.push(header);
    for (const ev of items) {
      sections.push(`[bloco ${ev.block_id} / pergunta ${ev.question_id}]`);
      if (ev.answer) sections.push(`Resposta completa: ${ev.answer}`);
      for (const [sub, evText] of Object.entries(ev.subcriterios)) {
        sections.push(`  • subcrit=${sub}: ${evText}`);
      }
      sections.push("");
    }
  }

  return [
    `Pilar a pontuar: ${pilar}`,
    "",
    `Pacote de evidências do ciclo (${evidence.length} itens):`,
    "",
    ...sections,
  ].join("\n");
}
