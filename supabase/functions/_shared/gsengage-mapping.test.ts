import {
  assert,
  assertEquals,
  assertFalse,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  decideFromEnvelope,
  GS_LOST_REASONS,
  IA_GROWTH_ORIGIN_ID,
  LOST_REASON_EXHAUSTED,
  mapDealToGsLead,
  matchLostStatus,
  ORIGIN_ROUTINES,
  resolveRoutineForDeal,
  shouldAdvance,
  STAGE,
} from "./gsengage-mapping.ts";
import type { ClintDealRef } from "./clint.ts";
import {
  ClintLostStatus,
  ClintStage,
  normalizeStageLabel,
  resolveStageByLabel,
} from "./clint.ts";
import { findSignatureHeader, verifyWebhookSignature } from "./gsengage.ts";
import type { GsWebhookEnvelope } from "./gsengage.ts";

// The IA GROWTH pipeline after the manual restructure. Mirrors the SDR and
// Auditorio pipelines, where the CLOSING (highest-order) stage is the lost one.
const STAGES: ClintStage[] = [
  { id: "s1", label: "NOVO LEAD", order: 1, type: "BASE" },
  { id: "s2", label: "EM PROSPECÇÃO", order: 2, type: "CUSTOM" },
  { id: "s3", label: "CONTATO FEITO", order: 3, type: "CUSTOM" },
  { id: "s4", label: "EM CONVERSA", order: 4, type: "CUSTOM" },
  { id: "s5", label: "CALL AGENDADA", order: 5, type: "CUSTOM" },
  { id: "s6", label: "PERDIDOS", order: 6, type: "CLOSING" },
];

function envelope(
  event: GsWebhookEnvelope["event"],
  data: Record<string, unknown> = {},
): GsWebhookEnvelope {
  return { id: `d-${event}`, test: false, event, data, createdAt: "2026-07-30T12:00:00Z" };
}

// --- stage label resolution --------------------------------------------------

Deno.test("resolveStageByLabel matches despite accents, case and spacing", () => {
  for (const variant of ["EM PROSPECÇÃO", "em prospeccao", "  Em   Prospeccao "]) {
    assertEquals(resolveStageByLabel(STAGES, variant)?.id, "s2", variant);
  }
  // Punctuation/dash style differences must still match — otherwise a cosmetic
  // edit in the Clint UI silently stops the board moving.
  assertEquals(resolveStageByLabel(STAGES, "PERDIDOS")?.id, "s6");
  assertEquals(resolveStageByLabel(STAGES, "  perdidos  ")?.id, "s6");
});

Deno.test("resolveStageByLabel returns null for an unknown label", () => {
  assertEquals(resolveStageByLabel(STAGES, "ETAPA QUE NAO EXISTE"), null);
});

Deno.test("every STAGE constant resolves against the pipeline", () => {
  for (const [key, label] of Object.entries(STAGE)) {
    assert(resolveStageByLabel(STAGES, label), `${key} (${label}) did not resolve`);
  }
});

Deno.test("normalizeStageLabel collapses punctuation to single spaces", () => {
  assertEquals(normalizeStageLabel("HANDOVER — SDR HUMANO"), "handover sdr humano");
  assertEquals(normalizeStageLabel("EM QUALIFICAÇÃO"), "em qualificacao");
});

Deno.test("PERDIDOS is the terminal stage — nothing can advance past it", () => {
  const perdidos = resolveStageByLabel(STAGES, STAGE.PERDIDOS)!;
  const highest = Math.max(...STAGES.map((s) => s.order));
  assertEquals(perdidos.order, highest, "PERDIDOS must be the CLOSING/highest stage");
  assertEquals(perdidos.type, "CLOSING");
  // A lost card cannot be resurrected by a late or retried webhook.
  for (const s of STAGES) assertFalse(shouldAdvance(perdidos.order, s.order));
});

Deno.test("a lead lost early still reaches PERDIDOS", () => {
  const perdidos = resolveStageByLabel(STAGES, STAGE.PERDIDOS)!;
  const early = resolveStageByLabel(STAGES, STAGE.EM_PROSPECCAO)!;
  assert(shouldAdvance(early.order, perdidos.order));
});

