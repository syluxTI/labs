import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken, createMeetSpaceWithTranscription } from "../_shared/google-workspace.ts";
import { fetchGestoresConsultoria, withGestores } from "../_shared/consultoria-gestores.ts";

const FN = "create-calendar-event";
const log = createLogger(FN);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    // Auth check - accept service role key OR user token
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

    const { session_id } = await req.json();
    if (!session_id) {
      return new Response(
        JSON.stringify({ error: "session_id is required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch session with consultant and company
    const { data: session, error: sessionError } = await adminClient
      .from("consulting_sessions")
      .select(
        "*, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name, email), company:companies(name, id)"
      )
      .eq("id", session_id)
      .single();

    if (sessionError || !session) {
      return new Response(
        JSON.stringify({ error: "Sessão não encontrada" }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Guard de idempotência: se a sessão já tem um evento no Google Calendar,
    // não cria um segundo. Sem isso, qualquer invocação dupla (um chamador que
    // também dispara a criação, um retry, ou duas requisições) gera silenciosamente
    // convites duplicados para a mesma sessão — foi assim que clientes acabaram
    // com duas "Devolutivas" no mesmo horário. A reatribuição de consultor recria
    // o evento de forma legítima, mas o delete-calendar-event zera o
    // google_calendar_event_id antes, então este guard não bloqueia esse fluxo.
    if (session.google_calendar_event_id) {
      log.info("skip_duplicate", {
        sessionId: session_id,
        eventId: session.google_calendar_event_id,
      });
      return new Response(
        JSON.stringify({
          success: true,
          skipped: true,
          reason: "event_already_exists",
          event_id: session.google_calendar_event_id,
          meeting_url: session.meeting_url ?? null,
          meeting_code: session.meeting_code ?? null,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const consultant = session.consultant as any;
    const company = session.company as any;

    // Fetch client contact email (company owner/primary contact)
    let clientEmail: string | null = null;
    if (company?.id) {
      const { data: clientProfile } = await adminClient
        .from("profiles")
        .select("email")
        .eq("company_id", company.id)
        .limit(1)
        .maybeSingle();
      clientEmail = clientProfile?.email || null;
    }

    // Get access token from Workspace account (ti@brleducacao.com.br)
    const accessToken = await getWorkspaceAccessToken();

    // Build attendees list
    const attendees: Array<{ email: string; displayName?: string }> = [];
    if (consultant?.email) {
      attendees.push({ email: consultant.email, displayName: consultant.full_name || undefined });
    }
    if (clientEmail) {
      attendees.push({ email: clientEmail });
    }
    // Gestores da consultoria entram em toda reunião (é o que a põe na agenda Google deles).
    const gestores = await fetchGestoresConsultoria(adminClient);

    // Build event — include explicit Brazil offset so Google parses against
    // an unambiguous instant, instead of inferring from the separate timeZone
    // field (which has caused events to land on the wrong day in the past).
    // Brazil dropped DST in 2019; -03:00 is correct year-round.
    const startDateTime = `${session.session_date}T${session.start_time}-03:00`;
    const endDateTime = `${session.session_date}T${session.end_time}-03:00`;

    // Pre-create the Meet space with auto-transcription ON, then attach it to
    // the Calendar event below. A Calendar `createRequest` space would have
    // transcription OFF and never produce a transcript for us to pull.
    const space = await createMeetSpaceWithTranscription(accessToken);

    const event = {
      summary: `Devolutiva - ${company?.name || "Cliente"}`,
      description: `Sessão de devolutiva do Programa Vanguard.\n\nConsultor: ${consultant?.full_name || "N/A"}\nEmpresa: ${company?.name || "N/A"}`,
      start: {
        dateTime: startDateTime,
        timeZone: "America/Sao_Paulo",
      },
      end: {
        dateTime: endDateTime,
        timeZone: "America/Sao_Paulo",
      },
      attendees: withGestores(attendees, gestores),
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

    // Create event on Workspace account's primary calendar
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
      log.error("google_calendar_api_error", { error: errText, status: calendarResp.status });
      return new Response(
        JSON.stringify({
          error: "Falha ao criar evento no Google Calendar",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const createdEvent = await calendarResp.json();
    // Authoritative join URI/code come from the pre-created space (not the
    // event's hangoutLink, which may not reflect the attached conference).
    const meetingUrl = space.meetingUri;
    const meetingCode = space.meetingCode;

    // Update session with meeting URL, calendar event ID, and meeting code
    const updateFields: Record<string, string | null> = {};
    if (meetingUrl) updateFields.meeting_url = meetingUrl;
    if (createdEvent.id) updateFields.google_calendar_event_id = createdEvent.id;
    if (meetingCode) updateFields.meeting_code = meetingCode;
    if (Object.keys(updateFields).length > 0) {
      await adminClient
        .from("consulting_sessions")
        .update(updateFields)
        .eq("id", session_id);
    }

    log.info("success", { sessionId: session_id, meetingUrl, meetingCode, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({
        success: true,
        meeting_url: meetingUrl,
        event_id: createdEvent.id,
        event_link: createdEvent.htmlLink,
        meeting_code: meetingCode,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Erro interno ao criar evento. Tente novamente." }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
