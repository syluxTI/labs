/**
 * vanguard-poll-meeting-transcripts
 *
 * Cron entry-point (every 5 min, configured in
 * 20260531010000_vanguard_transcript_polling.sql). Makes the Vanguard
 * transcript → ATA pipeline fully automatic (the equivalent of CORE's
 * core-poll-meeting-transcripts), so the consultant no longer needs to mark
 * a session completed or click "Buscar Gravação".
 *
 * Each run:
 *   1) selects up to N past sessions still missing a transcript and calls
 *      `fetch-meeting-artifacts` for each (pulls the Google Meet transcript);
 *   2) calls `generate-meeting-ata` in batch mode, which drafts an ATA for any
 *      session whose transcript just became ready and has no ATA yet.
 *
 * Authorization: pg_cron passes the vault `service_role_key` as Bearer. That
 * secret can be a *different rotation* of the service-role JWT than the value
 * injected as SUPABASE_SERVICE_ROLE_KEY, so a plain string compare isn't
 * enough — we also accept any token whose decoded `role` claim is
 * `service_role`. The inner fan-out calls use our own env service-role key,
 * which fetch-meeting-artifacts / generate-meeting-ata accept directly.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "vanguard-poll-meeting-transcripts";
const log = createLogger(FN);

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BATCH_LIMIT = 10;
const MIN_AGE_MINUTES = 10;
// Re-try sessions stuck at not_available this many days back. The Meet
// transcript often lands *after* the first poll checked (e.g. the cron looked
// at 00:00 but the meeting happened at 16:20); without a retry the session
// stays not_available forever — the systemic gap that lost dozens of Vanguard
// transcripts. Bounded by date so we don't hammer the Meet API for old
// sessions that genuinely never produced one (≈30-day API retention anyway).
const RETRY_NOT_AVAILABLE_DAYS = 7;

// The shared cron secret pg_cron passes (vault `service_role_key`). On this
// project it isn't the env SUPABASE_SERVICE_ROLE_KEY, so we also accept the
// CORE_POLL_CRON_SECRET value (set the same way for the CORE poller).
const CRON_SECRET = Deno.env.get("CORE_POLL_CRON_SECRET");

/** Accept: the env service-role key, the shared cron secret, OR any JWT minted
 * with role=service_role (the vault token may be a different rotation). */
function isServiceRole(token: string): boolean {
  if (token === SERVICE_ROLE_KEY) return true;
  if (CRON_SECRET && token === CRON_SECRET) return true;
  try {
    const part = token.split(".")[1];
    if (!part) return false;
    let b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    b64 += "=".repeat((4 - (b64.length % 4)) % 4); // pad for atob
    return JSON.parse(atob(b64))?.role === "service_role";
  } catch {
    return false;
  }
}

interface PendingSession {
  id: string;
  meeting_code: string | null;
  transcript_status: string | null;
  session_date: string;
  start_time: string;
}

