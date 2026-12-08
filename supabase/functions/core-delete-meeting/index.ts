/**
 * core-delete-meeting
 *
 * Cancels the Google Calendar event for a row in `core.meetings` and
 * clears the meeting_url / meeting_code / google_calendar_event_id
 * fields. Used when a meeting is rescheduled or cancelled.
 *
 * Mirrors Vanguard's `delete-calendar-event` function.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";

const FN = "core-delete-meeting";
const log = createLogger(FN);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Unauthorized" }, 401);
    }

    const token = authHeader.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const isServiceRole = token === serviceRoleKey;

    if (!isServiceRole) {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) return json({ error: "Unauthorized" }, 401);
    }

    const { meeting_id } = await req.json();
    if (!meeting_id) return json({ error: "meeting_id is required" }, 400);

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: meeting } = await adminClient
      .schema("core")
      .from("meetings")
      .select("id, google_calendar_event_id")
      .eq("id", meeting_id)
      .maybeSingle();

    if (!meeting) return json({ error: "Reunião não encontrada" }, 404);

    if (meeting.google_calendar_event_id) {
      const accessToken = await getWorkspaceAccessToken();
      const resp = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${meeting.google_calendar_event_id}?sendUpdates=all`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );

      // 410 Gone is fine — event was already deleted on Google's side.
      if (!resp.ok && resp.status !== 410 && resp.status !== 404) {
        const errText = await resp.text();
        log.error("google_calendar_delete_failed", { error: errText, status: resp.status });
        return json({ error: "Falha ao cancelar evento no Google Calendar" }, 500);
      }
    }

    await adminClient
      .schema("core")
      .from("meetings")
      .update({
        meeting_url: null,
        meeting_code: null,
        google_calendar_event_id: null,
        status: "cancelled",
      })
      .eq("id", meeting_id);

    log.info("success", { meetingId: meeting_id, durationMs: performance.now() - t0 });
    return json({ success: true });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Erro interno ao cancelar evento." }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
