import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { PAPEIS_QUE_GERENCIAM_REUNIOES } from "../_shared/vanguard-reunioes.ts";

const FN = "assign-consultant";
const log = createLogger(FN);

// Fixed session slots (exact times only). DEVE espelhar FIXED_SLOTS em
// src/hooks/useAggregatedAvailability.tsx — é a lista que o calendário oferece.
const VALID_SLOTS = [
  { start: "09:30", end: "10:30" },
  { start: "11:00", end: "12:00" },
  { start: "14:00", end: "15:00" },
  { start: "15:30", end: "16:30" },
  { start: "17:00", end: "18:00" },
  { start: "18:00", end: "19:00" },
];

const MAX_SESSIONS_PER_CONSULTANT_PER_DAY = 3;

function isValidSlot(startTime: string, endTime: string): boolean {
  return VALID_SLOTS.some(
    (slot) => startTime === slot.start && endTime === slot.end
  );
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Mesmo tipo que createClient(url, key) devolve sem Database genérico.
// deno-lint-ignore no-explicit-any
type AdminClient = SupabaseClient<any, "public", "public", any, any>;

/**
 * Conta sessões do dia por consultor e marca quem está ocupado no intervalo
 * pedido: consulting_sessions, bloqueios manuais, cronograma interno do CS
 * (dono ou convidado) e reuniões do Core na mesma pessoa. É o mesmo conjunto
 * que o useAggregatedAvailability do cliente respeita — sem isso, cache velho
 * no frontend + bloqueio novo deixava o cliente cair em cima de um bloqueio.
 *
 * `excludeSessionId` tira a própria sessão da conta no reagendamento (senão
 * ela conflitaria consigo mesma ao mover dentro do mesmo dia).
 */
async function collectBusy(
  adminClient: AdminClient,
  consultantIds: string[],
  sessionDate: string,
  startTime: string,
  endTime: string,
  excludeSessionId?: string,
): Promise<{ sessionCountMap: Map<string, number>; busyAtTimeSet: Set<string>; error: unknown }> {
  // Normaliza HH:MM — o banco devolve HH:MM:SS e a comparação de string
  // "18:00" >= "18:00:00" dá false, marcando slots encostados como conflito.
  const hm = (t: string) => t.slice(0, 5);
  const overlaps = (st: string, et: string) =>
    !(hm(startTime) >= hm(et) || hm(endTime) <= hm(st));

  const sessionCountMap = new Map<string, number>();
  const busyAtTimeSet = new Set<string>();
  for (const cId of consultantIds) sessionCountMap.set(cId, 0);

  let sessionsQuery = adminClient
    .from("consulting_sessions")
    .select("id, consultant_id, start_time, end_time")
    .in("consultant_id", consultantIds)
    .eq("session_date", sessionDate)
    .in("status", ["scheduled", "confirmed"]);
  if (excludeSessionId) sessionsQuery = sessionsQuery.neq("id", excludeSessionId);

  const [sessionsRes, blocksRes, cronOwnRes, cronAttRes, coreRes] = await Promise.all([
    sessionsQuery,
    adminClient
      .schema("shared")
      .from("consultant_blocked_times")
      .select("consultant_id, start_time, end_time")
      .in("consultant_id", consultantIds)
      .eq("block_date", sessionDate),
    adminClient
      .schema("vanguard")
      .from("cs_cronograma_events")
      .select("owner_id, start_time, end_time")
      .in("owner_id", consultantIds)
      .eq("event_date", sessionDate)
      .eq("team", "consultant")
      .not("start_time", "is", null)
      .not("end_time", "is", null),
    adminClient
      .schema("vanguard")
      .from("cs_cronograma_event_attendees")
      .select("consultant_id, event:cs_cronograma_events!inner(event_date, start_time, end_time, team)")
      .in("consultant_id", consultantIds)
      .eq("event.event_date", sessionDate)
      .eq("event.team", "consultant"),
    adminClient
      .schema("core")
      .from("meetings")
      .select("consultant_user_id, start_time, end_time")
      .in("consultant_user_id", consultantIds)
      .eq("session_date", sessionDate)
      .in("status", ["scheduled", "confirmed"]),
  ]);

  if (sessionsRes.error) {
    return { sessionCountMap, busyAtTimeSet, error: sessionsRes.error };
  }

  for (const s of (sessionsRes.data ?? []) as Array<{ consultant_id: string; start_time: string; end_time: string }>) {
    sessionCountMap.set(s.consultant_id, (sessionCountMap.get(s.consultant_id) || 0) + 1);
    if (overlaps(s.start_time, s.end_time)) busyAtTimeSet.add(s.consultant_id);
  }
  for (const b of (blocksRes.data ?? []) as Array<{ consultant_id: string; start_time: string; end_time: string }>) {
    if (overlaps(b.start_time, b.end_time)) busyAtTimeSet.add(b.consultant_id);
  }
  for (const e of (cronOwnRes.data ?? []) as Array<{ owner_id: string; start_time: string; end_time: string }>) {
    if (overlaps(e.start_time, e.end_time)) busyAtTimeSet.add(e.owner_id);
  }
  for (const a of (cronAttRes.data ?? []) as unknown as Array<{ consultant_id: string; event: { start_time: string | null; end_time: string | null } | null }>) {
    const ev = a.event;
    if (ev?.start_time && ev?.end_time && overlaps(ev.start_time, ev.end_time)) {
      busyAtTimeSet.add(a.consultant_id);
    }
  }
  for (const m of (coreRes.data ?? []) as Array<{ consultant_user_id: string; start_time: string; end_time: string }>) {
    // Core meetings also count toward the daily cap.
    sessionCountMap.set(m.consultant_user_id, (sessionCountMap.get(m.consultant_user_id) || 0) + 1);
    if (overlaps(m.start_time, m.end_time)) busyAtTimeSet.add(m.consultant_user_id);
  }

  return { sessionCountMap, busyAtTimeSet, error: null };
}

/**
 * Cria o evento no Google Calendar (com Meet) para a sessão e grava
 * meeting_url / google_calendar_event_id. Não bloqueia o agendamento: falha
 * vira log e retorna null.
 */
async function attachCalendarEvent(
  supabaseUrl: string,
  serviceRoleKey: string,
  adminClient: AdminClient,
  sessionId: string,
): Promise<string | null> {
  try {
    const calResp = await fetch(`${supabaseUrl}/functions/v1/create-calendar-event`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
      body: JSON.stringify({ session_id: sessionId }),
    });
    if (!calResp.ok) return null;
    const calData = await calResp.json();
    if (!calData?.meeting_url && !calData?.event_id) return null;

    const meetingUrl = calData.meeting_url || null;
    const calUpdate: Record<string, string> = {};
    if (meetingUrl) calUpdate.meeting_url = meetingUrl;
    if (calData.event_id) calUpdate.google_calendar_event_id = calData.event_id;
    if (Object.keys(calUpdate).length > 0) {
      await adminClient.from("consulting_sessions").update(calUpdate).eq("id", sessionId);
    }
    return meetingUrl;
  } catch (e) {
    log.warn("calendar_event_failed", { error: String(e), sessionId });
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // User client to verify auth
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { session_date, start_time, end_time, session_type = "devolutiva", consultant_id: preAssignedId, kr_number, cancel_session_id, company_id: bodyCompanyId, lock_reschedule } = await req.json();

    // Use service role for the assignment logic (needs full access)
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Get user's company
    const { data: profile } = await userClient
      .from("profiles")
      .select("company_id")
      .eq("id", user.id)
      .single();

    // A equipe (CS, consultor, admin) marca e reagenda em nome da empresa
    // passando company_id — Agenda › Nova reunião / Reagendar.
    let companyId = profile?.company_id;
    let callerIsStaff = false;
    if (!companyId && bodyCompanyId) {
      const { data: roles } = await adminClient
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "vanguard")
        .in("role", [...PAPEIS_QUE_GERENCIAM_REUNIOES]);
      if (roles && roles.length > 0) {
        companyId = bodyCompanyId;
        callerIsStaff = true;
      }
    }

    if (!companyId) {
      return new Response(JSON.stringify({ error: "No company found" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!session_date || !start_time || !end_time) {
      return new Response(JSON.stringify({ error: "Missing session_date, start_time, or end_time" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if user is a test account (bypass for test-to-test scheduling)
    const isTestAccount = user.email?.endsWith(".teste@vanguard.com.br") || user.email?.endsWith(".test@vanguard.com.br");

    // Validate slot is one of the allowed fixed times (skip for test accounts)
    if (!isTestAccount && !isValidSlot(start_time, end_time)) {
      return new Response(
        JSON.stringify({ error: "Horário inválido. Horários disponíveis: 09:30-10:30, 11:00-12:00, 14:00-15:00, 15:30-16:30, 17:00-18:00, 18:00-19:00." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Reschedule: move the existing session in place ---
    // Atualiza a MESMA row em vez de apagar + recriar. A devolutiva guarda o
    // relatório de IA (ai_insights, executive_report, ...) na própria sessão, e
    // report_diffs / kr_evidence_* apontam pra ela com ON DELETE CASCADE —
    // o delete+insert antigo jogava tudo isso fora e disparava a geração de novo.
    // O horário novo é validado ANTES de mexer na sessão: um 409 não pode
    // deixar o cliente sem reunião nenhuma.
    if (cancel_session_id) {
      const { data: oldSess } = await adminClient
        .from("consulting_sessions")
        .select("id, company_id, status, consultant_id")
        .eq("id", cancel_session_id)
        .maybeSingle();

      if (
        !oldSess ||
        oldSess.company_id !== companyId ||
        (oldSess.status !== "scheduled" && oldSess.status !== "confirmed")
      ) {
        return json({ error: "Essa reunião não está mais agendada e não pode ser reagendada." }, 409);
      }

      // Quem chama pode apontar o consultor (AgendarReuniao manda o consultor
      // atribuído à empresa); sem isso, mantém o da sessão.
      const targetConsultantId: string = preAssignedId || oldSess.consultant_id;

      const { data: cData, error: cErr } = await adminClient
        .from("profiles")
        .select("id, full_name, email, is_active")
        .eq("id", targetConsultantId)
        .single();
      if (cErr || !cData) {
        return json({ error: "Consultor não encontrado." }, 404);
      }
      const cIsTest =
        cData.email?.endsWith(".teste@vanguard.com.br") ||
        cData.email?.endsWith(".test@vanguard.com.br");
      if (!cData.is_active && !cIsTest) {
        return json({ error: "Esse consultor está indisponível no momento. Fale com o suporte para reagendar." }, 409);
      }

      const busy = await collectBusy(
        adminClient, [targetConsultantId], session_date, start_time, end_time, cancel_session_id,
      );
      if (busy.error) {
        log.error("reschedule_fetch_sessions_failed", { error: String(busy.error) });
        return json({ error: "Failed to check existing sessions" }, 500);
      }
      if ((busy.sessionCountMap.get(targetConsultantId) || 0) >= MAX_SESSIONS_PER_CONSULTANT_PER_DAY) {
        return json({ error: "Seu consultor atingiu o limite de sessões nesse dia. Tente outro dia." }, 409);
      }
      if (busy.busyAtTimeSet.has(targetConsultantId)) {
        return json({ error: "Seu consultor já tem compromisso nesse horário. Tente outro horário." }, 409);
      }

      // `was_rescheduled` sustenta o limite de "reagendar só uma vez" do
      // cliente (Consultorias.tsx). Reagendamento feito pela equipe na agenda não
      // consome a vez do cliente, a não ser que peça `lock_reschedule`.
      const rescheduleUpdate: Record<string, unknown> = {
        session_date,
        start_time,
        end_time,
        consultant_id: targetConsultantId,
        status: "scheduled",
      };
      if (!callerIsStaff || lock_reschedule) rescheduleUpdate.was_rescheduled = true;

      const { data: moved, error: moveErr } = await adminClient
        .from("consulting_sessions")
        .update(rescheduleUpdate)
        .eq("id", cancel_session_id)
        .select()
        .single();

      if (moveErr || !moved) {
        if (moveErr?.code === "23505") {
          return json({ error: "Esse horário acabou de ser ocupado. Tente outro horário." }, 409);
        }
        log.error("reschedule_update_failed", { error: String(moveErr) });
        return json({ error: "Falha ao reagendar sessão." }, 500);
      }

      // Move o convite: apaga o evento antigo (AGUARDANDO — antes era
      // fire-and-forget e a row era apagada antes do delete-calendar-event ler
      // o google_calendar_event_id, então o convite antigo nunca saía do
      // calendário) e cria um novo no horário novo.
      try {
        await fetch(`${supabaseUrl}/functions/v1/delete-calendar-event`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
          body: JSON.stringify({ session_id: cancel_session_id }),
        });
      } catch (e) {
        log.warn("delete_old_calendar_event_failed", { error: String(e), sessionId: cancel_session_id });
      }
      // Garante o reset mesmo se o delete falhou: com o event id antigo ainda
      // gravado, o create-calendar-event pularia (guard de idempotência) e o
      // cliente ficaria com o link/horário velhos.
      await adminClient
        .from("consulting_sessions")
        .update({ google_calendar_event_id: null, meeting_url: null, meeting_code: null })
        .eq("id", cancel_session_id);
      moved.google_calendar_event_id = null;
      moved.meeting_code = null;
      moved.meeting_url = await attachCalendarEvent(supabaseUrl, serviceRoleKey, adminClient, cancel_session_id);

      log.info("success_rescheduled", {
        sessionId: cancel_session_id,
        consultantId: targetConsultantId,
        byStaff: callerIsStaff,
        durationMs: performance.now() - t0,
      });
      return json({ session: moved, consultant: cData }, 200);
    }

    // --- Pre-assigned consultant fast path (for KR follow-up meetings) ---
    if (preAssignedId) {
      // Validate the consultant exists
      const { data: cData, error: cErr } = await adminClient
        .from("profiles")
        .select("id, full_name, email, is_active")
        .eq("id", preAssignedId)
        .single();

      if (cErr || !cData) {
        return new Response(JSON.stringify({ error: "Consultor não encontrado." }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Bloqueia pré-atribuição a consultor indisponível (is_active=false). O
      // caminho load-balanced abaixo já filtra is_active=true, mas o fast path
      // pré-atribuído (booking manual do CS, follow-up de KR) só validava a
      // existência — deixando sessões novas caírem em consultores desativados.
      // Contas de teste continuam agendando entre si normalmente.
      const cIsTest =
        cData.email?.endsWith(".teste@vanguard.com.br") ||
        cData.email?.endsWith(".test@vanguard.com.br");
      if (!cData.is_active && !cIsTest) {
        return new Response(
          JSON.stringify({ error: "Esse consultor está indisponível no momento. Selecione outro consultor." }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Check the consultant is available at requested slot
      const { data: existingSessions } = await adminClient
        .from("consulting_sessions")
        .select("start_time, end_time")
        .eq("consultant_id", preAssignedId)
        .eq("session_date", session_date)
        .in("status", ["scheduled", "confirmed"]);

      const dayCount = existingSessions?.length || 0;
      if (dayCount >= MAX_SESSIONS_PER_CONSULTANT_PER_DAY) {
        return new Response(
          JSON.stringify({ error: "Seu consultor atingiu o limite de sessões nesse dia. Tente outro dia." }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const hasConflict = (existingSessions || []).some(
        (s) => !(start_time >= s.end_time || end_time <= s.start_time)
      );
      if (hasConflict) {
        return new Response(
          JSON.stringify({ error: "Seu consultor já tem sessão nesse horário. Tente outro horário." }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Insert the session with the pre-assigned consultant.
      // `lock_reschedule` (equipe marcando reunião por falta do cliente) marca a
      // sessão com `was_rescheduled = true` para que o botão "Reagendar" do
      // cliente suma — a mesma flag que Consultorias.tsx usa para esconder o
      // reagendamento.
      const insertPayload: Record<string, unknown> = {
        consultant_id: preAssignedId,
        company_id: companyId,
        scheduled_by: user.id,
        session_date,
        start_time,
        end_time,
        session_type,
        status: "scheduled",
      };
      if (kr_number) insertPayload.kr_number = kr_number;
      if (lock_reschedule) insertPayload.was_rescheduled = true;

      const { data: sess, error: insErr } = await adminClient
        .from("consulting_sessions")
        .insert(insertPayload)
        .select()
        .single();

      if (insErr) {
        log.error("insert_preassigned_failed", { error: String(insErr) });
        return new Response(JSON.stringify({ error: "Falha ao criar sessão." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update journey status for followup KR meetings
      if (session_type === "followup" && kr_number) {
        const newStatus = kr_number === 6
          ? "final_meeting_scheduled"
          : `meeting_kr${kr_number}_scheduled`;
        await adminClient
          .from("companies")
          .update({ journey_status: newStatus })
          .eq("id", companyId);
      }

      // Devolutiva agendada com consultor pré-selecionado (ex.: equipe marcando
      // pela Agenda) precisa integrar o mesmo fluxo do caminho load-balanced:
      // avança a jornada e dispara a geração do relatório de IA.
      if (session_type === "devolutiva") {
        await adminClient
          .from("companies")
          .update({ journey_status: "devolutiva_scheduled" })
          .eq("id", companyId);

        await adminClient
          .from("consulting_sessions")
          .update({ ai_report_status: "pending" })
          .eq("id", sess.id);

        fetch(`${supabaseUrl}/functions/v1/generate-ai-report`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${serviceRoleKey}`,
          },
          body: JSON.stringify({
            company_id: companyId,
            consulting_session_id: sess.id,
          }),
        }).catch((err) => log.warn("ai_report_trigger_failed", { error: String(err) }));
      }

      // Create Google Calendar event (non-blocking)
      const meetUrl = await attachCalendarEvent(supabaseUrl, serviceRoleKey, adminClient, sess.id);
      if (meetUrl) sess.meeting_url = meetUrl;

      log.info("success_preassigned", { sessionId: sess.id, consultantId: preAssignedId, krNumber: kr_number, durationMs: performance.now() - t0 });
      return new Response(
        JSON.stringify({ session: sess, consultant: cData }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Standard load-balanced consultant assignment (for devolutiva) ---

    // 1. Fetch consultants via user_roles_v2 → profiles
    let consultants;

    // Get consultant user_ids from user_roles_v2
    const { data: roles, error: rolesError } = await adminClient
      .schema("shared")
      .from("user_roles_v2")
      .select("user_id")
      .eq("product", "vanguard")
      .eq("role", "consultant");

    if (rolesError) {
      return new Response(JSON.stringify({ error: "Failed to fetch consultant roles" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const consultantUserIds = (roles || []).map((r) => r.user_id);

    if (consultantUserIds.length === 0) {
      return new Response(JSON.stringify({ error: "No consultants found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (isTestAccount) {
      const { data, error } = await adminClient
        .from("profiles")
        .select("id, full_name, email, is_active")
        .in("id", consultantUserIds);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to fetch consultants" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      consultants = (data || []).filter(c =>
        c.email?.endsWith(".teste@vanguard.com.br") || c.email?.endsWith(".test@vanguard.com.br")
      );
    } else {
      const { data, error } = await adminClient
        .from("profiles")
        .select("id, full_name, email, is_active")
        .in("id", consultantUserIds)
        .eq("is_active", true);

      if (error) {
        return new Response(JSON.stringify({ error: "Failed to fetch consultants" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      consultants = (data || []).filter(c =>
        !c.email?.endsWith(".teste@vanguard.com.br") && !c.email?.endsWith(".test@vanguard.com.br")
      );
    }

    if (!consultants || consultants.length === 0) {
      return new Response(JSON.stringify({ error: "No active consultants found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const consultantIds = consultants.map((c) => c.id);

    // 2. Count sessions per consultant on the selected date + check time
    // conflicts against every busy source (see collectBusy).
    const { sessionCountMap, busyAtTimeSet, error: sessionsError } = await collectBusy(
      adminClient, consultantIds, session_date, start_time, end_time,
    );

    if (sessionsError) {
      log.error("fetch_sessions_failed", { error: String(sessionsError) });
      return new Response(JSON.stringify({ error: "Failed to check existing sessions" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Get total session count (all-time) for global load balancing
    const { data: totalCounts, error: totalError } = await adminClient
      .from("consulting_sessions")
      .select("consultant_id")
      .in("consultant_id", consultantIds)
      .in("status", ["scheduled", "confirmed", "completed"]);

    if (totalError) {
      log.error("fetch_total_sessions_failed", { error: String(totalError) });
    }

    const totalCountMap = new Map<string, number>();
    for (const cId of consultantIds) {
      totalCountMap.set(cId, 0);
    }
    for (const s of totalCounts || []) {
      totalCountMap.set(s.consultant_id, (totalCountMap.get(s.consultant_id) || 0) + 1);
    }

    // 4. Filter eligible: not busy at requested time, under daily limit
    const eligible = consultantIds
      .filter((cId) =>
        !busyAtTimeSet.has(cId) &&
        (sessionCountMap.get(cId) || 0) < MAX_SESSIONS_PER_CONSULTANT_PER_DAY
      )
      .sort((a, b) => (totalCountMap.get(a) || 0) - (totalCountMap.get(b) || 0));

    if (eligible.length === 0) {
      return new Response(
        JSON.stringify({ error: "Nenhum consultor disponível nesse horário. Tente outro horário." }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 5. Try to insert with the best candidate, fallback to next if unique constraint fails
    let insertedSession = null;
    let assignedConsultant = null;

    for (const candidateId of eligible) {
      const loadBalancedPayload: Record<string, unknown> = {
        consultant_id: candidateId,
        company_id: companyId,
        scheduled_by: user.id,
        session_date,
        start_time,
        end_time,
        session_type,
        status: "scheduled",
      };
      if (lock_reschedule) loadBalancedPayload.was_rescheduled = true;

      const { data: session, error: insertError } = await adminClient
        .from("consulting_sessions")
        .insert(loadBalancedPayload)
        .select()
        .single();

      if (insertError) {
        if (insertError.code === "23505") {
          log.warn("slot_conflict", { consultantId: candidateId, start_time });
          continue;
        }
        log.error("insert_session_failed", { error: String(insertError) });
        return new Response(JSON.stringify({ error: "Failed to create session" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      insertedSession = session;
      assignedConsultant = consultants.find((c) => c.id === candidateId);
      break;
    }

    if (!insertedSession) {
      return new Response(
        JSON.stringify({ error: "Todos os consultores ficaram ocupados. Tente outro horário." }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Update journey status when devolutiva is scheduled
    if (session_type === "devolutiva") {
      await adminClient
        .from("companies")
        .update({ journey_status: "devolutiva_scheduled" })
        .eq("id", companyId);
    }

    // Auto-trigger AI report generation for devolutiva sessions (non-blocking)
    if (session_type === "devolutiva") {
      await adminClient
        .from("consulting_sessions")
        .update({ ai_report_status: "pending" })
        .eq("id", insertedSession.id);

      fetch(`${supabaseUrl}/functions/v1/generate-ai-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        body: JSON.stringify({
          company_id: companyId,
          consulting_session_id: insertedSession.id,
        }),
      }).catch((err) => log.warn("ai_report_trigger_failed", { error: String(err) }));
    }

    // 7. Try to create Google Calendar event (non-blocking)
    const meetingUrl = await attachCalendarEvent(supabaseUrl, serviceRoleKey, adminClient, insertedSession.id);
    if (meetingUrl) insertedSession.meeting_url = meetingUrl;

    log.info("success", { sessionId: insertedSession.id, consultantId: assignedConsultant?.id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({
        session: insertedSession,
        consultant: assignedConsultant,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
