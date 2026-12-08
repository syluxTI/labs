/**
 * cancel-consulting-session
 *
 * Cancela uma reunião do Vanguard (consulting_sessions) pela equipe — Agenda ›
 * Cancelar. CS, consultor e admin cancelam qualquer reunião agendada ou
 * confirmada.
 *
 * Desfaz o que o assign-consultant fez ao marcar:
 *   1. status → 'cancelled' (só se ainda estava agendada/confirmada);
 *   2. apaga o evento do Google pela delete-calendar-event (sendUpdates=all:
 *      consultor, cliente e gestores recebem o aviso de cancelamento);
 *   3. jornada da empresa volta para "aguardando agendamento" se ainda estava
 *      na etapa "agendada" desta reunião (devolutiva, KR 1–5, reunião final),
 *      para o cliente poder marcar de novo.
 *
 * Payload: { session_id: string }
 * Auth: usuário com papel cs, consultant ou admin no Vanguard.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { jornadaAposCancelar, PAPEIS_QUE_GERENCIAM_REUNIOES } from "../_shared/vanguard-reunioes.ts";

const FN = "cancel-consulting-session";
const log = createLogger(FN);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200): Response {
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
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: roles } = await admin
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", user.id)
      .eq("product", "vanguard")
      .in("role", [...PAPEIS_QUE_GERENCIAM_REUNIOES]);
    if (!roles || roles.length === 0) {
      return json({ error: "Só a equipe (CS, consultor ou admin) cancela reuniões." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const sessionId = typeof body?.session_id === "string" ? body.session_id : "";
    if (!UUID_RE.test(sessionId)) return json({ error: "session_id inválido." }, 400);

    // 1. Cancela só o que ainda está agendado — o filtro no próprio UPDATE
    //    evita corrida com outro cancelamento/realização ao mesmo tempo.
    const { data: sessao, error: updErr } = await admin
      .from("consulting_sessions")
      .update({ status: "cancelled" })
      .eq("id", sessionId)
      .in("status", ["scheduled", "confirmed"])
      .select("id, company_id, session_type, kr_number, google_calendar_event_id")
      .maybeSingle();
    if (updErr) {
      log.error("cancel_update_failed", { error: String(updErr), sessionId });
      return json({ error: "Falha ao cancelar a reunião." }, 500);
    }
    if (!sessao) {
      return json({ error: "Essa reunião não está mais agendada e não pode ser cancelada." }, 409);
    }

    // 2. Convite do Google. Falha aqui não desfaz o cancelamento: a reunião já
    //    saiu da plataforma; o retorno avisa que o convite pode ter ficado.
    let conviteRemovido = !sessao.google_calendar_event_id;
    if (sessao.google_calendar_event_id) {
      try {
        const resp = await fetch(`${supabaseUrl}/functions/v1/delete-calendar-event`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
          body: JSON.stringify({ session_id: sessionId }),
        });
        const r = await resp.json().catch(() => null);
        conviteRemovido = resp.ok && r?.success === true;
      } catch (e) {
        log.warn("delete_calendar_event_failed", { error: String(e), sessionId });
      }
    }

    // 3. Jornada da empresa: volta a aguardar agendamento desta reunião.
    let jornada: string | null = null;
    const { data: empresa } = await admin
      .from("companies")
      .select("journey_status")
      .eq("id", sessao.company_id)
      .maybeSingle();
    const novaEtapa = jornadaAposCancelar(sessao.session_type, sessao.kr_number, empresa?.journey_status);
    if (novaEtapa) {
      const { error: jErr } = await admin
        .from("companies")
        .update({ journey_status: novaEtapa })
        .eq("id", sessao.company_id)
        .eq("journey_status", empresa!.journey_status);
      if (jErr) log.warn("journey_revert_failed", { error: String(jErr), sessionId });
      else jornada = novaEtapa;
    }

    log.info("success", {
      sessionId,
      by: user.id,
      conviteRemovido,
      jornada,
      durationMs: performance.now() - t0,
    });
    return json({ success: true, convite_removido: conviteRemovido, journey_status: jornada });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Erro interno ao cancelar a reunião. Tente novamente." }, 500);
  }
});
