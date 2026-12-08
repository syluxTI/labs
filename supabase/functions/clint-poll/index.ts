// clint-poll
//
// Periodic job (triggered by pg_cron) that polls Clint's API for new deals
// since the last seen cursor and forwards each one to the comercial WhatsApp
// group via uazapi.
//
// Clint API: https://api.clint.digital/v1
//   GET /v1/deals?created_at_start=<cursor>&limit=200&page=N
//   Auth header: api-token: <CLINT_API_KEY>
//
// Every distinct deal is forwarded — no status filter, no phone-based dedup.
// The clint_forwarded_deals.deal_id primary key is the only idempotency gate,
// so the same deal is never sent twice but every new lead reaches the group.
//
// Cursor: clint_sync_state.last_seen_created_at + seen_lead_ids array.
// We advance to the max created_at observed and keep the IDs of deals at
// that exact timestamp so equal-timestamp collisions don't double-fire.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { sendWhatsApp, WhatsAppInstance } from "../_shared/uazapi.ts";

const log = createLogger("clint-poll");

const CLINT_BASE = "https://api.clint.digital/v1";
const DEFAULT_GROUP_JID = "120363401000159441@g.us";
const DEFAULT_INSTANCE_NAME = "Comercial - Automação";

// Origin-based routing. A lead whose Clint origin matches a rule is forwarded
// to that rule's group via that rule's WhatsApp instance; everything else falls
// back to the default instance/group. Keyed by Clint origin_id (stable UUID).
interface Route {
  instanceName: string;
  groupJid: string;
}
const ORIGIN_ROUTES: Record<string, Route> = {
  // Clint origin "Auditorio" → group "Auditório BRL" via the Auditorio instance.
  "3c0f794c-7553-4034-94fb-2e830d3ad4df": {
    instanceName: "Comercial - Auditorio",
    groupJid: "120363420011390088@g.us",
  },
};

const PAGE_SIZE = 200;
const MAX_PAGES = 5; // cap per run to avoid runaway pulls; rest waits for next tick
// Cap actual WhatsApp sends per run so a bulk import into Clint (observed: 224
// deals created in one 3-minute window) drains over several ticks instead of
// flooding the group and tripping uazapi rate limits. Overflow is left behind
// the cursor and picked up next tick.
const MAX_SENDS_PER_RUN = 25;
// Failed sends are retried by subsequent runs until this many attempts, then
// left alone. Set high (≈3h at one attempt/min) so a WhatsApp instance outage
// — e.g. the instance disconnecting — doesn't drop leads: everything queued
// while it's down delivers once it reconnects, instead of being abandoned.
const MAX_RETRY_ATTEMPTS = 200;

interface ClintOrganization {
  id?: string;
  name?: string | null;
  fields?: Record<string, unknown>;
  custom_fields?: unknown;
}

interface ClintContact {
  id?: string;
  name?: string;
  email?: string | null;
  phone?: string;
  tags?: ClintTag[];
  fields?: Record<string, unknown>;
  custom_fields?: unknown;
  organization?: ClintOrganization;
}

interface ClintUser {
  id?: string;
  full_name?: string;
}

interface ClintTag {
  id?: string;
  name?: string;
}

interface ClintDeal {
  id: string;
  name?: string;
  status?: string;
  value?: number;
  origin_id?: string;
  user?: ClintUser;
  contact?: ClintContact;
  tags?: ClintTag[];
  created_at: string;
  updated_at?: string;
  stage_id?: string;
  fields?: Record<string, unknown>;
  custom_fields?: unknown;
}

type LabeledField = { label: string; value: string };

