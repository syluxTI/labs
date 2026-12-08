/**
 * core-book-dono-interview
 *
 * Authenticated counterpart to core-book-leader-interview. The owner
 * (or staff acting on their behalf) picks a slot for the entrevista do dono.
 *
 * Host: distribuído por rodízio entre as consultoras ativas do pool
 * (core.cs_pool + is_active_core) via pickNextCSForSlot — a vez é de quem
 * está há mais tempo sem receber uma entrevista do dono.
 * Não depende de CS vinculado — cliente pode marcar assim que o CORE
 * for liberado.
 *
 * Etapas:
 *   1. Valida caller (dono do engagement OU staff).
 *   2. Recusa se já existe entrevista_dono no ciclo ativo.
 *   3. Ranqueia as consultoras livres no slot (a próxima da vez primeiro,
 *      já cruzando disponibilidade + GCal busy).
 *   4. Insere a meeting tentando na ordem do ranking (retry em 23505) e
 *      invoca core-create-meeting pro evento GCal.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { normalizeTime, pickNextCSForSlot } from "../_shared/cs-pool.ts";
import { isSlotWithinLeadTime } from "../_shared/booking-rules.ts";

interface BookPayload {
  engagement_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
}

const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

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

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) {
      return jsonResponse({ error: "Invalid token" }, 401);
    }
    const callerId = userRes.user.id;

    const payload = (await req.json()) as BookPayload;
    const { engagement_id, session_date, start_time, end_time } = payload;
    if (!engagement_id || !session_date || !start_time || !end_time) {
      return jsonResponse(
        { error: "engagement_id, session_date, start_time, end_time são obrigatórios." },
        400,
      );
    }
    if (!DATE_RE.test(session_date) || !TIME_RE.test(start_time) || !TIME_RE.test(end_time)) {
      return jsonResponse({ error: "Formato inválido de data/horário." }, 400);
    }
    const stNorm = normalizeTime(start_time);
    const etNorm = normalizeTime(end_time);

    const [{ data: engagement, error: engErr }, { data: isStaff }] = await Promise.all([
      admin
        .schema("core")
        .from("engagements")
        .select("id, owner_user_id, company_id")
        .eq("id", engagement_id)
        .maybeSingle(),
      admin.rpc("is_internal_staff", { _user_id: callerId }),
    ]);
    if (engErr) return jsonResponse({ error: engErr.message }, 500);
    if (!engagement) return jsonResponse({ error: "Engagement não encontrado." }, 404);
    const authorized = isStaff === true || engagement.owner_user_id === callerId;
    if (!authorized) {
      return jsonResponse(
        { error: "Apenas staff ou o dono podem agendar a entrevista do dono." },
        403,
      );
    }

    // Antecedência mínima de 24h vale para todos — dono e staff marcando em
    // nome do cliente. A data mínima é sempre now() + 24h.
    if (isSlotWithinLeadTime(session_date, start_time)) {
      return jsonResponse(
        { error: "É necessário marcar com pelo menos 24 horas de antecedência." },
        400,
      );
    }

    const { data: cycle, error: cycleErr } = await admin
      .schema("core")
      .from("cycles")
      .select("id, consultant_user_id")
      .eq("engagement_id", engagement_id)
      .eq("status", "active")
      .maybeSingle();
    if (cycleErr) return jsonResponse({ error: cycleErr.message }, 500);
    if (!cycle) return jsonResponse({ error: "Ciclo ativo não encontrado." }, 409);

    // O dono só marca a PRIMEIRA entrevista. Se o ciclo já teve qualquer
    // entrevista_dono — mesmo cancelada — o reagendamento é exclusivo da
    // equipe (cliente remarcando estava causando problemas na plataforma).
    // Staff segue podendo remarcar após um cancelamento: pra ele só a
    // não-cancelada bloqueia.
    let existingQuery = admin
      .schema("core")
      .from("meetings")
      .select("id, status")
      .eq("cycle_id", cycle.id)
      .eq("kind", "entrevista_dono");
    if (isStaff === true) {
      existingQuery = existingQuery.neq("status", "cancelled");
    }
    const { data: existing, error: existingErr } = await existingQuery
      .limit(1)
      .maybeSingle();
    if (existingErr) return jsonResponse({ error: existingErr.message }, 500);
    if (existing) {
      const alreadyActive = existing.status !== "cancelled";
      return jsonResponse(
        {
          error: alreadyActive
            ? "A entrevista do dono já está agendada para este ciclo."
            : "Sua entrevista precisa ser reagendada pela equipe BRL. Fale com seu CS.",
        },
        409,
      );
    }

    // Ranqueia as consultoras do pool livres no slot pela ordem do rodízio
    // (quem está há mais tempo sem receber vem primeiro). Já valida
    // disponibilidade + GCal busy delas e do consultor do ciclo. Sem fallback
    // fixo: pool vazio/todas indisponíveis = 409 — um fallback silencioso
    // anularia o switch "não disponível para reuniões" do painel admin.
    const picked = await pickNextCSForSlot(
      admin,
      session_date,
      start_time,
      end_time,
      (cycle.consultant_user_id as string | null) ?? null,
    );
    if (!picked) {
      console.warn("cs_pool_no_host_for_dono_interview", {
        slot: `${session_date} ${stNorm}-${etNorm}`,
      });
      return jsonResponse(
        { error: "Esse horário não está mais disponível. Escolha outro." },
        409,
      );
    }

    let companyName = "Cliente";
    if (engagement.company_id) {
      const { data: company } = await admin
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", engagement.company_id)
        .maybeSingle();
      if (company?.name) companyName = company.name;
    }

    // Insere tentando na ordem do ranking. 23505 = unique_violation no
    // índice parcial (consultant_user_id, session_date, start_time): outro
    // agendamento fechou o slot dessa consultora entre o ranking e o insert
    // — passa pra próxima candidata (todas já validadas pro slot).
    let meeting: { id: string } | null = null;
    let hostUserId: string | null = null;
    for (const candidate of picked.ranking.slice(0, 3)) {
      const { data: inserted, error: meetingErr } = await admin
        .schema("core")
        .from("meetings")
        .insert({
          cycle_id: cycle.id,
          engagement_id,
          kind: "entrevista_dono",
          title: `Entrevista do Dono — ${companyName}`,
          leader_contact_id: null,
          participant_user_id: engagement.owner_user_id,
          consultant_user_id: candidate.id,
          session_date,
          start_time,
          end_time,
          scheduled_by: callerId,
          status: "scheduled",
        })
        .select("id")
        .single();
      if (!meetingErr && inserted) {
        meeting = inserted;
        hostUserId = candidate.id;
        break;
      }
      if (meetingErr?.code !== "23505") {
        return jsonResponse({ error: meetingErr?.message ?? "unknown error" }, 500);
      }
    }
    if (!meeting || !hostUserId) {
      return jsonResponse(
        { error: "Esse horário não está mais disponível. Escolha outro." },
        409,
      );
    }
    console.log("dono_interview_host_resolved", {
      slot: `${session_date} ${stNorm}-${etNorm}`,
      kind: "entrevista_dono",
      host_user_id: hostUserId,
      ranking: picked.ranking,
    });

    const { data: hostProfile } = await admin
      .schema("shared")
      .from("profiles")
      .select("full_name")
      .eq("id", hostUserId)
      .maybeSingle();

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

    return jsonResponse({
      success: true,
      meeting_id: meeting.id,
      meeting_url: meetingUrl,
      calendar_error: calendarError,
      host_user_id: hostUserId,
      host_name: hostProfile?.full_name ?? null,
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
