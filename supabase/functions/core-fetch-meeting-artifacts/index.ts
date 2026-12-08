/**
 * core-fetch-meeting-artifacts
 *
 * Pulls the Google Meet recording + transcript for a single CORE meeting
 * and writes the result back to core.meetings. Idempotent — re-running
 * a row that's already `ready` skips the API call.
 *
 * Trigger: invoked by `core-poll-meeting-transcripts` (cron poller).
 *          can also be invoked manually with a `meeting_id` body param.
 *
 * Status semantics (core.meetings.transcript_status):
 *   NULL           — never attempted
 *   processing     — meeting still going or transcript still rendering
 *   ready          — transcript pulled, written to .transcript + .transcript_entries
 *   not_available  — meeting ended with no transcript (host never enabled it)
 *   failed         — Google API returned an error; will retry on next sweep
 *
 * Authorization: service_role required (the poller calls via vault secret).
 * Mirrors the Vanguard `fetch-meeting-artifacts` flow but targets the
 * `core.meetings` schema.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  extractDriveFileId,
  fetchAllTranscriptEntries,
  fetchParticipantNameMap,
  getWorkspaceAccessToken,
  pickGeminiNotesAttachment,
  pickPrimaryConferenceRecord,
  type RawTranscriptEntry,
  selectRelevantConferenceRecords,
  sortTranscriptEntries,
} from "../_shared/google-workspace.ts";
import { extractableStatusFilter } from "../_shared/core-extraction-status.ts";

const FN = "core-fetch-meeting-artifacts";
const log = createLogger(FN);

interface MeetingRow {
  id: string;
  meeting_code: string | null;
  kind: string;
  transcript_status: string | null;
  google_calendar_event_id: string | null;
}

interface TranscriptEntry {
  participant: string;
  text: string;
  startTime: string;
}

interface FetchOutcome {
  transcript_status: "processing" | "ready" | "not_available" | "failed";
  recording_status?: "processing" | "ready" | "not_available";
  error?: string;
}

async function fetchArtifactsForMeeting(
  admin: ReturnType<typeof createClient>,
  meeting: MeetingRow,
  accessToken: string,
): Promise<FetchOutcome> {
  const { id, meeting_code } = meeting;
  if (!meeting_code) {
    return { transcript_status: "not_available", error: "missing_meeting_code" };
  }

  try {
    // 1. Find the conference record by meeting code
    const confResp = await fetch(
      `https://meet.googleapis.com/v2/conferenceRecords?filter=space.meeting_code="${meeting_code}"`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );

    if (!confResp.ok) {
      const errText = await confResp.text();
      log.error("conference_record_fetch_failed", {
        meetingId: id,
        meetingCode: meeting_code,
        httpStatus: confResp.status,
        httpStatusText: confResp.statusText,
        error: errText,
        endpoint: `conferenceRecords?filter=space.meeting_code="${meeting_code}"`,
      });
      await markStatus(admin, id, { transcript_status: "failed" });
      return { transcript_status: "failed", error: errText };
    }

    const confData = await confResp.json();
    const records = (confData.conferenceRecords ?? []) as Array<{
      name: string;
      startTime?: string;
      endTime?: string;
    }>;

    if (records.length === 0) {
      // No conference record visible to our credentials. Before giving up,
      // try the Gemini-notes fallback: Gemini attaches its notes doc to the
      // calendar event after the meeting, so a meeting that really happened
      // (just without a Meet-API-visible transcript) is still recoverable.
      const fallback = await fetchGeminiNotesText(meeting, accessToken);
      if (fallback) {
        const fbUpdate: Record<string, unknown> = {
          transcript: fallback,
          transcript_status: "ready",
          transcript_pulled_at: new Date().toISOString(),
        };
        // Quinzenal realizada = transcrição puxada. O status alimenta o gate
        // de "agendar próxima" no console (BRL-240).
        if (meeting.kind === "reuniao_quinzenal") fbUpdate.status = "completed";
        const { error: fbErr } = await admin
          .schema("core")
          .from("meetings")
          .update(fbUpdate)
          .eq("id", id);
        if (fbErr) throw fbErr;
        if (await flipExtractionToPending(admin, id)) kickAutoExtract(id);
        return { transcript_status: "ready" };
      }
      // Meeting never started (or nothing recoverable) — mark and stop polling
      await markStatus(admin, id, { transcript_status: "not_available" });
      return { transcript_status: "not_available" };
    }

    // Pick the longest session, NOT records[length-1]. The API returns records
    // newest-first, and a meeting code can have several records (e.g. a 3-second
    // "blip" from someone briefly joining). The blip carries no transcript, so
    // taking the last element silently discarded real transcripts.
    const record = pickPrimaryConferenceRecord(records)!;
    const recordName = record.name; // "conferenceRecords/abc123"

    if (!record.endTime) {
      // Still going — try again next sweep
      await markStatus(admin, id, { transcript_status: "processing" });
      return { transcript_status: "processing" };
    }

    // 2. Recording (optional — we save the URL if present, but
    //    transcript is the must-have for the diagnostic pipeline)
    let recordingStatus: FetchOutcome["recording_status"] = "not_available";
    let recordingUrl: string | null = null;

    try {
      const recResp = await fetch(
        `https://meet.googleapis.com/v2/${recordName}/recordings`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (recResp.ok) {
        const recData = await recResp.json();
        const recordings = (recData.recordings ?? []) as Array<{
          state?: string;
          driveDestination?: { file?: string };
        }>;
        if (recordings.length > 0) {
          const rec = recordings[0];
          if (rec.state === "FILE_GENERATED" && rec.driveDestination?.file) {
            const driveFileId = rec.driveDestination.file.replace("files/", "");
            recordingStatus = "ready";
            // Make the recording shareable so the CS team can re-watch.
            try {
              await fetch(
                `https://www.googleapis.com/drive/v3/files/${driveFileId}/permissions`,
                {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({ type: "anyone", role: "reader" }),
                },
              );
            } catch (permErr) {
              log.warn("recording_permission_failed", { meetingId: id, error: String(permErr) });
            }
            const fileResp = await fetch(
              `https://www.googleapis.com/drive/v3/files/${driveFileId}?fields=webViewLink`,
              { headers: { Authorization: `Bearer ${accessToken}` } },
            );
            if (fileResp.ok) {
              const fileData = await fileResp.json();
              recordingUrl = fileData.webViewLink ?? null;
            }
          } else if (rec.state === "STARTED" || rec.state === "ENDED") {
            recordingStatus = "processing";
          }
        }
      }
    } catch (recErr) {
      log.warn("recording_fetch_error", { meetingId: id, error: String(recErr) });
    }

    // 3. Transcript — the diagnostic pipeline's main artifact.
    //
    //    A single meeting can span MULTIPLE conference records (everyone drops
    //    + rejoins) and each record can hold MULTIPLE transcript files
    //    (transcription stopped + restarted). Each transcript's entries are
    //    themselves paginated. The old code took records[longest] → transcripts[0]
    //    → first page only, dropping everything past ~1000 entries or the first
    //    segment — the "transcript pela metade" bug. We now merge every
    //    FILE_GENERATED transcript across every relevant record, paginating
    //    entries fully, and re-sort into chronological order.
    let transcriptText: string | null = null;
    let transcriptEntries: TranscriptEntry[] | null = null;
    let transcriptStatus: FetchOutcome["transcript_status"] = "not_available";

    const relevantRecords = selectRelevantConferenceRecords(records);
    const rawEntries: RawTranscriptEntry[] = [];
    // Participant resource names are record-scoped (they embed the record id),
    // so maps from different records never collide — merge them all.
    const participantNames = new Map<string, string>();
    let anyReady = false;
    let anyRendering = false;
    let anyError = false;

    for (const rec of relevantRecords) {
      try {
        const transResp = await fetch(
          `https://meet.googleapis.com/v2/${rec.name}/transcripts`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        if (!transResp.ok) {
          anyError = true;
          continue;
        }
        const transData = await transResp.json();
        const transcripts = (transData.transcripts ?? []) as Array<{
          name: string;
          state?: string;
        }>;
        let recHasReady = false;
        for (const t of transcripts) {
          if (t.state === "FILE_GENERATED") {
            const entries = await fetchAllTranscriptEntries(t.name, accessToken);
            rawEntries.push(...entries);
            recHasReady = true;
            anyReady = true;
          } else if (t.state === "STARTED" || t.state === "ENDED") {
            anyRendering = true;
          }
        }
        // Only pay for the participant-name lookup on records that actually
        // contributed transcript content.
        if (recHasReady) {
          const map = await fetchParticipantNameMap(rec.name, accessToken);
          for (const [k, v] of map) participantNames.set(k, v);
        }
      } catch (transErr) {
        anyError = true;
        log.warn("transcript_record_fetch_error", {
          meetingId: id,
          record: rec.name,
          error: String(transErr),
        });
      }
    }

    // A FILE_GENERATED transcript can still carry ZERO entries (observed in
    // prod: Google renders the file but no speech was captured). Marking it
    // `ready` with an empty transcript sends core-extract-interview into a
    // permanent 400 loop — treat it as "no transcript" instead.
    if (anyReady && rawEntries.length === 0) {
      log.warn("transcript_file_generated_but_empty", { meetingId: id });
      anyReady = false;
    }

    if (anyReady) {
      // The Meet API returns `participant` as a resource-name string (not an
      // object), so resolve the real speaker name via the participants list.
      // Falls back to "Desconhecido" only if it can't be matched.
      transcriptEntries = sortTranscriptEntries(rawEntries).map((e) => ({
        participant: (e.participant && participantNames.get(e.participant)) || "Desconhecido",
        text: e.text ?? "",
        startTime: e.startTime ?? "",
      }));
      transcriptText = transcriptEntries
        .map((e) => `[${formatTimestamp(e.startTime)}] ${e.participant}: ${e.text}`)
        .join("\n");
      transcriptStatus = "ready";
    } else if (anyRendering) {
      transcriptStatus = "processing";
    } else if (anyError) {
      transcriptStatus = "failed";
    } else {
      transcriptStatus = "not_available";
    }

    // Native transcript unavailable → Gemini-notes fallback (same rationale
    // as the no-records path above).
    if (transcriptStatus === "not_available") {
      const fallback = await fetchGeminiNotesText(meeting, accessToken);
      if (fallback) {
        transcriptText = fallback;
        transcriptEntries = null;
        transcriptStatus = "ready";
      }
    }

    // 4. Persist — transcript fields unconditionally. (The old version put an
    //    `.or(extraction_status null/pending)` guard on this UPDATE; when the
    //    extraction was `failed` or `ready` the filter matched ZERO rows with
    //    no error, so the freshly fetched transcript was silently never
    //    written. Guarding extraction_status is done separately below.)
    const updateData: Record<string, unknown> = {
      transcript_status: transcriptStatus,
      transcript_pulled_at: new Date().toISOString(),
    };
    if (recordingUrl) updateData.recording_url = recordingUrl;
    if (transcriptText) updateData.transcript = transcriptText;
    if (transcriptEntries) updateData.transcript_entries = transcriptEntries;
    // Quinzenal realizada = transcrição puxada. O status alimenta o gate de
    // "agendar próxima" no console (BRL-240).
    if (transcriptStatus === "ready" && meeting.kind === "reuniao_quinzenal") {
      updateData.status = "completed";
    }

    const { error: updateErr } = await admin
      .schema("core")
      .from("meetings")
      .update(updateData)
      .eq("id", id);
    if (updateErr) throw updateErr;

    // Flip extraction_status to pending the moment a transcript lands so
    // downstream picks it up — but never clobber a running (`processing`) or
    // completed (`ready`) extraction. `failed` IS eligible: a fresh transcript
    // is exactly the retry trigger.
    let extractionFlipped = false;
    if (transcriptStatus === "ready") {
      extractionFlipped = await flipExtractionToPending(admin, id);
    }

    log.info("artifacts_fetched", {
      meetingId: id,
      transcriptStatus,
      recordingStatus,
      transcriptLength: transcriptText?.length ?? 0,
    });

    // Auto-fire extraction the moment a fresh transcript lands. Background
    // task — we don't block the poller waiting on Claude (Opus calls can
    // take 30-60s). `EdgeRuntime.waitUntil` keeps the function alive until
    // the fetch settles. Failures flip extraction_status='failed' inside
    // core-extract-interview itself; we just log here. Only kick when we
    // actually flipped to pending — an extraction that's already processing
    // or ready must not be re-run.
    if (transcriptStatus === "ready" && extractionFlipped) {
      kickAutoExtract(id);
    }

    return { transcript_status: transcriptStatus, recording_status: recordingStatus };
  } catch (err) {
    log.error("fetch_artifacts_error", { meetingId: id, error: String(err) });
    await markStatus(admin, id, { transcript_status: "failed" }).catch(() => {});
    return { transcript_status: "failed", error: String(err) };
  }
}

/**
 * Automatic fallback source when the Meet API exposes no native transcript:
 * the "Anotações do Gemini" doc that Gemini attaches to the calendar event
 * after the meeting. Returns the doc's plain text prefixed with a provenance
 * header, or null when the event/attachment/doc isn't there (meeting really
 * didn't happen, or Gemini wasn't on). Read-only against Calendar + Drive.
 */
