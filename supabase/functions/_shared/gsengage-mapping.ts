// Mapping layer between Clint (CRM / pipeline) and GS Engage (AI SDR).
//
// Both gsengage-sync (outbound push) and gsengage-webhook (inbound events)
// import from here so the stage vocabulary has exactly one definition. This
// module is pure — no fetch, no env — which is what makes it unit-testable.
//
// The Clint IA GROWTH pipeline is maintained BY HAND in the Clint UI (Clint's
// Origins API is read-only). These labels must match the stages there; they are
// resolved to stage UUIDs at runtime via resolveStageByLabel, so a rename in
// Clint only requires editing the label here — never a UUID hunt.

import type { ClintDealRef, ClintLostStatus } from "./clint.ts";
import { normalizeStageLabel } from "./clint.ts";
import type { GsLeadInput, GsWebhookEnvelope, GsActivityType } from "./gsengage.ts";
import { toE164BrPhone } from "./br-phone.ts";

/** Clint origin "IA GROWTH" (group Comercial). */
export const IA_GROWTH_ORIGIN_ID = "5d1d8272-250b-4ffe-970e-3a9f57e6cfc1";

/**
 * Clint origin → GS Engage cadence (routine).
 *
 * A deal whose origin is NOT in this map is skipped, never defaulted. Falling
 * back to some default cadence would mean any new Clint funnel silently starts
 * firing AI outreach at real people.
 *
 * Points at "Cadencia - Vanguard" (AI_DRIVEN), which carries the
 * "Agente de Qualificação - Vanguard" agent and is the live cadence.
 *
 * It replaced "Cadência Vanguard" (6a35a23c1426a12146544a0b), deleted
 * 2026-07-31 mid-run. Cadences do get swapped under us, so gsengage-sync
 * preflights deletedAt before pushing — otherwise a dead cadence burns a whole
 * batch of writes against the rate limit before anyone notices.
 *
 * GS's API is read-only on cadences: execution mode, steps and agent are
 * managed in the GS UI. This map only chooses which cadence receives leads.
 *
 * The sandbox "[Teste][Clint]" (6a35a1a61067ddac38e9226c) is MANUAL, so leads
 * sent there queue without the AI contacting anyone. Swap it back here to
 * return to dry-run behaviour.
 */
export const ORIGIN_ROUTINES: Record<string, string> = {
  [IA_GROWTH_ORIGIN_ID]: "6a6cafdc397f38b75c23d756",
};

/**
 * Clint CONTACT custom field whose value is the GS cadence NAME, verbatim
 * ("Formação", "Maestro & Match", "Cadencia - Vanguard").
 *
 * Routing by name rather than by a hardcoded product→id table means adding a
 * product is a GS + Clint config change with no code change at all.
 *
 * It lives on the contact, not the deal — worth knowing, because a contact
 * outlives any one deal. The field is single-valued (SELECT), so a returning
 * lead interested in another product OVERWRITES it rather than accumulating.
 * In practice the push happens within ~a minute of the deal being created, so
 * we read whatever capture set; but a very old deal re-pushed later would pick
 * up the contact's current product, not its original one.
 */
export const CADENCE_FIELD_KEY = "cadencia";

export interface CadenceResolution {
  routineId: string | null;
  /** Machine-readable, stored in last_status and logged. */
  reason: string;
}

/**
 * Picks the GS cadence for a deal.
 *
 * Order: the contact's `cadencia` field wins; otherwise the origin fallback so
 * leads keep flowing while the field is rolled out. A value that is set but
 * unresolvable SKIPS — never falls back — because a typo or a cadence renamed
 * in GS silently routing real people into the wrong AI playbook is far worse
 * than not sending them at all.
 *
 * `liveRoutinesByName` must contain ONLY cadences with deletedAt == null: a
 * deleted cadence still reports status "ACTIVE", and "Cadência Vanguard"
 * (deleted) vs "Cadencia - Vanguard" (live) normalize apart by one character.
 */
