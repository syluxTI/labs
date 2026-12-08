/**
 * core-transfer-meeting
 *
 * Transfere uma reunião do CORE de um host para outro (ex.: entrevista
 * marcada com a Renata passa para a Luiza) SEM mexer em data/horário e —
 * crucialmente — SEM trocar o Meet space: `meeting_url`/`meeting_code`
 * ficam intactos, então a transcrição (que casa por `meeting_code`) e o
 * link que o cliente já recebeu continuam válidos. Isso evita por
 * construção o problema de "reunião em outro link" que quebrava a
 * transcrição nos reagendamentos.
 *
 * O host real do Meet é a conta de serviço do Workspace (dona do space);
 * as consultoras são apenas attendees do evento GCal — qualquer uma do
 * domínio consegue iniciar a gravação manualmente. Transferir = trocar a
 * convidada no evento + trocar `consultant_user_id` na row:
 *
 *   1. GET do evento GCal → troca o attendee antigo pelo novo (preservando
 *      participante/líder/demais convidados) → PATCH com sendUpdates=all
 *      (a antiga recebe cancelamento, a nova recebe o convite).
 *      - Evento sumiu (404/410)? Recria no MESMO slot anexando o space
 *        existente (conferenceId = meeting_code).
 *      - Sem google_calendar_event_id (dados antigos/seed local)? Pula GCal.
 *   2. UPDATE em core.meetings: só consultant_user_id + updated_at.
 *
 * Se o passo GCal falhar, nada muda no banco. Se o UPDATE falhar depois do
 * PATCH, best-effort desfaz o PATCH (attendees originais de volta).
 *
 * Payload: { meeting_id, new_consultant_user_id }
 *
 * Auth: somente staff (is_internal_staff). Cliente/dono não transfere.
 */
import {
  createClient,
  type SupabaseClient,
} from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  getWorkspaceAccessToken,
  swapEventAttendee,
  replaceConsultorLine,
  type EventAttendee,
} from "../_shared/google-workspace.ts";
import {
  fetchGestoresConsultoria,
  withGestores,
} from "../_shared/consultoria-gestores.ts";

const FN = "core-transfer-meeting";
const log = createLogger(FN);

interface TransferPayload {
  meeting_id: string;
  new_consultant_user_id: string;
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
  status: string;
  meeting_url: string | null;
  meeting_code: string | null;
  google_calendar_event_id: string | null;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

    const payload = (await req.json()) as TransferPayload;
    if (!payload.meeting_id || !payload.new_consultant_user_id) {
      return json(
        { error: "meeting_id e new_consultant_user_id são obrigatórios." },
        400,
      );
    }

    // Auth gate: transferência é ação de staff — o dono do engagement não
    // escolhe quem o atende.
    const { data: isStaff } = await admin.rpc("is_internal_staff", {
      _user_id: callerId,
    });
    if (isStaff !== true) {
      return json({ error: "Apenas staff pode transferir reuniões." }, 403);
    }

    const { data: meeting, error: meetErr } = await admin
      .schema("core")
      .from("meetings")
      .select(
        "id, cycle_id, engagement_id, kind, title, pilar, consultant_user_id, participant_user_id, leader_contact_id, session_date, start_time, end_time, status, meeting_url, meeting_code, google_calendar_event_id",
      )
      .eq("id", payload.meeting_id)
      .single<MeetingRow>();
    if (meetErr || !meeting) {
      return json({ error: "Reunião não encontrada." }, 404);
    }

    if (meeting.status !== "scheduled" && meeting.status !== "confirmed") {
      return json(
        { error: "Só reuniões agendadas ou confirmadas podem ser transferidas." },
        400,
      );
    }
    if (meeting.consultant_user_id === payload.new_consultant_user_id) {
      return json({ error: "A reunião já está com esse host." }, 400);
    }

    // Perfis do host antigo (pra remover do evento) e do novo (pra convidar).
    const { data: profiles } = await admin
      .schema("shared")
      .from("profiles")
      .select("id, full_name, email")
      .in("id", [meeting.consultant_user_id, payload.new_consultant_user_id]);
    const oldConsultant = (profiles ?? []).find(
      (p: ProfileRow) => p.id === meeting.consultant_user_id,
    ) as ProfileRow | undefined;
    const newConsultant = (profiles ?? []).find(
      (p: ProfileRow) => p.id === payload.new_consultant_user_id,
    ) as ProfileRow | undefined;
    if (!newConsultant) {
      return json({ error: "Novo host não encontrado." }, 404);
    }
    if (!newConsultant.email) {
      return json({ error: "Novo host não tem email cadastrado." }, 400);
    }