const PENDING_COLS = "id, meeting_code, transcript_status, session_date, start_time";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "") ?? "";
    if (!token || !isServiceRole(token)) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const buffer = new Date(now.getTime() - MIN_AGE_MINUTES * 60_000);
    const bufferTime = buffer.toTimeString().slice(0, 8); // HH:MM:SS

    // Past dates (any time): meeting happened, has a code, not cancelled, and
    // never produced a transcript yet. Eligible statuses: null, 'pending' (set
    // by the set_recording_pending_on_complete trigger when a session is marked
    // completed), or 'processing' (still mid-flight on a previous fetch).
    const { data: pastDates, error: e1 } = await admin
      .from("consulting_sessions")
      .select(PENDING_COLS)
      .not("meeting_code", "is", null)
      .neq("status", "cancelled")
      .is("transcript_text", null)
      .or("transcript_status.is.null,transcript_status.eq.pending,transcript_status.eq.processing")
      .lt("session_date", todayStr)
      .order("session_date", { ascending: true })
      .limit(BATCH_LIMIT);
    if (e1) {
      log.error("query_past_failed", { error: String(e1) });
      throw e1;
    }

    let candidates: PendingSession[] = (pastDates ?? []) as PendingSession[];

    if (candidates.length < BATCH_LIMIT) {
      const remaining = BATCH_LIMIT - candidates.length;
      const { data: today, error: e2 } = await admin
        .from("consulting_sessions")
        .select(PENDING_COLS)
        .not("meeting_code", "is", null)
        .neq("status", "cancelled")
        .is("transcript_text", null)
        .or("transcript_status.is.null,transcript_status.eq.pending,transcript_status.eq.processing")
        .eq("session_date", todayStr)
        .lte("start_time", bufferTime)
        .order("start_time", { ascending: true })
        .limit(remaining);
      if (e2) {
        log.error("query_today_failed", { error: String(e2) });
        throw e2;
      }
      candidates = candidates.concat((today ?? []) as PendingSession[]);
    }

    // Also RE-TRY sessions stuck at not_available whose session is recent (last
    // RETRY_NOT_AVAILABLE_DAYS days). The old filter (null/pending/processing)
    // excluded not_available, so a single early/failed fetch left the session
    // stranded forever even though Google generated the transcript afterwards.
    // `transcript_text IS NULL` still guards against overwriting a transcript
    // already stored.
    if (candidates.length < BATCH_LIMIT) {
      const remaining = BATCH_LIMIT - candidates.length;
      const floor = new Date(now.getTime() - RETRY_NOT_AVAILABLE_DAYS * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const { data: retry, error: e3 } = await admin
        .from("consulting_sessions")
        .select(PENDING_COLS)
        .not("meeting_code", "is", null)
        .neq("status", "cancelled")
        .is("transcript_text", null)
        .eq("transcript_status", "not_available")
        .gte("session_date", floor)
        .order("session_date", { ascending: false })
        .limit(remaining);
      if (e3) {
        log.error("query_retry_failed", { error: String(e3) });
        throw e3;
      }
      const seen = new Set(candidates.map((c) => c.id));
      for (const s of (retry ?? []) as PendingSession[]) {
        if (!seen.has(s.id)) candidates.push(s);
      }
    }

    // 1) Fan out to fetch-meeting-artifacts (own env key — accepted directly).
    const fetchUrl = `${SUPABASE_URL}/functions/v1/fetch-meeting-artifacts`;
    const results: Array<{ session_id: string; ok: boolean; transcript_status?: string; error?: string }> = [];
    for (const s of candidates) {
      try {
        const resp = await fetch(fetchUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ session_id: s.id }),
        });
        const body = await resp.json().catch(() => ({}));
        if (resp.ok) {
          results.push({ session_id: s.id, ok: true, transcript_status: body?.results?.[0]?.transcript_status });
        } else {
          results.push({ session_id: s.id, ok: false, error: body?.error ?? `HTTP ${resp.status}` });
        }
      } catch (err) {
        results.push({ session_id: s.id, ok: false, error: String(err) });
      }
    }

    // 2) Draft ATAs for any session whose transcript just became ready. Batch
    // mode is idempotent (skips sessions that already have an ATA), so we can
    // call it unconditionally each run.
    let atasGenerated: number | null = null;
    try {
      const ataResp = await fetch(`${SUPABASE_URL}/functions/v1/generate-meeting-ata`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const ataBody = await ataResp.json().catch(() => ({}));
      atasGenerated = ataResp.ok ? (ataBody?.processed ?? 0) : null;
      if (!ataResp.ok) log.warn("ata_batch_failed", { status: ataResp.status, error: ataBody?.error });
    } catch (err) {
      log.warn("ata_batch_error", { error: String(err) });
    }

    log.info("poll_complete", {
      fetched: results.length,
      fetchSuccesses: results.filter((r) => r.ok).length,
      atasGenerated,
      durationMs: performance.now() - t0,
    });

    return new Response(
      JSON.stringify({ success: true, processed: results.length, atasGenerated, results }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(JSON.stringify({ error: "Internal error in poller." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