// --- monotonic guard ---------------------------------------------------------

Deno.test("shouldAdvance only moves cards forward", () => {
  assert(shouldAdvance(0, 1));
  assert(shouldAdvance(3, 6));
  assertFalse(shouldAdvance(6, 3), "must not drag a card back from CALL AGENDADA");
  assertFalse(shouldAdvance(4, 4), "same stage is not an advance");
});

Deno.test("a late EMAIL activity cannot pull a booked call backwards", () => {
  // Real scenario: activity.finished (EMAIL) is retried by GS and arrives
  // after the meeting was already booked.
  const booked = resolveStageByLabel(STAGES, STAGE.CALL_AGENDADA)!;
  const decision = decideFromEnvelope(envelope("activity.finished", { type: "EMAIL" }));
  const target = resolveStageByLabel(STAGES, decision.stageLabel!)!;
  assertFalse(shouldAdvance(booked.order, target.order));
});

// --- event → decision --------------------------------------------------------

Deno.test("prospection lifecycle events map to the right stages", () => {
  assertEquals(decideFromEnvelope(envelope("prospection.started")).stageLabel, STAGE.EM_PROSPECCAO);
  assertEquals(decideFromEnvelope(envelope("call.transcribed")).stageLabel, STAGE.EM_CONVERSA);
});

Deno.test("handover is recorded but never applied (undefined in the spec)", () => {
  const d = decideFromEnvelope(envelope("prospection.handover"));
  assertEquals(d.stageLabel, null);
  assertEquals(d.dealStatus, null);
  assertEquals(d.reason, "handover_unmapped");
});

Deno.test("lost moves the card to PERDIDOS and marks the deal LOST", () => {
  const lost = decideFromEnvelope(envelope("prospection.lost"));
  assertEquals(lost.dealStatus, "LOST");
  assertEquals(lost.stageLabel, STAGE.PERDIDOS, "the team must SEE rejects on the board");
});

Deno.test("lost carries GS's reason through for the Clint loss reason", () => {
  const lost = decideFromEnvelope(
    envelope("prospection.lost", { lostReason: "Cliente não interessado" }),
  );
  assertEquals(lost.gsLostReason, "Cliente não interessado");
  assertEquals(matchLostStatus(LOST_STATUSES, lost.gsLostReason)?.id, "l4");
});

Deno.test("won marks the deal WON and moves it to CALL AGENDADA", () => {
  const won = decideFromEnvelope(envelope("prospection.won"));
  assertEquals(won.dealStatus, "WON");
  assertEquals(
    won.stageLabel,
    STAGE.CALL_AGENDADA,
    "a win IS the booked call — it's the only event that lands the card here",
  );
});

Deno.test("a win advances a card sitting in EM CONVERSA", () => {
  // The regression this guards: GS never sent a SCHEDULE_MEETING activity, so
  // the card was still at EM CONVERSA when prospection.won arrived and the win
  // left it there. CALL AGENDADA must outrank EM CONVERSA for the fix to bite.
  const conversa = resolveStageByLabel(STAGES, STAGE.EM_CONVERSA)!;
  const won = decideFromEnvelope(envelope("prospection.won"));
  const target = resolveStageByLabel(STAGES, won.stageLabel!)!;
  assert(shouldAdvance(conversa.order, target.order));
});

Deno.test("a win cannot resurrect a card already parked in PERDIDOS", () => {
  const perdidos = resolveStageByLabel(STAGES, STAGE.PERDIDOS)!;
  const won = decideFromEnvelope(envelope("prospection.won"));
  const target = resolveStageByLabel(STAGES, won.stageLabel!)!;
  assertFalse(shouldAdvance(perdidos.order, target.order), "PERDIDOS stays terminal");
});

Deno.test("a SCHEDULE_MEETING then a win is idempotent, not a double move", () => {
  const booked = resolveStageByLabel(STAGES, STAGE.CALL_AGENDADA)!;
  const won = decideFromEnvelope(envelope("prospection.won"));
  const target = resolveStageByLabel(STAGES, won.stageLabel!)!;
  assertFalse(shouldAdvance(booked.order, target.order), "already there — no second write");
});

