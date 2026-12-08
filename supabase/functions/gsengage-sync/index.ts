// gsengage-sync
//
// Periodic job (pg_cron) that bridges Clint → GS Engage (AI SDR):
//
//   1. PUSH     — new deals in the Clint IA GROWTH origin are created as leads
//                 in a GS Engage cadence, starting a prospection.
//   2. PROGRESS — polls the two GS signals that have NO webhook (an inbound
//                 reply, and the EXHAUSTED terminal state) and mirrors them
//                 onto the Clint card.
//
// Everything GS *does* emit a webhook for is handled by gsengage-webhook.
//
// Deliberately separate from clint-poll. That function feeds the comercial
// WhatsApp group and shares one send budget across its work; folding GS pushes
// into it would let a GS Engage outage throttle WhatsApp lead delivery. The
// cost of separation is one extra Clint read per tick.
//
// Cursor: gsengage_sync_state.last_seen_created_at + seen_deal_ids, identical
// in shape to clint_sync_state. Idempotency gate: the gsengage_synced_leads
// primary key (one row per Clint deal).

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import {
  ClintDealRef,
  normalizeStageLabel,
  ClintStage,
  getContact,
  getDeal,
  getOrigin,
  listDealsByOrigin,
  listLostStatuses,
  resolveStageByLabel,
  updateDeal,
} from "../_shared/clint.ts";
import type { GsProspectionStatus } from "../_shared/gsengage.ts";
import {
  listProspectionsByStatus,
  listRoutines,
  listThreads,
  pushLeadToRoutine,
} from "../_shared/gsengage.ts";
import {
  IA_GROWTH_ORIGIN_ID,
  LOST_REASON_EXHAUSTED,
  mapDealToGsLead,
  matchLostStatus,
  resolveRoutineForDeal,
  ORIGIN_ROUTINES,
  shouldAdvance,
  STAGE,
} from "../_shared/gsengage-mapping.ts";

const log = createLogger("gsengage-sync");

const PAGE_SIZE = 200;
const MAX_PAGES = 5;
// GS Engage allows 100 writes/min. A Clint bulk import has been observed at
// 224 deals in a 3-minute window, so cap pushes per tick and let the overflow
// sit behind the cursor for the next run rather than tripping a 429 mid-batch.
const MAX_PUSHES_PER_RUN = 20;
const MAX_RETRY_ATTEMPTS = 50;
const STALE_LOCK_MINUTES = 3;
// Bound the progress phase so a large pipeline can't blow the read budget.
const PROGRESS_SCAN_LIMIT = 200;

interface SyncState {
  last_seen_created_at: string;
  seen_deal_ids: string[];
}

interface SyncedRow {
  clint_deal_id: string;
  gs_lead_id: string | null;
  gs_prospection_id: string | null;
  current_stage_order: number;
  attempts: number;
}

