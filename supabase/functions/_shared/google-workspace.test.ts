import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  conferenceRecordWindow,
  extractDriveFileId,
  type FetchLike,
  fetchAllTranscriptEntries,
  filterConferenceRecordsToWindow,
  pickGeminiNotesAttachment,
  pickPrimaryConferenceRecord,
  type RawTranscriptEntry,
  replaceConsultorLine,
  selectRelevantConferenceRecords,
  sortTranscriptEntries,
  swapEventAttendee,
} from "./google-workspace.ts";

// ---------------------------------------------------------------------------
// pickPrimaryConferenceRecord
// ---------------------------------------------------------------------------

Deno.test("pickPrimaryConferenceRecord: picks the longest ended session", () => {
  const records = [
    { name: "r/blip", startTime: "2026-06-17T14:00:00Z", endTime: "2026-06-17T14:00:03Z" },
    { name: "r/real", startTime: "2026-06-17T14:01:00Z", endTime: "2026-06-17T14:46:00Z" },
  ];
  assertEquals(pickPrimaryConferenceRecord(records)!.name, "r/real");
});

Deno.test("pickPrimaryConferenceRecord: an ongoing record (no endTime) wins", () => {
  const records = [
    { name: "r/done", startTime: "2026-06-17T14:00:00Z", endTime: "2026-06-17T14:40:00Z" },
    { name: "r/live", startTime: "2026-06-17T14:41:00Z" },
  ];
  assertEquals(pickPrimaryConferenceRecord(records)!.name, "r/live");
});

Deno.test("pickPrimaryConferenceRecord: empty → null", () => {
  assertEquals(pickPrimaryConferenceRecord([]), null);
});

// ---------------------------------------------------------------------------
// selectRelevantConferenceRecords
// ---------------------------------------------------------------------------

Deno.test("selectRelevantConferenceRecords: single record is returned", () => {
  const records = [
    { name: "r/1", startTime: "2026-06-17T14:00:00Z", endTime: "2026-06-17T14:45:00Z" },
  ];
  const got = selectRelevantConferenceRecords(records).map((r) => r.name);
  assertEquals(got, ["r/1"]);
});

Deno.test("selectRelevantConferenceRecords: merges a drop-and-rejoin split, sorted oldest-first", () => {
  // Everyone dropped at 14:20 and rejoined at 14:22 — two real halves, 2min gap.
  const records = [
    { name: "r/second", startTime: "2026-06-17T14:22:00Z", endTime: "2026-06-17T14:45:00Z" },
    { name: "r/first", startTime: "2026-06-17T14:00:00Z", endTime: "2026-06-17T14:20:00Z" },
  ];
  const got = selectRelevantConferenceRecords(records).map((r) => r.name);
  assertEquals(got, ["r/first", "r/second"]);
});

Deno.test("selectRelevantConferenceRecords: excludes a reused-link record hours away", () => {
  // Same meeting_code manually reused for a different meeting 4h later.
  const records = [
    { name: "r/ours", startTime: "2026-06-17T14:00:00Z", endTime: "2026-06-17T14:45:00Z" },
    { name: "r/other-company", startTime: "2026-06-17T18:00:00Z", endTime: "2026-06-17T18:30:00Z" },
  ];
  const got = selectRelevantConferenceRecords(records).map((r) => r.name);
  assertEquals(got, ["r/ours"]);
});

Deno.test("selectRelevantConferenceRecords: excludes an ongoing sibling", () => {
  const records = [
    { name: "r/primary", startTime: "2026-06-17T14:00:00Z", endTime: "2026-06-17T14:45:00Z" },
    { name: "r/live", startTime: "2026-06-17T14:46:00Z" }, // no endTime
  ];
  const got = selectRelevantConferenceRecords(records).map((r) => r.name);
  assertEquals(got, ["r/primary"]);
});

Deno.test("selectRelevantConferenceRecords: empty → empty", () => {
  assertEquals(selectRelevantConferenceRecords([]), []);
});

// ---------------------------------------------------------------------------
// sortTranscriptEntries
// ---------------------------------------------------------------------------

