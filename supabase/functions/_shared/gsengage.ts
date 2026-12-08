// Shared GS Engage (AI SDR) helpers — https://api.gsengage.com/api/v1
//
// Used by gsengage-sync (push Clint leads into a cadence) and gsengage-webhook
// (receive prospection/activity events and mirror them onto the Clint card).
//
// AUTH WARNING: GS Engage authenticates with the api key in the QUERY STRING
// (OpenAPI `apiKeyQuery`), not a header. That means:
//   * it must never be called from the browser, and
//   * the key lands in GS's access logs and any intermediary proxy log.
// Server-side only. Every helper here takes the key as an argument so it's
// never read from the environment at this layer.
//
// RATE LIMITS (fixed 60s window, per api key):
//   reads  (GET/HEAD)             200/min
//   writes (POST/PUT/PATCH/DELETE) 100/min
// On 429 the response carries `Retry-After`. We surface that as
// `retryAfterSeconds` rather than sleeping in-process: callers run on a cron
// tick with a send budget, so the correct response is to stop and resume next
// tick, not to block an edge function on a timer.

const GS_BASE = "https://api.gsengage.com/api/v1";

export interface GsResult<T> {
  ok: boolean;
  data?: T;
  status?: number;
  raw?: string;
  error?: string;
  /** Set when the API returned 429; seconds to wait before retrying. */
  retryAfterSeconds?: number;
}

/** A labelled contact point. GS requires at least one of emails/phones/mobiles. */
export interface GsContactPoint {
  value: string;
  label?: string;
}

export interface GsLeadInput {
  firstName?: string;
  lastName?: string;
  fullName?: string;
  state?: string;
  city?: string;
  jobTitle?: string;
  department?: string;
  emails?: GsContactPoint[];
  phones?: GsContactPoint[];
  mobiles?: GsContactPoint[];
  linkedinURL?: string;
  companyName?: string;
  companySize?: string;
  companyIndustry?: string;
  companyWebsite?: string;
  companyLinkedinURL?: string;
  observation?: string;
  /** Keyed by custom-field NAME (not id) — see GET /custom-fields. */
  customFields?: Record<string, unknown>;
  /** Must be an active user AND a responsible on the cadence, else 400. */
  responsibleId?: string;
}

export interface GsLead {
  id?: string;
  fullName?: string;
  emails?: GsContactPoint[];
  mobiles?: GsContactPoint[];
  [key: string]: unknown;
}

export interface GsRoutine {
  id?: string;
  name?: string;
  status?: "ACTIVE" | "FROZEN";
  executionMode?: "MANUAL" | "AI_DRIVEN";
  acquisitionType?: string;
  /**
   * A DELETED cadence still reports status "ACTIVE" — observed live. So this
   * field, not `status`, is what tells you a cadence is usable. Pushing to a
   * deleted one fails with "A cadência informada foi deletada".
   */
  deletedAt?: string | null;
}

export type GsProspectionStatus =
  | "IN_PROGRESS"
  | "EXHAUSTED"
  | "FROZEN"
  | "RESTART_SCHEDULED"
  | "DISCARDED"
  | "WON"
  | "LOST";

export interface GsProspection {
  id?: string;
  status?: GsProspectionStatus;
  lostReason?: string | null;
  lead?: GsLead;
  routine?: GsRoutine;
  meeting?: unknown | null;
  startDate?: string;
  endDate?: string | null;
}

export interface GsThread {
  id?: string;
  channel?: "WHATSAPP" | "EMAIL";
  lead?: string | null;
  lastMessageAt?: string | null;
  lastIncomingMessageAt?: string | null;
  hasUnreadMessages?: boolean;
}

/** The envelope GS POSTs to a registered webhook URL. */
export interface GsWebhookEnvelope {
  /** Stable per delivery; retries reuse it. This is the idempotency key. */
  id: string;
  test: boolean;
  event: GsWebhookEvent;
  data: Record<string, unknown>;
  retries?: number;
  manualRetries?: number;
  createdAt: string;
}

export type GsWebhookEvent =
  | "prospection.started"
  | "prospection.won"
  | "prospection.lost"
  | "prospection.handover"
  | "activity.finished"
  | "call.started"
  | "call.finished"
  | "call.transcribed";

