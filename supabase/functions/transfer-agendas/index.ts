/**
 * transfer-agendas
 *
 * Transfere em lote as reuniões FUTURAS (agendadas ou confirmadas, de hoje em
 * diante) de uma pessoa para outra, no Vanguard, no CORE e na Academia. O
 * histórico (realizadas, canceladas, faltas) continua com quem atendeu.
 *
 * Duas etapas, chamadas pelo dialog "Transferir agendas" do painel do
 * consultor:
 *   - dry_run: devolve as reuniões e o conflito de cada uma no destino — outra
 *     reunião sobreposta (Vanguard, CORE ou Academia) ou bloqueio na agenda.
 *   - execução: recalcula a lista (não confia na prévia) e transfere só os
 *     `ids` que o admin viu. As reuniões com conflito ficam onde estão; as
 *     demais mudam de host uma a uma, mantendo data, horário e link do Meet:
 *       - CORE: chama a core-transfer-meeting (a mesma da transferência
 *         unitária) com o token de quem pediu;
 *       - Vanguard: troca o convidado no evento do Google (os gestores da
 *         consultoria continuam) e o consultant_id da sessão. Se o evento
 *         sumiu do Google, recria pela create-calendar-event.
 *       - Academia: mesma troca no evento do Google e o consultant_user_id da
 *         reunião. Se o evento sumiu, recria pela academia-create-meeting.
 *
 * Payload: { from_user_id, to_user_id, dry_run?: boolean, ids?: string[] }
 * Auth: admin.
 */
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  getWorkspaceAccessToken,
  replaceConsultorLine,
  swapEventAttendee,
  type EventAttendee,
} from "../_shared/google-workspace.ts";
import {
  fetchGestoresConsultoria,
  hojeEmSaoPaulo,
  withGestores,
  type GestorConsultoria,
} from "../_shared/consultoria-gestores.ts";
import { type Compromisso, conflitoDe, hora } from "./conflitos.ts";

const FN = "transfer-agendas";
const log = createLogger(FN);

const STATUS_ATIVOS = ["scheduled", "confirmed"];

const TIPO_VANGUARD: Record<string, string> = {
  devolutiva: "Devolutiva",
  followup: "Acompanhamento",
  strategic: "Reunião estratégica",
  other: "Reunião",
};

interface Pessoa {
  id: string;
  email: string | null;
  full_name: string | null;
}

interface Reuniao {
  produto: "vanguard" | "core" | "academia";
  id: string;
  data: string;
  inicio: string;
  fim: string;
  titulo: string;
  empresa: string | null;
  conflito: string | null;
  /** Vanguard e Academia (a do CORE é lida pela core-transfer-meeting). */
  google_calendar_event_id?: string | null;
}

interface Resultado extends Omit<Reuniao, "google_calendar_event_id"> {
  status: "transferida" | "mantida" | "erro";
  erro?: string;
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

    const { data: userRes, error: userErr } = await admin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (userErr || !userRes.user) return json({ error: "Invalid token" }, 401);

    const { data: isAdmin } = await admin.rpc("has_role", {
      _user_id: userRes.user.id,
      _role: "admin",
    });
    if (isAdmin !== true) {
      return json({ error: "Apenas admin transfere agendas em lote." }, 403);
    }

    const payload = await req.json().catch(() => ({}));
    const fromId = typeof payload.from_user_id === "string" ? payload.from_user_id : null;
    const toId = typeof payload.to_user_id === "string" ? payload.to_user_id : null;
    const dryRun = payload.dry_run !== false;
    const ids: string[] | null = Array.isArray(payload.ids) ? payload.ids : null;
    if (!fromId || !toId) {
      return json({ error: "from_user_id e to_user_id são obrigatórios." }, 400);
    }
    if (fromId === toId) {
      return json({ error: "Escolha outra pessoa para receber as agendas." }, 400);
    }
    if (!dryRun && !ids) {
      return json({ error: "Informe os ids das reuniões a transferir (os da prévia)." }, 400);
    }

