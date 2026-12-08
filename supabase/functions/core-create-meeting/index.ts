/**
 * core-create-meeting
 *
 * Creates a Google Calendar event with a Google Meet link for a row in
 * `core.meetings`, then writes back `meeting_url`, `meeting_code` and
 * `google_calendar_event_id`.
 *
 * Mirrors the Vanguard `create-calendar-event` function — same Workspace
 * service-account OAuth flow, same payload shape (`{ meeting_id }`), but
 * targets the `core.meetings` table and joins through core.engagements
 * → shared.companies for the title.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken, createMeetSpaceWithTranscription } from "../_shared/google-workspace.ts";
import { fetchGestoresConsultoria, withGestores } from "../_shared/consultoria-gestores.ts";

const FN = "core-create-meeting";
const log = createLogger(FN);

interface MeetingRow {
  id: string;
  cycle_id: string;
  engagement_id: string;
  kind: string;
  title: string;
  pilar: string | null;
  consultant_user_id: string;
  participant_user_id: string | null;
  leader_contact_id: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
}

interface LeaderContactRow {
  full_name: string;
  email: string;
}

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

    // Fetch the meeting row
    const { data: meeting, error: meetingErr } = await adminClient
      .schema("core")
      .from("meetings")
      .select(
        "id, cycle_id, engagement_id, kind, title, pilar, consultant_user_id, participant_user_id, leader_contact_id, session_date, start_time, end_time",
      )
      .eq("id", meeting_id)
      .single<MeetingRow>();

    if (meetingErr || !meeting) {
      log.error("meeting_not_found", { meeting_id, error: meetingErr?.message });
      return json({ error: "Reunião não encontrada" }, 404);
    }

    // Fetch consultant + participant emails (one trip)
    const userIds = [meeting.consultant_user_id];
    if (meeting.participant_user_id) userIds.push(meeting.participant_user_id);

    const { data: profiles, error: profilesErr } = await adminClient
      .schema("shared")
      .from("profiles")
      .select("id, full_name, email")
      .in("id", userIds);

    if (profilesErr) {
      log.error("profiles_fetch_failed", { error: profilesErr.message });
      return json({
        error: "Falha ao buscar perfis",
        error_detail: profilesErr.message,
      }, 500);
    }

    const consultant = profiles?.find((p) => p.id === meeting.consultant_user_id);
    // For entrevista_lider in the two-stage flow, the "participant" is a
    // core.leader_contacts row (no auth user). Fall back to profiles for
    // any other kind that still uses participant_user_id.
    let participant:
      | { full_name: string | null; email: string | null }
      | null = meeting.participant_user_id
      ? (profiles?.find((p) => p.id === meeting.participant_user_id) ?? null)
      : null;
    if (meeting.kind === "entrevista_lider" && meeting.leader_contact_id) {
      const { data: contact, error: contactErr } = await adminClient
        .schema("core")
        .from("leader_contacts")
        .select("full_name, email")
        .eq("id", meeting.leader_contact_id)
        .maybeSingle<LeaderContactRow>();
      if (contactErr) {
        log.error("leader_contact_fetch_failed", { error: contactErr.message });
      } else if (contact) {
        participant = { full_name: contact.full_name, email: contact.email };
      }
    }

    // Fetch consultor vinculado ao ciclo (cycles.consultant_user_id).
    // Campo legacy do modelo antigo ("consultor responsável por cliente").
    // Pulamos esse attendee adicional para as ENTREVISTAS (dono + líder):
    //   - entrevista_dono: o host (Renata) já é o único interno relevante.
    //   - entrevista_lider: o host é o CS; a Renata é só backup e NÃO deve
    //     ser convidada no Google (ela enxerga a reunião apenas dentro do
    //     app, via a Agenda do CS na CoreAgenda). Convidá-la aqui colocaria
    //     o evento na agenda Google dela e mostraria como ocupada.
    let cycleConsultant:
      | { full_name: string | null; email: string | null }
      | null = null;
    if (
      meeting.kind !== "entrevista_dono" &&
      meeting.kind !== "entrevista_lider"
    ) {
      const { data: cycle } = await adminClient
        .schema("core")
        .from("cycles")
        .select("consultant_user_id")
        .eq("id", meeting.cycle_id)
        .maybeSingle<{ consultant_user_id: string | null }>();
      if (
        cycle?.consultant_user_id &&
        cycle.consultant_user_id !== meeting.consultant_user_id
      ) {
        const { data: cprof } = await adminClient
          .schema("shared")
          .from("profiles")
          .select("full_name, email")
          .eq("id", cycle.consultant_user_id)
          .maybeSingle<{ full_name: string | null; email: string | null }>();
        cycleConsultant = cprof ?? null;
      }
    }

    // Fetch company name (for nicer event title)
    const { data: engagement } = await adminClient
      .schema("core")
      .from("engagements")
      .select("company_id")
      .eq("id", meeting.engagement_id)
      .maybeSingle();

    let companyName = "CORE";
    if (engagement?.company_id) {
      const { data: company } = await adminClient
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", engagement.company_id)
        .maybeSingle();
      if (company?.name) companyName = company.name;
    }

    // Workspace access token
    const accessToken = await getWorkspaceAccessToken();

    // Attendees: CS host (consultant_user_id da meeting) + consultor do
    // ciclo (cycles.consultant_user_id, se setado e diferente do host) +
    // participante (dono ou líder).
    const attendees: Array<{ email: string; displayName?: string }> = [];
    if (consultant?.email) {
      attendees.push({ email: consultant.email, displayName: consultant.full_name ?? undefined });
    }
    if (
      cycleConsultant?.email &&
      cycleConsultant.email.toLowerCase() !== consultant?.email?.toLowerCase()
    ) {
      attendees.push({
        email: cycleConsultant.email,
        displayName: cycleConsultant.full_name ?? undefined,
      });
    }
    if (participant?.email) {
      attendees.push({ email: participant.email, displayName: participant.full_name ?? undefined });
    }

    // Reunião quinzenal (Execução Guiada) é um team meeting: além do host +
    // dono (participant_user_id), convida TODOS os líderes ativos do
    // engagement. Resolve emails de shared.profiles e dedup case-insensitive.
    if (meeting.kind === "reuniao_quinzenal") {
      const { data: leaderRows, error: leadersErr } = await adminClient
        .schema("core")
        .from("engagement_participants")
        .select("user_id")
        .eq("engagement_id", meeting.engagement_id)
        .eq("active", true);
      if (leadersErr) {
        log.error("leaders_fetch_failed", { error: leadersErr.message });
      } else if (leaderRows && leaderRows.length > 0) {
        const leaderIds = leaderRows
          .map((r) => r.user_id)
          .filter((id): id is string => !!id);
        if (leaderIds.length > 0) {
          const { data: leaderProfiles } = await adminClient
            .schema("shared")
            .from("profiles")
            .select("id, full_name, email")
            .in("id", leaderIds);
          const seen = new Set(
            attendees.map((a) => a.email.toLowerCase()),
          );
          for (const lp of leaderProfiles ?? []) {
            if (!lp.email) continue;
            const key = lp.email.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            attendees.push({
              email: lp.email,
              displayName: lp.full_name ?? undefined,
            });
          }
        }
      }
    }

    // Gestores da consultoria entram em toda reunião, de qualquer tipo (é o
    // que a põe na agenda Google deles).
    const gestores = await fetchGestoresConsultoria(adminClient);

    // Event payload — include explicit Brazil offset so Google parses against
    // an unambiguous instant, instead of inferring from the separate timeZone
    // field. Brazil dropped DST in 2019; -03:00 is correct year-round.
    const startDateTime = `${meeting.session_date}T${meeting.start_time}-03:00`;
    const endDateTime = `${meeting.session_date}T${meeting.end_time}-03:00`;

    // Pre-create the Meet space with auto-transcription ON, then attach it to
    // the Calendar event below. A space provisioned by the Calendar API's
    // `createRequest` would have transcription OFF and never produce a
    // transcript for us to pull.
    const space = await createMeetSpaceWithTranscription(accessToken);

    const event = {
      summary: `${meeting.title} — ${companyName}`,
      description: [
        `CORE — ${meeting.kind}`,
        meeting.pilar ? `Pilar: ${meeting.pilar}` : null,
        consultant?.full_name ? `Consultor: ${consultant.full_name}` : null,
        participant?.full_name ? `Participante: ${participant.full_name}` : null,
        `Empresa: ${companyName}`,
      ]
        .filter(Boolean)
        .join("\n"),
      start: { dateTime: startDateTime, timeZone: "America/Sao_Paulo" },
      end: { dateTime: endDateTime, timeZone: "America/Sao_Paulo" },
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

    const calendarResp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(event),
      },
    );

    if (!calendarResp.ok) {
      const errText = await calendarResp.text();
      log.error("google_calendar_api_error", { error: errText, status: calendarResp.status });
      return json({
        error: "Falha ao criar evento no Google Calendar",
        error_detail: errText.slice(0, 500),
        google_status: calendarResp.status,
      }, 500);
    }

    const createdEvent = await calendarResp.json();
    // Use the pre-created space's URI/code (authoritative) rather than parsing
    // the event's hangoutLink, which may not reflect the attached conference.
    const meetingUrl = space.meetingUri;
    const meetingCode = space.meetingCode;

    const updateFields: Record<string, string | null> = {};
    if (meetingUrl) updateFields.meeting_url = meetingUrl;
    if (createdEvent.id) updateFields.google_calendar_event_id = createdEvent.id;
    if (meetingCode) updateFields.meeting_code = meetingCode;
    if (Object.keys(updateFields).length > 0) {
      await adminClient
        .schema("core")
        .from("meetings")
        .update(updateFields)
        .eq("id", meeting_id);
    }

    log.info("success", {
      meetingId: meeting_id,
      meetingUrl,
      meetingCode,
      durationMs: performance.now() - t0,
    });
    return json({
      success: true,
      meeting_url: meetingUrl,
      event_id: createdEvent.id,
      event_link: createdEvent.htmlLink,
      meeting_code: meetingCode,
    });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({
      error: "Erro interno ao criar evento. Tente novamente.",
      error_detail: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