async function fetchGeminiNotesText(
  meeting: MeetingRow,
  accessToken: string,
): Promise<string | null> {
  if (!meeting.google_calendar_event_id) return null;
  try {
    const evResp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${
        encodeURIComponent(meeting.google_calendar_event_id)
      }`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!evResp.ok) return null;
    const ev = await evResp.json();
    const att = pickGeminiNotesAttachment(ev.attachments ?? []);
    const docId = att?.fileUrl ? extractDriveFileId(att.fileUrl) : null;
    if (!docId) return null;

    const expResp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${docId}/export?mimeType=text/plain`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!expResp.ok) return null;
    const text = (await expResp.text()).trim();
    // Too thin to answer the roteiro — don't fake a "ready" transcript.
    if (text.length < 200) return null;

    log.info("gemini_notes_fallback_used", {
      meetingId: meeting.id,
      docId,
      chars: text.length,
    });
    return [
      "[Fonte: Anotações do Gemini da reunião — a transcrição nativa do Google Meet ",
      "não estava disponível; conteúdo importado automaticamente do Google Docs anexado ",
      "ao evento da agenda.]\n\n",
      text,
    ].join("");
  } catch (err) {
    log.warn("gemini_notes_fallback_error", { meetingId: meeting.id, error: String(err) });
    return null;
  }
}