/** Activity (TaskExecution) types GS reports on `activity.finished`. */
export type GsActivityType =
  | "SEARCH"
  | "EMAIL"
  | "CALL"
  | "LINKEDIN_MESSAGE"
  | "WHATSAPP_MESSAGE"
  | "SCHEDULE_MEETING";

// --- transport ---------------------------------------------------------------

function buildUrl(
  path: string,
  apiKey: string,
  params?: Record<string, string | number | undefined>,
): string {
  const url = new URL(`${GS_BASE}${path}`);
  url.searchParams.set("apiKey", apiKey);
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  return url.toString();
}

async function gsFetch<T>(
  url: string,
  init: RequestInit,
): Promise<GsResult<T>> {
  let resp: Response;
  try {
    resp = await fetch(url, init);
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }

  const raw = await resp.text();

  if (resp.status === 429) {
    const retryAfter = Number(resp.headers.get("retry-after") ?? "60");
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: Number.isFinite(retryAfter) ? retryAfter : 60,
      raw: raw.slice(0, 300),
      error: "rate limited",
    };
  }

  if (!resp.ok) {
    return { ok: false, status: resp.status, raw: raw.slice(0, 500) };
  }

  if (!raw) return { ok: true, status: resp.status };

  try {
    return { ok: true, status: resp.status, data: JSON.parse(raw) as T };
  } catch {
    return { ok: false, status: resp.status, error: "unparseable response", raw: raw.slice(0, 300) };
  }
}

function jsonHeaders() {
  return { "Accept": "application/json", "Content-Type": "application/json" };
}

// --- endpoints ---------------------------------------------------------------

/**
 * Adds a lead to a cadence AND starts a prospection in one call.
 *
 * IMPORTANT (from the spec): a prospection is only created automatically when
 * the cadence has auto-distribution enabled. If it's off and no `responsibleId`
 * is supplied, the lead is merely *linked* to the cadence and NO prospection
 * starts — which means no `prospection.started` webhook and nothing to drive
 * the Clint stage mirror. Callers should pass `responsibleId` when they can't
 * guarantee auto-distribution.
 */
export async function pushLeadToRoutine(
  apiKey: string,
  routineId: string,
  lead: GsLeadInput,
): Promise<GsResult<GsLead>> {
  return await gsFetch<GsLead>(
    buildUrl(`/routines/${encodeURIComponent(routineId)}/lead`, apiKey),
    { method: "POST", headers: jsonHeaders(), body: JSON.stringify(lead) },
  );
}

export async function listRoutines(apiKey: string): Promise<GsResult<GsRoutine[]>> {
  const res = await gsFetch<{ data?: GsRoutine[] }>(
    buildUrl("/routines", apiKey, { limit: 100 }),
    { method: "GET", headers: { "Accept": "application/json" } },
  );
  if (!res.ok) return { ...res, data: undefined };
  return { ...res, data: res.data?.data ?? [] };
}

/** Finalizes a prospection as WON or LOST. lostReason is required for LOST. */
export async function finishProspection(
  apiKey: string,
  prospectionId: string,
  status: "WON" | "LOST",
  lostReason?: string,
): Promise<GsResult<{ data?: GsProspection }>> {
  const body: Record<string, string> = { status };
  if (status === "LOST") body.lostReason = lostReason?.trim() || "Sem motivo informado";
  return await gsFetch(
    buildUrl(`/prospections/${encodeURIComponent(prospectionId)}/finish`, apiKey),
    { method: "PATCH", headers: jsonHeaders(), body: JSON.stringify(body) },
  );
}

export async function listProspections(
  apiKey: string,
  params: { status?: string; routineIds?: string; leadId?: string; limit?: number; page?: number },
): Promise<GsResult<GsProspection[]>> {
  const res = await gsFetch<{ data?: GsProspection[] }>(
    buildUrl("/prospections", apiKey, { limit: 100, ...params }),
    { method: "GET", headers: { "Accept": "application/json" } },
  );
  if (!res.ok) return { ...res, data: undefined };
  return { ...res, data: res.data?.data ?? [] };
}