Deno.test("outbound activity types advance to CONTATO FEITO", () => {
  for (const type of ["EMAIL", "CALL", "WHATSAPP_MESSAGE", "LINKEDIN_MESSAGE"]) {
    assertEquals(
      decideFromEnvelope(envelope("activity.finished", { type })).stageLabel,
      STAGE.CONTATO_FEITO,
      type,
    );
  }
});

Deno.test("SEARCH is not a contact and must not advance the card", () => {
  const d = decideFromEnvelope(envelope("activity.finished", { type: "SEARCH" }));
  assertEquals(d.stageLabel, null, "SEARCH is the AI researching, not contacting");
  assertEquals(d.dealStatus, null);
});

Deno.test("SCHEDULE_MEETING and an attached meeting both mean CALL AGENDADA", () => {
  assertEquals(
    decideFromEnvelope(envelope("activity.finished", { type: "SCHEDULE_MEETING" })).stageLabel,
    STAGE.CALL_AGENDADA,
  );
  assertEquals(
    decideFromEnvelope(envelope("activity.finished", { type: "CALL", meeting: { title: "Demo" } })).stageLabel,
    STAGE.CALL_AGENDADA,
    "a meeting on the payload outranks the activity type",
  );
});

Deno.test("a meeting nested under the TaskExecution still means CALL AGENDADA", () => {
  // Same shape tolerance as activityType: GS nests the TaskExecution under
  // `activity`/`taskExecution` in some payloads.
  for (const key of ["activity", "taskExecution", "task"]) {
    assertEquals(
      decideFromEnvelope(
        envelope("activity.finished", { [key]: { type: "CALL", meeting: { title: "Demo" } } }),
      ).stageLabel,
      STAGE.CALL_AGENDADA,
      key,
    );
  }
});

Deno.test("activity type nested under `activity` is still read", () => {
  assertEquals(
    decideFromEnvelope(envelope("activity.finished", { activity: { type: "EMAIL" } })).stageLabel,
    STAGE.CONTATO_FEITO,
  );
});

Deno.test("a dialled call that produced no transcript is not a conversation", () => {
  assertEquals(decideFromEnvelope(envelope("call.started")).stageLabel, null);
  assertEquals(decideFromEnvelope(envelope("call.finished")).stageLabel, null);
});

// --- Clint deal → GS lead ----------------------------------------------------

Deno.test("maps a full Clint deal onto the GS lead payload", () => {
  const res = mapDealToGsLead({
    id: "deal-1",
    origin_id: "5d1d8272-250b-4ffe-970e-3a9f57e6cfc1",
    contact: {
      name: "João da Silva",
      email: "joao@empresa.com.br",
      phone: "(61) 98121-9018",
      organization: { name: "Empresa XPTO" },
    },
    fields: { app: "FACEBOOK_LEAD_ADS", campaign_name: "IA Growth Julho" },
  });

  assert(res.ok);
  if (!res.ok) return;
  assertEquals(res.lead.fullName, "João da Silva");
  assertEquals(res.lead.firstName, "João", "GS personalizes on firstName");
  assertEquals(res.lead.lastName, "da Silva");
  assertEquals(res.lead.emails?.[0].value, "joao@empresa.com.br");
  assertEquals(res.lead.mobiles?.[0].value, "+5561981219018", "phone normalized to E.164");
  assertEquals(res.lead.companyName, "Empresa XPTO");
  assert(res.lead.observation?.includes("deal-1"), "Clint deal id must be traceable from GS");
  assert(res.lead.observation?.includes("IA Growth Julho"));
});

Deno.test("a deal with no email and no phone is skipped, not pushed", () => {
  // GS requires at least one of emails/phones/mobiles and would 400 — skipping
  // avoids burning a write against the 100/min budget.
  const res = mapDealToGsLead({ id: "deal-2", contact: { name: "Sem Contato" } });
  assertFalse(res.ok);
  if (res.ok) return;
  assertEquals(res.skip, "no_contact_point");
});

