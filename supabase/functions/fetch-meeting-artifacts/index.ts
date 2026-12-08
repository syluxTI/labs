import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  fetchAllTranscriptEntries,
  fetchParticipantNameMap,
  getWorkspaceAccessToken,
  pickPrimaryConferenceRecord,
  type RawTranscriptEntry,
  selectRelevantConferenceRecords,
  sortTranscriptEntries,
} from "../_shared/google-workspace.ts";

const FN = "fetch-meeting-artifacts";
const log = createLogger(FN);

interface SessionRow {
  id: string;
  meeting_code: string;
  recording_status: string | null;
  transcript_status: string | null;
}

interface TranscriptEntry {
  participant: string;
  text: string;
  startTime: string;
}

async function fetchArtifactsForSession(
  adminClient: ReturnType<typeof createClient>,
  session: SessionRow,
  accessToken: string
): Promise<{ recording_status: string; transcript_status: string; error?: string }> {
  const { id, meeting_code } = session;

  try {
    // 1. Get conference record by meeting code
    const confResp = await fetch(
      `https://meet.googleapis.com/v2/conferenceRecords?filter=space.meeting_code="${meeting_code}"`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!confResp.ok) {
      const errText = await confResp.text();
      log.error("conference_record_fetch_failed", { sessionId: id, error: errText });
      return { recording_status: "failed", transcript_status: "failed", error: errText };
    }

    const confData = await confResp.json();
    const records: Array<{ name: string; startTime?: string; endTime?: string }> =
      confData.conferenceRecords || [];

    if (records.length === 0) {
      // Meeting never started
      await adminClient
        .from("consulting_sessions")
        .update({
          recording_status: "not_available",
          transcript_status: "not_available",
          meeting_artifacts_fetched_at: new Date().toISOString(),
        })
        .eq("id", id);
      return { recording_status: "not_available", transcript_status: "not_available" };
    }

    // Pick the longest session, NOT records[length-1]. The API returns records
    // newest-first, and a meeting code can have several records (e.g. a few-second
    // "blip" from someone briefly joining) — those carry no transcript, so taking
    // the last element silently discarded real transcripts.
    const record = pickPrimaryConferenceRecord(records);
    const recordName = record.name; // e.g. "conferenceRecords/abc123"

    // Check if meeting has ended
    if (!record.endTime) {
      log.info("meeting_still_in_progress", { sessionId: id });
      return { recording_status: "processing", transcript_status: "processing" };
    }

    // 2. Fetch recordings
    let recordingStatus = "not_available";
    let recordingUrl: string | null = null;
    let recordingDriveFileId: string | null = null;

    const recResp = await fetch(
      `https://meet.googleapis.com/v2/${recordName}/recordings`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (recResp.ok) {
      const recData = await recResp.json();
      const recordings = recData.recordings || [];

      if (recordings.length > 0) {
        const recording = recordings[0];
        const driveFile = recording.driveDestination?.file;
        const state = recording.state; // STARTED, ENDED, FILE_GENERATED

        if (state === "FILE_GENERATED" && driveFile) {
          recordingDriveFileId = driveFile.replace("files/", "");
          recordingStatus = "ready";

          // Make recording shareable (anyone with link can view)
          try {
            await fetch(
              `https://www.googleapis.com/drive/v3/files/${recordingDriveFileId}/permissions`,
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ type: "anyone", role: "reader" }),
              }
            );
          } catch (permErr) {
            log.warn("permission_set_failed", { sessionId: id, error: String(permErr) });
          }

          // Get the web view link
          const fileResp = await fetch(
            `https://www.googleapis.com/drive/v3/files/${recordingDriveFileId}?fields=webViewLink`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (fileResp.ok) {
            const fileData = await fileResp.json();
            recordingUrl = fileData.webViewLink || null;
          }
        } else if (state === "STARTED" || state === "ENDED") {
          recordingStatus = "processing";
        }
      }
    }

    // 3. Fetch transcripts — mirrors the fixed CORE pipeline
    //    (core-fetch-meeting-artifacts). Two bugs the old inline code had:
    //    (a) it read transcripts[0] of only the primary record and pulled a
    //        single `pageSize=1000` page. The Meet API caps entries at 100 per
    //        page (larger values coerced) and won't return more without
    //        following `nextPageToken`, so every transcript past ~100 falas was
    //        silently truncated to its first ~15-25 min — the "transcript pela
    //        metade" bug. We now merge every FILE_GENERATED transcript across
    //        all relevant records, paginating entries fully.
    //    (b) a FILE_GENERATED transcript with ZERO entries was marked `ready`
    //        with empty text (useless downstream). We treat empty as
    //        not_available instead.
    let transcriptStatus = "not_available";
    let transcriptText: string | null = null;
    let transcriptEntries: TranscriptEntry[] | null = null;

    const relevantRecords = selectRelevantConferenceRecords(records);
    const rawEntries: RawTranscriptEntry[] = [];
    // Participant resource names embed the record id, so maps from different
    // records never collide — merge them all.
    const participantNames = new Map<string, string>();
    let anyReady = false;
    let anyRendering = false;
    let anyError = false;

    for (const rec of relevantRecords) {
      try {
        const transResp = await fetch(
          `https://meet.googleapis.com/v2/${rec.name}/transcripts`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!transResp.ok) {
          anyError = true;
          continue;
        }
        const transData = await transResp.json();
        const transcripts = (transData.transcripts ?? []) as Array<{ name: string; state?: string }>;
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
        log.warn("transcript_record_fetch_error", { sessionId: id, record: rec.name, error: String(transErr) });
      }
    }

    // A FILE_GENERATED transcript can carry ZERO entries (Google renders the
    // file but no speech was captured). Marking it `ready` with empty text is
    // useless downstream — treat it as "no transcript" instead.
    if (anyReady && rawEntries.length === 0) {
      log.warn("transcript_file_generated_but_empty", { sessionId: id });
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
        .map((e) => `[${e.startTime ? formatTimestamp(e.startTime) : ""}] ${e.participant}: ${e.text}`)
        .join("\n");
      transcriptStatus = "ready";
    } else if (anyRendering) {
      transcriptStatus = "processing";
    } else if (anyError) {
      transcriptStatus = "failed";
    }

    // 4. Update database
    const updateData: Record<string, unknown> = {
      recording_status: recordingStatus,
      transcript_status: transcriptStatus,
      meeting_artifacts_fetched_at: new Date().toISOString(),
    };
    if (recordingUrl) updateData.recording_url = recordingUrl;
    if (recordingDriveFileId) updateData.recording_drive_file_id = recordingDriveFileId;
    if (transcriptText) updateData.transcript_text = transcriptText;
    if (transcriptEntries) updateData.transcript_entries = transcriptEntries;

    await adminClient
      .from("consulting_sessions")
      .update(updateData)
      .eq("id", id);

    log.info("artifacts_fetched", {
      sessionId: id,
      recordingStatus,
      transcriptStatus,
    });

    return { recording_status: recordingStatus, transcript_status: transcriptStatus };
  } catch (err) {
    log.error("fetch_artifacts_error", { sessionId: id, error: String(err) });
    return { recording_status: "failed", transcript_status: "failed", error: String(err) };
  }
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
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const isServiceRole = token === serviceRoleKey;

    if (!isServiceRole) {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } }
      );
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const body = await req.json().catch(() => ({}));
    const { session_id } = body;

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get workspace access token
    const accessToken = await getWorkspaceAccessToken();

    let sessions: SessionRow[];

    if (session_id) {
      // Single session mode
      const { data, error } = await adminClient
        .from("consulting_sessions")
        .select("id, meeting_code, recording_status, transcript_status")
        .eq("id", session_id)
        .single();

      if (error || !data) {
        return new Response(
          JSON.stringify({ error: "Sessão não encontrada" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (!data.meeting_code) {
        return new Response(
          JSON.stringify({ error: "Sessão não possui meeting_code" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      sessions = [data as SessionRow];
    } else {
      // Batch mode: all sessions with pending/processing recording status that have a meeting_code
      const { data, error } = await adminClient
        .from("consulting_sessions")
        .select("id, meeting_code, recording_status, transcript_status")
        .not("meeting_code", "is", null)
        .in("recording_status", ["pending", "processing"]);

      if (error) {
        log.error("batch_query_failed", { error: String(error) });
        return new Response(
          JSON.stringify({ error: "Falha ao buscar sessões" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      sessions = (data || []) as SessionRow[];
    }

    if (sessions.length === 0) {
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: "Nenhuma sessão pendente" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Process each session
    const results = [];
    for (const session of sessions) {
      const result = await fetchArtifactsForSession(adminClient, session, accessToken);
      results.push({ session_id: session.id, ...result });
    }

    log.info("batch_complete", {
      processed: results.length,
      durationMs: performance.now() - t0,
    });

    return new Response(
      JSON.stringify({ success: true, processed: results.length, results }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Erro interno ao buscar artefatos." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
