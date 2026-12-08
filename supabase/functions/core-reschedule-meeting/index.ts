/**
 * core-reschedule-meeting
 *
 * Move uma reunião do CORE pra novo dia/horário (e opcionalmente troca o
 * consultor). Estratégia "create-new-then-delete-old" pra evitar janela onde
 * a reunião não exista em GCal:
 *
 *   1. Cria evento GCal novo no slot novo (mesmo payload de core-create-meeting).
 *   2. Se sucesso → atualiza row em core.meetings (datas, urls, consultor,
 *      was_rescheduled=true).
 *   3. Best-effort: deleta evento GCal antigo. Se falhar, loga mas não rolla
 *      back (o que importa é o novo estar válido — o antigo pode ser
 *      cancelado manualmente).
 *
 * Se passo 1 falhar, nada muda. Frontend mantém a reunião original.
 *
 * Payload: { meeting_id, new_date (YYYY-MM-DD), new_start (HH:MM[:SS]),
 *            new_end (HH:MM[:SS]), new_consultant_user_id? (UUID) }
 *
 * Entrevista do dono sem new_consultant_user_id: o host é redistribuído por
 * carga entre o pool (BRL-287); os demais kinds mantêm o consultor original.
 * Nesses, o novo slot passa por `findHostConflict` antes de qualquer chamada
 * ao Google — choque com reunião/sessão/bloqueio do host vira 409, não um
 * evento GCal órfão nem um 500 vindo do trigger.
 *
 * Antecedência: o novo slot tem que estar a ≥24h de now() (booking-rules.ts),
 * sem isenção para staff.
 *
 * Auth: EXCLUSIVO da equipe interna (is_internal_staff). O self-service de
 * reagendamento do dono foi removido — cliente remarcando (inclusive reuniões
 * já ocorridas) trocava o link do Meet e derramava a transcrição na sala
 * errada. O dono só agenda a 1ª entrevista, via core-book-dono-interview.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  getWorkspaceAccessToken,
  createMeetSpaceWithTranscription,
} from "../_shared/google-workspace.ts";
import {
  fetchGestoresConsultoria,
  withGestores,
} from "../_shared/consultoria-gestores.ts";
import { findHostConflict, pickNextCSForSlot } from "../_shared/cs-pool.ts";
import { isSlotWithinLeadTime } from "../_shared/booking-rules.ts";

const FN = "core-reschedule-meeting";
const log = createLogger(FN);

interface ReschedulePayload {
  meeting_id: string;
  new_date: string;
  new_start: string;
  new_end: string;
  new_consultant_user_id?: string;
}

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
  google_calendar_event_id: string | null;
  transcript: string | null;
}

interface LeaderContactRow {
  full_name: string;
  email: string;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeTime(t: string): string {
  // accept "HH:MM" or "HH:MM:SS" — normalize to HH:MM:SS for Postgres time
  if (/^\d{2}:\d{2}$/.test(t)) return `${t}:00`;
  return t;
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

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) {
      return json({ error: "Invalid token" }, 401);
    }
    const callerId = userRes.user.id;

    const payload = (await req.json()) as ReschedulePayload;
    if (!payload.meeting_id || !payload.new_date || !payload.new_start || !payload.new_end) {
      return json({ error: "meeting_id, new_date, new_start e new_end são obrigatórios." }, 400);
    }

    const newStart = normalizeTime(payload.new_start);
    const newEnd = normalizeTime(payload.new_end);

    const { data: meeting, error: meetErr } = await admin
      .schema("core")
      .from("meetings")
      .select(
        "id, cycle_id, engagement_id, kind, title, pilar, consultant_user_id, participant_user_id, leader_contact_id, session_date, start_time, end_time, google_calendar_event_id, transcript",
      )
      .eq("id", payload.meeting_id)
      .single<MeetingRow>();
    if (meetErr || !meeting) {
      return json({ error: "Reunião não encontrada." }, 404);
    }

    // Auth gate: reagendamento é EXCLUSIVO da equipe interna. O dono não
    // reagenda no CORE — clientes remarcando estavam causando problemas na
    // plataforma (troca de link do Meet → transcrição na sala errada). A 1ª
    // marcação da entrevista do dono continua self-service via
    // core-book-dono-interview; qualquer mudança depois passa pela equipe.
    const { data: engagement, error: engErr } = await admin
      .schema("core")
      .from("engagements")
      .select("id, owner_user_id, company_id")
      .eq("id", meeting.engagement_id)
      .maybeSingle();
    if (engErr || !engagement) {
      return json({ error: "Engagement não encontrado." }, 404);
    }
    const { data: isStaff } = await admin.rpc("is_internal_staff", { _user_id: callerId });
    if (isStaff !== true) {
      return json(
        { error: "Apenas a equipe BRL pode reagendar reuniões do CORE." },
        403,
      );
    }

    // Antecedência mínima: o novo horário tem que estar a ≥24h de now(),
    // inclusive para staff. Antes de qualquer chamada ao pool/Google.
    if (isSlotWithinLeadTime(payload.new_date, newStart)) {
      return json(
        { error: "O novo horário precisa ser com pelo menos 24 horas de antecedência." },
        400,
      );
    }

    // BRL-287: reagendamento de entrevista do dono sem consultor explícito
    // redistribui pelo rodízio do pool no novo slot (a consultora original
    // pode ter ficado indisponível — ex.: switch "não disponível para
    // reuniões"). Demais kinds mantêm o host, salvo new_consultant_user_id.
    let newConsultantId = payload.new_consultant_user_id ?? meeting.consultant_user_id;
    if (meeting.kind === "entrevista_dono" && !payload.new_consultant_user_id) {
      const { data: donoCycle } = await admin
        .schema("core")
        .from("cycles")
        .select("consultant_user_id")
        .eq("id", meeting.cycle_id)
        .maybeSingle<{ consultant_user_id: string | null }>();
      const picked = await pickNextCSForSlot(
        admin,
        payload.new_date,
        newStart,
        newEnd,
        donoCycle?.consultant_user_id ?? null,
      );
      if (!picked) {
        return json(
          { error: "Esse horário não está mais disponível. Escolha outro." },
          409,
        );
      }
      newConsultantId = picked.hostUserId;
      log.info("dono_interview_reschedule_host_resolved", {
        meeting_id: meeting.id,
        previous_host: meeting.consultant_user_id,
        host_user_id: picked.hostUserId,
        ranking: picked.ranking,
      });
    } else {
      // Todo o resto (entrevista de líder, quinzenal, devolutiva, ou dono com
      // host escolhido a dedo) não passa pelo pool: nada validava a agenda do
      // host antes deste ponto. O índice único só pega colisão de horário de
      // INÍCIO igual, e só depois do evento GCal já ter sido criado; bloqueio
      // manual só estourava no trigger, como erro 500. Aqui o choque vira 409
      // legível ANTES de mexer no Google.
      const conflict = await findHostConflict(
        admin,
        newConsultantId,
        payload.new_date,
        newStart,
        newEnd,
        { excludeMeetingId: meeting.id },
      );
      if (conflict) {
        const reason = conflict.source === "block"
          ? `há um bloqueio de agenda em ${conflict.window}`
          : `o host já tem reunião em ${conflict.window}`;
        log.info("reschedule_host_conflict", {
          meeting_id: meeting.id,
          host_user_id: newConsultantId,
          slot: `${payload.new_date} ${newStart}-${newEnd}`,
          conflict,
        });
        return json(
          { error: `Esse horário não está livre: ${reason}. Escolha outro.` },
          409,
        );
      }
    }

    // Fetch participants + consultant for GCal attendees.
    const userIds = [newConsultantId];
    if (meeting.participant_user_id) userIds.push(meeting.participant_user_id);
    const { data: profiles } = await admin
      .schema("shared")
      .from("profiles")
      .select("id, full_name, email")
      .in("id", userIds);

    const consultant = profiles?.find((p) => p.id === newConsultantId);
    let participant:
      | { full_name: string | null; email: string | null }
      | null = meeting.participant_user_id
      ? profiles?.find((p) => p.id === meeting.participant_user_id) ?? null
      : null;
    if (meeting.kind === "entrevista_lider" && meeting.leader_contact_id) {
      const { data: contact } = await admin
        .schema("core")
        .from("leader_contacts")
        .select("full_name, email")
        .eq("id", meeting.leader_contact_id)
        .maybeSingle<LeaderContactRow>();
      if (contact) participant = { full_name: contact.full_name, email: contact.email };
    }

    // Consultor vinculado ao ciclo (CoreVincularStaffDialog) — incluído
    // como attendee se setado e diferente do host. Garante que ele recebe
    // o convite no GCal pessoal mesmo se o pool tiver escolhido outro CS
    // como host.
    //
    // Pulamos para as ENTREVISTAS (dono + líder): na entrevista de líder o
    // host é o CS e a Renata (consultor do ciclo) é apenas backup — ela vê a
    // reunião só dentro do app (CoreAgenda), nunca convidada no Google. Espelha
    // a mesma regra de `core-create-meeting`.
    let cycleConsultant:
      | { full_name: string | null; email: string | null }
      | null = null;
    if (
      meeting.kind !== "entrevista_dono" &&
      meeting.kind !== "entrevista_lider"
    ) {
      const { data: cycle } = await admin
        .schema("core")
        .from("cycles")
        .select("consultant_user_id")
        .eq("id", meeting.cycle_id)
        .maybeSingle<{ consultant_user_id: string | null }>();
      if (
        cycle?.consultant_user_id &&
        cycle.consultant_user_id !== newConsultantId
      ) {
        const { data: cprof } = await admin
          .schema("shared")
          .from("profiles")
          .select("full_name, email")
          .eq("id", cycle.consultant_user_id)
          .maybeSingle<{ full_name: string | null; email: string | null }>();
        cycleConsultant = cprof ?? null;
      }
    }

    let companyName = "CORE";
    if (engagement.company_id) {
      const { data: company } = await admin
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", engagement.company_id)
        .maybeSingle();
      if (company?.name) companyName = company.name;
    }

    // -------- Step 1: create new GCal event at new slot --------
    const accessToken = await getWorkspaceAccessToken();

    // Attendees: CS host (newConsultantId) + consultor do ciclo (se
    // setado e diferente do host) + participante.
    const attendees: Array<{ email: string; displayName?: string }> = [];
    if (consultant?.email) {
      attendees.push({
        email: consultant.email,
        displayName: consultant.full_name ?? undefined,
      });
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
      attendees.push({
        email: participant.email,
        displayName: participant.full_name ?? undefined,
      });
    }

    // Gestores da consultoria entram em toda reunião (agenda Google deles).
    const gestores = await fetchGestoresConsultoria(admin);

    const startDateTime = `${payload.new_date}T${newStart}-03:00`;
    const endDateTime = `${payload.new_date}T${newEnd}-03:00`;

    // Pre-create the Meet space with auto-transcription ON, then attach it to
    // the rescheduled Calendar event (a Calendar `createRequest` space would
    // have transcription OFF).
    const space = await createMeetSpaceWithTranscription(accessToken);

    const event = {
      summary: `${meeting.title} — ${companyName}`,
      description: [
        `CORE — ${meeting.kind} (reagendada)`,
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
      log.error("google_calendar_create_failed", { error: errText, status: calendarResp.status });
      return json({
        error: "Falha ao criar evento novo no Google Calendar.",
        error_detail: errText.slice(0, 500),
        google_status: calendarResp.status,
      }, 500);
    }
    const createdEvent = await calendarResp.json();
    // Authoritative join URI/code come from the pre-created space.
    const meetingUrl = space.meetingUri;
    const meetingCode = space.meetingCode;

    // -------- Step 2: update row in core.meetings --------
    const rowUpdate: Record<string, unknown> = {
      session_date: payload.new_date,
      start_time: newStart,
      end_time: newEnd,
      consultant_user_id: newConsultantId,
      meeting_url: meetingUrl,
      meeting_code: meetingCode,
      google_calendar_event_id: createdEvent.id ?? null,
      status: "scheduled",
      was_rescheduled: true,
      updated_at: new Date().toISOString(),
      // Reagendou = a pergunta "o cliente compareceu?" vale de novo para a
      // nova data (inclusive após um no_show — o status acima já volta a
      // scheduled).
      attendance_answer: null,
      attendance_marked_by: null,
      attendance_marked_at: null,
    };
    // O meeting_code novo invalida qualquer carimbo anterior do poller
    // (failed/not_available/processing). Sem este reset a query principal do
    // poller (transcript_status null|processing) nunca mais pega a reunião e
    // a transcrição da remarcada não é puxada. Nunca resetar quando já existe
    // transcrição salva.
    if (meeting.transcript === null) {
      rowUpdate.transcript_status = null;
      rowUpdate.transcript_pulled_at = null;
    }
    const { error: updateErr } = await admin
      .schema("core")
      .from("meetings")
      .update(rowUpdate)
      .eq("id", meeting.id);
    if (updateErr) {
      log.error("meeting_update_failed", { error: updateErr.message });
      // Best-effort: cancel the new GCal event so we don't leave a dangling one
      try {
        await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${createdEvent.id}?sendUpdates=all`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );
      } catch (_e) {
        // swallow
      }
      // 23505 = unique_violation no índice parcial (consultant_user_id,
      // session_date, start_time): o host já tem reunião ativa nesse slot.
      if (updateErr.code === "23505") {
        return json(
          { error: "Esse horário já está ocupado para este host. Escolha outro." },
          409,
        );
      }
      return json({
        error: "Falha ao atualizar a reunião após criar o evento.",
        error_detail: updateErr.message,
        pg_code: updateErr.code ?? null,
      }, 500);
    }

    // -------- Step 3: best-effort delete of old GCal event --------
    if (meeting.google_calendar_event_id) {
      try {
        const delResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${meeting.google_calendar_event_id}?sendUpdates=all`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );
        if (!delResp.ok && delResp.status !== 410 && delResp.status !== 404) {
          log.warn("old_event_delete_failed_nonfatal", {
            status: delResp.status,
            eventId: meeting.google_calendar_event_id,
          });
        }
      } catch (e) {
        log.warn("old_event_delete_throw_nonfatal", { error: String(e) });
      }
    }

    log.info("success", {
      meetingId: meeting.id,
      from: `${meeting.session_date} ${meeting.start_time}`,
      to: `${payload.new_date} ${newStart}`,
      durationMs: performance.now() - t0,
    });

    return json({
      success: true,
      meeting_id: meeting.id,
      session_date: payload.new_date,
      start_time: newStart,
      end_time: newEnd,
      consultant_user_id: newConsultantId,
      meeting_url: meetingUrl,
      meeting_code: meetingCode,
      google_calendar_event_id: createdEvent.id ?? null,
    });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({
      error: "Erro interno ao reagendar reunião.",
      error_detail: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});