export function resolveRoutineForDeal(
  deal: ClintDealRef,
  liveRoutinesByName: Map<string, string[]>,
): CadenceResolution {
  const raw = deal.contact?.fields?.[CADENCE_FIELD_KEY];
  const wanted = typeof raw === "string" ? raw.trim() : "";

  if (wanted) {
    const ids = liveRoutinesByName.get(normalizeStageLabel(wanted));
    if (!ids || ids.length === 0) {
      return { routineId: null, reason: `cadence_not_found:${wanted}`.slice(0, 200) };
    }
    if (ids.length > 1) {
      // Two live cadences share a name. Refuse rather than pick one at random.
      return { routineId: null, reason: `cadence_ambiguous:${wanted}`.slice(0, 200) };
    }
    return { routineId: ids[0], reason: `field:${wanted}`.slice(0, 200) };
  }

  const fallback = ORIGIN_ROUTINES[deal.origin_id ?? ""];
  if (fallback) return { routineId: fallback, reason: "origin_fallback" };
  return { routineId: null, reason: "no_cadence" };
}

/**
 * Stage labels as they appear in the Clint IA GROWTH pipeline, in funnel order.
 *
 * Each maps to a distinct GS Engage signal — see decideFromEnvelope. The order
 * here is the order in Clint, which is what makes the monotonic guard work.
 *
 * Deliberately NOT modelled: `prospection.handover`. The OpenAPI spec mentions
 * it twice, both times as a bare enum value, and never defines it. A prospection
 * carries both a `responsible` (human User) and an `agent` (Agente de IA), so
 * handover is some ownership change — but the spec won't say whether that's
 * AI→human or human→human, and a stage built on that guess would put a wrong
 * label on real cards. Handover deliveries are recorded and change nothing.
 * If GS clarifies it later, add a label here and a case in decideFromEnvelope.
 */
export const STAGE = {
  NOVO_LEAD: "NOVO LEAD",
  EM_PROSPECCAO: "EM PROSPECÇÃO",
  CONTATO_FEITO: "CONTATO FEITO",
  EM_CONVERSA: "EM CONVERSA",
  CALL_AGENDADA: "CALL AGENDADA",
  PERDIDOS: "PERDIDOS",
} as const;

// PERDIDOS is the CLOSING (highest-order) stage, matching the SDR and Auditorio
// pipelines where the closing stage is literally "Perdido". Two consequences,
// both wanted:
//   * a lead lost at any point moves there, so the team SEES the rejects on the
//     board instead of them only being flagged by the deal's status field;
//   * being highest-order makes it terminal under shouldAdvance — no late or
//     retried webhook can resurrect a lost card.

// --- loss reasons ------------------------------------------------------------
//
// PERDIDOS means "the AI didn't qualify this lead", and the team will want to
// know WHY. Clint has configurable loss reasons (GET /v1/lost-status) which
// stamp onto the deal as `lost_status_id`; GS supplies a free-text `lostReason`
// on prospection.lost. These are matched by NAME at runtime — never hardcoded
// UUIDs — so the account's reasons can be edited without a code change.

/**
 * The eight reasons GS Engage actually emits, observed across the account's
 * real lost prospections (GET /prospections?status=LOST). NOT invented — these
 * are the verbatim strings.
 *
 * Create these in Clint (Configurações → Motivos de perda) and the mapping
 * becomes an exact name match with no guessing at all. Until then the alias
 * table below routes what it safely can to the pre-existing reasons.
 */
export const GS_LOST_REASONS = [
  "Sem interesse / Não quis conversar",
  "Sem perfil (redflag)",
  "Não é a pessoa certa",
  "Não abordar novamente - LGPD",
  "Nossa solução não atende",
  "Lead atingiu o fim da Cadência",
  "Não é o momento certo",
  "Erro na construção da lista (ICP, Persona, Contatos)",
] as const;

/**
 * Loss reason for a cadence that ran out. GS's own wording comes first; the
 * legacy Clint reason is the fallback for accounts that haven't created it yet.
 *
 * Both paths are real: GS closes some end-of-cadence leads as LOST carrying
 * this reason (webhook), and leaves others sitting in EXHAUSTED (polled). An
 * earlier note here claimed EXHAUSTED was never used — that was an artifact of
 * GS's broken `status` filter, not reality. See listProspectionsByStatus.
 */
export const LOST_REASON_EXHAUSTED = "Lead atingiu o fim da Cadência";
const LOST_REASON_EXHAUSTED_FALLBACK = "Tentativas esgotadas";