    const { data: pessoas } = await admin
      .schema("shared")
      .from("profiles")
      .select("id, email, full_name")
      .in("id", [fromId, toId]);
    const de = (pessoas ?? []).find((p: Pessoa) => p.id === fromId) as Pessoa | undefined;
    const para = (pessoas ?? []).find((p: Pessoa) => p.id === toId) as Pessoa | undefined;
    if (!de || !para) return json({ error: "Pessoa não encontrada." }, 404);
    if (!para.email) return json({ error: "Quem vai receber não tem e-mail cadastrado." }, 400);

    const { data: paraEhStaff } = await admin.rpc("is_internal_staff", { _user_id: toId });
    if (paraEhStaff !== true) {
      return json({ error: "Só dá para transferir para alguém da equipe interna." }, 400);
    }

    const reunioes = await reunioesFuturas(admin, fromId);
    const compromissos = await compromissosDoDestino(
      admin,
      toId,
      [...new Set(reunioes.map((r) => r.data))],
    );
    for (const r of reunioes) {
      const c = conflitoDe(r, compromissos);
      r.conflito = c ? c.descricao : null;
    }

    if (dryRun) {
      return json({
        success: true,
        dry_run: true,
        de: { id: de.id, nome: de.full_name },
        para: { id: para.id, nome: para.full_name },
        reunioes: reunioes.map(({ google_calendar_event_id: _e, ...r }) => r),
      });
    }

    // -------- Execução --------
    const escolhidas = reunioes.filter((r) => ids!.includes(r.id));
    const gestores = await fetchGestoresConsultoria(admin);
    let accessToken: string | null = null;
    const token = async () => (accessToken ??= await getWorkspaceAccessToken());

    const resultados: Resultado[] = [];
    for (const r of escolhidas) {
      const { google_calendar_event_id: _e, ...base } = r;
      if (r.conflito) {
        resultados.push({ ...base, status: "mantida" });
        continue;
      }
      const ctx = { supabaseUrl, serviceKey, de, para, gestores, token };
      const erro = r.produto === "core"
        ? await transferirCore(supabaseUrl, authHeader, r.id, toId)
        : r.produto === "academia"
        ? await transferirAcademia(admin, ctx, r)
        : await transferirVanguard(admin, ctx, r);
      resultados.push(erro ? { ...base, status: "erro", erro } : { ...base, status: "transferida" });
    }

