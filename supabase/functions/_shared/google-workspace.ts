export async function getWorkspaceAccessToken(): Promise<string> {
  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
      refresh_token: Deno.env.get("GOOGLE_WORKSPACE_REFRESH_TOKEN")!,
      grant_type: "refresh_token",
    }),
  });
  if (!resp.ok) throw new Error(`Token refresh failed: ${await resp.text()}`);
  return (await resp.json()).access_token;
}

export function extractMeetingCode(meetUrl: string): string | null {
  const match = meetUrl.match(/meet\.google\.com\/([a-z\-]+)/);
  return match ? match[1] : null;
}

/**
 * Creates a Google Meet space with automatic transcription turned ON, so the
 * meeting produces a transcript artifact we can later pull via the Meet API.
 *
 * IMPORTANT: a Meet link created through the Calendar API
 * (`conferenceData.createRequest`) is provisioned with Google's DEFAULT space
 * config — transcription OFF — so no transcript is ever generated. To control
 * artifact generation we must create the space ourselves via the Meet REST API
 * and then attach the resulting conference to the Calendar event (see callers).
 *
 * Requires the workspace token to hold the
 * `https://www.googleapis.com/auth/meetings.space.created` scope.
 *
 * @returns the space resource name + the join URI and meeting code to store.
 */
export async function createMeetSpaceWithTranscription(
  accessToken: string,
): Promise<{ spaceName: string; meetingUri: string; meetingCode: string }> {
  const resp = await fetch("https://meet.googleapis.com/v2/spaces", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      config: {
        artifactConfig: {
          transcriptionConfig: { autoTranscriptionGeneration: "ON" },
        },
      },
    }),
  });

  if (!resp.ok) {
    throw new Error(`Meet space creation failed: ${resp.status} ${await resp.text()}`);
  }

  const space = await resp.json();
  const meetingUri: string | undefined = space.meetingUri;
  const meetingCode: string | undefined = space.meetingCode;
  if (!space.name || !meetingUri || !meetingCode) {
    throw new Error(`Meet space response missing fields: ${JSON.stringify(space)}`);
  }
  return { spaceName: space.name, meetingUri, meetingCode };
}

/** Calendar event attendee as stored/returned by the Calendar API. Extra
 * fields (responseStatus, optional, organizer…) are preserved untouched. */
export interface EventAttendee {
  email?: string;
  displayName?: string;
  [key: string]: unknown;
}

/**
 * Swaps one attendee of a Calendar event for another, preserving everyone
 * else (participant, leader contact, quinzenal participants…) exactly as the
 * event has them — the reason transfers do GET→modify→PATCH instead of
 * rebuilding the list from scratch.
 *
 * Rules (emails compared case-insensitively):
 * - entries matching `oldEmail` are removed;
 * - if `newAttendee.email` is already on the list it is kept as-is (its
 *   responseStatus survives) — no duplicate is appended;
 * - when old and new are the same address, the list is returned unchanged.
 *
 * Pure — returns a new array, never mutates the input.
 */
export function swapEventAttendee(
  attendees: EventAttendee[] | undefined | null,
  oldEmail: string | null | undefined,
  newAttendee: { email: string; displayName?: string },
): EventAttendee[] {
  const list = attendees ?? [];
  const newLower = newAttendee.email.toLowerCase();
  const oldLower = oldEmail?.toLowerCase() ?? null;

  if (oldLower === newLower) return [...list];

  const withoutOld = oldLower
    ? list.filter((a) => a.email?.toLowerCase() !== oldLower)
    : [...list];
  const alreadyThere = withoutOld.some(
    (a) => a.email?.toLowerCase() === newLower,
  );
  return alreadyThere
    ? withoutOld
    : [...withoutOld, { email: newAttendee.email, displayName: newAttendee.displayName }];
}

/**
 * Rewrites the `Consultor: <nome>` line of an event description (the format
 * `core-create-meeting`/`core-reschedule-meeting` write). If the line isn't
 * present the description is returned unchanged. Pure.
 */
