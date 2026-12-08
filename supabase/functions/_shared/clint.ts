// Shared Clint CRM helpers (https://api.clint.digital/v1, header `api-token`).
//
// Used by whatsapp-webhook to tag a replying contact with `salus_sp_interessado`,
// and by gsengage-sync / gsengage-webhook to read the IA GROWTH pipeline and
// move deals between its stages as the GS Engage AI SDR works each lead.
//
// NOTE ON VERIFICATION: every write path here is verified against Clint's
// OpenAPI reference (clint-api.readme.io) AND exercised against the live API —
// POST /contacts, /deals, /tags and /contacts/{id}/tags. See addTagToContact
// for the one that bites: updating a contact with a `tags` field returns 200
// and silently discards it.

const CLINT_BASE = "https://api.clint.digital/v1";

export interface ClintTag {
  id?: string;
  name?: string;
}

export interface ClintContact {
  id?: string;
  name?: string;
  email?: string | null;
  phone?: string;
  tags?: ClintTag[];
  fields?: Record<string, unknown>;
  organization?: {
    id?: string;
    name?: string | null;
    fields?: Record<string, unknown>;
  };
}

export interface ClintResult<T> {
  ok: boolean;
  data?: T;
  status?: number;
  raw?: string;
  error?: string;
}

function headers(apiKey: string) {
  return { "Accept": "application/json", "api-token": apiKey };
}

// Compare two phone strings on their trailing digits so formatting and an
// optional 55 country code don't cause misses (5511999999999 ~ 11999999999).
function phoneMatches(a: string, b: string): boolean {
  const da = a.replace(/\D/g, "");
  const db = b.replace(/\D/g, "");
  if (da.length < 8 || db.length < 8) return false;
  // Só os 8 últimos dígitos são estáveis num celular BR: o nono dígito aparece
  // ou não conforme a origem do dado (o WhatsApp costuma omiti-lo). Comparar
  // mais que isso faz o mesmo número parecer duas pessoas diferentes.
  if (da.slice(-8) !== db.slice(-8)) return false;
  // ...mas o sufixo sozinho colide entre DDDs, então o DDD tem de bater.
  const ddd = (d: string) => {
    const nat = d.startsWith("55") && (d.length === 12 || d.length === 13) ? d.slice(2) : d;
    return nat.length >= 10 ? nat.slice(0, 2) : "";
  };
  const [ea, eb] = [ddd(da), ddd(db)];
  return ea === "" || eb === "" || ea === eb;
}

/**
 * Finds a contact by phone.
 *
 * Filters with `phone`, which is the documented parameter. An earlier version
 * passed `search` — a parameter Clint does not implement. It was not rejected;
 * it was IGNORED, so every lookup returned the same arbitrary first page of
 * contacts and the trailing-digit match below almost never hit. The visible
 * symptom was silent duplication: every caller concluded "no such contact" and
 * created a new one alongside the real record.
 *
 * The number is sent as national digits (no 55), because that is how Clint
 * stores it — the country code lives in the separate `ddi` field. The
 * trailing-digit match is kept as a guard against a loose server-side match.
 */
export async function findContactByPhone(
  apiKey: string,
  phone: string,
): Promise<ClintResult<ClintContact | null>> {
  const url = new URL(`${CLINT_BASE}/contacts`);
  url.searchParams.set("phone", splitBrPhone(phone).phone);
  url.searchParams.set("limit", "50");

  let resp: Response;
  try {
    resp = await fetch(url.toString(), { headers: headers(apiKey) });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };

  let list: ClintContact[] = [];
  try {
    const parsed = JSON.parse(raw);
    list = Array.isArray(parsed) ? parsed : (parsed?.data ?? parsed?.contacts ?? []);
  } catch {
    return { ok: false, status: resp.status, error: "unparseable contacts response" };
  }
  const match = list.find((c) => c.phone && phoneMatches(c.phone, phone)) ?? null;
  return { ok: true, status: resp.status, data: match };
}

