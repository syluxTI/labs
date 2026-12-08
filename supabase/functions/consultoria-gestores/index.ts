/**
 * consultoria-gestores
 *
 * Marca ou desmarca alguém como gestor(a) da consultoria
 * (shared.consultoria_gestores) e acerta as reuniões FUTURAS que já estão no
 * Google Calendar:
 *   - marcar: a pessoa entra como convidada em todas as reuniões agendadas ou
 *     confirmadas, de hoje em diante, do Vanguard e do CORE;
 *   - desmarcar: sai delas — menos das que ela mesma atende.
 * As reuniões criadas, reagendadas ou transferidas daqui para a frente já
 * incluem os gestores (_shared/consultoria-gestores.ts).
 *
 * Os PATCH vão com sendUpdates=none: a reunião aparece (ou some) na agenda da
 * pessoa sem mandar e-mail de "convite atualizado" para clientes e consultores.
 *
 * Chamar de novo com o mesmo valor refaz o acerto (é idempotente) — é assim
 * que se repete depois de uma falha do Google.
 *
 * Payload: { user_id: string, gestor: boolean }
 * Auth: admin.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken, type EventAttendee } from "../_shared/google-workspace.ts";
import { hojeEmSaoPaulo, toggleAttendee } from "../_shared/consultoria-gestores.ts";

const FN = "consultoria-gestores";
const log = createLogger(FN);

const STATUS_ATIVOS = ["scheduled", "confirmed"];
/** Chamadas simultâneas ao Google (GET + PATCH por reunião). */
const CONCORRENCIA = 4;

interface Pessoa {
  id: string;
  email: string;
  full_name: string | null;
}

interface ReuniaoFutura {
  produto: "vanguard" | "core";
  id: string;
  event_id: string;
  host_id: string;
}