// Clint user_id → WhatsApp phone (the group-membership JID number, no +). Used
// to @mention the responsible in the Comercial group when a new lead lands.
// Numbers verified against the live "Comercial Interno - BRL" group membership;
// names cross-referenced via the Clint /v1/users list. Reps not in the group
// (e.g. Enzo Buarque, Danillo Brito) are intentionally absent — they'd tag
// nobody — and are listed by name (no mention) until they join.
const RESPONSIBLE_PHONE_MAP: Record<string, string> = {
  "d40ac044-1ed1-42b4-9e2d-19d5f2ec7399": "556181219018",  // Matheus Cavalcante
  "b4425854-64f7-40bd-b74d-e72a4b0ab958": "556181472426",  // Gabriel Braga
  "a4b98519-2d85-4306-b8a0-56856a6fbaad": "556181358693",  // Caio Borges
  "6fa8f2b0-725f-4a4c-ba9a-e5488ddebe61": "556190440646",  // Orlando Doval
  "62063179-ed61-425c-ac13-95a469110782": "556191680711",  // Kaio Rodrigues
  "4b083c24-b6b1-4b34-bdc6-beb01b7341b1": "5521974690785", // Luan Leal
  "2931e224-714e-498a-86e0-5f55ace4d2c0": "556199485288",  // Gustavo Lacerda
  "1fe2c7d0-21e8-40d6-9c1a-255b5d769663": "556183859034",  // Matheus Mota
  "07afca29-c99c-4578-9017-49cabcb8fa6e": "556192816336",  // Victoria BRL (ex-Victoria França)
  "025cf024-aefc-4f3b-aafe-fe3607d9b7b1": "556193434736",  // Rodrigo Dorneles
};

interface SyncState {
  last_seen_created_at: string;
  seen_lead_ids: string[];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function fetchDealsPage(
  apiKey: string,
  createdAtStart: string,
  page: number,
): Promise<ClintDeal[]> {
  // No status filter: forward every new deal regardless of pipeline status
  // (a lead created and immediately marked won/lost must still reach the group).
  const url = new URL(`${CLINT_BASE}/deals`);
  url.searchParams.set("created_at_start", createdAtStart);
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("page", String(page));

  const resp = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "Accept": "application/json",
      "api-token": apiKey,
    },
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => "");
    throw new Error(`Clint API ${resp.status}: ${body.slice(0, 300)}`);
  }
  const json = await resp.json();
  // Docs show two response shapes across endpoint variants — handle both.
  const arr = (json?.deals ?? json?.data ?? json) as ClintDeal[] | undefined;
  return Array.isArray(arr) ? arr : [];
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

// Fields we never want to surface (marketing attribution, internal ids, dupes).
const HIDDEN_FIELD_KEYS = new Set([
  "app", "user", "ad_id", "ad_name", "form_id", "form_name",
  "campaign_id", "campaign_name", "adset_id", "adset_name",
  "name", // duplicates "Empresa" when present on organization.fields
  "lead_id", "external_id",
]);