// Lists tags and resolves one by (case-insensitive) name.
export async function resolveTagByName(
  apiKey: string,
  name: string,
): Promise<ClintResult<ClintTag | null>> {
  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}/tags?limit=200`, { headers: headers(apiKey) });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };

  let list: ClintTag[] = [];
  try {
    const parsed = JSON.parse(raw);
    list = Array.isArray(parsed) ? parsed : (parsed?.data ?? parsed?.tags ?? []);
  } catch {
    return { ok: false, status: resp.status, error: "unparseable tags response" };
  }
  const want = name.toLowerCase();
  const match = list.find((t) => (t.name ?? "").toLowerCase() === want) ?? null;
  return { ok: true, status: resp.status, data: match };
}

/**
 * Attaches a tag to an existing contact.
 *
 * Uses the dedicated POST /contacts/{id}/tags endpoint, whose body is a BARE
 * JSON ARRAY OF TAG NAMES (not ids, not an object) and which answers 204 with
 * no body.
 *
 * This is worth stating loudly because the obvious-looking alternative is a
 * silent data-loss trap: POST /contacts/{id} with a `tags` field returns 200
 * OK and simply ignores the field. The contact comes back with tags: [] and
 * nothing anywhere reports a failure — verified against the live API on
 * 2026-08-18, after a send recorded itself as "tagged" while Clint had stored
 * no tag at all.
 *
 * The endpoint is additive, so existing tags do not need to be merged in.
 */
export async function addTagToContact(
  apiKey: string,
  contact: ClintContact,
  tag: ClintTag,
): Promise<ClintResult<unknown>> {
  if (!contact.id) return { ok: false, error: "contact has no id" };
  const name = tag.name;
  if (!name) return { ok: false, error: "tag has no name" };

  const already = (contact.tags ?? []).some(
    (t) => (t.name ?? "").toLowerCase() === name.toLowerCase(),
  );
  if (already) return { ok: true, data: { skipped: "already tagged" } };

  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}/contacts/${encodeURIComponent(contact.id)}/tags`, {
      method: "POST",
      headers: { ...headers(apiKey), "Content-Type": "application/json" },
      body: JSON.stringify([name]),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };
  return { ok: true, status: resp.status, raw: raw.slice(0, 300) };
}

// High-level orchestration used by the webhook: find contact by phone, resolve
// the tag, attach it. Returns the contact id (for persistence) and a status
// string describing what happened, plus any error detail for logging.
export async function tagContactByPhone(
  apiKey: string,
  phone: string,
  tagName: string,
): Promise<{ contactId?: string; status: string; error?: string }> {
  const found = await findContactByPhone(apiKey, phone);
  if (!found.ok) {
    return { status: "find_failed", error: found.error ?? found.raw ?? `http ${found.status}` };
  }
  if (!found.data) return { status: "contact_not_found" };

  const tag = await resolveTagByName(apiKey, tagName);
  if (!tag.ok) {
    return {
      contactId: found.data.id,
      status: "tag_lookup_failed",
      error: tag.error ?? tag.raw ?? `http ${tag.status}`,
    };
  }
  if (!tag.data) {
    return { contactId: found.data.id, status: "tag_not_found" };
  }

  const res = await addTagToContact(apiKey, found.data, tag.data);
  if (!res.ok) {
    return {
      contactId: found.data.id,
      status: "tag_write_failed",
      error: res.error ?? res.raw ?? `http ${res.status}`,
    };
  }
  return { contactId: found.data.id, status: "tagged" };
}

// --- Origins, stages and deal writes ----------------------------------------
//
// Clint's Origins group is READ-ONLY (only GET /origins and GET /origins/{id}
// exist — there is no endpoint to create, rename or reorder stages). The IA
// GROWTH pipeline is therefore maintained by hand in the Clint UI, and this
// module only reads it. Deals, by contrast, are fully writable: POST /deals
// creates one (see createDeal below) and POST /deals/{id} updates it.

