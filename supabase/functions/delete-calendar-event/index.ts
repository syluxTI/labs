import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { session_id } = await req.json();
    if (!session_id) {
      return new Response(
        JSON.stringify({ error: "session_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch the session's calendar event ID
    const { data: session, error: sessionError } = await adminClient
      .from("consulting_sessions")
      .select("google_calendar_event_id")
      .eq("id", session_id)
      .single();

    if (sessionError || !session?.google_calendar_event_id) {
      return new Response(
        JSON.stringify({ success: true, skipped: true, reason: "no_event_id" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get access token from Workspace account
    const accessToken = await getWorkspaceAccessToken();

    // Delete the event from Workspace account's primary calendar
    const deleteResp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(session.google_calendar_event_id)}?sendUpdates=all`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    // 204 = success, 404/410 = already deleted — both are fine
    const ok = deleteResp.status === 204 || deleteResp.status === 404 || deleteResp.status === 410;

    // Clear the stored event ID
    await adminClient
      .from("consulting_sessions")
      .update({ google_calendar_event_id: null, meeting_url: null, meeting_code: null })
      .eq("id", session_id);

    return new Response(
      JSON.stringify({ success: ok, status: deleteResp.status }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: "Erro interno ao deletar evento." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