function prettifyText(s: string): string {
  if (!s) return s;
  let out = s.replace(/_/g, " ").trim();
  out = out.replace(/\br\$\s*/gi, "R$ ");
  out = out.replace(/\bate\b/gi, "Até");
  out = out.replace(/\bacima\b/gi, "Acima");
  // Capitalize first non-space char.
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// Map raw deal.fields.app values to a human-readable origem.
const APP_ORIGIN_LABELS: Record<string, string> = {
  "FACEBOOK_LEAD_ADS": "Facebook Lead Ads",
  "INSTAGRAM_LEAD_ADS": "Instagram Lead Ads",
  "GOOGLE_ADS": "Google Ads",
  "LANDING_PAGE": "Landing Page",
};

function humanizeApp(app: unknown): string | null {
  if (typeof app !== "string" || !app) return null;
  return APP_ORIGIN_LABELS[app] ?? prettifyText(app.toLowerCase());
}

interface OrigemInfo {
  origem: string | null;
  ad: string | null;
}

// Origem priority: explicit contact "Origem" custom field wins; otherwise combine
// the paid-traffic platform with the campaign name, and surface the ad name separately.
function extractOrigem(deal: ClintDeal, customFields: LabeledField[]): OrigemInfo {
  for (const f of customFields) {
    if (f.label.toLowerCase() === "origem") return { origem: f.value, ad: null };
  }
  const app = humanizeApp(deal.fields?.app);
  const campaignRaw = deal.fields?.campaign_name;
  const campaign = typeof campaignRaw === "string" ? campaignRaw.trim() : "";
  const adRaw = deal.fields?.ad_name;
  const ad = typeof adRaw === "string" && adRaw.trim() ? adRaw.trim() : null;
  if (!app && !campaign) return { origem: null, ad };
  const origem = app && campaign ? `${app} — ${campaign}` : (app || campaign);
  return { origem, ad };
}

async function fetchDealDetail(apiKey: string, id: string): Promise<ClintDeal | null> {
  try {
    const resp = await fetch(`${CLINT_BASE}/deals/${encodeURIComponent(id)}`, {
      method: "GET",
      headers: { "Accept": "application/json", "api-token": apiKey },
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    return (json?.deal ?? json?.data ?? json) as ClintDeal;
  } catch {
    return null;
  }
}

async function fetchContactDetail(apiKey: string, id: string): Promise<ClintContact | null> {
  try {
    const resp = await fetch(`${CLINT_BASE}/contacts/${encodeURIComponent(id)}`, {
      method: "GET",
      headers: { "Accept": "application/json", "api-token": apiKey },
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    return (json?.contact ?? json?.data ?? json) as ClintContact;
  } catch {
    return null;
  }
}

function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (Array.isArray(value)) {
    const parts = value.map((v) => formatFieldValue(v)).filter((s) => s.length > 0);
    return parts.join(", ");
  }
  if (typeof value === "object") {
    const rec = value as Record<string, unknown>;
    // Common Clint shapes: { name }, { label }, { value }, { value, label }
    const candidate = rec.name ?? rec.label ?? rec.value ?? rec.text;
    if (candidate !== undefined && candidate !== null && typeof candidate !== "object") {
      return formatFieldValue(candidate);
    }
    try {
      return JSON.stringify(rec);
    } catch {
      return "";
    }
  }
  return "";
}

function normalizeCustomFields(
  raw: unknown,
  labels: Map<string, string>,
): LabeledField[] {
  if (!raw) return [];
  const out: LabeledField[] = [];

  const pushField = (rawLabelOrId: string, value: unknown) => {
    if (HIDDEN_FIELD_KEYS.has(rawLabelOrId.toLowerCase())) return;
    const value_ = formatFieldValue(value);
    if (!value_) return;
    const resolved = labels.get(rawLabelOrId);
    const label = resolved ?? prettifyText(rawLabelOrId);
    const prettyValue = /[A-Z]/.test(value_) || !/_/.test(value_)
      ? value_
      : prettifyText(value_);
    out.push({ label, value: prettyValue });
  };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const idOrName =
        (typeof rec.field_id === "string" && rec.field_id) ||
        (typeof rec.id === "string" && rec.id) ||
        (typeof rec.name === "string" && rec.name) ||
        (typeof rec.label === "string" && rec.label) ||
        (typeof rec.key === "string" && rec.key) ||
        "";
      if (!idOrName) continue;
      const value = rec.value ?? rec.values ?? rec.text ?? rec.content;
      pushField(idOrName, value);
    }
  } else if (typeof raw === "object") {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      pushField(key, value);
    }
  }
  return out;
}

function mergeCustomFields(
  deal: ClintDeal,
  contact: ClintContact | null,
  labels: Map<string, string>,
): LabeledField[] {
  const effectiveContact = contact ?? deal.contact ?? null;
  const org = effectiveContact?.organization ?? null;

  const dealFields = [
    ...normalizeCustomFields(deal.fields, labels),
    ...normalizeCustomFields(deal.custom_fields, labels),
  ];
  const contactFields = [
    ...normalizeCustomFields(effectiveContact?.fields, labels),
    ...normalizeCustomFields(effectiveContact?.custom_fields, labels),
  ];
  const orgFields = [
    ...normalizeCustomFields(org?.fields, labels),
    ...normalizeCustomFields(org?.custom_fields, labels),
  ];

  const seenLabels = new Set<string>();
  const seenValues = new Set<string>();
  const merged: LabeledField[] = [];
  // Org name surfaces as "Empresa" before any other custom field.
  const companyName = typeof org?.name === "string" ? org.name.trim() : "";
  if (companyName) {
    merged.push({ label: "Empresa", value: companyName });
    seenLabels.add("empresa");
    seenValues.add(companyName.toLowerCase());
  }
  for (const f of [...orgFields, ...contactFields, ...dealFields]) {
    const labelKey = f.label.toLowerCase();
    const valueKey = f.value.toLowerCase().trim();
    if (seenLabels.has(labelKey)) continue;
    if (seenValues.has(valueKey)) continue; // collapse fields whose value matches an earlier row
    seenLabels.add(labelKey);
    seenValues.add(valueKey);
    merged.push(f);
  }
  return merged;
}

function buildMessage(
  deal: ClintDeal,
  customFields: LabeledField[],
): { text: string; mentions: string[] } {
  const lines: string[] = ["🎯 *Novo lead no Clint*", ""];
  const mentions: string[] = [];

  const dealName = deal.name?.trim();
  const hasValue = typeof deal.value === "number" && !isNaN(deal.value) && deal.value > 0;
  if (dealName) lines.push(`📋 *Deal:* ${dealName}`);
  if (hasValue) lines.push(`💰 *Valor:* ${formatMoney(deal.value as number)}`);

  const contactName = deal.contact?.name?.trim();
  const contactPhone = deal.contact?.phone?.trim();
  const contactEmail = deal.contact?.email?.trim();
  const hasContact = !!(contactName || contactPhone || contactEmail);

  if (dealName || hasValue) lines.push("");

  if (contactName) lines.push(`👤 *Contato:* ${contactName}`);
  if (contactPhone) lines.push(`📞 *Telefone:* ${contactPhone}`);
  if (contactEmail) lines.push(`📧 *Email:* ${contactEmail}`);

  const { origem, ad } = extractOrigem(deal, customFields);
  if (origem) lines.push(`🌐 *Origem:* ${origem}`);
  if (ad) lines.push(`📣 *Anúncio:* ${ad}`);

  // Drop "Origem" from the bullet list since it's now shown above.
  const bulletFields = customFields.filter((f) => f.label.toLowerCase() !== "origem");
  if ((hasContact || origem || ad) && bulletFields.length > 0) lines.push("");
  for (const f of bulletFields) {
    lines.push(`• *${f.label}:* ${f.value}`);
  }

  const assignee = deal.user?.full_name?.trim();
  const responsiblePhone = deal.user?.id ? RESPONSIBLE_PHONE_MAP[deal.user.id] : undefined;
  if ((hasContact || customFields.length > 0) && assignee) lines.push("");
  if (assignee) {
    if (responsiblePhone) {
      lines.push(`🧑‍💼 *Responsável:* @${responsiblePhone} (${assignee})`);
      mentions.push(responsiblePhone);
    } else {
      lines.push(`🧑‍💼 *Responsável:* ${assignee}`);
    }
  }

  return { text: lines.join("\n"), mentions };
}

// Pull full deal + contact detail from Clint and merge into a rich deal. Used
// both for fresh deals (lite list payload) and for retries (only a deal_id is
// known, so contact id is recovered from the detail response). Falls back to
// the lite payload on any error.
async function enrichDeal(
  clintApiKey: string,
  lite: ClintDeal,
  fieldLabels: Map<string, string>,
): Promise<{ enriched: ClintDeal; customFields: LabeledField[] }> {
  let enriched: ClintDeal = lite;
  let customFields: LabeledField[] = [];
  try {
    const listContactId = lite.contact?.id;
    const [full, contactFromList] = await Promise.all([
      lite.id ? fetchDealDetail(clintApiKey, lite.id) : Promise.resolve(null),
      listContactId
        ? fetchContactDetail(clintApiKey, listContactId)
        : Promise.resolve(null),
    ]);
    const base = full ?? lite;
    let contact = contactFromList;
    // Retry path: no contact id in the (absent) list payload — recover it from
    // the detail response and fetch once more.
    if (!contact && base.contact?.id) {
      contact = await fetchContactDetail(clintApiKey, base.contact.id);
    }
    enriched = base;
    if (contact) enriched.contact = { ...(enriched.contact ?? {}), ...contact };
    customFields = mergeCustomFields(enriched, contact, fieldLabels);
  } catch (err) {
    log.warn("enrichment failed; falling back to lite data", {
      deal_id: lite.id,
      error: String((err as Error).message ?? err),
    });
  }
  return { enriched, customFields };
}

// Record the result of a send attempt against the dedup/audit row.
async function recordOutcome(
  supabase: ReturnType<typeof createClient>,
  dealId: string,
  ok: boolean,
  status: string,
  attempts: number,
): Promise<void> {
  const now = new Date().toISOString();
  await supabase
    .from("clint_forwarded_deals")
    .update({
      outcome: ok ? "sent" : "failed",
      last_status: status,
      attempts,
      last_attempt_at: now,
      // Stamp sent_at only on success so the phone-dedup window reflects real
      // deliveries, not failed attempts.
      ...(ok ? { sent_at: now } : {}),
    })
    .eq("deal_id", dealId);
}

// Pick the target instance + group for a deal based on its Clint origin.
function routeForDeal(deal: ClintDeal, fallback: Route): Route {
  const originId = typeof deal.origin_id === "string" ? deal.origin_id : "";
  return ORIGIN_ROUTES[originId] ?? fallback;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const clintApiKey = Deno.env.get("CLINT_API_KEY");
  const cronSecret = Deno.env.get("CLINT_POLL_CRON_SECRET");
  const groupJid = Deno.env.get("CLINT_TARGET_GROUP_JID") ?? DEFAULT_GROUP_JID;
  const instanceName = Deno.env.get("CLINT_WHATSAPP_INSTANCE_NAME") ?? DEFAULT_INSTANCE_NAME;

  if (!supabaseUrl || !supabaseKey) {
    log.error("missing Supabase env");
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }
  if (!clintApiKey) {
    log.error("CLINT_API_KEY not set");
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  // pg_cron will invoke us with this secret in Authorization. Skip the check
  // if no secret is configured (useful for local dev). In prod ALWAYS set it.
  if (cronSecret) {
    const bearer = req.headers.get("authorization");
    const got = bearer?.toLowerCase().startsWith("bearer ")
      ? bearer.slice(7).trim()
      : null;
    if (got !== cronSecret) {
      log.warn("unauthorized poll invocation");
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  // Serialize runs with a crash-safe row lock: claim the singleton state row by
  // flipping is_running, but only if it's free OR the prior holder is stale
  // (older than STALE_LOCK_MINUTES — i.e. a crashed/killed run). Done in an RPC
  // for an atomic conditional update. Pool-safe, unlike a session advisory lock,
  // and self-heals after a crash.
  const STALE_LOCK_MINUTES = 3;
  const { data: acquired, error: lockError } = await supabase.rpc(
    "clint_poll_acquire",
    { p_stale_minutes: STALE_LOCK_MINUTES },
  );
  if (lockError) {
    log.error("run-lock acquire failed", { error: String(lockError.message ?? lockError) });
    return jsonResponse({ error: "Lock unavailable" }, 500);
  }
  if (!acquired) {
    log.info("another poll is already running — skipping");
    return jsonResponse({ ok: true, skipped: "locked" });
  }

  try {
    return await runPoll(supabase, clintApiKey, groupJid, instanceName);
  } finally {
    await supabase
      .from("clint_sync_state")
      .update({ is_running: false })
      .eq("id", true);
  }
});

async function runPoll(
  supabase: ReturnType<typeof createClient>,
  clintApiKey: string,
  groupJid: string,
  instanceName: string,
): Promise<Response> {
  // Load cursor.
  const { data: state, error: stateError } = await supabase
    .from("clint_sync_state")
    .select("last_seen_created_at, seen_lead_ids")
    .eq("id", true)
    .single();
  if (stateError || !state) {
    log.error("failed to load sync state", { error: String(stateError?.message ?? stateError) });
    return jsonResponse({ error: "Sync state unavailable" }, 500);
  }
  const cursor: SyncState = state as SyncState;

  // The default route (env/defaults) plus any origin-specific routes.
  const fallbackRoute: Route = { instanceName, groupJid };

  // Load every WhatsApp instance any route might use, into a name→instance map.
  const neededNames = [
    instanceName,
    ...Object.values(ORIGIN_ROUTES).map((r) => r.instanceName),
  ];
  const { data: instanceRows, error: instanceError } = await supabase
    .from("whatsapp_instances")
    .select("id, name, api_key, api_url")
    .in("name", neededNames)
    .eq("status", "connected");
  if (instanceError) {
    log.error("failed to load instances", { error: String(instanceError.message ?? instanceError) });
    return jsonResponse({ error: "WhatsApp instance unavailable" }, 503);
  }
  const instances = new Map<string, WhatsAppInstance>();
  for (const r of (instanceRows ?? []) as WhatsAppInstance[]) instances.set(r.name, r);
  // The default instance must be present — most leads route to it.
  if (!instances.has(instanceName)) {
    log.error("default WhatsApp instance not found", { instance_name: instanceName });
    return jsonResponse({ error: "WhatsApp instance unavailable" }, 503);
  }
  // A missing origin-route instance isn't fatal: those leads record as failed
  // and retry once it reconnects.
  for (const r of Object.values(ORIGIN_ROUTES)) {
    if (!instances.has(r.instanceName)) {
      log.warn("route instance not connected; its leads will retry", { instance_name: r.instanceName });
    }
  }

  // Resolve a deal to its target instance + group. Returns null if the routed
  // instance isn't currently connected (caller records a retryable failure).
  const resolveTarget = (
    deal: ClintDeal,
  ): { instance: WhatsAppInstance; groupJid: string } | { instance: null; route: Route } => {
    const route = routeForDeal(deal, fallbackRoute);
    const inst = instances.get(route.instanceName);
    return inst ? { instance: inst, groupJid: route.groupJid } : { instance: null, route };
  };

  // Pull pages from Clint until empty or MAX_PAGES.
  let allDeals: ClintDeal[] = [];
  let lastError: string | null = null;
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const batch = await fetchDealsPage(clintApiKey, cursor.last_seen_created_at, page);
      allDeals = allDeals.concat(batch);
      if (batch.length < PAGE_SIZE) break;
    }
  } catch (err) {
    lastError = String((err as Error).message ?? err);
    log.error("clint fetch failed", { error: lastError });
    await supabase.from("clint_sync_state").update({
      last_run_at: new Date().toISOString(),
      last_run_status: "error",
      last_run_error: lastError,
      last_run_processed: 0,
    }).eq("id", true);
    return jsonResponse({ success: false, error: lastError }, 200);
  }

  // Filter: drop deals already processed (those with created_at == cursor whose IDs are in seen).
  const cursorTs = new Date(cursor.last_seen_created_at).getTime();
  const seen = new Set(cursor.seen_lead_ids ?? []);
  const fresh = allDeals.filter((d) => {
    const ts = new Date(d.created_at).getTime();
    if (ts < cursorTs) return false; // shouldn't happen with GTE filter, defensive
    if (ts === cursorTs && seen.has(d.id)) return false;
    return true;
  });

  // Sort ascending by created_at so we send in order.
  fresh.sort((a, b) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  log.info("polled", {
    fetched: allDeals.length,
    fresh: fresh.length,
    cursor: cursor.last_seen_created_at,
  });

  // Clint's API doesn't expose a field-definitions endpoint we can use to map
  // custom-field keys → human labels (all probed paths 404). We rely on
  // prettifyText to format the raw keys (e.g. "faturamento_mensal" →
  // "Faturamento mensal"). The Map stays empty as a placeholder.
  const fieldLabels = new Map<string, string>();

  // Shared per-run send budget across the retry pass and new sends, so a
  // backlog (e.g. a bulk import) drains over several ticks instead of flooding
  // the group and tripping uazapi rate limits.
  let sendBudget = MAX_SENDS_PER_RUN;

  // Retry pass: re-attempt sends previously left 'failed' (or 'pending' from a
  // crash). These rows are already behind the cursor and never resurface in the
  // fresh list, so we drive them straight off the table.
  let retriedOk = 0;
  let retriedFail = 0;
  const { data: retryRows } = await supabase
    .from("clint_forwarded_deals")
    .select("deal_id, attempts")
    .in("outcome", ["pending", "failed"])
    .lt("attempts", MAX_RETRY_ATTEMPTS)
    .order("last_attempt_at", { ascending: true, nullsFirst: true })
    .limit(sendBudget);
  for (const row of (retryRows ?? []) as { deal_id: string; attempts: number }[]) {
    if (sendBudget <= 0) break;
    const lite = await fetchDealDetail(clintApiKey, row.deal_id);
    if (!lite) {
      // Deal no longer fetchable from Clint (deleted / unreachable). Burn an
      // attempt so it ages out of the retry set instead of looping forever.
      await supabase.from("clint_forwarded_deals").update({
        attempts: row.attempts + 1,
        last_status: "retry_fetch_failed",
        last_attempt_at: new Date().toISOString(),
      }).eq("deal_id", row.deal_id);
      continue;
    }
    const { enriched, customFields } = await enrichDeal(clintApiKey, lite, fieldLabels);
    const target = resolveTarget(enriched);
    if (target.instance === null) {
      // Routed instance not connected — record retryable failure, keep budget.
      await recordOutcome(
        supabase, row.deal_id, false,
        `failed:instance_unavailable:${target.route.instanceName}`, row.attempts + 1,
      );
      retriedFail++;
      continue;
    }
    const { text, mentions } = buildMessage(enriched, customFields);
    const res = await sendWhatsApp(target.instance, target.groupJid, text, mentions);
    await recordOutcome(supabase, row.deal_id, res.ok, res.status, row.attempts + 1);
    sendBudget--;
    if (res.ok) retriedOk++; else retriedFail++;
    log.info("retry attempt", {
      deal_id: row.deal_id, ok: res.ok, status: res.status,
      group: target.groupJid, attempt: row.attempts + 1,
    });
  }

  // New sends. We claim each deal in clint_forwarded_deals BEFORE sending: the
  // INSERT (unique deal_id) is the dedup gate. A conflict means another run is
  // already handling it. We claim as 'pending', then record 'sent'/'failed';
  // failures are owned by the retry pass above on the next tick.
  let sentCount = 0;
  let sendFailures = 0;
  let skippedDup = 0;
  let deferred = 0;
  const cursorAsDate = new Date(cursor.last_seen_created_at);
  let newMaxDate = cursorAsDate;
  let newSeenIds = [...seen];

  const advanceCursor = (deal: ClintDeal) => {
    const dealDate = new Date(deal.created_at);
    if (dealDate.getTime() > newMaxDate.getTime()) {
      newMaxDate = dealDate;
      newSeenIds = [deal.id];
    } else if (dealDate.getTime() === newMaxDate.getTime()) {
      newSeenIds.push(deal.id);
    }
  };

  for (let i = 0; i < fresh.length; i++) {
    const deal = fresh[i];
    const contactPhone = (deal.contact?.phone ?? "").replace(/\D/g, "") || null;

    // No phone-based dedup: every distinct Clint deal_id is forwarded. The
    // deal_id primary key below is the only idempotency gate, so the *same*
    // deal is never sent twice, but two leads sharing a phone both go through.

    // Out of send budget — stop and leave the rest behind the cursor so the
    // next tick resumes from here.
    if (sendBudget <= 0) {
      deferred = fresh.length - i;
      log.info("send budget reached; deferring rest", { deferred });
      break;
    }

    // Claim the deal as 'pending'. A 23505 conflict means it's already handled.
    const { data: claim, error: claimError } = await supabase
      .from("clint_forwarded_deals")
      .insert({ deal_id: deal.id, contact_phone: contactPhone, outcome: "pending" })
      .select("deal_id")
      .maybeSingle();
    if (claimError && claimError.code !== "23505") {
      log.error("claim insert failed", {
        deal_id: deal.id,
        error: String(claimError.message ?? claimError),
      });
      continue;
    }
    if (!claim) {
      skippedDup++;
      log.info("skipping already-forwarded deal", { deal_id: deal.id });
      advanceCursor(deal);
      continue;
    }

    const { enriched, customFields } = await enrichDeal(clintApiKey, deal, fieldLabels);
    const target = resolveTarget(enriched);
    const { text, mentions } = buildMessage(enriched, customFields);
    const res = target.instance === null
      ? { ok: false, status: `failed:instance_unavailable:${target.route.instanceName}` }
      : await sendWhatsApp(target.instance, target.groupJid, text, mentions);
    await recordOutcome(supabase, deal.id, res.ok, res.status, 1);
    sendBudget--;
    // Advance the cursor whether or not the send succeeded: the row exists and
    // the retry pass owns redelivery, so we must not re-fetch it as "fresh".
    advanceCursor(deal);
    if (res.ok) {
      sentCount++;
    } else {
      sendFailures++;
      log.error("send failed", { deal_id: deal.id, status: res.status });
    }
  }

  // Persist cursor.
  const totalSent = sentCount + retriedOk;
  const totalFailures = sendFailures + retriedFail;
  const status = totalFailures === 0
    ? (deferred > 0 ? "partial" : "ok")
    : (totalSent > 0 ? "partial" : "error");
  await supabase.from("clint_sync_state").update({
    last_seen_created_at: newMaxDate.toISOString(),
    seen_lead_ids: newSeenIds,
    last_run_at: new Date().toISOString(),
    last_run_status: status,
    last_run_error: totalFailures > 0 ? `${totalFailures} send(s) failed` : null,
    last_run_processed: totalSent,
  }).eq("id", true);

  log.info("poll complete", {
    sent: sentCount,
    failed: sendFailures,
    retried_ok: retriedOk,
    retried_fail: retriedFail,
    skipped_dup: skippedDup,
    deferred,
    status,
  });
  return jsonResponse({
    success: true,
    fetched: allDeals.length,
    sent: sentCount,
    failed: sendFailures,
    retried_ok: retriedOk,
    retried_fail: retriedFail,
    skipped_duplicate: skippedDup,
    deferred,
    cursor: newMaxDate.toISOString(),
  });
}