    const resumo = {
      transferidas: resultados.filter((r) => r.status === "transferida").length,
      mantidas: resultados.filter((r) => r.status === "mantida").length,
      erros: resultados.filter((r) => r.status === "erro").length,
    };
    log.info("success", { from: fromId, to: toId, ...resumo, durationMs: performance.now() - t0 });
    return json({ success: true, dry_run: false, resumo, reunioes: resultados });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({
      error: "Erro interno ao transferir agendas.",
      error_detail: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

/** Reuniões agendadas/confirmadas da pessoa, de hoje em diante, nos três produtos. */
async function reunioesFuturas(admin: SupabaseClient, hostId: string): Promise<Reuniao[]> {
  const hoje = hojeEmSaoPaulo();
  const [vanguard, core, academia] = await Promise.all([
    admin
      .from("consulting_sessions")
      .select("id, session_date, start_time, end_time, session_type, kr_number, google_calendar_event_id, company:companies(name)")
      .eq("consultant_id", hostId)
      .gte("session_date", hoje)
      .in("status", STATUS_ATIVOS),
    admin
      .schema("core")
      .from("meetings")
      .select("id, session_date, start_time, end_time, title, engagement_id")
      .eq("consultant_user_id", hostId)
      .gte("session_date", hoje)
      .in("status", STATUS_ATIVOS),
    admin
      .schema("academia")
      .from("meetings")
      .select("id, session_date, start_time, end_time, title, company_id, google_calendar_event_id")
      .eq("consultant_user_id", hostId)
      .gte("session_date", hoje)
      .in("status", STATUS_ATIVOS),
  ]);
  if (vanguard.error) throw vanguard.error;
  if (core.error) throw core.error;
  if (academia.error) throw academia.error;

  // Empresa das reuniões do CORE: meeting → engagement → company.
  const engagementIds = [...new Set((core.data ?? []).map((m) => m.engagement_id))];
  const empresaDoEngagement = new Map<string, string>();
  const nomeDaEmpresa = new Map<string, string>();
  const companyIdsAcademia = [
    ...new Set((academia.data ?? []).map((m) => m.company_id).filter((id): id is string => !!id)),
  ];
  if (engagementIds.length > 0 || companyIdsAcademia.length > 0) {
    const { data: engagements } = engagementIds.length > 0
      ? await admin.schema("core").from("engagements").select("id, company_id").in("id", engagementIds)
      : { data: [] as { id: string; company_id: string }[] };
    const companyIds = [
      ...new Set([...(engagements ?? []).map((e) => e.company_id), ...companyIdsAcademia]),
    ];
    const { data: companies } = companyIds.length > 0
      ? await admin.schema("shared").from("companies").select("id, name").in("id", companyIds)
      : { data: [] };
    for (const c of (companies ?? []) as { id: string; name: string }[]) nomeDaEmpresa.set(c.id, c.name);
    for (const e of engagements ?? []) {
      const nome = nomeDaEmpresa.get(e.company_id);
      if (nome) empresaDoEngagement.set(e.id, nome);
    }
  }

  const lista: Reuniao[] = [
    ...(vanguard.data ?? []).map((s) => ({
      produto: "vanguard" as const,
      id: s.id,
      data: s.session_date,
      inicio: s.start_time,
      fim: s.end_time,
      titulo: s.session_type === "followup" && s.kr_number
        ? `Acompanhamento KR ${s.kr_number}`
        : TIPO_VANGUARD[s.session_type] ?? "Reunião",
      empresa: (s.company as { name?: string } | null)?.name ?? null,
      conflito: null,
      google_calendar_event_id: s.google_calendar_event_id,
    })),
    ...(core.data ?? []).map((m) => ({
      produto: "core" as const,
      id: m.id,
      data: m.session_date,
      inicio: m.start_time,
      fim: m.end_time,
      titulo: m.title,
      empresa: empresaDoEngagement.get(m.engagement_id) ?? null,
      conflito: null,
    })),
    ...(academia.data ?? []).map((m) => ({
      produto: "academia" as const,
      id: m.id,
      data: m.session_date,
      inicio: m.start_time,
      fim: m.end_time,
      titulo: m.title ?? "Reunião da Academia",
      empresa: (m.company_id && nomeDaEmpresa.get(m.company_id)) || null,
      conflito: null,
      google_calendar_event_id: m.google_calendar_event_id,
    })),
  ];
  return lista.sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio));
}

/** Tudo o que ocupa a agenda do destino nesses dias: reuniões dos 3 produtos e bloqueios. */
async function compromissosDoDestino(
  admin: SupabaseClient,
  pessoaId: string,
  datas: string[],
): Promise<Compromisso[]> {
  if (datas.length === 0) return [];
  const [vanguard, core, academia, bloqueios] = await Promise.all([
    admin
      .from("consulting_sessions")
      .select("session_date, start_time, end_time")
      .eq("consultant_id", pessoaId)
      .in("session_date", datas)
      .in("status", STATUS_ATIVOS),
    admin
      .schema("core")
      .from("meetings")
      .select("session_date, start_time, end_time")
      .eq("consultant_user_id", pessoaId)
      .in("session_date", datas)
      .in("status", STATUS_ATIVOS),
    admin
      .schema("academia")
      .from("meetings")
      .select("session_date, start_time, end_time")
      .eq("consultant_user_id", pessoaId)
      .in("session_date", datas)
      .in("status", STATUS_ATIVOS),
    admin
      .schema("shared")
      .from("consultant_blocked_times")
      .select("block_date, start_time, end_time, reason")
      .eq("consultant_id", pessoaId)
      .in("block_date", datas),
  ]);
  for (const r of [vanguard, core, academia, bloqueios]) if (r.error) throw r.error;

  const reuniao = (produto: string) => (r: { session_date: string; start_time: string; end_time: string }) => ({
    data: r.session_date,
    inicio: r.start_time,
    fim: r.end_time,
    descricao: `já tem reunião ${produto} das ${hora(r.start_time)} às ${hora(r.end_time)}`,
  });
  return [
    ...(vanguard.data ?? []).map(reuniao("do Vanguard")),
    ...(core.data ?? []).map(reuniao("do CORE")),
    ...(academia.data ?? []).map(reuniao("da Academia")),
    ...(bloqueios.data ?? []).map((b) => ({
      data: b.block_date,
      inicio: b.start_time,
      fim: b.end_time,
      descricao: `agenda bloqueada das ${hora(b.start_time)} às ${hora(b.end_time)}${
        b.reason ? ` (${b.reason})` : ""
      }`,
    })),
  ];
}

/** CORE: a mesma transferência unitária da agenda. Devolve a mensagem de erro, ou null. */
async function transferirCore(
  supabaseUrl: string,
  authHeader: string,
  meetingId: string,
  toId: string,
): Promise<string | null> {
  try {
    const resp = await fetch(`${supabaseUrl}/functions/v1/core-transfer-meeting`, {
      method: "POST",
      headers: { Authorization: authHeader, "Content-Type": "application/json" },
      body: JSON.stringify({ meeting_id: meetingId, new_consultant_user_id: toId }),
    });
    if (resp.ok) return null;
    const body = await resp.json().catch(() => ({}));
    return body?.error ?? `Falha ao transferir (HTTP ${resp.status}).`;
  } catch (err) {
    return `Falha ao transferir: ${String(err)}`;
  }
}

interface ContextoVanguard {
  supabaseUrl: string;
  serviceKey: string;
  de: Pessoa;
  para: Pessoa;
  gestores: GestorConsultoria[];
  token: () => Promise<string>;
}

/**
 * Vanguard: troca o convidado no evento (mesmo Meet) e o consultant_id da
 * sessão. Mesma ordem da core-transfer-meeting: primeiro o Google; se o
 * UPDATE falhar, desfaz o PATCH. Devolve a mensagem de erro, ou null.
 */
async function transferirVanguard(
  admin: SupabaseClient,
  ctx: ContextoVanguard,
  r: Reuniao,
): Promise<string | null> {
  const eventUrl = r.google_calendar_event_id
    ? `https://www.googleapis.com/calendar/v3/calendars/primary/events/${
      encodeURIComponent(r.google_calendar_event_id)
    }`
    : null;
  let originais: EventAttendee[] | null = null;
  let recriar = false;

  try {
    if (eventUrl) {
      const accessToken = await ctx.token();
      const getResp = await fetch(eventUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
      const event = getResp.ok ? await getResp.json() : null;
      if (getResp.status === 404 || getResp.status === 410 || event?.status === "cancelled") {
        recriar = true;
      } else if (!getResp.ok) {
        return `Falha ao ler o evento no Google (HTTP ${getResp.status}).`;
      } else {
        originais = (event.attendees ?? []) as EventAttendee[];
        const attendees = withGestores(
          swapEventAttendee(originais, ctx.de.email, {
            email: ctx.para.email!,
            displayName: ctx.para.full_name ?? undefined,
          }),
          ctx.gestores,
        );
        const description = replaceConsultorLine(event.description, ctx.para.full_name ?? ctx.para.email!);
        const patchResp = await fetch(`${eventUrl}?sendUpdates=all`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ attendees, description }),
        });
        if (!patchResp.ok) {
          return `Falha ao atualizar o convite no Google (HTTP ${patchResp.status}).`;
        }
      }
    }

