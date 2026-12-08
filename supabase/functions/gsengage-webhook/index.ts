// gsengage-webhook
//
// Receives GS Engage (AI SDR) events and mirrors them onto the Clint card in
// the IA GROWTH pipeline, so the comercial team tracks AI progress on the board
// they already use.
//
// Registered via POST https://api.gsengage.com/api/v1/webhooks?apiKey=…
//   { "name": "BRL Vanguard", "url": "<this function>",
//     "events": ["prospection.started","prospection.won","prospection.lost",
//                "prospection.handover","activity.finished","call.transcribed"] }
// The response carries `secret` — it is returned ONLY on creation. Store it as
// GSENGAGE_WEBHOOK_SECRET immediately or the webhook must be recreated.
//
// SIGNATURE: GS signs each delivery with HMAC-SHA256 over the RAW body, but
// does NOT publish the header name — their own guide says "substitua pelo nome
// exato do cabeçalho de assinatura". We scan a candidate list; when no
// candidate matches we log the header NAMES (never values) and record the
// delivery WITHOUT applying it, so an unverified payload can never move a card.
// Pin the real name in SIGNATURE_HEADER_CANDIDATES once the first live
// delivery reveals it.
//
// Needs `[functions.gsengage-webhook] verify_jwt = false` in config.toml —
// without it the gateway rejects the call before CORS headers are attached and
// it surfaces in the browser as a phantom "CORS error".

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import {
  ClintStage,
  getOrigin,
  listLostStatuses,
  resolveStageByLabel,
  updateDeal,
} from "../_shared/clint.ts";
import {
  findSignatureHeader,
  GsWebhookEnvelope,
  listProspections,
  verifyWebhookSignature,
} from "../_shared/gsengage.ts";
import {
  decideFromEnvelope,
  IA_GROWTH_ORIGIN_ID,
  matchLostStatus,
  ORIGIN_ROUTINES,
  shouldAdvance,
} from "../_shared/gsengage-mapping.ts";

const log = createLogger("gsengage-webhook");

// These tables aren't in the generated Database types, so the client stays
// deliberately untyped — otherwise every .update() infers `never`.
function adminClient(url: string, key: string) {
  // deno-lint-ignore no-explicit-any
  return createClient<any, any, any>(url, key);
}
type Supabase = ReturnType<typeof adminClient>;

interface SyncedRow {
  clint_deal_id: string;
  gs_lead_id: string | null;
  gs_prospection_id: string | null;
  current_stage_order: number;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const clintApiKey = Deno.env.get("CLINT_API_KEY");
  const gsApiKey = Deno.env.get("GSENGAGE_API_KEY");
  const secret = Deno.env.get("GSENGAGE_WEBHOOK_SECRET");

