/**
 * academia-delete-meeting
 *
 * Cancela a reunião: apaga o evento do Google Calendar, limpa o link e marca a
 * linha como `cancelled`. A linha NÃO é apagada — o histórico do dia continua
 * na agenda, riscado, porque reunião que some sem rastro é pior do que reunião
 * cancelada à vista.
 *
 * Adaptação de `core-delete-meeting`, com UMA diferença deliberada: aqui o
 * cancelamento é STAFF-ONLY. A do CORE aceita qualquer usuário autenticado —
 * ela só confere que o token é válido, sem olhar papel. Na Academia o aluno não
 * tem caminho para cancelar (nem tela, nem botão), então abrir a função para
 * qualquer autenticado seria dar por HTTP o que a interface não dá, num produto
 * onde cancelar apaga o evento da agenda do professor.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";

const FN = "academia-delete-meeting";
const log = createLogger(FN);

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
        return json({ error: "Apenas a equipe BRL pode cancelar reuniões da Academia." }, 403);
      }
    }

    const { meeting_id } = await req.json();
    if (!meeting_id) return json({ error: "meeting_id é obrigatório" }, 400);

    const { data: reuniao } = await admin
      .schema("academia")
      .from("meetings")
      .select("id, status, google_calendar_event_id")
      .eq("id", meeting_id)
      .maybeSingle();

    if (!reuniao) return json({ error: "Reunião não encontrada" }, 404);

    if (reuniao.google_calendar_event_id) {
      const accessToken = await getWorkspaceAccessToken();
      const resp = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${reuniao.google_calendar_event_id}?sendUpdates=all`,
        { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } },
      );

      // 410/404: o evento já não existe do lado do Google. Não é erro — é o
      // estado que queríamos alcançar.
      if (!resp.ok && resp.status !== 410 && resp.status !== 404) {
        const detalhe = await resp.text();
        log.error("google_calendar_delete_failed", { status: resp.status, error: detalhe });
        // Sem tocar no banco: a linha continua marcada e o evento continua na
        // agenda do professor. Estados diferentes seriam pior do que falhar.
        return json({ error: "Falha ao cancelar o evento no Google Calendar" }, 500);
      }
    }

    const { error: erroUpdate } = await admin
      .schema("academia")
      .from("meetings")
      .update({
        meeting_url: null,
        meeting_code: null,
        google_calendar_event_id: null,
        status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", meeting_id);

    if (erroUpdate) {
      log.error("update_failed", { error: erroUpdate.message });
      return json({ error: "Evento cancelado no Google, mas a reunião não foi atualizada." }, 500);
    }

    log.info("success", { meetingId: meeting_id, durationMs: performance.now() - t0 });
    return json({ success: true });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: "Erro interno ao cancelar a reunião." }, 500);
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