    // Só troca se a sessão ainda é de quem está transferindo (alguém pode ter
    // mexido nela entre a prévia e agora).
    const update: Record<string, unknown> = {
      consultant_id: ctx.para.id,
      updated_at: new Date().toISOString(),
    };
    if (recriar) update.google_calendar_event_id = null;
    const { data: atualizadas, error } = await admin
      .from("consulting_sessions")
      .update(update)
      .eq("id", r.id)
      .eq("consultant_id", ctx.de.id)
      .select("id");
    if (error || !atualizadas?.length) {
      if (originais && eventUrl) {
        await fetch(`${eventUrl}?sendUpdates=all`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${await ctx.token()}`, "Content-Type": "application/json" },
          body: JSON.stringify({ attendees: originais }),
        }).catch(() => {});
      }
      return error ? `Falha ao atualizar a sessão: ${error.message}` : "A sessão mudou desde a prévia.";
    }

    // Evento tinha sumido do Google: recria (link novo) já com o novo consultor e os gestores.
    if (recriar) {
      const resp = await fetch(`${ctx.supabaseUrl}/functions/v1/create-calendar-event`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ctx.serviceKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: r.id }),
      });
      if (!resp.ok) {
        log.warn("recreate_failed", { sessionId: r.id, status: resp.status });
        return "Transferida, mas o convite do Google não foi recriado — gere de novo pela agenda.";
      }
    }
    return null;
  } catch (err) {
    log.error("vanguard_transfer_failed", { sessionId: r.id, error: String(err) });
    return `Falha ao transferir: ${String(err)}`;
  }
}

function replaceResponsavelLine(description: string | null | undefined, newName: string): string | null {
  const comConsultor = replaceConsultorLine(description, newName);
  if (!comConsultor) return comConsultor ?? null;
  return comConsultor.replace(/^Responsável: .*$/m, `Responsável: ${newName}`);
}

async function transferirAcademia(
  admin: SupabaseClient,
  ctx: ContextoVanguard,
  r: Reuniao,
): Promise<string | null> {
  const eventUrl = r.google_calendar_event_id
    ? `https://www.googleapis.com/calendar/v3/calendars/primary/events/${
      encodeURIComponent(r.google_calendar_event_id)
    }`
    : null;
  let originais: EventAttendee[] | null = null;
  let recriar = !eventUrl;

  try {
    if (eventUrl) {
      const accessToken = await ctx.token();
      const getResp = await fetch(eventUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
      const event = getResp.ok ? await getResp.json() : null;
      if (getResp.status === 404 || getResp.status === 410 || event?.status === "cancelled") {
        recriar = true;
      } else if (!getResp.ok) {
        return `Falha ao ler o evento no Google (HTTP ${getResp.status}).`;
      } else {
        originais = (event.attendees ?? []) as EventAttendee[];
        const attendees = swapEventAttendee(originais, ctx.de.email, {
          email: ctx.para.email!,
          displayName: ctx.para.full_name ?? undefined,
        });
        const description = replaceResponsavelLine(event.description, ctx.para.full_name ?? ctx.para.email!);
        const patchResp = await fetch(`${eventUrl}?sendUpdates=all`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ attendees, description }),
        });
        if (!patchResp.ok) {
          return `Falha ao atualizar o convite no Google (HTTP ${patchResp.status}).`;
        }
      }
    }

    const update: Record<string, unknown> = {
      consultant_user_id: ctx.para.id,
      updated_at: new Date().toISOString(),
    };
    if (recriar) update.google_calendar_event_id = null;
    const { data: atualizadas, error } = await admin
      .schema("academia")
      .from("meetings")
      .update(update)
      .eq("id", r.id)
      .eq("consultant_user_id", ctx.de.id)
      .select("id");
    if (error || !atualizadas?.length) {
      if (originais && eventUrl) {
        await fetch(`${eventUrl}?sendUpdates=all`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${await ctx.token()}`, "Content-Type": "application/json" },
          body: JSON.stringify({ attendees: originais }),
        }).catch(() => {});
      }
      return error ? `Falha ao atualizar a reunião: ${error.message}` : "A reunião mudou desde a prévia.";
    }

    if (recriar) {
      const resp = await fetch(`${ctx.supabaseUrl}/functions/v1/academia-create-meeting`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ctx.serviceKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ meeting_id: r.id }),
      });
      if (!resp.ok) {
        log.warn("academia_recreate_failed", { meetingId: r.id, status: resp.status });
        return "Transferida, mas o convite do Google não foi recriado — gere de novo pela agenda da Academia.";
      }
    }
    return null;
  } catch (err) {
    log.error("academia_transfer_failed", { meetingId: r.id, error: String(err) });
    return `Falha ao transferir: ${String(err)}`;
  }
}