/** Sets extraction_status='pending' unless an extraction is already running
 * (`processing` recente) or done (`ready`). Returns whether the flip landed —
 * the caller only auto-fires core-extract-interview when it did.
 *
 * `processing` velho conta como flipável: é corrida morta (worker morto pelo
 * wall-clock antes de gravar `failed`). Sem isso a linha ficava fora de todo
 * caminho de retry — inclusive deste, que é o botão "Re-buscar transcrição". */
async function flipExtractionToPending(
  admin: ReturnType<typeof createClient>,
  meetingId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .schema("core")
    .from("meetings")
    .update({ extraction_status: "pending" })
    .eq("id", meetingId)
    .or(extractableStatusFilter())
    .select("id");
  if (error) {
    log.warn("flip_extraction_pending_failed", { meetingId, error: error.message });
    return false;
  }
  return (data?.length ?? 0) > 0;
}

/** Fire-and-forget POST to core-extract-interview. Uses env service_role
 * so the call works without a user JWT. Errors are swallowed locally —
 * the extract function persists `extraction_status='failed'` on its own
 * path and Sentry captures the unhandled. The caller (cron + manual) is
 * not blocked. */
function kickAutoExtract(meetingId: string): void {
  const url = `${Deno.env.get("SUPABASE_URL")!}/functions/v1/core-extract-interview`;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const task = fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ meeting_id: meetingId }),
  })
    .then(async (resp) => {
      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        log.warn("auto_extract_non_2xx", {
          meetingId,
          status: resp.status,
          body: body.slice(0, 300),
        });
      } else {
        log.info("auto_extract_fired", { meetingId });
      }
    })
    .catch((err: unknown) => {
      log.warn("auto_extract_invoke_failed", {
        meetingId,
        error: err instanceof Error ? err.message : String(err),
      });
    });

  // Keep the Deno runtime alive until the background fetch settles.
  // EdgeRuntime may not be present in local dev — fall back to a no-op.
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (runtime?.waitUntil) {
    runtime.waitUntil(task);
  }
}