/**
 * Fragments of GS's lostReason → the Clint reason to use when no exact match
 * exists. Keys are matched as substrings of the NORMALIZED reason (accent- and
 * case-insensitive).
 *
 * Derived from the REAL strings above, not from guesswork. Four of GS's eight
 * reasons deliberately have NO alias — "Não é a pessoa certa", "Não abordar
 * novamente - LGPD", "Nossa solução não atende" and the ICP/list-construction
 * error have no honest equivalent among the pre-existing Clint reasons.
 * Forcing them into "Sem perfil" would put a wrong explanation on a real deal,
 * and mislabeling the LGPD one — a legal do-not-contact flag — would be worse
 * than leaving it blank. They resolve to null and get logged until the proper
 * reasons are created in Clint.
 */
const LOST_REASON_ALIASES: ReadonlyArray<[fragment: string, clintName: string]> = [
  ["sem interess", "Sem interesse"],
  ["nao quis conversar", "Sem interesse"],
  ["nao interess", "Sem interesse"],
  ["sem perfil", "Sem perfil"],
  ["redflag", "Sem perfil"],
  ["fim da cadencia", "Tentativas esgotadas"],
  ["esgotad", "Tentativas esgotadas"],
  ["sem retorno", "Tentativas esgotadas"],
  ["nao respond", "Tentativas esgotadas"],
  ["momento certo", "Optou por não fazer no momento"],
  ["outro momento", "Optou por não fazer no momento"],
  ["telefone", "Telefone incorreto"],
  ["numero errado", "Telefone incorreto"],
  ["duplicad", "Lead duplicado"],
  ["sem dinheiro", "Sem dinheiro"],
  ["orcamento", "Sem dinheiro"],
  ["ja e membro", "Já é membro"],
  ["ja e client", "Já é membro"],
  ["concorrent", "Comprou com outra empresa"],
  ["outra empresa", "Comprou com outra empresa"],
];

/**
 * Resolves GS's free-text lostReason to one of the account's Clint loss reasons.
 *
 * Returns null when nothing matches — deliberately. Stamping a plausible-looking
 * but wrong reason would put a fabricated explanation on a real lost deal, which
 * is worse than leaving it blank; the caller logs the raw text instead.
 */
export function matchLostStatus(
  statuses: ClintLostStatus[],
  gsLostReason: string | null | undefined,
): ClintLostStatus | null {
  if (!statuses.length) return null;
  const byName = (name: string) =>
    statuses.find((s) => normalizeStageLabel(s.name) === normalizeStageLabel(name)) ?? null;

  const reason = normalizeStageLabel(gsLostReason ?? "");
  if (!reason) return null;

  // 1. exact name match — the path once GS_LOST_REASONS exist in Clint
  const exact = byName(reason);
  if (exact) return exact;

  // 1b. the exhausted case has a documented fallback name
  if (reason === normalizeStageLabel(LOST_REASON_EXHAUSTED)) {
    const fallback = byName(LOST_REASON_EXHAUSTED_FALLBACK);
    if (fallback) return fallback;
  }

  // 2. known alias fragment
  for (const [fragment, clintName] of LOST_REASON_ALIASES) {
    if (reason.includes(fragment)) {
      const hit = byName(clintName);
      if (hit) return hit;
    }
  }

  // 3. a configured reason appearing verbatim inside GS's sentence
  return statuses.find((s) => {
    const n = normalizeStageLabel(s.name);
    return n.length >= 4 && reason.includes(n);
  }) ?? null;
}

/**
 * Activity types that count as "we actually reached out".
 *
 * SEARCH is deliberately absent — it's the AI researching the lead, not
 * contacting them. Counting it would advance cards to CONTATO FEITO before
 * anybody had been contacted, which is exactly the kind of lie that makes a
 * team stop trusting the board.
 */
const CONTACT_ACTIVITY_TYPES: ReadonlySet<string> = new Set<GsActivityType>([
  "EMAIL",
  "CALL",
  "LINKEDIN_MESSAGE",
  "WHATSAPP_MESSAGE",
]);

export interface StageDecision {
  /** Stage to move the Clint deal to, or null to leave it where it is. */
  stageLabel: string | null;
  /** Clint deal status to set, or null to leave unchanged. */
  dealStatus: "WON" | "LOST" | null;
  /** GS's free-text lostReason, to resolve against Clint's loss reasons. */
  gsLostReason?: string | null;
  /** Short machine-readable reason, for logs and the deliveries table. */
  reason: string;
}

