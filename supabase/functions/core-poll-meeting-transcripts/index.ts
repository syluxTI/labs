/**
 * core-poll-meeting-transcripts
 *
 * Cron entry-point (every 5 min, configured in
 * 20260521180000_core_meetings_transcript_polling.sql). Selects up to N
 * past CORE meetings (any kind) still missing a transcript and invokes
 * `core-fetch-meeting-artifacts` for each, then drafts ATAs for the ones
 * whose transcript is ready (phase 2 → `generate-core-ata`).
 *
 * Why a separate function instead of having the cron query directly?
 *   - keeps the SQL cron config tiny + readable;
 *   - puts retry/log policy in TS where it belongs;
 *   - mirrors the fan-out shape used by Vanguard's `fetch-meeting-artifacts`
 *     so the two products end up with the same operational footprint.
 *
 * Authorization: service_role required (cron passes vault.decrypted_secrets).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { extractableStatusFilter } from "../_shared/core-extraction-status.ts";

const FN = "core-poll-meeting-transcripts";
const log = createLogger(FN);

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BATCH_LIMIT = 10;
const MIN_AGE_MINUTES = 10; // wait a bit after session_date before pulling
// Re-try not_available meetings this many days back (transcript may land late).
// 7 dias (era 2): o cliff de 2 dias deixava reuniões not_available travadas
// para sempre; além disso o fallback de Anotações do Gemini no fetch depende
// deste retry para pegar docs que o Gemini anexa ao evento horas depois.
const RETRY_NOT_AVAILABLE_DAYS = 7;
// Cap on how many ready-but-unextracted interviews we extract per poll cycle.
const EXTRACT_LIMIT = 10;

/** Authorized callers: pg_cron passing the shared CORE_POLL_CRON_SECRET
 * (the only safe-with-vault path on this project), OR the env service-
 * role key (for staff/manual invocation). Service-role JWT-claim parsing
 * is unnecessary here — possession of either secret is the proof. */
const CRON_SECRET = Deno.env.get("CORE_POLL_CRON_SECRET");
function isAuthorized(token: string): boolean {
  if (token === SERVICE_ROLE_KEY) return true;
  if (CRON_SECRET && token === CRON_SECRET) return true;
  return false;
}