  if (!supabaseUrl || !supabaseKey || !clintApiKey) {
    log.error("missing env");
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  // The raw bytes, read BEFORE any parsing — the HMAC is computed over exactly
  // what was sent, so a re-serialized object would never match.
  const rawBody = await req.text();

  // --- signature ------------------------------------------------------------
  const found = findSignatureHeader(req.headers);
  let verified = false;
  let signatureNote = "";

  if (!secret) {
    signatureNote = "no_secret_configured";
    log.error("GSENGAGE_WEBHOOK_SECRET not set — delivery recorded but NOT applied");
  } else if (!found) {
    // Unknown header name. Log names only (a value could be a live signature)
    // so the real one can be pinned, and refuse to apply.
    signatureNote = "signature_header_not_found";
    log.error("no signature header matched; recording without applying", {
      header_names: [...req.headers.keys()].sort(),
    });
  } else {
    verified = await verifyWebhookSignature(secret, rawBody, found.value);
    if (!verified) {
      // Header found but digest mismatched — this is a real rejection.
      log.warn("signature mismatch", { header: found.name });
      return jsonResponse({ error: "Invalid signature" }, 401);
    }
    signatureNote = `verified:${found.name}`;
  }

  // --- parse ---------------------------------------------------------------
  let envelope: GsWebhookEnvelope;
  try {
    envelope = JSON.parse(rawBody) as GsWebhookEnvelope;
  } catch {
    log.warn("unparseable body");
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }
  if (!envelope?.id || !envelope?.event) {
    return jsonResponse({ error: "Missing envelope id/event" }, 400);
  }

  const supabase = adminClient(supabaseUrl, supabaseKey);

  // --- dedup ---------------------------------------------------------------
  // The envelope id is stable across retries, so the PK insert is the gate.
  const { data: claim, error: claimError } = await supabase
    .from("gsengage_webhook_deliveries")
    .insert({
      delivery_id: envelope.id,
      event: envelope.event,
      is_test: !!envelope.test,
      note: signatureNote,
    })
    .select("delivery_id")
    .maybeSingle();

  if (claimError && claimError.code !== "23505") {
    log.error("delivery claim failed", { error: String(claimError.message ?? claimError) });
    return jsonResponse({ error: "Storage error" }, 500);
  }
  if (!claim) {
    log.info("duplicate delivery ignored", { delivery_id: envelope.id, event: envelope.event });
    return jsonResponse({ ok: true, deduped: true });
  }

  // A test delivery proves plumbing; it must never touch a real card.
  if (envelope.test) {
    log.info("test delivery acknowledged", { event: envelope.event, signature: signatureNote });
    await note(supabase, envelope.id, false, `test:${signatureNote}`);
    return jsonResponse({ ok: true, test: true, signature: signatureNote });
  }

  if (!verified) {
    // Recorded above; deliberately not applied. 200 keeps GS from marking the
    // webhook as failing while the header name is still being pinned.
    return jsonResponse({ ok: true, applied: false, reason: signatureNote });
  }

  // --- resolve the Clint deal ----------------------------------------------
  const row = await resolveRow(supabase, gsApiKey, envelope);
  if (!row) {
    log.warn("no synced lead for delivery", { event: envelope.event, delivery_id: envelope.id });
    await note(supabase, envelope.id, false, "no_matching_lead");
    return jsonResponse({ ok: true, applied: false, reason: "no_matching_lead" });
  }

  // --- decide + apply -------------------------------------------------------
  const decision = decideFromEnvelope(envelope);
  if (!decision.stageLabel && !decision.dealStatus) {
    await note(supabase, envelope.id, false, decision.reason, row.clint_deal_id);
    return jsonResponse({ ok: true, applied: false, reason: decision.reason });
  }

  const patch: { stage_id?: string; status?: "WON" | "LOST"; lost_status_id?: string } = {};
  let newOrder: number | null = null;

  if (decision.stageLabel) {
    const originRes = await getOrigin(clintApiKey, IA_GROWTH_ORIGIN_ID);
    const stages: ClintStage[] = originRes.data?.stages ?? [];
    const target = resolveStageByLabel(stages, decision.stageLabel);

    if (!target) {
      // The label doesn't exist in Clint — almost always a rename in the UI
      // that wasn't mirrored into STAGE. Loud, because the board silently
      // stops advancing otherwise.
      log.error("stage label not found in Clint origin", {
        label: decision.stageLabel,
        available: stages.map((s) => s.label),
      });
      await note(supabase, envelope.id, false, "stage_label_missing", row.clint_deal_id);
      return jsonResponse({ ok: true, applied: false, reason: "stage_label_missing" });
    }

    if (shouldAdvance(row.current_stage_order, target.order)) {
      patch.stage_id = target.id;
      newOrder = target.order;
    } else {
      log.info("stage move skipped (not an advance)", {
        deal_id: row.clint_deal_id,
        current: row.current_stage_order,
        target: target.order,
        event: envelope.event,
      });
    }
  }

  if (decision.dealStatus) patch.status = decision.dealStatus;

  // Carry GS's disqualification reason onto the Clint deal. Unmatched reasons
  // are logged rather than guessed at — a fabricated loss reason on a real deal
  // is worse than a blank one, and the log tells us which alias to add.
  if (decision.dealStatus === "LOST") {
    const statuses = await listLostStatuses(clintApiKey);
    const matched = matchLostStatus(statuses.data ?? [], decision.gsLostReason);
    if (matched) {
      patch.lost_status_id = matched.id;
    } else if (decision.gsLostReason) {
      log.warn("no Clint loss reason matched GS lostReason", {
        gs_lost_reason: decision.gsLostReason,
        deal_id: row.clint_deal_id,
      });
    }
  }

  if (Object.keys(patch).length === 0) {
    await note(supabase, envelope.id, false, "no_advance", row.clint_deal_id);
    return jsonResponse({ ok: true, applied: false, reason: "no_advance" });
  }

  const res = await updateDeal(clintApiKey, row.clint_deal_id, patch);
  if (!res.ok) {
    const detail = res.error ?? res.raw ?? `http ${res.status}`;
    log.error("clint deal update failed", { deal_id: row.clint_deal_id, detail });
    await note(supabase, envelope.id, false, `clint_write_failed:${detail}`.slice(0, 400), row.clint_deal_id);
    // 500 so GS retries — the envelope id keeps the retry idempotent.
    return jsonResponse({ error: "Clint update failed" }, 500);
  }

  const update: Record<string, unknown> = { last_status: `event:${decision.reason}` };
  if (newOrder !== null) update.current_stage_order = newOrder;
  await supabase.from("gsengage_synced_leads").update(update).eq("clint_deal_id", row.clint_deal_id);
  await note(supabase, envelope.id, true, decision.reason, row.clint_deal_id);

  log.info("applied", {
    event: envelope.event,
    deal_id: row.clint_deal_id,
    stage_order: newOrder,
    status: patch.status ?? null,
  });

  return jsonResponse({
    ok: true,
    applied: true,
    event: envelope.event,
    stage_order: newOrder,
    status: patch.status ?? null,
  });
});