export function replaceConsultorLine(
  description: string | null | undefined,
  newName: string,
): string | null {
  if (!description) return description ?? null;
  return description.replace(/^Consultor: .*$/m, `Consultor: ${newName}`);
}

/**
 * Picks the PRIMARY conference record for a meeting code.
 *
 * The Meet API can return MULTIPLE conference records for a single meeting
 * code: a participant who joins for a few seconds and drops out spawns its own
 * short-lived record alongside the real session. The list comes back
 * newest-first, so naively taking `records[records.length - 1]` grabs the
 * OLDEST entry — often a 3-second "blip" that carries no transcript — which is
 * exactly why genuine transcripts were being reported as `not_available`.
 *
 * Instead we select the longest session. A record still in progress (no
 * `endTime`) is treated as the primary one (the meeting is happening right
 * now), so the caller marks it `processing` and retries on the next sweep.
 */
export function pickPrimaryConferenceRecord<
  T extends { startTime?: string; endTime?: string },
>(records: T[]): T | null {
  if (!records || records.length === 0) return null;
  const durationMs = (r: T): number => {
    if (!r.endTime) return Number.POSITIVE_INFINITY; // ongoing → most relevant
    if (!r.startTime) return 0;
    return new Date(r.endTime).getTime() - new Date(r.startTime).getTime();
  };
  return records.reduce((best, r) => (durationMs(r) > durationMs(best) ? r : best));
}

/**
 * Mantém apenas os conference records que caem na janela da reunião agendada.
 *
 * `selectRelevantConferenceRecords` ancora na sessão mais LONGA do espaço, sem
 * olhar a data. Quando o mesmo link do Meet é usado em duas reuniões
 * diferentes, a sessão mais longa pode ser a da OUTRA reunião — e a
 * transcrição de um cliente vai para a ficha de outro (ocorrido em 07/12/2026:
 * a devolutiva das 11h foi conduzida no link da devolutiva das 17h30, e o
 * poller, que buscava antes da hora, gravou aquela conversa na aluna errada).
 *
 * A janela é generosa de propósito: gente entra meia hora antes e uma
 * devolutiva de uma hora estica com frequência. Larga o bastante para não
 * perder a sessão certa, estreita o bastante para não alcançar outra reunião
 * do mesmo dia no mesmo link.
 */
export const JANELA_ANTES_MS = 45 * 60 * 1000;
export const JANELA_DEPOIS_MS = 180 * 60 * 1000;

export function conferenceRecordWindow(
  sessionDate: string,
  startTime: string | null,
  endTime: string | null,
): { de: number; ate: number } | null {
  if (!sessionDate || !startTime) return null;
  const inicio = new Date(`${sessionDate}T${startTime}-03:00`).getTime();
  if (Number.isNaN(inicio)) return null;
  const fimBruto = endTime
    ? new Date(`${sessionDate}T${endTime}-03:00`).getTime()
    : NaN;
  const fim = Number.isNaN(fimBruto) || fimBruto < inicio
    ? inicio + 60 * 60 * 1000
    : fimBruto;
  return { de: inicio - JANELA_ANTES_MS, ate: fim + JANELA_DEPOIS_MS };
}

export function filterConferenceRecordsToWindow<
  T extends { startTime?: string; endTime?: string },
>(records: T[], janela: { de: number; ate: number } | null): T[] {
  if (!records || records.length === 0) return [];
  if (!janela) return records;
  return records.filter((r) => {
    const ini = r.startTime ? new Date(r.startTime).getTime() : NaN;
    if (Number.isNaN(ini)) return false;
    const fimBruto = r.endTime ? new Date(r.endTime).getTime() : NaN;
    const fim = Number.isNaN(fimBruto) ? ini : fimBruto;
    return ini <= janela.ate && fim >= janela.de;
  });
}