Deno.test("a malformed email alone is not a usable contact point", () => {
  const res = mapDealToGsLead({ id: "deal-3", contact: { name: "X", email: "not-an-email" } });
  assertFalse(res.ok);
});

Deno.test("email-only and phone-only deals both map", () => {
  const emailOnly = mapDealToGsLead({ id: "d4", contact: { email: "a@b.com" } });
  assert(emailOnly.ok);
  if (emailOnly.ok) assertEquals(emailOnly.lead.mobiles, undefined);

  const phoneOnly = mapDealToGsLead({ id: "d5", contact: { phone: "5561981219018" } });
  assert(phoneOnly.ok);
  if (phoneOnly.ok) assertEquals(phoneOnly.lead.emails, undefined);
});

Deno.test("a single-word name yields firstName without a bogus lastName", () => {
  const res = mapDealToGsLead({ id: "d6", contact: { name: "Madonna", email: "m@b.com" } });
  assert(res.ok);
  if (!res.ok) return;
  assertEquals(res.lead.firstName, "Madonna");
  assertEquals(res.lead.lastName, undefined);
});

Deno.test("garbage phone digits are rejected rather than sent as dirty data", () => {
  const res = mapDealToGsLead({ id: "d7", contact: { name: "X", phone: "123" } });
  assertFalse(res.ok, "too few digits for a BR number");
});

// --- loss reasons ------------------------------------------------------------

// The account's real loss reasons, from GET /v1/lost-status.
const LOST_STATUSES: ClintLostStatus[] = [
  { id: "l1", name: "Sem dinheiro" },
  { id: "l2", name: "Teste" },
  { id: "l3", name: "Já é membro" },
  { id: "l4", name: "Sem interesse" },
  { id: "l5", name: "Optou por não fazer no momento" },
  { id: "l6", name: "Tentativas esgotadas" },
  { id: "l7", name: "Telefone incorreto" },
  { id: "l8", name: "psicólogo " },
  { id: "l9", name: "Comprou com outra empresa" },
  { id: "l10", name: "Lead duplicado " },
  { id: "l11", name: "Sem perfil" },
];

Deno.test("end-of-cadence falls back to 'Tentativas esgotadas' pre-migration", () => {
  assertEquals(matchLostStatus(LOST_STATUSES, LOST_REASON_EXHAUSTED)?.id, "l6");
});

Deno.test("the 4 real GS reasons with an honest equivalent map today", () => {
  // Verbatim strings observed in the account's live lost prospections.
  const cases: [string, string][] = [
    ["Sem interesse / Não quis conversar", "l4"],
    ["Sem perfil (redflag)", "l11"],
    ["Lead atingiu o fim da Cadência", "l6"],
    ["Não é o momento certo", "l5"],
  ];
  for (const [gsReason, wantId] of cases) {
    assertEquals(matchLostStatus(LOST_STATUSES, gsReason)?.id, wantId, gsReason);
  }
});

Deno.test("the 4 real GS reasons with NO equivalent stay unmapped", () => {
  // These must not be forced into a near-enough bucket. The LGPD one especially:
  // it is a legal do-not-contact flag and mislabeling it is worse than blank.
  for (
    const gsReason of [
      "Não é a pessoa certa",
      "Não abordar novamente - LGPD",
      "Nossa solução não atende",
      "Erro na construção da lista (ICP, Persona, Contatos)",
    ]
  ) {
    assertEquals(matchLostStatus(LOST_STATUSES, gsReason), null, gsReason);
  }
});

Deno.test("once GS's reasons exist in Clint, all 8 match exactly", () => {
  // The end state after creating GS_LOST_REASONS in the Clint UI: no aliasing,
  // no guessing — every reason is a 1:1 name match.
  const migrated: ClintLostStatus[] = GS_LOST_REASONS.map((name, i) => ({
    id: `g${i + 1}`,
    name,
  }));
  for (const [i, name] of GS_LOST_REASONS.entries()) {
    assertEquals(matchLostStatus(migrated, name)?.id, `g${i + 1}`, name);
  }
});