const NO_OP: StageDecision = { stageLabel: null, dealStatus: null, reason: "no_mapping" };

/** Pulls the activity type out of an `activity.finished` payload. */
function activityType(data: Record<string, unknown>): string | null {
  const direct = data.type;
  if (typeof direct === "string") return direct;
  // Some payloads nest the activity under `activity` or `taskExecution`.
  for (const key of ["activity", "taskExecution", "task"]) {
    const nested = data[key];
    if (nested && typeof nested === "object") {
      const t = (nested as Record<string, unknown>).type;
      if (typeof t === "string") return t;
    }
  }
  return null;
}

/**
 * True when the payload shows a meeting attached to the prospection.
 *
 * Checks the nested containers too, for the same reason activityType does: GS
 * puts the TaskExecution under `activity`/`taskExecution` in some payloads, and
 * a meeting hiding one level down would read as "no meeting" and leave a booked
 * call sitting in EM CONVERSA.
 */
function hasMeeting(data: Record<string, unknown>): boolean {
  if (data.meeting && typeof data.meeting === "object") return true;
  for (const key of ["activity", "taskExecution", "task"]) {
    const nested = data[key];
    if (nested && typeof nested === "object") {
      const m = (nested as Record<string, unknown>).meeting;
      if (m && typeof m === "object") return true;
    }
  }
  return false;
}

/**
 * Translates a GS Engage webhook delivery into what should happen to the Clint
 * card.
 *
 * Won and lost both move the card AND set the deal status. A loss goes to
 * PERDIDOS so the team sees the rejects on the board; a win goes to CALL
 * AGENDADA, because booking the call IS this funnel's win condition.
 */
export function decideFromEnvelope(envelope: GsWebhookEnvelope): StageDecision {
  const data = envelope.data ?? {};

  switch (envelope.event) {
    // GS accepted the lead and the cadence is running, but nobody has been
    // contacted yet. A card stuck here is the signal that the AI has the lead
    // and hasn't reached out.
    case "prospection.started":
      return {
        stageLabel: STAGE.EM_PROSPECCAO,
        dealStatus: null,
        reason: "prospection_started",
      };

    // A win in this cadence means the AI booked the call, so this is the event
    // that puts the card on CALL AGENDADA.
    //
    // It used to set only the status, on the assumption that an
    // `activity.finished` of type SCHEDULE_MEETING had already moved the card
    // there. It hadn't: across 8 days and 4.5k deliveries not one activity ever
    // decided `meeting_scheduled`, and no card ever passed EM CONVERSA (order
    // 4 of 6). Booked calls sat in EM CONVERSA wearing a WON status while the
    // CALL AGENDADA column stayed permanently empty.
    //
    // The SCHEDULE_MEETING path below is kept: when GS does send one it fires
    // earlier than the win, and the monotonic guard makes the pair idempotent.
    case "prospection.won":
      return { stageLabel: STAGE.CALL_AGENDADA, dealStatus: "WON", reason: "won" };

    // The AI didn't qualify this lead. Carry GS's reason across so PERDIDOS
    // shows WHY, not just that it happened.
    case "prospection.lost":
      return {
        stageLabel: STAGE.PERDIDOS,
        dealStatus: "LOST",
        gsLostReason: typeof data.lostReason === "string" ? data.lostReason : null,
        reason: "lost",
      };

    case "call.transcribed":
      // A transcript means a real two-way conversation happened.
      return { stageLabel: STAGE.EM_CONVERSA, dealStatus: null, reason: "call_transcribed" };

    // Ownership change, undefined in the spec — recorded, never applied.
    case "prospection.handover":
      return { ...NO_OP, reason: "handover_unmapped" };

    case "activity.finished": {
      const type = activityType(data);
      if (type === "SCHEDULE_MEETING" || hasMeeting(data)) {
        return {
          stageLabel: STAGE.CALL_AGENDADA,
          dealStatus: null,
          reason: "meeting_scheduled",
        };
      }
      if (type && CONTACT_ACTIVITY_TYPES.has(type)) {
        return {
          stageLabel: STAGE.CONTATO_FEITO,
          dealStatus: null,
          reason: `contact_${type.toLowerCase()}`,
        };
      }
      // SEARCH and anything unrecognized: record the delivery, change nothing.
      return { ...NO_OP, reason: type ? `ignored_activity_${type.toLowerCase()}` : "activity_no_type" };
    }

    // call.started / call.finished carry no stage meaning on their own — a
    // dialled call that nobody answered isn't a conversation.
    default:
      return NO_OP;
  }
}