/**
 * Fetches prospections for a routine set and filters by status IN MEMORY.
 *
 * The `status` query parameter on /prospections is BROKEN — verified against
 * the live API, it returns zero rows for every value tried (EXHAUSTED,
 * lowercase, comma lists), while the same request without it returns the full
 * set including plenty of EXHAUSTED rows. Sending it silently matches nothing.
 *
 * That matters because EXHAUSTED is the single most common terminal state
 * (77 of 100 sampled), so trusting the filter would mean exhausted leads never
 * get mirrored to PERDIDOS — a silent hole in the most common outcome.
 *
 * `routineIds` and `leadId`, by contrast, do filter correctly.
 */
export async function listProspectionsByStatus(
  apiKey: string,
  routineIds: string,
  statuses: ReadonlySet<GsProspectionStatus>,
  maxPages = 5,
): Promise<GsResult<GsProspection[]>> {
  const out: GsProspection[] = [];
  const PAGE = 100;
  for (let page = 1; page <= maxPages; page++) {
    const res = await listProspections(apiKey, { routineIds, limit: PAGE, page });
    if (!res.ok) return { ...res, data: out.length ? out : undefined };
    const batch = res.data ?? [];
    for (const p of batch) {
      if (p.status && statuses.has(p.status)) out.push(p);
    }
    if (batch.length < PAGE) break;
  }
  return { ok: true, data: out };
}

/**
 * Conversation threads. Used to detect an inbound reply
 * (`lastIncomingMessageAt`), which is the EM CONVERSA signal — GS fires no
 * webhook for inbound messages, so this has to be polled.
 *
 * Prefer the unfiltered form on a cron tick: one paginated read covers every
 * lead, whereas filtering per lead costs one read each and would burn the
 * 200 reads/min budget as soon as the pipeline has any volume.
 */
export async function listThreads(
  apiKey: string,
  params: { lead?: string; limit?: number; page?: number } = {},
): Promise<GsResult<GsThread[]>> {
  const res = await gsFetch<{ data?: GsThread[] }>(
    buildUrl("/conversations/threads", apiKey, { limit: 100, ...params }),
    { method: "GET", headers: { "Accept": "application/json" } },
  );
  if (!res.ok) return { ...res, data: undefined };
  return { ...res, data: res.data?.data ?? [] };
}

export async function listThreadsForLead(
  apiKey: string,
  leadId: string,
): Promise<GsResult<GsThread[]>> {
  return await listThreads(apiKey, { lead: leadId, limit: 50 });
}

// --- webhook signature -------------------------------------------------------

// GS signs each delivery with HMAC-SHA256 over the RAW body. Their own guide
// tells you to "substitua pelo nome exato do cabeçalho de assinatura" — i.e.
// they do not publish the header name. We therefore scan a candidate list and,
// failing that, any header that looks signature-ish. gsengage-webhook logs the
// full header set on first delivery so the real name can be pinned here.
const SIGNATURE_HEADER_CANDIDATES = [
  "x-gs-signature",
  "x-gsengage-signature",
  "x-engage-signature",
  "x-webhook-signature",
  "x-hub-signature-256",
  "x-signature",
  "signature",
];

/** Finds the signature header, tolerating an unknown name. */
export function findSignatureHeader(
  headers: Headers,
): { name: string; value: string } | null {
  for (const name of SIGNATURE_HEADER_CANDIDATES) {
    const value = headers.get(name);
    if (value) return { name, value };
  }
  // Fallback: any header whose name mentions signature/digest and whose value
  // looks like a hex digest.
  for (const [name, value] of headers.entries()) {
    if (!/signature|digest|hmac/i.test(name)) continue;
    if (/^[a-f0-9]{64}$/i.test(value.replace(/^sha256=/i, ""))) {
      return { name, value };
    }
  }
  return null;
}

async function hmacSha256Hex(secret: string, rawBody: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(rawBody));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Length-independent constant-time compare (no early return on mismatch). */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verifies a webhook delivery.
 *
 * `rawBody` MUST be the exact bytes received (`await req.text()`) — never a
 * re-serialized JSON object, or the digest won't match.
 *
 * Accepts both bare hex and the `sha256=<hex>` form, since the header format
 * isn't documented either.
 */
export async function verifyWebhookSignature(
  secret: string,
  rawBody: string,
  received: string,
): Promise<boolean> {
  const expected = await hmacSha256Hex(secret, rawBody);
  const normalized = received.trim().replace(/^sha256=/i, "").toLowerCase();
  return timingSafeEqual(expected, normalized);
}