async function note(
  supabase: Supabase,
  deliveryId: string,
  applied: boolean,
  text: string,
  clintDealId?: string,
): Promise<void> {
  await supabase.from("gsengage_webhook_deliveries").update({
    applied,
    note: text,
    ...(clintDealId ? { clint_deal_id: clintDealId } : {}),
  }).eq("delivery_id", deliveryId);
}

/**
 * Finds the gsengage_synced_leads row an event belongs to.
 *
 * Two shapes to handle:
 *   * prospection.* — `data` IS the prospection: { id, lead: { id } }
 *   * activity.*    — `data` is a TaskExecution whose `prospection` is a bare
 *                     ID string and which carries NO lead reference
 *
 * So the lead id is the primary key when present, the prospection id otherwise.
 * On a prospection-id miss we pay one GS read to translate it into a lead id
 * and backfill gs_prospection_id, so the miss happens at most once per lead.
 */
async function resolveRow(
  supabase: Supabase,
  gsApiKey: string | undefined,
  envelope: GsWebhookEnvelope,
): Promise<SyncedRow | null> {
  const data = envelope.data ?? {};
  const cols = "clint_deal_id, gs_lead_id, gs_prospection_id, current_stage_order";

  const leadObj = data.lead as { id?: string } | undefined;
  const leadId = typeof leadObj?.id === "string" ? leadObj.id : undefined;

  const prospectionId = envelope.event.startsWith("prospection.")
    ? (typeof data.id === "string" ? data.id : undefined)
    : (typeof data.prospection === "string" ? data.prospection : undefined);

  if (leadId) {
    const { data: row } = await supabase
      .from("gsengage_synced_leads").select(cols).eq("gs_lead_id", leadId).maybeSingle();
    if (row) {
      // Backfill the prospection id so later activity.* events resolve for free.
      if (prospectionId && !(row as unknown as SyncedRow).gs_prospection_id) {
        await supabase.from("gsengage_synced_leads")
          .update({ gs_prospection_id: prospectionId })
          .eq("clint_deal_id", (row as unknown as SyncedRow).clint_deal_id);
      }
      return row as unknown as SyncedRow;
    }
    // The payload named a lead and it isn't one of ours, so this prospection
    // cannot be ours either — bail before the expensive translation below.
    //
    // This matters: the webhook is registered account-wide, so GS delivers
    // events for every prospection in the account, not just the ones we pushed.
    // Observed ~98 such prospection.started in two hours; paginating GS for
    // each would be ~5 reads apiece against a 200 reads/min budget, to learn
    // something we already knew from the lead id.
    return null;
  }

  if (prospectionId) {
    const { data: row } = await supabase
      .from("gsengage_synced_leads").select(cols).eq("gs_prospection_id", prospectionId).maybeSingle();
    if (row) return row as unknown as SyncedRow;

    // Miss: translate prospection → lead via GS, then match and backfill.
    if (gsApiKey) {
      // Only reached for activity.*/call.* payloads, which carry no lead
      // reference. Kept to 2 pages: this is a race-only path (an activity
      // arriving before prospection.started backfilled gs_prospection_id), and
      // every page is a read against the 200/min budget for an event that is
      // usually not ours at all.
      const routineIds = [...new Set(Object.values(ORIGIN_ROUTINES))].join(",");
      let match: { lead?: { id?: string } } | undefined;
      for (let page = 1; page <= 2 && !match; page++) {
        const list = await listProspections(gsApiKey, { routineIds, limit: 100, page });
        const batch = list.data ?? [];
        match = batch.find((p) => p.id === prospectionId);
        if (batch.length < 100) break;
      }
      const resolvedLeadId = match?.lead?.id;
      if (resolvedLeadId) {
        const { data: byLead } = await supabase
          .from("gsengage_synced_leads").select(cols).eq("gs_lead_id", resolvedLeadId).maybeSingle();
        if (byLead) {
          await supabase.from("gsengage_synced_leads")
            .update({ gs_prospection_id: prospectionId })
            .eq("clint_deal_id", (byLead as unknown as SyncedRow).clint_deal_id);
          return byLead as unknown as SyncedRow;
        }
      }
    }
  }

  return null;
}