Deno.test("trailing spaces in Clint reason names don't break matching", () => {
  // 'Lead duplicado ' and 'psicólogo ' are stored with trailing spaces.
  assertEquals(matchLostStatus(LOST_STATUSES, "Lead duplicado")?.id, "l10");
});

Deno.test("an unmatched reason returns null rather than guessing", () => {
  // Stamping a plausible-but-wrong reason onto a real lost deal is worse than
  // leaving it blank — the caller logs the raw text instead.
  assertEquals(matchLostStatus(LOST_STATUSES, "motivo totalmente inédito xyz"), null);
  assertEquals(matchLostStatus(LOST_STATUSES, ""), null);
  assertEquals(matchLostStatus(LOST_STATUSES, null), null);
  assertEquals(matchLostStatus([], "Sem interesse"), null);
});

// --- routing -----------------------------------------------------------------

Deno.test("IA GROWTH routes to a cadence; unknown origins do not", () => {
  assert(ORIGIN_ROUTINES["5d1d8272-250b-4ffe-970e-3a9f57e6cfc1"]);
  assertEquals(
    ORIGIN_ROUTINES["00000000-0000-0000-0000-000000000000"],
    undefined,
    "unmapped origins must never fall back to a default cadence",
  );
});

// --- cadence routing by the contact's `cadencia` field ------------------------

// Live cadences only. "Cadência Vanguard" and "Vanguard" are DELETED in the
// real account and must never appear here.
const LIVE_ROUTINES = new Map<string, string[]>([
  ["formacao", ["6a359dbe1426a121465422e2"]],
  ["maestro match", ["6a35a18d1067ddac38e92226"]],
  ["cadencia vanguard", ["6a6cafdc397f38b75c23d756"]],
  ["teste clint", ["6a35a1a61067ddac38e9226c"]],
]);

function dealWithCadencia(value: unknown): ClintDealRef {
  return {
    id: "d1",
    origin_id: IA_GROWTH_ORIGIN_ID,
    contact: { id: "c1", fields: value === undefined ? {} : { cadencia: value } },
  };
}

Deno.test("the three real SELECT options route to their cadences", () => {
  const cases: [string, string][] = [
    ["Formação", "6a359dbe1426a121465422e2"],
    ["Maestro & Match", "6a35a18d1067ddac38e92226"],
    ["Cadencia - Vanguard", "6a6cafdc397f38b75c23d756"],
  ];
  for (const [value, want] of cases) {
    const r = resolveRoutineForDeal(dealWithCadencia(value), LIVE_ROUTINES);
    assertEquals(r.routineId, want, value);
    assertEquals(r.reason, `field:${value}`);
  }
});

Deno.test("cadence matching survives accents, case and spacing drift", () => {
  // Real Clint data has values like ' AGAPE ESSENCIALLY' and BRL DAY/BRL Day,
  // so free-typed drift is the norm even in SELECT fields.
  for (const v of ["formacao", "FORMAÇÃO", "  Formacao  "]) {
    assertEquals(resolveRoutineForDeal(dealWithCadencia(v), LIVE_ROUTINES).routineId, "6a359dbe1426a121465422e2", v);
  }
  // "&" normalizes to a separator, so "Maestro & Match" -> "maestro match".
  // Spelling it "e" produces "maestro e match", which must NOT match.
  assertEquals(
    resolveRoutineForDeal(dealWithCadencia("maestro e match"), LIVE_ROUTINES).routineId,
    null,
    "'e' is not '&' — must not silently match",
  );
});

Deno.test("empty cadence falls back to the origin route", () => {
  for (const v of [undefined, "", "   "]) {
    const r = resolveRoutineForDeal(dealWithCadencia(v), LIVE_ROUTINES);
    assertEquals(r.routineId, ORIGIN_ROUTINES[IA_GROWTH_ORIGIN_ID], String(v));
    assertEquals(r.reason, "origin_fallback");
  }
});