    // Conflito de agenda do novo host: qualquer reunião ativa dele que
    // SOBREPONHA o horário desta (não só start_time idêntico — o índice
    // único parcial cobre esse caso como backstop no UPDATE).
    const { data: conflicts } = await admin
      .schema("core")
      .from("meetings")
      .select("id, start_time, end_time")
      .eq("consultant_user_id", payload.new_consultant_user_id)
      .eq("session_date", meeting.session_date)
      .in("status", ["scheduled", "confirmed"])
      .neq("id", meeting.id)
      .lt("start_time", meeting.end_time)
      .gt("end_time", meeting.start_time);
    if ((conflicts ?? []).length > 0) {
      return json(
        { error: "O novo host já tem reunião nesse horário. Escolha outra pessoa ou reagende." },
        409,
      );
    }

    // -------- Step 1: mover o convite no Google Calendar --------
    let newEventId: string | null = null;
    let originalAttendees: EventAttendee[] | null = null;
    let accessToken: string | null = null;

    if (meeting.google_calendar_event_id) {
      accessToken = await getWorkspaceAccessToken();
      const eventUrl =
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${meeting.google_calendar_event_id}`;

      const getResp = await fetch(eventUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (getResp.ok) {
        const event = await getResp.json();
        // Evento cancelado no GCal se comporta como sumido: recria.
        if (event.status === "cancelled") {
          newEventId = await recreateEvent(meeting, newConsultant, admin, accessToken);
        } else {
          originalAttendees = (event.attendees ?? []) as EventAttendee[];
          // Os gestores da consultoria continuam convidados — inclusive
          // quando a reunião sai de um deles para outra pessoa.
          const attendees = withGestores(
            swapEventAttendee(
              originalAttendees,
              oldConsultant?.email,
              {
                email: newConsultant.email,
                displayName: newConsultant.full_name ?? undefined,
              },
            ),
            await fetchGestoresConsultoria(admin),
          );
          const description = replaceConsultorLine(
            event.description,
            newConsultant.full_name ?? newConsultant.email,
          );
          const patchResp = await fetch(`${eventUrl}?sendUpdates=all`, {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ attendees, description }),
          });
          if (!patchResp.ok) {
            const errText = await patchResp.text();
            log.error("google_calendar_patch_failed", {
              error: errText,
              status: patchResp.status,
            });
            return json({
              error: "Falha ao atualizar o convite no Google Calendar.",
              error_detail: errText.slice(0, 500),
              google_status: patchResp.status,
            }, 500);
          }
        }
      } else if (getResp.status === 404 || getResp.status === 410) {
        // Evento apagado por fora — recria no mesmo slot com o MESMO space.
        newEventId = await recreateEvent(meeting, newConsultant, admin, accessToken);
      } else {
        const errText = await getResp.text();
        log.error("google_calendar_get_failed", {
          error: errText,
          status: getResp.status,
        });
        return json({
          error: "Falha ao ler o evento no Google Calendar.",
          error_detail: errText.slice(0, 500),
          google_status: getResp.status,
        }, 500);
      }
    } else {
      log.warn("no_calendar_event_skipping_gcal", { meetingId: meeting.id });
    }

    // -------- Step 2: trocar o host na row --------
    const update: Record<string, unknown> = {
      consultant_user_id: payload.new_consultant_user_id,
      updated_at: new Date().toISOString(),
    };
    if (newEventId) update.google_calendar_event_id = newEventId;

    const { error: updateErr } = await admin
      .schema("core")
      .from("meetings")
      .update(update)
      .eq("id", meeting.id);
    if (updateErr) {
      log.error("meeting_update_failed", { error: updateErr.message });
      // Best-effort: desfaz a troca no GCal pra não divergir do banco.
      if (accessToken && originalAttendees && meeting.google_calendar_event_id) {
        try {
          await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/primary/events/${meeting.google_calendar_event_id}?sendUpdates=all`,
            {
              method: "PATCH",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ attendees: originalAttendees }),
            },
          );
        } catch (_e) {
          // swallow
        }
      }
      // 23505 = unique_violation no índice parcial (consultant_user_id,
      // session_date, start_time): o novo host já tem reunião nesse slot.
      if (updateErr.code === "23505") {
        return json(
          { error: "O novo host já tem reunião nesse horário. Escolha outra pessoa ou reagende." },
          409,
        );
      }
      return json({
        error: "Falha ao atualizar a reunião após mover o convite.",
        error_detail: updateErr.message,
        pg_code: updateErr.code ?? null,
      }, 500);
    }

    log.info("success", {
      meetingId: meeting.id,
      from: meeting.consultant_user_id,
      to: payload.new_consultant_user_id,
      recreatedEvent: newEventId !== null,
      durationMs: performance.now() - t0,
    });

    return json({
      success: true,
      meeting_id: meeting.id,
      consultant_user_id: payload.new_consultant_user_id,
      meeting_url: meeting.meeting_url,
      meeting_code: meeting.meeting_code,
      google_calendar_event_id: newEventId ?? meeting.google_calendar_event_id,
    });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", {
      error: String(error),
      durationMs: performance.now() - t0,
    });
    await flush();
    return json({
      error: "Erro interno ao transferir reunião.",
      error_detail: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

/**
 * Recria o evento GCal no MESMO slot anexando o Meet space existente
 * (conferenceId = meeting_code) — usado quando o evento original foi
 * apagado/cancelado por fora. Attendees seguem a mesma regra do
 * create/reschedule: host + participante (ou contato líder) + gestores da
 * consultoria. O consultor
 * do ciclo não entra aqui — nas entrevistas ele nunca é convidado, e o
 * caminho normal (PATCH) já preserva quem estiver no evento.
 *
 * Lança em caso de falha (o caller aborta sem tocar no banco).
 */
async function recreateEvent(
  meeting: MeetingRow,
  newConsultant: ProfileRow,
  admin: SupabaseClient,
  accessToken: string,
): Promise<string> {
  // Participante: user da plataforma ou contato de líder (sem auth user).
  let participant: { full_name: string | null; email: string | null } | null =
    null;
  if (meeting.kind === "entrevista_lider" && meeting.leader_contact_id) {
    const { data: contact } = await admin
      .schema("core")
      .from("leader_contacts")
      .select("full_name, email")
      .eq("id", meeting.leader_contact_id)
      .maybeSingle();
    participant = contact ?? null;
  } else if (meeting.participant_user_id) {
    const { data: prof } = await admin
      .schema("shared")
      .from("profiles")
      .select("full_name, email")
      .eq("id", meeting.participant_user_id)
      .maybeSingle();
    participant = prof ?? null;
  }

  let companyName = "CORE";
  const { data: engagement } = await admin
    .schema("core")
    .from("engagements")
    .select("company_id")
    .eq("id", meeting.engagement_id)
    .maybeSingle();
  if (engagement?.company_id) {
    const { data: company } = await admin
      .schema("shared")
      .from("companies")
      .select("name")
      .eq("id", engagement.company_id)
      .maybeSingle();
    if (company?.name) companyName = company.name;
  }

  const attendees: Array<{ email: string; displayName?: string }> = [
    {
      email: newConsultant.email!,
      displayName: newConsultant.full_name ?? undefined,
    },
  ];
  if (
    participant?.email &&
    participant.email.toLowerCase() !== newConsultant.email!.toLowerCase()
  ) {
    attendees.push({
      email: participant.email,
      displayName: participant.full_name ?? undefined,
    });
  }

  const gestores = await fetchGestoresConsultoria(admin);

  const event = {
    summary: `${meeting.title} — ${companyName}`,
    description: [
      `CORE — ${meeting.kind} (transferida)`,
      meeting.pilar ? `Pilar: ${meeting.pilar}` : null,
      `Consultor: ${newConsultant.full_name ?? newConsultant.email}`,
      participant?.full_name ? `Participante: ${participant.full_name}` : null,
      `Empresa: ${companyName}`,
    ]
      .filter(Boolean)
      .join("\n"),
    start: {
      dateTime: `${meeting.session_date}T${meeting.start_time}-03:00`,
      timeZone: "America/Sao_Paulo",
    },
    end: {
      dateTime: `${meeting.session_date}T${meeting.end_time}-03:00`,
      timeZone: "America/Sao_Paulo",
    },
    attendees: withGestores(attendees, gestores),
    // Anexa o space EXISTENTE — o link (e a transcrição) não mudam.
    conferenceData: meeting.meeting_code && meeting.meeting_url
      ? {
        conferenceId: meeting.meeting_code,
        conferenceSolution: {
          key: { type: "hangoutsMeet" },
          name: "Google Meet",
        },
        entryPoints: [{ entryPointType: "video", uri: meeting.meeting_url }],
      }
      : undefined,
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email", minutes: 60 },
        { method: "popup", minutes: 15 },
      ],
    },
  };

  const resp = await fetch(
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
  if (!resp.ok) {
    const errText = await resp.text();
    log.error("google_calendar_recreate_failed", {
      error: errText,
      status: resp.status,
    });
    throw new Error(
      `Falha ao recriar o evento no Google Calendar: ${errText.slice(0, 300)}`,
    );
  }
  const created = await resp.json();
  return created.id as string;
}