// These tables aren't in the generated Database types, so the client stays
// deliberately untyped — otherwise every .update() infers `never`.
function adminClient(url: string, key: string) {
  // deno-lint-ignore no-explicit-any
  return createClient<any, any, any>(url, key);
}
type Supabase = ReturnType<typeof adminClient>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** GS returns some payloads bare and some wrapped in `{ data: ... }`. */
function unwrap<T>(payload: unknown): T | null {
  if (!payload || typeof payload !== "object") return null;
  const rec = payload as Record<string, unknown>;
  const inner = rec.data;
  if (inner && typeof inner === "object") return inner as T;
  return rec as T;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const clintApiKey = Deno.env.get("CLINT_API_KEY");
  const gsApiKey = Deno.env.get("GSENGAGE_API_KEY");
  const cronSecret = Deno.env.get("GSENGAGE_SYNC_CRON_SECRET");
  // Optional: pin the prospection owner when the cadence has auto-distribution
  // off. Without either, GS links the lead but starts no prospection.
  const responsibleId = Deno.env.get("GSENGAGE_RESPONSIBLE_ID") || undefined;

  if (!supabaseUrl || !supabaseKey) {
    log.error("missing Supabase env");
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }
  if (!clintApiKey || !gsApiKey) {
    log.error("missing API key", { clint: !!clintApiKey, gsengage: !!gsApiKey });
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  // pg_cron sends this secret as a bearer.
  //
  // Fails CLOSED when unset — deliberately unlike clint-poll, which skips the
  // check in that case. This endpoint runs with verify_jwt = false, so it is
  // publicly reachable, and triggering it pushes real leads into an AI cadence
  // and burns GS rate limit. An unauthenticated trigger is not an acceptable
  // default. For local dev set it in supabase/functions/.env.local.
  if (!cronSecret) {
    log.error("GSENGAGE_SYNC_CRON_SECRET not set — refusing to run");
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }
  const bearer = req.headers.get("authorization");
  const got = bearer?.toLowerCase().startsWith("bearer ") ? bearer.slice(7).trim() : null;
  if (got !== cronSecret) {
    log.warn("unauthorized sync invocation");
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const supabase = adminClient(supabaseUrl, supabaseKey);

  const { data: acquired, error: lockError } = await supabase.rpc(
    "gsengage_sync_acquire",
    { p_stale_minutes: STALE_LOCK_MINUTES },
  );
  if (lockError) {
    log.error("run-lock acquire failed", { error: String(lockError.message ?? lockError) });
    return jsonResponse({ error: "Lock unavailable" }, 500);
  }
  if (!acquired) {
    log.info("another sync is already running — skipping");
    return jsonResponse({ ok: true, skipped: "locked" });
  }

  try {
    return await runSync(supabase, clintApiKey, gsApiKey, responsibleId);
  } finally {
    await supabase.from("gsengage_sync_state").update({ is_running: false }).eq("id", true);
  }
});

async function runSync(
  supabase: Supabase,
  clintApiKey: string,
  gsApiKey: string,
  responsibleId: string | undefined,
): Promise<Response> {
  const { data: state, error: stateError } = await supabase
    .from("gsengage_sync_state")
    .select("last_seen_created_at, seen_deal_ids")
    .eq("id", true)
    .single();
  if (stateError || !state) {
    log.error("failed to load sync state", { error: String(stateError?.message ?? stateError) });
    return jsonResponse({ error: "Sync state unavailable" }, 500);
  }
  const cursor = state as unknown as SyncState;

  // Stage list for the IA GROWTH pipeline, resolved by label at runtime so a
  // rename in the Clint UI doesn't require a code change (only a label edit).
  const originRes = await getOrigin(clintApiKey, IA_GROWTH_ORIGIN_ID);
  const stages: ClintStage[] = originRes.data?.stages ?? [];
  if (!originRes.ok || stages.length === 0) {
    log.error("could not read IA GROWTH stages", {
      error: originRes.error ?? originRes.raw ?? `http ${originRes.status}`,
    });
    return jsonResponse({ error: "Clint origin unavailable" }, 503);
  }

  // Preflight the target cadences. A DELETED cadence still reports
  // status "ACTIVE", so deletedAt is the only reliable signal — and pushing
  // into one fails per-lead ("A cadência informada foi deletada"), which
  // silently burns a whole batch against the rate limit before anyone notices.
  // Cadences do get deleted and recreated under us: that is exactly how
  // "Cadência Vanguard" vanished mid-run on 2026-07-31.
  const routinesRes = await listRoutines(gsApiKey);

  // Live cadences only, keyed by normalized name. Deleted ones are excluded
  // here so nothing downstream can route to them — they still report
  // status "ACTIVE", so deletedAt is the only honest signal.
  const liveRoutinesByName = new Map<string, string[]>();
  for (const r of routinesRes.data ?? []) {
    if (r.deletedAt || !r.id || !r.name) continue;
    const key = normalizeStageLabel(r.name);
    liveRoutinesByName.set(key, [...(liveRoutinesByName.get(key) ?? []), r.id]);
  }

  if (routinesRes.ok) {
    const byId = new Map((routinesRes.data ?? []).map((r) => [r.id ?? "", r]));
    const dead: string[] = [];
    for (const routineId of new Set(Object.values(ORIGIN_ROUTINES))) {
      const r = byId.get(routineId);
      if (!r) dead.push(`${routineId}(missing)`);
      else if (r.deletedAt) dead.push(`${routineId}(deleted ${r.deletedAt})`);
    }
    if (dead.length > 0) {
      log.error("target cadence unusable — refusing to push", {
        cadences: dead,
        hint: "update ORIGIN_ROUTINES in _shared/gsengage-mapping.ts",
      });
      await supabase.from("gsengage_sync_state").update({
        last_run_at: new Date().toISOString(),
        last_run_status: "error",
        last_run_error: `cadence unusable: ${dead.join(", ")}`,
      }).eq("id", true);
      return jsonResponse({ success: false, error: "cadence unusable", cadences: dead }, 200);
    }
  }

  let budget = MAX_PUSHES_PER_RUN;
  let rateLimited = false;

  // --- 1. Retry pass -------------------------------------------------------
  // Rows left 'pending' (crashed mid-push) or 'failed'. They sit behind the
  // cursor and never resurface in the fresh list, so drive them off the table.
  let retriedOk = 0;
  let retriedFail = 0;
  const { data: retryRows } = await supabase
    .from("gsengage_synced_leads")
    .select("clint_deal_id, attempts")
    .in("outcome", ["pending", "failed"])
    .lt("attempts", MAX_RETRY_ATTEMPTS)
    .order("last_attempt_at", { ascending: true, nullsFirst: true })
    .limit(budget);

  for (const row of (retryRows ?? []) as { clint_deal_id: string; attempts: number }[]) {
    if (budget <= 0 || rateLimited) break;
    const fetched = await getDeal(clintApiKey, row.clint_deal_id);
    const deal = fetched.data ?? null;
    if (!deal) {
      // Deal no longer fetchable (deleted in Clint, or transient). Burn an
      // attempt so it ages out of the retry set instead of looping forever.
      await supabase.from("gsengage_synced_leads").update({
        attempts: row.attempts + 1,
        last_status: "retry_deal_not_found",
        last_attempt_at: new Date().toISOString(),
      }).eq("clint_deal_id", row.clint_deal_id);
      continue;
    }
    const res = await pushOne(supabase, clintApiKey, gsApiKey, deal, row.attempts + 1, responsibleId, liveRoutinesByName);
    budget--;
    if (res === "rate_limited") { rateLimited = true; break; }
    if (res === "ok") retriedOk++; else retriedFail++;
  }

  // --- 2. New pushes -------------------------------------------------------
  let allDeals: ClintDealRef[] = [];
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await listDealsByOrigin(
        clintApiKey, IA_GROWTH_ORIGIN_ID, cursor.last_seen_created_at, page, PAGE_SIZE,
      );
      if (!res.ok) throw new Error(res.error ?? res.raw ?? `http ${res.status}`);
      const batch = res.data ?? [];
      allDeals = allDeals.concat(batch);
      if (batch.length < PAGE_SIZE) break;
    }
  } catch (err) {
    const message = String((err as Error).message ?? err);
    log.error("clint fetch failed", { error: message });
    await supabase.from("gsengage_sync_state").update({
      last_run_at: new Date().toISOString(),
      last_run_status: "error",
      last_run_error: message,
      last_run_processed: 0,
    }).eq("id", true);
    return jsonResponse({ success: false, error: message }, 200);
  }

  const cursorTs = new Date(cursor.last_seen_created_at).getTime();
  const seen = new Set(cursor.seen_deal_ids ?? []);
  const fresh = allDeals
    .filter((d) => {
      const ts = new Date(d.created_at ?? 0).getTime();
      if (ts < cursorTs) return false;
      if (ts === cursorTs && seen.has(d.id)) return false;
      return true;
    })
    .sort((a, b) =>
      new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()
    );

  log.info("polled", { fetched: allDeals.length, fresh: fresh.length, cursor: cursor.last_seen_created_at });

  let pushed = 0;
  let pushFailed = 0;
  let skipped = 0;
  let deferred = 0;
  let newMaxDate = new Date(cursor.last_seen_created_at);
  let newSeenIds = [...seen];

  const advanceCursor = (deal: ClintDealRef) => {
    const d = new Date(deal.created_at ?? 0);
    if (d.getTime() > newMaxDate.getTime()) {
      newMaxDate = d;
      newSeenIds = [deal.id];
    } else if (d.getTime() === newMaxDate.getTime()) {
      newSeenIds.push(deal.id);
    }
  };

  for (let i = 0; i < fresh.length; i++) {
    const deal = fresh[i];
    if (budget <= 0 || rateLimited) {
      deferred = fresh.length - i;
      log.info("push budget reached; deferring rest", { deferred, rate_limited: rateLimited });
      break;
    }

    // Claim first: the PK insert is the dedup gate. 23505 = already handled.
    const { data: claim, error: claimError } = await supabase
      .from("gsengage_synced_leads")
      .insert({
        clint_deal_id: deal.id,
        clint_contact_phone: (deal.contact?.phone ?? "").replace(/\D/g, "") || null,
        outcome: "pending",
      })
      .select("clint_deal_id")
      .maybeSingle();

    if (claimError && claimError.code !== "23505") {
      log.error("claim insert failed", { deal_id: deal.id, error: String(claimError.message ?? claimError) });
      continue;
    }
    if (!claim) {
      advanceCursor(deal);
      continue; // another run already owns it
    }

    const res = await pushOne(supabase, clintApiKey, gsApiKey, deal, 1, responsibleId, liveRoutinesByName);
    advanceCursor(deal);
    if (res === "rate_limited") { rateLimited = true; break; }
    budget--;
    if (res === "ok") pushed++;
    else if (res === "skipped") skipped++;
    else pushFailed++;
  }

  // --- 3. Progress phase ---------------------------------------------------
  const progress = await syncProgress(supabase, clintApiKey, gsApiKey, stages);

  // --- 4. Persist cursor ---------------------------------------------------
  const failures = pushFailed + retriedFail;
  const status = failures === 0
    ? ((deferred > 0 || rateLimited) ? "partial" : "ok")
    : ((pushed + retriedOk) > 0 ? "partial" : "error");

  await supabase.from("gsengage_sync_state").update({
    last_seen_created_at: newMaxDate.toISOString(),
    seen_deal_ids: newSeenIds,
    last_run_at: new Date().toISOString(),
    last_run_status: status,
    last_run_error: failures > 0 ? `${failures} push(es) failed` : null,
    last_run_processed: pushed + retriedOk,
  }).eq("id", true);

  log.info("sync complete", {
    pushed, push_failed: pushFailed, skipped, deferred,
    retried_ok: retriedOk, retried_fail: retriedFail,
    rate_limited: rateLimited, ...progress, status,
  });

  return jsonResponse({
    success: true,
    fetched: allDeals.length,
    pushed,
    push_failed: pushFailed,
    skipped,
    deferred,
    retried_ok: retriedOk,
    retried_fail: retriedFail,
    rate_limited: rateLimited,
    ...progress,
    cursor: newMaxDate.toISOString(),
  });
}