/** A stage belongs to an origin. `type` is BASE | CUSTOM | CLOSING. */
export interface ClintStage {
  id: string;
  label: string;
  order: number;
  type?: string;
}

export interface ClintOrigin {
  id: string;
  name?: string;
  group?: { id?: string; name?: string };
  stages?: ClintStage[];
  archived_at?: string | null;
}

export interface ClintDealRef {
  id: string;
  origin_id?: string;
  stage_id?: string;
  stage?: { id?: string; label?: string; order?: number };
  status?: "OPEN" | "WON" | "LOST";
  created_at?: string;
  updated_stage_at?: string;
  contact?: ClintContact;
  fields?: Record<string, unknown>;
}

/** Reads one origin, including its `stages[]`. */
export async function getOrigin(
  apiKey: string,
  originId: string,
): Promise<ClintResult<ClintOrigin | null>> {
  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}/origins/${encodeURIComponent(originId)}`, {
      headers: headers(apiKey),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };

  try {
    const parsed = JSON.parse(raw);
    const origin = (parsed?.data ?? parsed) as ClintOrigin;
    return { ok: true, status: resp.status, data: origin ?? null };
  } catch {
    return { ok: false, status: resp.status, error: "unparseable origin response" };
  }
}

/**
 * Normalizes a stage label for comparison: strips accents, lowercases, and
 * collapses every run of non-alphanumeric characters to a single space.
 *
 * That last part matters — "HANDOVER — SDR HUMANO" (em dash), "HANDOVER - SDR
 * HUMANO" (hyphen) and "Handover  SDR  Humano" all normalize to the same key,
 * so a cosmetic edit in the Clint UI doesn't silently break the mapping.
 */
export function normalizeStageLabel(label: string): string {
  return (label ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Resolves a stage by label within an origin's stage list. */
export function resolveStageByLabel(
  stages: ClintStage[],
  label: string,
): ClintStage | null {
  const want = normalizeStageLabel(label);
  return stages.find((s) => normalizeStageLabel(s.label) === want) ?? null;
}

export interface ClintDealPatch {
  stage_id?: string;
  status?: "OPEN" | "WON" | "LOST";
  lost_status_id?: string;
  user_id?: string;
  origin_id?: string;
  name?: string;
  value?: number;
  fields?: Record<string, unknown>;
}

/**
 * Updates a deal. Note the method is POST (not PATCH/PUT) — that's Clint's
 * convention for updates across contacts, deals and organizations.
 */
export async function updateDeal(
  apiKey: string,
  dealId: string,
  patch: ClintDealPatch,
): Promise<ClintResult<{ id?: string }>> {
  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}/deals/${encodeURIComponent(dealId)}`, {
      method: "POST",
      headers: { ...headers(apiKey), "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };
  try {
    return { ok: true, status: resp.status, data: JSON.parse(raw) };
  } catch {
    return { ok: true, status: resp.status, raw: raw.slice(0, 300) };
  }
}

/**
 * Reads a contact by id.
 *
 * Needed because the deal payload carries only a slim contact (ddi, email, id,
 * instagram, name, phone) — `organization` and `fields` appear ONLY here. Same
 * reason clint-poll fetches contact detail separately.
 */
export async function getContact(
  apiKey: string,
  contactId: string,
): Promise<ClintResult<ClintContact | null>> {
  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}/contacts/${encodeURIComponent(contactId)}`, {
      headers: headers(apiKey),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };
  try {
    const parsed = JSON.parse(raw);
    return {
      ok: true,
      status: resp.status,
      data: (parsed?.data ?? parsed?.contact ?? parsed) as ClintContact,
    };
  } catch {
    return { ok: false, status: resp.status, error: "unparseable contact response" };
  }
}

/** A configured loss reason (motivo de perda). */
export interface ClintLostStatus {
  id: string;
  name: string;
}

/** Lists the account's loss reasons, for stamping onto a LOST deal. */
export async function listLostStatuses(
  apiKey: string,
): Promise<ClintResult<ClintLostStatus[]>> {
  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}/lost-status?limit=100`, { headers: headers(apiKey) });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed?.data ?? []);
    return { ok: true, status: resp.status, data: list as ClintLostStatus[] };
  } catch {
    return { ok: false, status: resp.status, error: "unparseable lost-status response" };
  }
}