async function markStatus(
  admin: ReturnType<typeof createClient>,
  meetingId: string,
  fields: { transcript_status: FetchOutcome["transcript_status"] },
): Promise<void> {
  await admin
    .schema("core")
    .from("meetings")
    .update({
      transcript_status: fields.transcript_status,
      transcript_pulled_at: new Date().toISOString(),
    })
    .eq("id", meetingId);
}

/** Accepted callers: env service-role key (poller forwards with this), or
 * the shared cron secret (in case staff scripts use it directly). The
 * vault `service_role_key` value isn't usable on this project — see
 * core-poll-meeting-transcripts/index.ts for the full story. */
function isAuthorized(token: string, serviceRoleKey: string): boolean {
  if (token === serviceRoleKey) return true;
  const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
  if (cronSecret && token === cronSecret) return true;
  return false;
}

function formatTimestamp(isoString: string): string {
  try {
    const d = new Date(isoString);
    const h = String(d.getHours()).padStart(2, "0");
    const m = String(d.getMinutes()).padStart(2, "0");
    return `${h}:${m}`;
  } catch {
    return "??:??";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    let authorized = !!token && isAuthorized(token, serviceRoleKey);
    // Also allow an authenticated user — the staff "Buscar transcrição" button
    // in the roteiro UI triggers a manual re-fetch of one meeting's artifacts
    // (single meeting_id mode). DB work still runs via the service-role admin
    // client below, so this only gates *who can ask*, not what it can touch.
    if (!authorized && authHeader) {
      const userClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user } } = await userClient.auth.getUser();
      authorized = !!user;
    }
    if (!authorized) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = (await req.json().catch(() => ({}))) as { meeting_id?: string };
    const { meeting_id } = body;

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      serviceRoleKey,
    );

    const accessToken = await getWorkspaceAccessToken();

    let meetings: MeetingRow[];

    if (meeting_id) {
      const { data, error } = await admin
        .schema("core")
        .from("meetings")
        .select("id, meeting_code, kind, transcript_status, google_calendar_event_id")
        .eq("id", meeting_id)
        .single();
      if (error || !data) {
        return new Response(JSON.stringify({ error: "Meeting not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      meetings = [data as MeetingRow];
    } else {
      // Batch mode — let the poller decide which rows; we default to
      // pending/processing rows of interview kinds with a meeting_code.
      const { data, error } = await admin
        .schema("core")
        .from("meetings")
        .select("id, meeting_code, kind, transcript_status, google_calendar_event_id")
        .not("meeting_code", "is", null)
        .in("kind", ["entrevista_dono", "entrevista_lider"])
        .neq("status", "cancelled")
        .or("transcript_status.is.null,transcript_status.eq.processing")
        .lte("session_date", new Date().toISOString().slice(0, 10))
        .limit(10);
      if (error) {
        log.error("batch_query_failed", { error: String(error) });
        return new Response(JSON.stringify({ error: "Failed to query meetings" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      meetings = (data ?? []) as MeetingRow[];
    }

    if (meetings.length === 0) {
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: "Nothing to pull" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const results: Array<{ meeting_id: string } & FetchOutcome> = [];
    for (const m of meetings) {
      const r = await fetchArtifactsForMeeting(admin, m, accessToken);
      results.push({ meeting_id: m.id, ...r });
    }

    log.info("batch_complete", {
      processed: results.length,
      durationMs: performance.now() - t0,
    });

    return new Response(
      JSON.stringify({ success: true, processed: results.length, results }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(JSON.stringify({ error: "Internal error fetching artifacts." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
