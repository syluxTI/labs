/**
 * core-book-leader-interview — PUBLIC (verify_jwt=false).
 *
 * Token-only auth. Consumes a core.booking_tokens row to create an
 * entrevista_lider meeting for the leader_contact against the host CS.
 *
 * Flow:
 *   1. Validate token (exists, not consumed, not expired).
 *   2. Re-validate the slot via core.compute_host_availability (avoids
 *      two leaders racing for the same slot).
 *   3. Insert core.meetings row with kind='entrevista_lider',
 *      leader_contact_id, consultant_user_id=host_user_id.
 *   4. Invoke core-create-meeting (service-role bearer) to provision the
 *      Google Calendar event + Meet link.
 *   5. Mark the token consumed.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { normalizeTime, validateHostSlot } from "../_shared/cs-pool.ts";
import { resolveEngagementCsUserId } from "../_shared/cycle-consultant.ts";
import { isSlotWithinLeadTime } from "../_shared/booking-rules.ts";

interface BookPayload {
  token: string;
  session_date: string; // YYYY-MM-DD
  start_time: string;   // HH:MM
  end_time: string;     // HH:MM
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const payload = (await req.json()) as BookPayload;
    const { token, session_date, start_time, end_time } = payload;
    if (!token || !session_date || !start_time || !end_time) {
      return jsonResponse(
        { error: "token, session_date, start_time, end_time são obrigatórios." },
        400,
      );
    }
    if (!DATE_RE.test(session_date) || !TIME_RE.test(start_time) || !TIME_RE.test(end_time)) {
      return jsonResponse({ error: "Formato inválido de data/horário." }, 400);
    }

    // Regra do líder: o slot tem que estar a pelo menos 24h de "agora".
    // Defesa contra request adulterado por DevTools/curl — `core-get-booking`
    // já esconde slots inelegíveis, mas o cliente é parte hostil.
    if (isSlotWithinLeadTime(session_date, start_time)) {
      return jsonResponse(
        { error: "É necessário marcar com pelo menos 24 horas de antecedência." },
        400,
      );
    }

    const stNorm = normalizeTime(start_time);
    const etNorm = normalizeTime(end_time);

    const { data: tokenRow, error: tokenErr } = await admin
      .schema("core")
      .from("booking_tokens")
      .select(
        "id, leader_contact_id, engagement_id, cycle_id, host_user_id, expires_at, consumed_at, superseded_at",
      )
      .eq("token", token)
      .maybeSingle();
    if (tokenErr) return jsonResponse({ error: tokenErr.message }, 500);
    if (!tokenRow) return jsonResponse({ error: "Token inválido." }, 404);
    if (tokenRow.consumed_at) {
      return jsonResponse({ error: "Este link já foi utilizado." }, 410);
    }
    // Corrida real: o líder está com a página aberta quando o staff reenvia o
    // convite. Antes do check de expiração, porque substituir seta expires_at.
    if (tokenRow.superseded_at) {
      return jsonResponse(
        {
          error:
            "Este link foi substituído por um novo. Use o link do e-mail mais recente.",
        },
        410,
      );
    }
    if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
      return jsonResponse({ error: "Este link expirou." }, 410);
    }

    // Host da entrevista de líder: o CS responsável pelo cliente
    // (engagements.cs_user_id). O slot e o bloqueio de agenda são DELE — a
    // Renata é apenas backup e enxerga a reunião só dentro do app.
    const hostUserId = await resolveEngagementCsUserId(admin, tokenRow.engagement_id);
    if (!hostUserId) {
      return jsonResponse(
        { error: "Nenhum CS atribuído a este cliente. Fale com o consultor." },
        409,
      );
    }

    const slotOk = await validateHostSlot(
      admin,
      hostUserId,
      session_date,
      start_time,
      end_time,
    );
    if (!slotOk) {
      return jsonResponse(
        { error: "Esse horário não está mais disponível. Escolha outro." },
        409,
      );
    }
    console.log("lider_interview_host_resolved", {
      slot: `${session_date} ${stNorm}-${etNorm}`,
      kind: "entrevista_lider",
      host_user_id: hostUserId,
    });

    const { data: contact, error: contactErr } = await admin
      .schema("core")
      .from("leader_contacts")
      .select("full_name, email")
      .eq("id", tokenRow.leader_contact_id)
      .maybeSingle();
    if (contactErr) return jsonResponse({ error: contactErr.message }, 500);
    if (!contact) return jsonResponse({ error: "Contato não encontrado." }, 404);

    const { data: meeting, error: meetingErr } = await admin
      .schema("core")
      .from("meetings")
      .insert({
        cycle_id: tokenRow.cycle_id,
        engagement_id: tokenRow.engagement_id,
        kind: "entrevista_lider",
        title: `Entrevista — ${contact.full_name}`,
        leader_contact_id: tokenRow.leader_contact_id,
        participant_user_id: null,
        consultant_user_id: hostUserId,
        session_date,
        start_time,
        end_time,
        scheduled_by: hostUserId,
        status: "scheduled",
      })
      .select("id")
      .single();
    if (meetingErr) {
      // 23505 = unique_violation no índice parcial (consultant_user_id,
      // session_date, start_time): outro agendamento fechou esse slot do CS
      // entre o validateHostSlot e o insert. Fecha a race de forma atômica.
      if (meetingErr.code === "23505") {
        return jsonResponse(
          { error: "Esse horário não está mais disponível. Escolha outro." },
          409,
        );
      }
      return jsonResponse({ error: meetingErr.message }, 500);
    }

    let meetingUrl: string | null = null;
    let calendarError: string | null = null;
    try {
      const resp = await fetch(`${supabaseUrl}/functions/v1/core-create-meeting`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ meeting_id: meeting.id }),
      });
      const body = await resp.json().catch(() => ({}));
      if (resp.ok && body?.meeting_url) {
        meetingUrl = body.meeting_url;
      } else {
        calendarError = body?.error ?? `core-create-meeting returned ${resp.status}`;
        console.error("core_create_meeting_failed", calendarError);
      }
    } catch (e) {
      calendarError = e instanceof Error ? e.message : String(e);
      console.error("core_create_meeting_threw", calendarError);
    }

    const { error: consumeErr } = await admin
      .schema("core")
      .from("booking_tokens")
      .update({
        consumed_at: new Date().toISOString(),
        consumed_meeting_id: meeting.id,
      })
      .eq("id", tokenRow.id)
      .is("consumed_at", null);
    if (consumeErr) {
      console.error("token_consume_failed", consumeErr.message);
      await admin.schema("core").from("meetings").delete().eq("id", meeting.id);
      return jsonResponse(
        { error: "Outro agendamento aconteceu ao mesmo tempo. Tente novamente." },
        409,
      );
    }

    return jsonResponse({
      success: true,
      meeting_id: meeting.id,
      meeting_url: meetingUrl,
      calendar_error: calendarError,
      session_date,
      start_time,
      end_time,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