/**
 * Selects EVERY conference record that belongs to the same real meeting as the
 * primary (longest) session — not just the single longest one.
 *
 * Why: a call where everyone drops and rejoins is split by Google into several
 * back-to-back conference records for the same meeting code. Taking only the
 * longest (`pickPrimaryConferenceRecord`) captures one half and silently loses
 * the rest — "transcript pela metade". We want all of them merged.
 *
 * Guard against the reused-link anomaly (a single meeting_code manually reused
 * for two UNRELATED meetings hours/days apart — see the cross-company mixup
 * incident): a sibling record is only kept if its time window sits within
 * `gapMs` of the primary session's window. Anything farther away is treated as
 * a different meeting and dropped. In the normal CORE flow every meeting gets
 * its own freshly-created Meet space, so all records for a code are the same
 * meeting anyway; the gate only matters for the anomaly.
 *
 * Ongoing siblings (no `endTime`) are excluded — only the primary drives the
 * "still happening" decision in the caller.
 *
 * Returned records are sorted oldest-first by `startTime`.
 */
export function selectRelevantConferenceRecords<
  T extends { startTime?: string; endTime?: string },
>(records: T[], gapMs = 10 * 60 * 1000): T[] {
  if (!records || records.length === 0) return [];

  // Anchor on the longest ENDED session. Unlike pickPrimaryConferenceRecord
  // (which treats an ongoing record as "most relevant" for the caller's
  // still-happening check), here an ongoing record must never become the
  // anchor — we're assembling a finished transcript, and an ongoing sibling
  // carries no completed transcript to merge.
  const durationMs = (r: T): number =>
    r.startTime && r.endTime
      ? new Date(r.endTime).getTime() - new Date(r.startTime).getTime()
      : 0;
  const ended = records.filter((r) => r.endTime);
  const primary = ended.length > 0
    ? ended.reduce((best, r) => (durationMs(r) > durationMs(best) ? r : best))
    : pickPrimaryConferenceRecord(records)!;

  const windowOf = (r: T): { start: number; end: number } => {
    const start = r.startTime ? new Date(r.startTime).getTime() : NaN;
    const end = r.endTime ? new Date(r.endTime).getTime() : start;
    return { start, end };
  };
  // Gap between two time windows; 0 when they touch or overlap.
  const gapBetween = (
    a: { start: number; end: number },
    b: { start: number; end: number },
  ): number => {
    if (a.end < b.start) return b.start - a.end;
    if (b.end < a.start) return a.start - b.end;
    return 0;
  };

  const primaryWindow = windowOf(primary);
  const kept = records.filter((r) => {
    if (r === primary) return true;
    if (!r.endTime) return false; // ongoing sibling — skip
    const w = windowOf(r);
    if (Number.isNaN(w.start)) return false;
    return gapBetween(primaryWindow, w) <= gapMs;
  });

  return kept.sort((a, b) => {
    const ta = a.startTime ? new Date(a.startTime).getTime() : 0;
    const tb = b.startTime ? new Date(b.startTime).getTime() : 0;
    return ta - tb;
  });
}

/** Minimal shape of the transcript entry as returned by the Meet API. The
 * `participant` is a resource-name string that still needs resolving via
 * {@link fetchParticipantNameMap}. */
export interface RawTranscriptEntry {
  participant?: string;
  text?: string;
  startTime?: string;
}

/** Injectable fetch surface so the pagination loop is unit-testable without a
 * live Meet API. `globalThis.fetch` satisfies it. */