Deno.test("sortTranscriptEntries: orders by startTime, missing startTime first", () => {
  const entries = [
    { startTime: "2026-06-17T14:10:00Z", text: "c" },
    { startTime: "2026-06-17T14:00:00Z", text: "a" },
    { text: "no-time" },
    { startTime: "2026-06-17T14:05:00Z", text: "b" },
  ];
  const got = sortTranscriptEntries(entries).map((e) => e.text);
  assertEquals(got, ["no-time", "a", "b", "c"]);
});

Deno.test("sortTranscriptEntries: does not mutate its input", () => {
  const entries = [
    { startTime: "2026-06-17T14:10:00Z" },
    { startTime: "2026-06-17T14:00:00Z" },
  ];
  const before = entries.map((e) => e.startTime);
  sortTranscriptEntries(entries);
  assertEquals(entries.map((e) => e.startTime), before);
});

// ---------------------------------------------------------------------------
// extractDriveFileId
// ---------------------------------------------------------------------------

Deno.test("extractDriveFileId: handles docs and file URLs", () => {
  assertEquals(
    extractDriveFileId(
      "https://docs.google.com/document/d/1BvZe9d1c5TnCSGAOy8Ws9reBP7jlDML5SnsJATz5o6M/edit?usp=meet_tnfm_calendar",
    ),
    "1BvZe9d1c5TnCSGAOy8Ws9reBP7jlDML5SnsJATz5o6M",
  );
  assertEquals(
    extractDriveFileId("https://drive.google.com/file/d/1GyAP2FDDoNthA7G6Rf1O4jSPSQhsoMae/view"),
    "1GyAP2FDDoNthA7G6Rf1O4jSPSQhsoMae",
  );
  assertEquals(
    extractDriveFileId("https://drive.google.com/open?id=1GyAP2FDDoNthA7G6Rf1O4jSPSQhsoMae"),
    "1GyAP2FDDoNthA7G6Rf1O4jSPSQhsoMae",
  );
  assertEquals(extractDriveFileId("https://example.com/nope"), null);
  assertEquals(extractDriveFileId(""), null);
});

// ---------------------------------------------------------------------------
// pickGeminiNotesAttachment
// ---------------------------------------------------------------------------

Deno.test("pickGeminiNotesAttachment: finds the Gemini notes doc by title", () => {
  const atts = [
    { fileUrl: "https://drive.google.com/file/d/rec123/view", title: "Entrevista — X - Recording" },
    {
      fileUrl: "https://docs.google.com/document/d/doc4567890abc/edit",
      title: "Anotações do Gemini",
      mimeType: "application/vnd.google-apps.document",
    },
  ];
  assertEquals(pickGeminiNotesAttachment(atts)?.title, "Anotações do Gemini");
});

Deno.test("pickGeminiNotesAttachment: matches full Gemini-notes doc titles", () => {
  const atts = [
    {
      fileUrl: "https://docs.google.com/document/d/doc4567890abc/edit",
      title: "Entrevista — MARIANA — CLINICA - 2026/06/17 14:45 GMT-03:00 - Anotações do Gemini",
    },
  ];
  assert(pickGeminiNotesAttachment(atts) !== null);
});

Deno.test("pickGeminiNotesAttachment: null when only a recording is attached", () => {
  const atts = [
    { fileUrl: "https://drive.google.com/file/d/rec1234567/view", title: "Entrevista - Recording" },
  ];
  assertEquals(pickGeminiNotesAttachment(atts), null);
  assertEquals(pickGeminiNotesAttachment([]), null);
});

// ---------------------------------------------------------------------------
// fetchAllTranscriptEntries — pagination
// ---------------------------------------------------------------------------

function mockFetch(
  pages: Array<{ transcriptEntries?: RawTranscriptEntry[]; nextPageToken?: string }>,
): { fetchImpl: FetchLike; calls: string[] } {
  const calls: string[] = [];
  let i = 0;
  const fetchImpl: FetchLike = (url) => {
    calls.push(url);
    const body = pages[i++] ?? {};
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve(body),
    });
  };
  return { fetchImpl, calls };
}

