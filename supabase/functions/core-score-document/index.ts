/**
 * core-score-document
 *
 * Consultant document scoring — the HUMAN counterpart to the (unused) AI
 * `core-analyze-document`. When a consultant approves an onboarding
 * document, they assign notas 1-5 per subcritério (the ones the document
 * actually proves). This fn persists them to `core.subcriterio_scores` with
 * `respondent_kind='document'` and `scored_by_model=NULL` (human-authored),
 * then chains `core-compute-matriz` so the maturity calculus updates.
 *
 * Per `docs/core/calculo.md` §B4-B5, document notas OUTRANK the narrative
 * (dono + leader) at aggregation time — see `aggregateSubcriterio` in
 * `_shared/core-matriz.ts` — and Financeiro só fica robusto com documentos.
 *
 * Body: { document_id: string, scores: Array<{ subcriterio, nota, rationale? }> }
 * Auth: a user JWT that resolves to internal staff. The write runs as
 *       service_role (bypasses RLS), so staff enforcement lives HERE — the
 *       `authenticated` role only has SELECT on core.subcriterio_scores.
 *
 * Flow:
 *   1. Auth: getUser(token) → is_internal_staff.
 *   2. Load document → derive pilar from slot; resolve cycle_id.
 *   3. Validate each subcritério ∈ pilar's set and nota ∈ 1..5.
 *   4. Replace this document's rows (delete-all-then-insert) so un-scoring
 *      a subcritério on re-validation removes its stale row.
 *   5. Kick core-compute-matriz.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  ONBOARDING_SLOT_LOOKUP,
  type CorePilar,
} from "../_shared/core-onboarding-slots.ts";

const FN = "core-score-document";
const log = createLogger(FN);

// Subcritérios válidos por pilar — espelha SUBCRITERIOS_BY_PILAR em
// `src/lib/core-methodology.ts` (§A2). Manter em sync.
const SUBCRITERIOS_BY_PILAR: Record<CorePilar, readonly string[]> = {
  receita: ["previsibilidade", "conversao", "canal", "ticket", "expansao"],
  operacao: ["padronizacao", "eficiencia", "qualidade", "capacidade", "gargalos"],
  pessoas: ["lideranca", "clareza", "cultura", "produtividade", "retencao"],
  gestao: ["kpis", "rotina", "decisao", "accountability", "estrategia"],
  financeiro: ["margem", "caixa", "precificacao", "separacao", "leitura"],
};

interface DocumentRow {
  id: string;
  engagement_id: string;
  cycle_id: string | null;
  slot: string;
}

interface CycleRow {
  id: string;
  engagement_id: string;
}

interface ScoreInput {
  subcriterio?: string;
  nota?: number;
  rationale?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();
  let documentId: string | undefined;

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    // 1. Auth — must resolve to internal staff. The insert below is
    // service_role (bypasses RLS), so the staff gate lives here.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) return json({ error: "Invalid token" }, 401);
    const { data: isStaff } = await admin.rpc("is_internal_staff", {
      _user_id: userRes.user.id,
    });
    if (isStaff !== true) return json({ error: "Staff only" }, 403);

    const body = (await req.json().catch(() => ({}))) as {
      document_id?: string;
      scores?: ScoreInput[];
    };
    documentId = body.document_id;
    if (!documentId) return json({ error: "document_id is required" }, 400);
    const rawScores = Array.isArray(body.scores) ? body.scores : [];

    // 2. Load document → pilar from slot.
    const { data: doc, error: docErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("id, engagement_id, cycle_id, slot")
      .eq("id", documentId)
      .single<DocumentRow>();
    if (docErr || !doc) return json({ error: "Documento não encontrado" }, 404);

    const slot = ONBOARDING_SLOT_LOOKUP[doc.slot];
    if (!slot) return json({ error: `Slot desconhecido: ${doc.slot}` }, 400);
    const pilar = slot.pilar;
    const validSubs = SUBCRITERIOS_BY_PILAR[pilar];

    // Resolve cycle_id — older uploads may have null cycle_id, infer from
    // the engagement's most recent cycle in that case.
    let cycleId = doc.cycle_id;
    if (!cycleId) {
      const { data: cycle } = await admin
        .schema("core")
        .from("cycles")
        .select("id, engagement_id")
        .eq("engagement_id", doc.engagement_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<CycleRow>();
      cycleId = cycle?.id ?? null;
    }
    if (!cycleId) return json({ error: "Sem ciclo ativo para este documento" }, 400);

    // 3. Validate + dedupe (last wins) → rows.
    const bySub = new Map<string, { nota: number; rationale: string | null }>();
    for (const s of rawScores) {
      const sub = String(s.subcriterio ?? "");
      const nota = Number(s.nota);
      if (!validSubs.includes(sub)) {
        return json({ error: `Subcritério inválido para ${pilar}: ${sub || "(vazio)"}` }, 400);
      }
      if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
        return json({ error: `Nota inválida (1-5) para ${sub}: ${String(s.nota)}` }, 400);
      }
      bySub.set(sub, { nota, rationale: s.rationale?.trim() || null });
    }
    if (bySub.size === 0) return json({ error: "Nenhuma nota informada." }, 400);

    const rows = [...bySub.entries()].map(([subcriterio, v]) => ({
      cycle_id: cycleId,
      pilar,
      subcriterio,
      respondent_kind: "document" as const,
      respondent_id: documentId,
      nota: v.nota,
      rationale: v.rationale,
      confidence: "high" as const,
      scored_by_model: null,
    }));

    // 4. Replace this document's rows: delete-all-then-insert (same pattern as
    // core-score-pilar). A subcritério the consultant cleared on re-validation
    // simply isn't re-inserted, so its stale evidence row disappears.
    const { error: delErr } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .delete()
      .eq("cycle_id", cycleId)
      .eq("respondent_kind", "document")
      .eq("respondent_id", documentId);
    if (delErr) {
      log.error("delete_failed", { documentId, error: String(delErr) });
      return json({ error: "Persistence failed", detail: String(delErr) }, 500);
    }
    const { error: insErr } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .insert(rows);
    if (insErr) {
      log.error("insert_failed", { documentId, error: String(insErr) });
      return json({ error: "Persistence failed", detail: String(insErr) }, 500);
    }

    log.info("scored", {
      documentId,
      pilar,
      slot: slot.id,
      persisted: rows.length,
      durationMs: performance.now() - t0,
    });

    // 5. Chain compute-matriz so the matriz row picks up the new evidence.
    kickComputeMatriz(cycleId);

    return json({ ok: true, document_id: documentId, pilar, persisted: rows.length });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(err), documentId, durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Erro interno ao pontuar o documento. Tente novamente." }, 500);
  }
});

/** Fire-and-forget: kick core-compute-matriz so the matriz aggregates the
 * new document evidence immediately. Mirrors core-analyze-document. */
function kickComputeMatriz(cycleId: string): void {
  const url = `${Deno.env.get("SUPABASE_URL")!}/functions/v1/core-compute-matriz`;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const task = fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ cycle_id: cycleId }),
  })
    .then(async (resp) => {
      if (!resp.ok) {
        const b = await resp.text().catch(() => "");
        log.warn("auto_compute_non_2xx", { cycleId, status: resp.status, body: b.slice(0, 300) });
      } else {
        log.info("auto_compute_fired", { cycleId });
      }
    })
    .catch((err) => {
      log.warn("auto_compute_invoke_failed", {
        cycleId,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(task);
}
