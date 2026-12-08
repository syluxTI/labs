/**
 * academia-reschedule-meeting
 *
 * Move uma reunião da Academia para outro dia/horário. Staff-only, como no CORE
 * — e pela mesma razão registrada lá: cliente remarcando trocava o link do Meet
 * e derramava a transcrição na sala errada.
 *
 * ESTRATÉGIA: cria o evento novo ANTES de apagar o velho. Se a ordem fosse a
 * inversa, uma falha no meio deixaria a reunião sem evento nenhum na agenda de
 * ninguém — o pior dos estados, porque não avisa.
 *
 * O link do Meet MUDA. Isso é herdado de `academia-create-meeting`: o space é
 * pré-criado com transcrição ligada, e reaproveitar o antigo exigiria anexar o
 * mesmo `conferenceId` ao evento novo. O CORE faz isso só na TRANSFERÊNCIA (que
 * não mexe no horário); ao remarcar, ele também gera link novo.
 *
 * O horário novo é livre — não precisa estar na grade oferecida ao aluno. Quem
 * remarca é a equipe, e a grade existe para o aluno escolher, não para limitar
 * a equipe. O que NÃO é livre é atropelar outro compromisso: isso a checagem de
 * choque impede, somando os três produtos.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";

const FN = "academia-reschedule-meeting";
const log = createLogger(FN);

const HORA = /^\d{2}:\d{2}(:\d{2})?$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const token = authHeader.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (token !== serviceRoleKey) {
      const comUsuario = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user }, error } = await comUsuario.auth.getUser();
      if (error || !user) return json({ error: "Unauthorized" }, 401);

      const { data: ehStaff } = await admin.rpc("is_internal_staff", { _user_id: user.id });
      if (ehStaff !== true) {
        return json({ error: "Apenas a equipe BRL pode remarcar reuniões da Academia." }, 403);
      }
    }

    const { meeting_id, session_date, start_time, end_time } = await req.json();
    if (!meeting_id || !session_date || !start_time || !end_time) {
      return json({ error: "meeting_id, session_date, start_time e end_time são obrigatórios" }, 400);
    }
    if (!DIA.test(session_date) || !HORA.test(start_time) || !HORA.test(end_time)) {
      return json({ error: "Data ou horário em formato inválido" }, 400);
    }
    if (end_time <= start_time) {
      return json({ error: "O fim tem que ser depois do início" }, 400);
    }

    const { data: reuniao } = await admin
      .schema("academia")
      .from("meetings")
      .select("id, consultant_user_id, session_date, start_time, end_time, status, transcript, google_calendar_event_id")
      .eq("id", meeting_id)
      .maybeSingle();

    if (!reuniao) return json({ error: "Reunião não encontrada" }, 404);
    if (reuniao.status === "cancelled") {
      return json({ error: "Reunião cancelada não é remarcada — marque uma nova." }, 409);
    }

    // Choque com qualquer compromisso da pessoa, em qualquer produto, tirando
    // esta reunião da conta (senão ela colidiria consigo mesma).
    const { data: ocupado, error: erroChoque } = await admin.schema("shared").rpc("horario_ocupado_da_pessoa", {
      p_host: reuniao.consultant_user_id,
      p_dia: session_date,
      p_inicio: start_time,
      p_fim: end_time,
      p_excluir: meeting_id,
    });
    // Erro na checagem NÃO passa batido: seguir sem saber marcaria por cima de
    // outro compromisso, que é o dano que esta função existe para evitar.
    if (erroChoque) {
      log.error("conflict_check_failed", { error: erroChoque.message });
      return json({ error: "Não foi possível conferir a agenda. Tente de novo." }, 503);
    }
    if (ocupado === true) {
      return json({ error: "O consultor já tem compromisso nesse horário." }, 409);
    }

    const eventoAntigo = reuniao.google_calendar_event_id;

    const anterior = {
      session_date: reuniao.session_date,
      start_time: reuniao.start_time,
      end_time: reuniao.end_time,
    };

    const patch: Record<string, unknown> = {
      session_date,
      start_time,
      end_time,
      status: "scheduled",
      was_rescheduled: true,
      // Quem já foi marcado como ausente numa data que deixou de existir não
      // continua ausente.
      attendance_answer: null,
      attendance_marked_by: null,
      attendance_marked_at: null,
      updated_at: new Date().toISOString(),
    };
    // Só zera o poller se ainda NÃO houve transcrição. Se houve, ela é de uma
    // reunião que aconteceu de verdade e apagar o rastro dela seria perda de
    // dado — mesma regra do CORE.
    if (reuniao.transcript === null) {
      patch.transcript_status = null;
      patch.transcript_pulled_at = null;
    }

    const { error: erroUpdate } = await admin
      .schema("academia")
      .from("meetings")
      .update(patch)
      .eq("id", meeting_id);

    if (erroUpdate) {
      // 23505 = o índice único de anti-double-booking pegou uma corrida entre a
      // checagem acima e este update.
      const conflito = (erroUpdate as { code?: string }).code === "23505";
      log.error("update_failed", { error: erroUpdate.message, conflito });
      return json(
        { error: conflito ? "Esse horário acabou de ser ocupado." : "Falha ao remarcar." },
        conflito ? 409 : 500,
      );
    }

    // Evento novo. `academia-create-meeting` lê a linha já atualizada e grava de
    // volta meeting_url, meeting_code e google_calendar_event_id.
    const url = Deno.env.get("SUPABASE_URL")!;
    const respCriar = await fetch(`${url}/functions/v1/academia-create-meeting`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meeting_id }),
    });

    if (!respCriar.ok) {
      // Desfaz o horário: sem evento novo, deixar a linha na data nova daria
      // uma reunião que existe no banco e em agenda nenhuma.
      await admin.schema("academia").from("meetings").update(anterior).eq("id", meeting_id);
      const detalhe = await respCriar.text();
      log.error("create_failed_rolled_back", { status: respCriar.status, error: detalhe.slice(0, 300) });
      return json({ error: "Não foi possível criar o evento no novo horário. Nada foi alterado." }, 502);
    }

    // Só agora o antigo sai. Falhar aqui deixa um evento órfão na agenda — ruim,
    // mas menos ruim do que a reunião não ter evento nenhum, e visível para quem
    // olhar o calendário.
    if (eventoAntigo) {
      try {
        const accessToken = await getWorkspaceAccessToken();
        const resp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventoAntigo}?sendUpdates=all`,
          { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } },
        );
        if (!resp.ok && resp.status !== 410 && resp.status !== 404) {
          log.warn("old_event_delete_failed", { status: resp.status, eventoAntigo });
        }
      } catch (err) {
        log.warn("old_event_delete_threw", { error: String(err), eventoAntigo });
      }
    }

    log.info("success", {
      meetingId: meeting_id,
      de: `${anterior.session_date} ${anterior.start_time}`,
      para: `${session_date} ${start_time}`,
      durationMs: performance.now() - t0,
    });
    return json({ success: true });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: "Erro interno ao remarcar." }, 500);
  } finally {
    await flush();
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