Deno.test("fetchAllTranscriptEntries: follows nextPageToken across all pages", async () => {
  const { fetchImpl, calls } = mockFetch([
    {
      transcriptEntries: [{ text: "1" }, { text: "2" }],
      nextPageToken: "PAGE2",
    },
    {
      transcriptEntries: [{ text: "3" }],
      nextPageToken: "PAGE3",
    },
    {
      transcriptEntries: [{ text: "4" }],
      // no nextPageToken → stop
    },
  ]);

  const entries = await fetchAllTranscriptEntries(
    "conferenceRecords/abc/transcripts/xyz",
    "token",
    fetchImpl,
  );

  assertEquals(entries.map((e) => e.text), ["1", "2", "3", "4"]);
  assertEquals(calls.length, 3);
  // First call has no pageToken; later calls forward the token; pageSize is 1000.
  assert(calls[0].includes("pageSize=1000"));
  assert(!calls[0].includes("pageToken"));
  assert(calls[1].includes("pageToken=PAGE2"));
  assert(calls[2].includes("pageToken=PAGE3"));
});

Deno.test("fetchAllTranscriptEntries: single page returns immediately", async () => {
  const { fetchImpl, calls } = mockFetch([
    { transcriptEntries: [{ text: "only" }] },
  ]);
  const entries = await fetchAllTranscriptEntries("t/1", "token", fetchImpl);
  assertEquals(entries.length, 1);
  assertEquals(calls.length, 1);
});

Deno.test("fetchAllTranscriptEntries: throws on a non-OK response", async () => {
  const fetchImpl: FetchLike = () =>
    Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) });
  await assertRejects(
    () => fetchAllTranscriptEntries("t/1", "token", fetchImpl),
    Error,
    "HTTP 503",
  );
});

// ---------------------------------------------------------------------------
// swapEventAttendee
// ---------------------------------------------------------------------------

Deno.test("swapEventAttendee: replaces the old host and keeps everyone else", () => {
  const attendees = [
    { email: "renata@brl.com", displayName: "Renata", responseStatus: "accepted" },
    { email: "cliente@empresa.com", displayName: "Cliente" },
  ];
  const out = swapEventAttendee(attendees, "renata@brl.com", {
    email: "luiza@brl.com",
    displayName: "Luiza",
  });
  assertEquals(out.map((a) => a.email), ["cliente@empresa.com", "luiza@brl.com"]);
  // input untouched
  assertEquals(attendees.length, 2);
});

Deno.test("swapEventAttendee: emails compared case-insensitively", () => {
  const out = swapEventAttendee(
    [{ email: "Renata@BRL.com" }, { email: "cliente@empresa.com" }],
    "renata@brl.com",
    { email: "luiza@brl.com" },
  );
  assertEquals(out.map((a) => a.email), ["cliente@empresa.com", "luiza@brl.com"]);
});

Deno.test("swapEventAttendee: no duplicate when the new host is already invited", () => {
  const out = swapEventAttendee(
    [
      { email: "renata@brl.com" },
      { email: "luiza@brl.com", responseStatus: "accepted" },
    ],
    "renata@brl.com",
    { email: "Luiza@brl.com", displayName: "Luiza" },
  );
  assertEquals(out.length, 1);
  // the existing entry (with its responseStatus) survives
  assertEquals(out[0].responseStatus, "accepted");
});

Deno.test("swapEventAttendee: same old and new email returns list unchanged", () => {
  const attendees = [
    { email: "renata@brl.com", responseStatus: "accepted" },
    { email: "cliente@empresa.com" },
  ];
  const out = swapEventAttendee(attendees, "RENATA@brl.com", {
    email: "renata@brl.com",
  });
  assertEquals(out, attendees);
});

Deno.test("swapEventAttendee: tolerates empty list and missing old email", () => {
  assertEquals(
    swapEventAttendee(undefined, null, { email: "luiza@brl.com" }),
    [{ email: "luiza@brl.com", displayName: undefined }],
  );
  assertEquals(
    swapEventAttendee([{ email: "cliente@empresa.com" }], undefined, {
      email: "luiza@brl.com",
    }).map((a) => a.email),
    ["cliente@empresa.com", "luiza@brl.com"],
  );
});