interface PendingMeeting {
  id: string;
  meeting_code: string | null;
  kind: string;
  transcript_status: string | null;
  session_date: string;
  start_time: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    // Accept either: env service_role_key match OR a JWT whose decoded
    // `role` claim is `service_role` (the vault.secrets value can be a
    // valid service-role JWT minted under a different rotation, so a
    // string-equality check against env can fail). The Supabase gateway
    // doesn't verify the signature here (verify_jwt=false), so we trust
    // pg_cron as the origin — only network paths that have the secret
    // can mint the call.
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    if (!token || !isAuthorized(token)) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Pull meetings that have ended (start_time + ~10 min buffer in the
    // past), have a meeting_code, and aren't done / cancelled — any kind.
    // We use the partial index `meetings_transcript_pending_idx`.
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const buffer = new Date(now.getTime() - MIN_AGE_MINUTES * 60_000);
    const bufferTime = buffer.toTimeString().slice(0, 8); // HH:MM:SS

    // Two queries OR'd: past dates (any time), or today before the buffer.
    const { data: pastDates, error: e1 } = await admin
      .schema("core")
      .from("meetings")
      .select("id, meeting_code, kind, transcript_status, session_date, start_time")
      .not("meeting_code", "is", null)
      .neq("status", "cancelled")
      .neq("status", "no_show")
      .is("transcript", null)
      .or("transcript_status.is.null,transcript_status.eq.processing")
      .lt("session_date", todayStr)
      .order("session_date", { ascending: true })
      .limit(BATCH_LIMIT);
    if (e1) {
      log.error("query_past_failed", { error: String(e1) });
      throw e1;
    }

    let candidates: PendingMeeting[] = (pastDates ?? []) as PendingMeeting[];

    if (candidates.length < BATCH_LIMIT) {
      const remaining = BATCH_LIMIT - candidates.length;
      const { data: today, error: e2 } = await admin
        .schema("core")
        .from("meetings")
        .select("id, meeting_code, kind, transcript_status, session_date, start_time")
        .not("meeting_code", "is", null)
        // Qualquer kind, igual à query de datas passadas. Enquanto isto aqui
        // filtrava só entrevistas, uma devolutiva feita hoje só era puxada
        // depois da meia-noite (todas as devolutivas em prod têm
        // `transcript_pulled_at` às 00:00:1x do dia seguinte) — o consultor
        // terminava a reunião e não via nada na plataforma.
        .neq("status", "cancelled")
        .neq("status", "no_show")
        .is("transcript", null)
        .or("transcript_status.is.null,transcript_status.eq.processing")
        .eq("session_date", todayStr)
        .lte("start_time", bufferTime)
        .order("start_time", { ascending: true })
        .limit(remaining);
      if (e2) {
        log.error("query_today_failed", { error: String(e2) });
        throw e2;
      }
      candidates = candidates.concat((today ?? []) as PendingMeeting[]);
    }

    // Also RE-TRY meetings stuck at not_available whose session is recent
    // (last RETRY_NOT_AVAILABLE_DAYS days). The Meet transcript can show up
    // *after* the first poll checked (e.g. the cron looked at 00:00 but the
    // meeting happened at 16:20). Without this they'd stay not_available
    // forever. Bounded by date so we don't hammer the Meet API for old
    // meetings that genuinely never produced a transcript. transcript IS NULL
    // still guards against overwriting a transcript already stored (incl.
    // backfilled ones).
    if (candidates.length < BATCH_LIMIT) {
      const remaining = BATCH_LIMIT - candidates.length;
      const floor = new Date(now.getTime() - RETRY_NOT_AVAILABLE_DAYS * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const { data: retry, error: e3 } = await admin
        .schema("core")
        .from("meetings")
        .select("id, meeting_code, kind, transcript_status, session_date, start_time")
        .not("meeting_code", "is", null)
        .neq("status", "cancelled")
        // no_show confirmado pelo staff: não há transcrição a buscar. Se a
        // resposta foi errada, o botão manual "Buscar transcrição" continua
        // funcionando (core-fetch-meeting-artifacts por meeting_id).
        .neq("status", "no_show")
        .is("transcript", null)
        .eq("transcript_status", "not_available")
        .gte("session_date", floor)
        .order("session_date", { ascending: false })
        .limit(remaining);
      if (e3) {
        log.error("query_retry_failed", { error: String(e3) });
        throw e3;
      }
      const seen = new Set(candidates.map((c) => c.id));
      for (const m of (retry ?? []) as PendingMeeting[]) {
        if (!seen.has(m.id)) candidates.push(m);
      }
    }

    // Note: we do NOT early-return when there are no transcripts to fetch —
    // phase 2 (ATA generation) must still run for meetings whose transcript
    // became ready in a previous cycle but whose ata wasn't drafted yet.
    if (candidates.length > 0) log.info("poll_batch", { count: candidates.length });

    // Fan out to core-fetch-meeting-artifacts. Sequential to keep the Meet
    // API rate-friendly; each pull takes ~1-3s so 10 fits comfortably in
    // the 60s cron window.
    const fetchUrl = `${SUPABASE_URL}/functions/v1/core-fetch-meeting-artifacts`;
    const results: Array<{ meeting_id: string; ok: boolean; status?: string; error?: string }> = [];
    for (const m of candidates) {
      try {
        const resp = await fetch(fetchUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ meeting_id: m.id }),
        });
        const body = await resp.json().catch(() => ({}));
        if (resp.ok) {
          const first = body?.results?.[0];
          results.push({
            meeting_id: m.id,
            ok: true,
            status: first?.transcript_status,
          });
        } else {
          results.push({
            meeting_id: m.id,
            ok: false,
            error: body?.error ?? `HTTP ${resp.status}`,
          });
        }
      } catch (err) {
        results.push({ meeting_id: m.id, ok: false, error: String(err) });
      }
    }

    // Phase 2: draft ATAs for any meeting whose transcript is now ready and
    // doesn't have one yet (batch mode). Mirrors Vanguard's poller. Best-effort
    // — a failure here must not fail the transcript poll.
    let atasGenerated = 0;
    try {
      const genResp = await fetch(
        `${SUPABASE_URL}/functions/v1/generate-core-ata`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
            "Content-Type": "application/json",
          },
          body: "{}",
        },
      );
      const genBody = await genResp.json().catch(() => ({}));
      if (genResp.ok) atasGenerated = genBody?.generated ?? 0;
      else log.error("ata_generation_failed", { error: genBody?.error ?? `HTTP ${genResp.status}` });
    } catch (err) {
      log.error("ata_generation_threw", { error: String(err) });
    }

    // Phase 3: auto-extract. Run the AI extraction for any interview whose
    // transcript is ready but hasn't been extracted yet. This covers
    // transcripts that arrived OUTSIDE the Meet-API fetch path (which already
    // fires extraction via kickAutoExtract) — e.g. backfilled-from-Drive
    // transcripts, or any row set to ready by other means. Idempotent: nunca
    // pega `ready`, nem `processing` de corrida viva.
    //
    // `processing` VELHO entra: é corrida que morreu sem gravar `failed`
    // (wall-clock estourado, deploy no meio). Enquanto o filtro era só
    // pending/failed, essas linhas nunca mais eram tocadas — a extração
    // sumia e o botão de re-extrair também, porque a UI achava que ainda
    // estava rodando. A própria `core-extract-interview` refaz essa checagem
    // antes de disparar, então uma corrida viva não é atropelada aqui.
    let extracted = 0;
    try {
      const { data: toExtract, error: ee } = await admin
        .schema("core")
        .from("meetings")
        .select("id")
        .eq("transcript_status", "ready")
        .in("kind", ["entrevista_dono", "entrevista_lider"])
        .or(extractableStatusFilter())
        .neq("status", "cancelled")
        .limit(EXTRACT_LIMIT);
      if (ee) {
        log.error("extract_query_failed", { error: String(ee) });
      } else {
        const extractUrl = `${SUPABASE_URL}/functions/v1/core-extract-interview`;
        // Fan-out em paralelo. Cada invocação volta na hora (202 — a extração
        // roda em background do outro lado, num isolate próprio), então o que
        // se espera aqui é só o "aceitei", não o fim da extração. `extracted`
        // conta corridas DISPARADAS; o desfecho de cada uma aparece no
        // `extraction_status` da reunião.
        const outcomes = await Promise.allSettled(
          ((toExtract ?? []) as Array<{ id: string }>).map((m) =>
            fetch(extractUrl, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ meeting_id: m.id }),
            }).then(async (resp) => {
              if (resp.ok) return true;
              const b = await resp.json().catch(() => ({}));
              log.warn("extract_failed", { meetingId: m.id, error: b?.error ?? `HTTP ${resp.status}` });
              return false;
            }),
          ),
        );
        extracted = outcomes.filter((o) => o.status === "fulfilled" && o.value === true).length;
      }
    } catch (err) {
      log.error("extract_phase_threw", { error: String(err) });
    }

    log.info("poll_complete", {
      processed: results.length,
      successes: results.filter((r) => r.ok).length,
      atasGenerated,
      extracted,
      durationMs: performance.now() - t0,
    });

    return new Response(
      JSON.stringify({ success: true, processed: results.length, atasGenerated, extracted, results }),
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
