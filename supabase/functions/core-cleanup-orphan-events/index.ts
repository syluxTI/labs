// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v30, atualizada em 2026-06-16, verify_jwt = false) e nunca esteve no
// repo. O código veio do download de produção, que devolve o JS já sem tipos
// e com a formatação do bundler; só foram recolocadas anotações de tipo e os
// `!` das variáveis de ambiente, para o `deno check` passar. A lógica é a de
// produção, sem mudança.

/**
 * core-cleanup-orphan-events  (ONE-OFF / manutenção)
 *
 * Limpa os eventos órfãos do Google Calendar deixados pelo bug do
 * core-reschedule-meeting (import faltando de extractMeetingCode -> ReferenceError
 * -> 500 DEPOIS de criar o evento novo no GCal e ANTES do update em
 * core.meetings). Cada tentativa de reagendar criava um evento novo no slot
 * destino (com invites enviados aos attendees) que nunca foi persistido nem
 * deletado.
 *
 * Critério de órfão (defensivo — duas condições):
 *   1. description contém "(reagendada)"  (marca dos eventos de reagendamento)
 *   2. id do evento NÃO aparece em core.meetings.google_calendar_event_id
 *      (ou seja, o app não conhece esse evento — não é uma reunião viva)
 *
 * Default é DRY-RUN: lista os candidatos e não deleta nada. Para deletar de
 * verdade, mande { dry_run: false }. `send_updates` controla se manda email de
 * cancelamento aos attendees (limpa o calendário deles também).
 *
 * Auth: caller precisa ser is_internal_staff.
 *
 * Payload: {
 *   from_iso?: string,   // default: agora - 30d
 *   to_iso?: string,     // default: agora + 180d
 *   dry_run?: boolean,   // default: true
 *   send_updates?: boolean // default: false (só na deleção real)
 * }
 */ import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";
const FN = "core-cleanup-orphan-events";
const log = createLogger(FN);
// Só os campos do evento do Google Calendar que esta função lê.
interface GCalEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  start?: { dateTime?: string; date?: string };
  attendees?: Array<{ email?: string }>;
  hangoutLink?: string;
  htmlLink?: string;
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json"
    }
  });
}
Deno.serve(async (req)=>{
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: corsHeaders
    });
  }
  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({
        error: "Unauthorized"
      }, 401);
    }
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const admin = createClient(supabaseUrl!, serviceKey!, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) {
      return json({
        error: "Invalid token"
      }, 401);
    }
    const { data: isStaff } = await admin.rpc("is_internal_staff", {
      _user_id: userRes.user.id
    });
    if (isStaff !== true) {
      return json({
        error: "Apenas staff pode rodar a limpeza."
      }, 403);
    }
    const payload = await req.json().catch(()=>({}));
    const dryRun = payload.dry_run !== false; // default true
    const sendUpdates = payload.send_updates === true ? "all" : "none";
    const now = Date.now();
    const fromIso = payload.from_iso ?? new Date(now - 30 * 864e5).toISOString();
    const toIso = payload.to_iso ?? new Date(now + 180 * 864e5).toISOString();
    // 1) IDs de eventos que o app conhece (reuniões vivas) — guard.
    const { data: meetingRows, error: meetErr } = await admin.schema("core").from("meetings").select("google_calendar_event_id").not("google_calendar_event_id", "is", null);
    if (meetErr) {
      return json({
        error: `core.meetings: ${meetErr.message}`
      }, 500);
    }
    const knownIds = new Set((meetingRows ?? []).map((r)=>r.google_calendar_event_id).filter(Boolean));
    // 2) Lista eventos do calendário do Workspace no range.
    const accessToken = await getWorkspaceAccessToken();
    const params = new URLSearchParams({
      timeMin: fromIso,
      timeMax: toIso,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "2500"
    });
    const listResp = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (!listResp.ok) {
      const errText = await listResp.text();
      log.error("gcal_list_failed", {
        status: listResp.status,
        body: errText.slice(0, 300)
      });
      return json({
        error: "Falha ao listar eventos do Google Calendar."
      }, 502);
    }
    const listData = await listResp.json();
    const events: GCalEvent[] = listData.items ?? [];
    // 3) Filtra órfãos: "(reagendada)" no description E id não conhecido.
    const orphans = events.filter((e)=>{
      if (e.status === "cancelled") return false;
      const desc = e.description ?? "";
      if (!desc.includes("(reagendada)")) return false;
      return !knownIds.has(e.id);
    });
    const summarize = (e: GCalEvent)=>({
        id: e.id,
        summary: e.summary ?? "(sem título)",
        start: e.start?.dateTime ?? e.start?.date ?? null,
        first_desc_line: (e.description ?? "").split("\n")[0],
        attendees: (e.attendees ?? []).map((a)=>a.email).filter(Boolean),
        meet: e.hangoutLink ?? null,
        html_link: e.htmlLink ?? null
      });
    if (dryRun) {
      log.info("dry_run", {
        scanned: events.length,
        orphans: orphans.length,
        durationMs: performance.now() - t0
      });
      return json({
        dry_run: true,
        window: {
          from: fromIso,
          to: toIso
        },
        scanned: events.length,
        orphan_count: orphans.length,
        orphans: orphans.map(summarize)
      });
    }
    // 4) Deleção real.
    const deleted: string[] = [];
    const failed: Array<{ id: string; status: number; body: string }> = [];
    for (const e of orphans){
      const delResp = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${e.id}?sendUpdates=${sendUpdates}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      });
      if (delResp.ok || delResp.status === 404 || delResp.status === 410) {
        deleted.push(e.id);
      } else {
        const body = await delResp.text().catch(()=>"");
        failed.push({
          id: e.id,
          status: delResp.status,
          body: body.slice(0, 200)
        });
        log.warn("delete_failed", {
          id: e.id,
          status: delResp.status
        });
      }
    }
    log.info("deleted", {
      deleted: deleted.length,
      failed: failed.length,
      send_updates: sendUpdates,
      durationMs: performance.now() - t0
    });
    return json({
      dry_run: false,
      send_updates: sendUpdates,
      orphan_count: orphans.length,
      deleted_count: deleted.length,
      deleted_ids: deleted,
      failed
    });
  } catch (error) {
    captureError(error, {
      fn: FN,
      operation: "handler"
    });
    log.error("unhandled", {
      error: String(error),
      durationMs: performance.now() - t0
    });
    await flush();
    return json({
      error: "Erro interno na limpeza de eventos órfãos."
    }, 500);
  }
});