// ---------------------------------------------------------------------------
// replaceConsultorLine
// ---------------------------------------------------------------------------

Deno.test("replaceConsultorLine: rewrites only the Consultor line", () => {
  const description = [
    "CORE — entrevista_dono",
    "Pilar: gestao",
    "Consultor: Renata Oliveira",
    "Empresa: ACME",
  ].join("\n");
  assertEquals(
    replaceConsultorLine(description, "Luiza Coutinho"),
    ["CORE — entrevista_dono", "Pilar: gestao", "Consultor: Luiza Coutinho", "Empresa: ACME"].join("\n"),
  );
});

Deno.test("replaceConsultorLine: leaves description without the line unchanged", () => {
  assertEquals(replaceConsultorLine("Reunião externa", "Luiza"), "Reunião externa");
  assertEquals(replaceConsultorLine(null, "Luiza"), null);
  assertEquals(replaceConsultorLine(undefined, "Luiza"), null);
});

// ---------------------------------------------------------------------------
// conferenceRecordWindow / filterConferenceRecordsToWindow

Deno.test("janela: descarta a sessão de outra reunião no mesmo link", () => {
  const records = [
    { name: "conferenceRecords/wesla", startTime: "2026-12-07T14:09:32Z", endTime: "2026-12-07T15:22:50Z" },
    { name: "conferenceRecords/nathalya", startTime: "2026-12-07T20:31:00Z", endTime: "2026-12-07T21:05:00Z" },
  ];

  const janelaNathalya = conferenceRecordWindow("2026-12-07", "17:30:00", "18:30:00");
  assertEquals(
    filterConferenceRecordsToWindow(records, janelaNathalya).map((r) => r.name),
    ["conferenceRecords/nathalya"],
  );

  const janelaWesla = conferenceRecordWindow("2026-12-07", "11:00:00", "12:00:00");
  assertEquals(
    filterConferenceRecordsToWindow(records, janelaWesla).map((r) => r.name),
    ["conferenceRecords/wesla"],
  );
});

Deno.test("janela: a sessão mais longa do espaço não vence a data", () => {
  const records = [
    { name: "conferenceRecords/longa_de_outra", startTime: "2026-12-07T14:09:32Z", endTime: "2026-12-07T15:22:50Z" },
    { name: "conferenceRecords/curta_desta", startTime: "2026-12-07T20:31:00Z", endTime: "2026-12-07T20:49:00Z" },
  ];
  const janela = conferenceRecordWindow("2026-12-07", "17:30:00", "18:30:00");
  const escolhidas = selectRelevantConferenceRecords(
    filterConferenceRecordsToWindow(records, janela),
  );
  assertEquals(escolhidas.map((r) => r.name), ["conferenceRecords/curta_desta"]);
});

Deno.test("janela: mantém quem entrou adiantado e quem esticou", () => {
  const janela = conferenceRecordWindow("2026-12-07", "11:00:00", "12:00:00");
  const records = [
    { name: "adiantado", startTime: "2026-12-07T13:25:00Z", endTime: "2026-12-07T14:05:00Z" },
    { name: "esticou", startTime: "2026-12-07T14:05:00Z", endTime: "2026-12-07T17:40:00Z" },
  ];
  assertEquals(
    filterConferenceRecordsToWindow(records, janela).map((r) => r.name),
    ["adiantado", "esticou"],
  );
});

Deno.test("janela: sem start_time não filtra nada", () => {
  const records = [{ name: "a", startTime: "2026-12-07T14:09:32Z", endTime: "2026-12-07T15:22:50Z" }];
  assertEquals(conferenceRecordWindow("2026-12-07", null, null), null);
  assertEquals(filterConferenceRecordsToWindow(records, null).map((r) => r.name), ["a"]);
});

Deno.test("janela: reunião sem end_time assume uma hora", () => {
  const janela = conferenceRecordWindow("2026-12-07", "17:30:00", null)!;
  assertEquals(new Date(janela.de).toISOString(), "2026-12-07T19:45:00.000Z");
  assertEquals(new Date(janela.ate).toISOString(), "2026-12-08T00:30:00.000Z");
});