type PushOutcome = "ok" | "failed" | "skipped" | "rate_limited";

/** Maps one Clint deal onto GS and records the result. */
async function pushOne(
  supabase: Supabase,
  clintApiKey: string,
  gsApiKey: string,
  deal: ClintDealRef,
  attempt: number,
  responsibleId: string | undefined,
  liveRoutinesByName: Map<string, string[]>,
): Promise<PushOutcome> {
  const now = new Date().toISOString();

  // Enrich FIRST: the deal payload's contact is slim — `organization` and
  // `fields` live only on GET /contacts/{id}. That response carries both the
  // AI's personalization context AND the `cadencia` field that decides which
  // cadence this lead belongs to, so routing can't be decided before it.
  // One extra read per pushed deal, bounded by MAX_PUSHES_PER_RUN.
  const enriched: ClintDealRef = { ...deal };
  if (deal.contact?.id) {
    const full = await getContact(clintApiKey, deal.contact.id);
    if (full.ok && full.data) {
      enriched.contact = { ...deal.contact, ...full.data };
    } else {
      log.warn("contact enrichment failed; pushing slim payload", {
        deal_id: deal.id,
        error: full.error ?? full.raw ?? `http ${full.status}`,
      });
    }
  }

  // Cadence comes from the contact's `cadencia` field, falling back to the
  // origin map. A value that is set but unresolvable SKIPS rather than falling
  // back — routing a real person into the wrong AI playbook because of a typo
  // is worse than not sending them.
  const route = resolveRoutineForDeal(enriched, liveRoutinesByName);
  const routineId = route.routineId;
  if (!routineId) {
    await supabase.from("gsengage_synced_leads").update({
      outcome: "skipped", last_status: `skipped:${route.reason}`.slice(0, 400),
      attempts: attempt, last_attempt_at: now,
    }).eq("clint_deal_id", deal.id);
    log.warn("no cadence resolved for deal", { deal_id: deal.id, reason: route.reason });
    return "skipped";
  }

  const mapped = mapDealToGsLead(enriched);
  if (!mapped.ok) {
    await supabase.from("gsengage_synced_leads").update({
      outcome: "skipped", last_status: `skipped:${mapped.skip}`,
      attempts: attempt, last_attempt_at: now,
    }).eq("clint_deal_id", deal.id);
    log.info("deal skipped", { deal_id: deal.id, reason: mapped.skip });
    return "skipped";
  }

  const payload = responsibleId ? { ...mapped.lead, responsibleId } : mapped.lead;
  const res = await pushLeadToRoutine(gsApiKey, routineId, payload);

  if (res.status === 429) {
    // Leave the row 'pending' — the retry pass owns it next tick.
    await supabase.from("gsengage_synced_leads").update({
      last_status: `rate_limited:retry_after_${res.retryAfterSeconds}s`,
      attempts: attempt, last_attempt_at: now,
    }).eq("clint_deal_id", deal.id);
    log.warn("gs rate limited", { deal_id: deal.id, retry_after: res.retryAfterSeconds });
    return "rate_limited";
  }

  if (!res.ok) {
    const detail = res.error ?? res.raw ?? `http ${res.status}`;
    await supabase.from("gsengage_synced_leads").update({
      outcome: "failed", last_status: `failed:${detail}`.slice(0, 400),
      attempts: attempt, last_attempt_at: now,
    }).eq("clint_deal_id", deal.id);
    log.error("push failed", { deal_id: deal.id, status: res.status, detail });
    return "failed";
  }

  const lead = unwrap<{ id?: string }>(res.data);
  await supabase.from("gsengage_synced_leads").update({
    outcome: "synced",
    gs_lead_id: lead?.id ?? null,
    // Record HOW it was routed, not just that it worked. At volume this is the
    // only way to tell "field:Formação" apart from "origin_fallback" — i.e.
    // whether lead capture is actually filling `cadencia`, or everything is
    // quietly defaulting to one cadence.
    last_status: `synced:${route.reason}`.slice(0, 400),
    attempts: attempt,
    last_attempt_at: now,
    synced_at: now,
  }).eq("clint_deal_id", deal.id);

  log.info("pushed", {
    deal_id: deal.id, gs_lead_id: lead?.id,
    routine_id: routineId, routed_by: route.reason,
  });
  return "ok";
}