/**
 * Monotonic guard. A stage move is applied only when it advances the card.
 *
 * GS webhooks arrive out of order and are retried, so without this a late
 * `activity.finished` (EMAIL) would drag a card back from CALL AGENDADA to
 * CONTATO FEITO and the team would watch leads march backwards.
 *
 * It also makes PERDIDOS terminal, since it is the highest-order stage.
 */
export function shouldAdvance(currentOrder: number, targetOrder: number): boolean {
  return targetOrder > currentOrder;
}

export type MapResult =
  | { ok: true; lead: GsLeadInput }
  | { ok: false; skip: string };

function looksLikeEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

/**
 * Maps a Clint deal onto the GS Engage lead payload.
 *
 * Returns `{ ok: false }` when the deal has no usable contact point — GS
 * requires at least one of emails/phones/mobiles and would 400 otherwise, so we
 * skip rather than burn a write against the rate limit.
 */
export function mapDealToGsLead(deal: ClintDealRef): MapResult {
  const contact = deal.contact ?? {};

  const rawName = (contact.name ?? "").trim();
  const email = (contact.email ?? "").trim();
  const mobile = toE164BrPhone(contact.phone ?? null);

  const hasEmail = !!email && looksLikeEmail(email);
  if (!hasEmail && !mobile) {
    return { ok: false, skip: "no_contact_point" };
  }

  const lead: GsLeadInput = {};

  if (rawName) {
    lead.fullName = rawName.slice(0, 255);
    // GS's AI personalizes on firstName, so split rather than making it guess.
    const parts = rawName.split(/\s+/);
    lead.firstName = parts[0].slice(0, 255);
    if (parts.length > 1) lead.lastName = parts.slice(1).join(" ").slice(0, 255);
  }

  if (hasEmail) lead.emails = [{ value: email.slice(0, 255), label: "Clint" }];
  if (mobile) lead.mobiles = [{ value: mobile, label: "Clint" }];

  const company = (deal.contact?.organization?.name ?? "").trim();
  if (company) lead.companyName = company.slice(0, 255);

  // No custom fields exist in this GS account (GET /custom-fields returns []),
  // so the Clint deal id goes in `observation`. It's the only place a human
  // looking at GS can trace the card back to Clint; the machine-readable join
  // lives in public.gsengage_synced_leads.
  const notes: string[] = [`Clint deal: ${deal.id}`];
  const origem = describeOrigem(deal);
  if (origem) notes.push(`Origem: ${origem}`);

  // Clint's contact custom fields (segmento, faturamento, …) are the context the
  // AI SDR personalizes on. They only exist on the enriched contact — see
  // getContact in _shared/clint.ts.
  for (const [key, value] of Object.entries(deal.contact?.fields ?? {})) {
    const text = formatFieldValue(value);
    // 'name' duplicates companyName on organization.fields.
    if (!text || key.toLowerCase() === "name") continue;
    notes.push(`${prettifyKey(key)}: ${text}`);
  }

  lead.observation = notes.join("\n").slice(0, 10000);

  return { ok: true, lead };
}

/** "faturamento_mensal" → "Faturamento mensal". */
function prettifyKey(key: string): string {
  const s = key.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Flattens a Clint custom-field value to a single displayable line. */
function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (Array.isArray(value)) {
    return value.map(formatFieldValue).filter(Boolean).join(", ");
  }
  if (typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const candidate = rec.name ?? rec.label ?? rec.value ?? rec.text;
    return typeof candidate === "object" ? "" : formatFieldValue(candidate);
  }
  return "";
}

/** Builds a human-readable origem string from Clint's marketing fields. */
function describeOrigem(deal: ClintDealRef): string | null {
  const f = deal.fields ?? {};
  const app = typeof f.app === "string" ? f.app.trim() : "";
  const campaign = typeof f.campaign_name === "string" ? f.campaign_name.trim() : "";
  if (app && campaign) return `${app} — ${campaign}`;
  return app || campaign || null;
}