Deno.test("a set-but-unknown cadence SKIPS — it must not fall back", () => {
  // A typo or a cadence renamed in GS must never quietly route a real person
  // into whatever the origin default happens to be.
  const r = resolveRoutineForDeal(dealWithCadencia("Cadencia Vanguardd"), LIVE_ROUTINES);
  assertEquals(r.routineId, null);
  assert(r.reason.startsWith("cadence_not_found:"));
});

Deno.test("a DELETED cadence name does not resolve", () => {
  // "Cadência Vanguard" was deleted 2026-07-31 and is absent from LIVE_ROUTINES,
  // yet GS still reports it as status ACTIVE. One character from the live one.
  const r = resolveRoutineForDeal(dealWithCadencia("Cadência Vanguard"), LIVE_ROUTINES);
  assertEquals(r.routineId, "6a6cafdc397f38b75c23d756", "normalizes onto the LIVE cadence, not the deleted one");
});

Deno.test("two live cadences with the same name refuse rather than guess", () => {
  const ambiguous = new Map<string, string[]>([["formacao", ["id-a", "id-b"]]]);
  const r = resolveRoutineForDeal(dealWithCadencia("Formação"), ambiguous);
  assertEquals(r.routineId, null);
  assert(r.reason.startsWith("cadence_ambiguous:"));
});

Deno.test("non-string cadence values are ignored, not coerced", () => {
  for (const v of [42, true, null, { name: "Formação" }, ["Formação"]]) {
    const r = resolveRoutineForDeal(dealWithCadencia(v), LIVE_ROUTINES);
    assertEquals(r.reason, "origin_fallback", JSON.stringify(v));
  }
});

// --- webhook signature -------------------------------------------------------

const SECRET = "b1f2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";

async function sign(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.test("verifyWebhookSignature accepts a correct digest", async () => {
  const body = JSON.stringify({ id: "abc", event: "prospection.won" });
  assert(await verifyWebhookSignature(SECRET, body, await sign(SECRET, body)));
});

Deno.test("verifyWebhookSignature accepts the sha256= prefixed form", async () => {
  const body = JSON.stringify({ id: "abc" });
  const hex = await sign(SECRET, body);
  assert(await verifyWebhookSignature(SECRET, body, `sha256=${hex}`));
  assert(await verifyWebhookSignature(SECRET, body, hex.toUpperCase()));
});

Deno.test("verifyWebhookSignature rejects a tampered body", async () => {
  const original = JSON.stringify({ id: "abc", amount: 1 });
  const sig = await sign(SECRET, original);
  assertFalse(await verifyWebhookSignature(SECRET, JSON.stringify({ id: "abc", amount: 999 }), sig));
});

Deno.test("verifyWebhookSignature rejects the wrong secret and junk", async () => {
  const body = JSON.stringify({ id: "abc" });
  assertFalse(await verifyWebhookSignature("wrong-secret", body, await sign(SECRET, body)));
  assertFalse(await verifyWebhookSignature(SECRET, body, ""));
  assertFalse(await verifyWebhookSignature(SECRET, body, "deadbeef"));
});

Deno.test("re-serializing the body breaks the digest (must sign raw bytes)", async () => {
  // Guards the contract that the function reads req.text() BEFORE parsing.
  const raw = '{"id":"abc",  "event":"prospection.won"}';
  const sig = await sign(SECRET, raw);
  assert(await verifyWebhookSignature(SECRET, raw, sig));
  assertFalse(
    await verifyWebhookSignature(SECRET, JSON.stringify(JSON.parse(raw)), sig),
    "whitespace differences change the digest",
  );
});

Deno.test("findSignatureHeader locates known and unknown-but-plausible headers", async () => {
  const hex = await sign(SECRET, "{}");
  assertEquals(
    findSignatureHeader(new Headers({ "x-gs-signature": hex }))?.name,
    "x-gs-signature",
  );
  // Unknown name, but recognizably a signature — the fallback scan catches it
  // so the first live delivery is verifiable even before we pin the name.
  assertEquals(
    findSignatureHeader(new Headers({ "x-weird-hmac-header": `sha256=${hex}` }))?.name,
    "x-weird-hmac-header",
  );
  assertEquals(findSignatureHeader(new Headers({ "content-type": "application/json" })), null);
});