/**
 * Mirrors the two GS signals that have no webhook:
 *   * an inbound reply  → EM CONVERSA
 *   * EXHAUSTED         → deal status LOST
 *
 * Both are fetched in bulk (one read each) rather than per-lead, so the read
 * budget stays flat regardless of pipeline size.
 */
async function syncProgress(
  supabase: Supabase,
  clintApiKey: string,
  gsApiKey: string,
  stages: ClintStage[],
): Promise<{ moved_conversa: number; marked_exhausted: number }> {
  const { data: rows } = await supabase
    .from("gsengage_synced_leads")
    .select("clint_deal_id, gs_lead_id, gs_prospection_id, current_stage_order, attempts")
    .eq("outcome", "synced")
    .not("gs_lead_id", "is", null)
    .limit(PROGRESS_SCAN_LIMIT);

  const tracked = (rows ?? []) as unknown as SyncedRow[];
  if (tracked.length === 0) return { moved_conversa: 0, marked_exhausted: 0 };

  const byLeadId = new Map(tracked.map((r) => [r.gs_lead_id as string, r]));

  let movedConversa = 0;
  let markedExhausted = 0;

  // -- inbound replies → EM CONVERSA
  // GS fires no webhook for an inbound message, so this is the one signal that
  // has to be polled. One unfiltered read covers every lead.
  const conversaStage = resolveStageByLabel(stages, STAGE.EM_CONVERSA);
  if (conversaStage) {
    const threads = await listThreads(gsApiKey, { limit: 100 });
    for (const thread of threads.data ?? []) {
      if (!thread.lastIncomingMessageAt || !thread.lead) continue;
      const row = byLeadId.get(thread.lead);
      if (!row) continue;
      if (!shouldAdvance(row.current_stage_order, conversaStage.order)) continue;

      const res = await updateDeal(clintApiKey, row.clint_deal_id, { stage_id: conversaStage.id });
      if (res.ok) {
        await supabase.from("gsengage_synced_leads")
          .update({ current_stage_order: conversaStage.order, last_status: "stage:em_conversa" })
          .eq("clint_deal_id", row.clint_deal_id);
        movedConversa++;
      } else {
        log.warn("conversa stage move failed", {
          deal_id: row.clint_deal_id,
          error: res.error ?? res.raw ?? `http ${res.status}`,
        });
      }
    }
  } else {
    log.warn("stage label not found in Clint origin", { label: STAGE.EM_CONVERSA });
  }

  // -- EXHAUSTED → PERDIDOS + status LOST.
  // GS emits no webhook for this terminal state, and it is how a large share of
  // leads actually end: the cadence ran out without qualifying them. Same
  // treatment as an explicit loss so the board shows them.
  const perdidosStage = resolveStageByLabel(stages, STAGE.PERDIDOS);
  const routineIds = [...new Set(Object.values(ORIGIN_ROUTINES))].join(",");
  // Client-side status filter: GS's `status` query param silently matches
  // nothing (see listProspectionsByStatus). EXHAUSTED is the most common
  // terminal state, so trusting it would leave a hole in the main outcome.
  const exhausted = await listProspectionsByStatus(
    gsApiKey,
    routineIds,
    new Set<GsProspectionStatus>(["EXHAUSTED"]),
  );

  // "Tentativas esgotadas" is the account's own loss reason for this exact
  // case, so the board shows WHY the AI never qualified them. Looked up once
  // per run, and only when there's actually something to mark.
  let exhaustedStatusId: string | undefined;
  if ((exhausted.data ?? []).length > 0) {
    const lostStatuses = await listLostStatuses(clintApiKey);
    exhaustedStatusId = matchLostStatus(lostStatuses.data ?? [], LOST_REASON_EXHAUSTED)?.id;
    if (!exhaustedStatusId) {
      log.warn("no Clint loss reason matched; marking LOST without a reason", {
        wanted: LOST_REASON_EXHAUSTED,
      });
    }
  }

  for (const p of exhausted.data ?? []) {
    const leadId = p.lead?.id;
    if (!leadId) continue;
    const row = byLeadId.get(leadId);
    if (!row) continue;
    // Already parked in PERDIDOS — nothing to do.
    if (perdidosStage && !shouldAdvance(row.current_stage_order, perdidosStage.order)) continue;

    const patch: { status: "LOST"; stage_id?: string; lost_status_id?: string } = { status: "LOST" };
    if (perdidosStage) patch.stage_id = perdidosStage.id;
    if (exhaustedStatusId) patch.lost_status_id = exhaustedStatusId;

    const res = await updateDeal(clintApiKey, row.clint_deal_id, patch);
    if (res.ok) {
      await supabase.from("gsengage_synced_leads")
        .update({
          last_status: "exhausted_lost",
          gs_prospection_id: p.id ?? row.gs_prospection_id,
          ...(perdidosStage ? { current_stage_order: perdidosStage.order } : {}),
        })
        .eq("clint_deal_id", row.clint_deal_id);
      markedExhausted++;
    } else {
      log.warn("exhausted mark failed", {
        deal_id: row.clint_deal_id,
        error: res.error ?? res.raw ?? `http ${res.status}`,
      });
    }
  }

  return { moved_conversa: movedConversa, marked_exhausted: markedExhausted };
}
