import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { getWorkspaceAccessToken, createMeetSpaceWithTranscription } from "../_shared/google-workspace.ts";

/**
 * Creates a Google Calendar event with Google Meet for a monitoria semanal.
 * Expects: { monitoria_id: string }
 * Returns: { success: true, meeting_url: string }
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Segunda camada do verify_jwt do gateway: sem ele (auto-hospedado), a função se protege sozinha.
  const jwt = await exigeJwtDoProjeto(req);
  if (!jwt.ok) return jwt.resposta;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { monitoria_id } = await req.json();
    if (!monitoria_id) {
      return new Response(
        JSON.stringify({ error: "monitoria_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch monitoria
    const { data: monitoria, error: monitoriaError } = await adminClient
      .schema('vanguard')
      .from("monitorias")
      .select("*")
      .eq("id", monitoria_id)
      .single();

    if (monitoriaError || !monitoria) {
      console.error("Monitoria fetch error:", monitoriaError);
      return new Response(
        JSON.stringify({ error: "Monitoria não encontrada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch presenter profile separately (no FK constraint on apresentador_id)
    let apresentador: { full_name: string; email: string } | null = null;
    if (monitoria.apresentador_id) {
      const { data: profile } = await adminClient
        .from("profiles")
        .select("full_name, email")
        .eq("id", monitoria.apresentador_id)
        .single();
      apresentador = profile;
    }
    const accessToken = await getWorkspaceAccessToken();

    // Build calendar event — 1 hour duration. Include explicit Brazil offset
    // so Google parses against an unambiguous instant, instead of inferring
    // from the separate timeZone field. Brazil dropped DST in 2019; -03:00
    // is correct year-round.
    const startDateTime = `${monitoria.data}T${monitoria.horario}-03:00`;
    const [h, m] = monitoria.horario.split(":");
    const endHour = String(parseInt(h) + 1).padStart(2, "0");
    const endDateTime = `${monitoria.data}T${endHour}:${m}:00-03:00`;

    const attendees: Array<{ email: string; displayName?: string }> = [];
    if (apresentador?.email) {
      attendees.push({ email: apresentador.email, displayName: apresentador.full_name || undefined });
    }

    // Pre-create the Meet space with auto-transcription ON, then attach it to
    // the Calendar event (a Calendar `createRequest` space has transcription OFF).
    const space = await createMeetSpaceWithTranscription(accessToken);

    const event = {
      summary: `Monitoria Semanal: ${monitoria.tema}`,
      description: `Monitoria Semanal do Programa Vanguard.\n\nTema: ${monitoria.tema}\nApresentador: ${apresentador?.full_name || "N/A"}${monitoria.descricao ? `\n\n${monitoria.descricao}` : ""}`,
      start: { dateTime: startDateTime, timeZone: "America/Sao_Paulo" },
      end: { dateTime: endDateTime, timeZone: "America/Sao_Paulo" },
      attendees,
      conferenceData: {
        conferenceId: space.meetingCode,
        conferenceSolution: {
          key: { type: "hangoutsMeet" },
          name: "Google Meet",
        },
        entryPoints: [
          { entryPointType: "video", uri: space.meetingUri },
        ],
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: "email", minutes: 60 },
          { method: "popup", minutes: 15 },
        ],
      },
    };

    const calendarResp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      }
    );

    if (!calendarResp.ok) {
      const errText = await calendarResp.text();
      console.error("Google Calendar API error:", errText);
      return new Response(
        JSON.stringify({ error: "Falha ao criar evento no Google Calendar" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const createdEvent = await calendarResp.json();
    const meetingUrl = space.meetingUri;

    // Update monitoria with the meet link
    if (meetingUrl) {
      await adminClient
        .schema('vanguard')
        .from("monitorias")
        .update({ link: meetingUrl })
        .eq("id", monitoria_id);
    }

    return new Response(
      JSON.stringify({ success: true, meeting_url: meetingUrl }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: "Erro interno ao criar evento." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