/** Reads a single deal by id. */
export async function getDeal(
  apiKey: string,
  dealId: string,
): Promise<ClintResult<ClintDealRef | null>> {
  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}/deals/${encodeURIComponent(dealId)}`, {
      headers: headers(apiKey),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };
  try {
    const parsed = JSON.parse(raw);
    return {
      ok: true,
      status: resp.status,
      data: (parsed?.data ?? parsed?.deal ?? parsed) as ClintDealRef,
    };
  } catch {
    return { ok: false, status: resp.status, error: "unparseable deal response" };
  }
}

/** Lists deals in one origin created at/after `createdAtStart`. */
export async function listDealsByOrigin(
  apiKey: string,
  originId: string,
  createdAtStart: string,
  page = 1,
  limit = 200,
): Promise<ClintResult<ClintDealRef[]>> {
  const url = new URL(`${CLINT_BASE}/deals`);
  url.searchParams.set("origin_id", originId);
  url.searchParams.set("created_at_start", createdAtStart);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("page", String(page));

  let resp: Response;
  try {
    resp = await fetch(url.toString(), { headers: headers(apiKey) });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };

  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : (parsed?.data ?? parsed?.deals ?? []);
    return { ok: true, status: resp.status, data: list as ClintDealRef[] };
  } catch {
    return { ok: false, status: resp.status, error: "unparseable deals response" };
  }
}

// --- Creation: contacts, deals and tags -------------------------------------
//
// Verified against Clint's OpenAPI reference (clint-api.readme.io):
//   POST /contacts  — all fields optional; returns { id }
//   POST /deals     — origin_id REQUIRED; returns { id }
//   POST /tags      — name + color both required
//
// Note that Clint keeps the country code in a separate `ddi` field: a BR mobile
// is { ddi: "+55", phone: "11999999999" }, NOT phone: "5511999999999". Passing
// the 55 inline creates a contact whose phone never matches a search, which is
// exactly the kind of duplicate that pollutes a pipeline.

/** Splits normalized international digits (5511999999999) into Clint's ddi + phone. */
export function splitBrPhone(phone: string): { ddi: string; phone: string } {
  const d = (phone ?? "").replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    return { ddi: "+55", phone: d.slice(2) };
  }
  return { ddi: "+55", phone: d };
}

function jsonHeaders(apiKey: string) {
  return { ...headers(apiKey), "Content-Type": "application/json" };
}

// Shared POST + parse for the create endpoints. Clint returns { id } on 200/201;
// the tag endpoint documents no body, so a missing id is not treated as failure.
async function postJson(
  apiKey: string,
  path: string,
  body: Record<string, unknown>,
): Promise<ClintResult<{ id?: string }>> {
  let resp: Response;
  try {
    resp = await fetch(`${CLINT_BASE}${path}`, {
      method: "POST",
      headers: jsonHeaders(apiKey),
      body: JSON.stringify(body),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }
  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 500) };
  try {
    const parsed = JSON.parse(raw);
    return { ok: true, status: resp.status, data: parsed?.data ?? parsed, raw: raw.slice(0, 300) };
  } catch {
    return { ok: true, status: resp.status, raw: raw.slice(0, 300) };
  }
}

export interface NewContact {
  name?: string | null;
  /** Normalized international digits (5511999999999) — split into ddi/phone here. */
  phone: string;
  email?: string | null;
  fields?: Record<string, unknown>;
}

/** Creates a contact. Returns the new contact id. */
export async function createContact(
  apiKey: string,
  input: NewContact,
): Promise<ClintResult<{ id?: string }>> {
  const { ddi, phone } = splitBrPhone(input.phone);
  const body: Record<string, unknown> = { ddi, phone };
  if (input.name) body.name = input.name;
  if (input.email) body.email = input.email;
  if (input.fields) body.fields = input.fields;
  return postJson(apiKey, "/contacts", body);
}

/**
 * Finds a contact by phone, creating it when absent.
 *
 * `created` tells the caller which path ran — worth surfacing, because a blast
 * that reports 100% created means the phone match is broken, not that every
 * lead is new.
 */
export async function findOrCreateContact(
  apiKey: string,
  phone: string,
  name?: string | null,
): Promise<{ contactId?: string; created: boolean; error?: string }> {
  const found = await findContactByPhone(apiKey, phone);
  if (found.ok && found.data?.id) {
    return { contactId: found.data.id, created: false };
  }
  if (!found.ok) {
    // A failed lookup must NOT fall through to create — that would duplicate an
    // existing contact every time Clint has a bad minute.
    return {
      created: false,
      error: `find_failed: ${found.error ?? found.raw ?? `http ${found.status}`}`,
    };
  }
  const made = await createContact(apiKey, { phone, name });
  if (!made.ok) {
    return {
      created: false,
      error: `create_failed: ${made.error ?? made.raw ?? `http ${made.status}`}`,
    };
  }
  return { contactId: made.data?.id, created: true };
}

export interface NewDeal {
  originId: string;
  stageId?: string;
  contactId?: string;
  name?: string | null;
  /** Normalized international digits; only used when contactId is absent. */
  phone?: string;
  email?: string | null;
  value?: number;
  userId?: string;
  fields?: Record<string, unknown>;
}

/**
 * Creates a deal in an origin, optionally landing it directly on a stage.
 *
 * `name` and `phone` are sent ONLY when no contactId is given. Despite being
 * documented as the deal's own name, `name` is applied to the deal's CONTACT:
 * posting it alongside an existing contact_id RENAMES that contact (verified
 * live on 2026-08-18 — an existing CRM record was silently overwritten with the
 * name from an imported spreadsheet). When we already resolved the contact, its
 * name is the CRM's to own, not ours to clobber with whatever a campaign list
 * happened to spell.
 */
export async function createDeal(
  apiKey: string,
  input: NewDeal,
): Promise<ClintResult<{ id?: string }>> {
  const body: Record<string, unknown> = { origin_id: input.originId };
  if (input.stageId) body.stage_id = input.stageId;
  if (input.contactId) body.contact_id = input.contactId;
  if (!input.contactId) {
    if (input.name) body.name = input.name;
    if (input.phone) body.phone = splitBrPhone(input.phone).phone;
  }
  if (input.email) body.email = input.email;
  if (typeof input.value === "number") body.value = input.value;
  if (input.userId) body.user_id = input.userId;
  if (input.fields) body.fields = input.fields;
  return postJson(apiKey, "/deals", body);
}

/** One of the 16 hex colors Clint accepts for a tag. */
export const CLINT_TAG_COLORS = [
  "#f44336", "#e91e63", "#9c27b0", "#673ab7", "#3f51b5", "#2196f3",
  "#03a9f4", "#00bcd4", "#009688", "#4caf50", "#8bc34a", "#faa200",
  "#ff9800", "#ff5722", "#795548", "#607d8b",
] as const;

/**
 * Resolves a tag by name, creating it when it doesn't exist yet.
 *
 * The create response body is undocumented, so we always re-resolve by name
 * afterwards rather than trusting a returned id. That also makes the function
 * safe under concurrency: two webhook deliveries racing to create the same tag
 * both end up reading the same row back.
 */
export async function ensureTag(
  apiKey: string,
  name: string,
  color: string = "#4caf50",
): Promise<ClintResult<ClintTag | null>> {
  const existing = await resolveTagByName(apiKey, name);
  if (!existing.ok) return existing;
  if (existing.data) return existing;

  const made = await postJson(apiKey, "/tags", { name, color });
  if (!made.ok) return { ok: false, status: made.status, raw: made.raw, error: made.error };

  return resolveTagByName(apiKey, name);
}
