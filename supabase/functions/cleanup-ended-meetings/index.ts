// Publicada em produção sem estar no repo até a migração para o Railway; o
// código veio do download de produção (lógica igual, tipos recolocados).
//
// Correção de segurança: a versão de produção não pedia autenticação nenhuma,
// e qualquer requisição à URL apagava do Google os eventos de todas as sessões
// encerradas e limpava google_calendar_event_id, meeting_url e meeting_code.
// Agora só a service role key (o agendador interno) dispara a limpeza.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { captureError, flush } from "../_shared/sentry.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";
const FN = "cleanup-ended-meetings";

/** Compara dois segredos sem vazar, pelo tempo, onde eles diferem. */
function mesmoValor(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let dif = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) dif |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return dif === 0;
}
const log = createLogger(FN);
/**
 * Cron job that deletes Google Calendar events for meetings that have ended.
 * Finds sessions with status 'scheduled' or 'confirmed' whose end time has passed,
 * deletes the calendar event, and clears the event/meeting fields.
 *
 * Intended to run every 15-30 minutes via an external scheduler (e.g., cron.org).
 */ Deno.serve(async (req)=>{
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: corsHeaders
    });
  }
  const t0 = performance.now();
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!serviceRoleKey || !mesmoValor(token, serviceRoleKey)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  try {
    const adminClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
    // Find sessions that have ended and still have a calendar event
    // Compare session_date + end_time against current time in São Paulo timezone
    const now = new Date();
    const spNow = new Date(now.toLocaleString("en-US", {
      timeZone: "America/Sao_Paulo"
    }));
    const todayStr = spNow.toISOString().slice(0, 10); // YYYY-MM-DD
    const currentTime = spNow.toTimeString().slice(0, 8); // HH:MM:SS
    // Sessions that ended: either on a past date, or today but end_time has passed
    const { data: sessions, error } = await adminClient.from("consulting_sessions").select("id, google_calendar_event_id, session_date, end_time").not("google_calendar_event_id", "is", null).in("status", [
      "scheduled",
      "confirmed"
    ]).or(`session_date.lt.${todayStr},and(session_date.eq.${todayStr},end_time.lte.${currentTime})`);
    if (error) {
      log.error("query_failed", {
        error: String(error)
      });
      return new Response(JSON.stringify({
        error: "Failed to query sessions"
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    if (!sessions || sessions.length === 0) {
      log.info("no_ended_meetings", {
        durationMs: performance.now() - t0
      });
      return new Response(JSON.stringify({
        success: true,
        cleaned: 0
      }), {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    log.info("found_ended_meetings", {
      count: sessions.length
    });
    // Get Google access token once for all deletions
    const accessToken = await getWorkspaceAccessToken();
    let cleaned = 0;
    const errors: string[] = [];
    for (const session of sessions){
      try {
        // Delete from Google Calendar
        const deleteResp = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(session.google_calendar_event_id)}?sendUpdates=none`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        });
        // 204 = deleted, 404/410 = already gone — all fine
        const ok = deleteResp.status === 204 || deleteResp.status === 404 || deleteResp.status === 410;
        if (!ok) {
          const errText = await deleteResp.text();
          log.warn("calendar_delete_failed", {
            sessionId: session.id,
            status: deleteResp.status,
            error: errText
          });
          errors.push(`${session.id}: ${deleteResp.status}`);
          continue;
        }
        // Clear calendar fields from the session
        await adminClient.from("consulting_sessions").update({
          google_calendar_event_id: null,
          meeting_url: null,
          meeting_code: null
        }).eq("id", session.id);
        cleaned++;
        log.info("cleaned_session", {
          sessionId: session.id,
          date: session.session_date,
          endTime: session.end_time
        });
      } catch (err) {
        captureError(err, {
          fn: FN,
          operation: "delete_event",
          extra: {
            sessionId: session.id
          }
        });
        errors.push(`${session.id}: ${String(err)}`);
      }
    }
    log.info("cleanup_complete", {
      cleaned,
      errors: errors.length,
      durationMs: performance.now() - t0
    });
    return new Response(JSON.stringify({
      success: true,
      cleaned,
      errors: errors.length,
      total: sessions.length
    }), {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json"
      }
    });
  } catch (error) {
    captureError(error, {
      fn: FN,
      operation: "handler"
    });
    log.error("unhandled", {
      error: String(error),
      durationMs: performance.now() - t0
    });
    await flush();
    return new Response(JSON.stringify({
      error: "Erro interno."
    }), {
      status: 500,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json"
      }
    });
  }
});