export type FetchLike = (
  input: string,
  init?: { headers?: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

/**
 * Fetches ALL entries of a single Meet transcript, following `nextPageToken`
 * until exhausted.
 *
 * The Meet `transcripts.entries.list` endpoint caps `pageSize` at 1000 (larger
 * values are coerced) and "may return fewer" than asked — so a single request
 * (as the old code did with `pageSize=2000`) truncates any transcript past one
 * page. This paginates, mirroring {@link fetchParticipantNameMap}.
 *
 * Throws on a non-OK response so the caller can mark the fetch `failed`.
 */
export async function fetchAllTranscriptEntries(
  transcriptName: string,
  accessToken: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<RawTranscriptEntry[]> {
  const out: RawTranscriptEntry[] = [];
  let pageToken: string | undefined;

  do {
    const url = new URL(`https://meet.googleapis.com/v2/${transcriptName}/entries`);
    url.searchParams.set("pageSize", "1000");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const resp = await fetchImpl(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) {
      throw new Error(`transcript entries fetch failed: HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      transcriptEntries?: RawTranscriptEntry[];
      nextPageToken?: string;
    };
    for (const e of data.transcriptEntries ?? []) out.push(e);
    pageToken = data.nextPageToken;
  } while (pageToken);

  return out;
}

/** Extracts a Drive file id from a Drive/Docs URL (`…/d/<id>/…` or `?id=<id>`).
 * Returns null when the URL doesn't carry a recognizable file id. Pure. */
export function extractDriveFileId(url: string): string | null {
  const m = url.match(/\/d\/([a-zA-Z0-9_-]{10,})/) ?? url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  return m ? m[1] : null;
}

/** Calendar event attachment as returned by the Calendar API. */
export interface CalendarAttachment {
  fileUrl?: string;
  title?: string;
  mimeType?: string;
}

/**
 * Finds the "Anotações do Gemini" doc among a calendar event's attachments.
 * Gemini attaches its notes doc to the event after the meeting; when the Meet
 * API exposes no native transcript, this doc is the automatic fallback source.
 * Matches by title (pt-BR and en variants), preferring Google Docs mime. Pure.
 */
export function pickGeminiNotesAttachment(
  attachments: CalendarAttachment[],
): CalendarAttachment | null {
  if (!attachments || attachments.length === 0) return null;
  const isGeminiNotes = (a: CalendarAttachment) => {
    const t = (a.title ?? "").toLowerCase();
    return t.includes("anotações do gemini") || t.includes("anotacoes do gemini") ||
      t.includes("notes by gemini") || t.includes("gemini notes");
  };
  const docs = attachments.filter(isGeminiNotes);
  if (docs.length === 0) return null;
  return docs.find((a) => a.mimeType === "application/vnd.google-apps.document") ?? docs[0];
}

/** Stable sort of transcript entries by `startTime` (oldest first). Used to
 * interleave entries merged from multiple transcripts / conference records
 * back into chronological order. Pure. */
export function sortTranscriptEntries<T extends { startTime?: string }>(
  entries: T[],
): T[] {
  return [...entries].sort((a, b) => {
    const ta = a.startTime ? new Date(a.startTime).getTime() : 0;
    const tb = b.startTime ? new Date(b.startTime).getTime() : 0;
    return ta - tb;
  });
}

/**
 * Builds a map of participant resource name -> display name for a conference
 * record. The Meet transcript API returns each entry's `participant` as a
 * *resource name string* (e.g. "conferenceRecords/abc/participants/123"), NOT
 * an object with `displayName` — so the only way to recover the speaker's name
 * is to fetch the participants list and join on the resource name.
 *
 * The display name lives under one of three union fields depending on how the
 * person joined: signedinUser (Google account / room device), anonymousUser
 * (no account), or phoneUser (dial-in). Pages through all participants.
 *
 * @param recordName conference record resource name, e.g. "conferenceRecords/abc"
 */
export async function fetchParticipantNameMap(
  recordName: string,
  accessToken: string,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let pageToken: string | undefined;

  do {
    const url = new URL(`https://meet.googleapis.com/v2/${recordName}/participants`);
    url.searchParams.set("pageSize", "100");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const resp = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) break; // best-effort — callers fall back to "Desconhecido"

    const data = await resp.json();
    const participants = (data.participants ?? []) as Array<{
      name?: string;
      signedinUser?: { displayName?: string };
      anonymousUser?: { displayName?: string };
      phoneUser?: { displayName?: string };
    }>;

    for (const p of participants) {
      if (!p.name) continue;
      const displayName =
        p.signedinUser?.displayName ??
        p.anonymousUser?.displayName ??
        p.phoneUser?.displayName;
      if (displayName) map.set(p.name, displayName);
    }

    pageToken = data.nextPageToken;
  } while (pageToken);

  return map;
}
