/**
 * core-book-devolutiva
 *
 * O cliente agenda a apresentação do Diagnóstico (devolutiva). Gêmea de
 * core-book-dono-interview, com três diferenças que valem a function separada:
 *
 *   1. Outro roster. A devolutiva é apresentada pela lista do Diagnóstico
 *      (`core.diagnostico_pool`), não pelo pool de CS que conduz entrevista
 *      do dono e de líderes — são times diferentes. Entre as consultoras
 *      dessa lista a carga é distribuída pelo mesmo ranking (menos reuniões
 *      no dia, depois na semana) que já equilibra a entrevista do dono.
 *   2. Gate próprio. Imersão concluída + todas as entrevistas de líderes
 *      extraídas + 15 dias desde o sign-off da Imersão. Revalidado aqui: a
 *      tela é UX, o servidor é a regra.
 *   3. `kind='devolutiva'` (já permitido pelo CHECK desde o schema baseline).
 *
 * Etapas: valida caller → gate → recusa duplicata no ciclo → ranqueia as
 * anfitriãs livres no slot → insere com retry em 23505 → core-create-meeting.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { normalizeTime, pickNextCSForSlot } from "../_shared/cs-pool.ts";
import {
  devolutivaEarliestDate,
  isDevolutivaDateAllowed,
  isSlotWithinLeadTime,
} from "../_shared/booking-rules.ts";
import {
  countDiagnosticoHosts,
  DEVOLUTIVA_BLOCK_MESSAGES,
  evaluateDevolutivaGate,
} from "../_shared/core-devolutiva.ts";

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
        { error: "Apenas staff ou o dono podem agendar a apresentação do Diagnóstico." },
        403,
      );
    }

    if (isStaff !== true && isSlotWithinLeadTime(session_date, start_time)) {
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

    // Gate revalidado no servidor. Staff é isento: a equipe precisa poder
    // marcar em nome do cliente quando a regra não se aplica (cliente que
    // pediu antecipação, ciclo remendado). Cliente, não — senão a carência
    // de 15 dias e a pendência de líderes valeriam só na tela.
    if (isStaff !== true) {
      const gate = await evaluateDevolutivaGate(
        admin,
        cycle.id as string,
        engagement_id,
      );
      if (!gate.allowed) {
        return jsonResponse(
          {
            error: gate.reason
              ? DEVOLUTIVA_BLOCK_MESSAGES[gate.reason]
              : "A apresentação do Diagnóstico ainda não está liberada.",
            code: gate.reason,
          },
          409,
        );
      }

      // A carência limita a DATA, não o acesso: são os 15 dias em que a
      // consultoria confere os documentos e valida o Diagnóstico. A tela já
      // recorta o calendário; aqui é a regra de verdade, contra requisição
      // forjada por fora dela.
      if (!isDevolutivaDateAllowed(gate.imersaoDocsValidatedAt, session_date)) {
        const earliest = devolutivaEarliestDate(gate.imersaoDocsValidatedAt);
        console.warn("devolutiva_dentro_da_carencia", {
          engagement_id,
          session_date,
          earliest,
        });
        return jsonResponse(
          {
            error: earliest
              ? `A apresentação do Diagnóstico só pode acontecer a partir de ${earliest.split("-").reverse().join("/")}: são 15 dias após a conclusão da Imersão para conferirmos os documentos e validarmos o Diagnóstico.`
              : "A apresentação do Diagnóstico só é liberada após a conclusão da Imersão.",
            code: "carencia",
          },
          409,
        );
      }
    }

    // Uma devolutiva por ciclo. Cancelada não bloqueia — diferente da
    // entrevista do dono, aqui o cliente pode remarcar depois de um
    // cancelamento, porque a apresentação é o próximo passo dele e travá-la
    // exigiria abrir chamado com o CS para seguir.
    const { data: existing, error: existingErr } = await admin
      .schema("core")
      .from("meetings")
      .select("id")
      .eq("cycle_id", cycle.id)
      .eq("kind", "devolutiva")
      .neq("status", "cancelled")
      .limit(1)
      .maybeSingle();
    if (existingErr) return jsonResponse({ error: existingErr.message }, 500);
    if (existing) {
      return jsonResponse(
        { error: "A apresentação do Diagnóstico já está agendada para este ciclo." },
        409,
      );
    }

    // Lista do Diagnóstico vazia = ninguém cadastrado para apresentar. É um
    // problema nosso, não do horário escolhido — vale um erro próprio, senão
    // o cliente lê "escolha outro horário" e tenta todos, um a um.
    if ((await countDiagnosticoHosts(admin)) === 0) {
      console.error("diagnostico_pool_vazio", { engagement_id });
      return jsonResponse(
        {
          error:
            "O agendamento da apresentação do Diagnóstico ainda não está disponível. Fale com seu CS.",
          code: "no_hosts_configured",
        },
        409,
      );
    }

    // Rodízio entre as consultoras da lista do Diagnóstico — nunca entre o
    // pool de entrevistas, que é outro time.
    const picked = await pickNextCSForSlot(
      admin,
      session_date,
      start_time,
      end_time,
      (cycle.consultant_user_id as string | null) ?? null,
      "compute_diagnostico_pool_availability",
    );
    if (!picked) {
      console.warn("devolutiva_no_host_for_slot", {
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

    let meeting: { id: string } | null = null;
    let hostUserId: string | null = null;
    for (const candidate of picked.ranking.slice(0, 3)) {
      const { data: inserted, error: meetingErr } = await admin
        .schema("core")
        .from("meetings")
        .insert({
          cycle_id: cycle.id,
          engagement_id,
          kind: "devolutiva",
          title: `Apresentação do Diagnóstico — ${companyName}`,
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
    console.log("devolutiva_host_resolved", {
      slot: `${session_date} ${stNorm}-${etNorm}`,
      kind: "devolutiva",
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