type Desfecho = "atualizadas" | "sem_mudanca" | "sem_evento" | "falhas";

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

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const { data: userRes, error: userErr } = await admin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (userErr || !userRes.user) return json({ error: "Invalid token" }, 401);
    const callerId = userRes.user.id;

    const { data: isAdmin } = await admin.rpc("has_role", {
      _user_id: callerId,
      _role: "admin",
    });
    if (isAdmin !== true) {
      return json({ error: "Apenas admin define o(a) gestor(a) da consultoria." }, 403);
    }

    const payload = await req.json().catch(() => ({}));
    const userId = typeof payload.user_id === "string" ? payload.user_id : null;
    const gestor = payload.gestor;
    if (!userId || typeof gestor !== "boolean") {
      return json({ error: "user_id e gestor (true/false) são obrigatórios." }, 400);
    }

    const { data: pessoa } = await admin
      .schema("shared")
      .from("profiles")
      .select("id, email, full_name")
      .eq("id", userId)
      .maybeSingle<Pessoa>();
    if (!pessoa) return json({ error: "Pessoa não encontrada." }, 404);
    if (!pessoa.email) return json({ error: "A pessoa não tem e-mail cadastrado." }, 400);

    if (gestor) {
      const { data: isStaff } = await admin.rpc("is_internal_staff", { _user_id: userId });
      if (isStaff !== true) {
        return json({ error: "Só alguém da equipe interna pode ser gestor(a) da consultoria." }, 400);
      }
      const { error } = await admin
        .schema("shared")
        .from("consultoria_gestores")
        .upsert({ user_id: userId, created_by: callerId }, { onConflict: "user_id", ignoreDuplicates: true });
      if (error) throw error;
    } else {
      const { error } = await admin
        .schema("shared")
        .from("consultoria_gestores")
        .delete()
        .eq("user_id", userId);
      if (error) throw error;
    }

    // Reuniões futuras com evento no Google. As que a própria pessoa atende
    // ficam de fora: ela já é convidada como host e assim continua.
    const hoje = hojeEmSaoPaulo();
    const [vanguard, core] = await Promise.all([
      admin
        .from("consulting_sessions")
        .select("id, google_calendar_event_id, consultant_id")
        .gte("session_date", hoje)
        .in("status", STATUS_ATIVOS)
        .not("google_calendar_event_id", "is", null),
      admin
        .schema("core")
        .from("meetings")
        .select("id, google_calendar_event_id, consultant_user_id")
        .gte("session_date", hoje)
        .in("status", STATUS_ATIVOS)
        .not("google_calendar_event_id", "is", null),
    ]);
    if (vanguard.error) throw vanguard.error;
    if (core.error) throw core.error;

    const reunioes: ReuniaoFutura[] = [
      ...(vanguard.data ?? []).map((s) => ({
        produto: "vanguard" as const,
        id: s.id,
        event_id: s.google_calendar_event_id,
        host_id: s.consultant_id,
      })),
      ...(core.data ?? []).map((m) => ({
        produto: "core" as const,
        id: m.id,
        event_id: m.google_calendar_event_id,
        host_id: m.consultant_user_id,
      })),
    ].filter((r) => r.host_id !== userId);

    const resumo: Record<Desfecho, number> & { total: number } = {
      total: reunioes.length,
      atualizadas: 0,
      sem_mudanca: 0,
      sem_evento: 0,
      falhas: 0,
    };

    if (reunioes.length > 0) {
      let accessToken: string;
      try {
        accessToken = await getWorkspaceAccessToken();
      } catch (err) {
        log.error("google_token_failed", { error: String(err) });
        resumo.falhas = reunioes.length;
        return json({
          success: true,
          gestor,
          reunioes: resumo,
          aviso:
            "A marcação foi salva, mas o Google Calendar não respondeu. Tente de novo para acertar as reuniões já marcadas.",
        });
      }

      const convidado = { email: pessoa.email, displayName: pessoa.full_name ?? undefined };
      await emParalelo(reunioes, CONCORRENCIA, async (r) => {
        resumo[await acertarEvento(accessToken, r, convidado, gestor)]++;
      });
    }

    log.info("success", {
      userId,
      gestor,
      ...resumo,
      durationMs: performance.now() - t0,
    });
    return json({ success: true, gestor, reunioes: resumo });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({
      error: "Erro interno ao atualizar o(a) gestor(a) da consultoria.",
      error_detail: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

/** Põe ou tira a pessoa da lista de convidados de um evento, sem notificar ninguém. */
async function acertarEvento(
  accessToken: string,
  reuniao: ReuniaoFutura,
  convidado: { email: string; displayName?: string },
  presente: boolean,
): Promise<Desfecho> {
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${
    encodeURIComponent(reuniao.event_id)
  }`;
  try {
    const getResp = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (getResp.status === 404 || getResp.status === 410) return "sem_evento";
    if (!getResp.ok) {
      log.warn("google_get_failed", { ...reuniao, status: getResp.status });
      return "falhas";
    }
    const event = await getResp.json();
    if (event.status === "cancelled") return "sem_evento";

    const attendees = toggleAttendee(event.attendees as EventAttendee[] | undefined, convidado, presente);
    if (!attendees) return "sem_mudanca";

    const patchResp = await fetch(`${url}?sendUpdates=none`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ attendees }),
    });
    if (!patchResp.ok) {
      log.warn("google_patch_failed", { ...reuniao, status: patchResp.status });
      return "falhas";
    }
    return "atualizadas";
  } catch (err) {
    log.warn("google_error", { ...reuniao, error: String(err) });
    return "falhas";
  }
}

/** Roda `fn` em todos os itens, no máximo `limite` ao mesmo tempo. */
async function emParalelo<T>(itens: T[], limite: number, fn: (item: T) => Promise<void>) {
  let proximo = 0;
  const trabalhadores = Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (proximo < itens.length) {
      const item = itens[proximo++];
      await fn(item);
    }
  });
  await Promise.all(trabalhadores);
}
