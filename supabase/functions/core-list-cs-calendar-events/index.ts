/**
 * core-list-cs-calendar-events
 *
 * Lê eventos do Google Calendar das contas CS whitelisted pra exibir
 * read-only dentro da agenda do CORE. Feature display-only:
 *   - NÃO impacta `compute_host_availability` (slots de booking ficam
 *     livres mesmo se houver evento GCal sobreposto).
 *   - Bloqueio de horário continua via `consultant_blocked_times` + UI
 *     manual no `BlockTimeDialog`.
 *
 * Auth: caller precisa passar `is_internal_staff` (admin/director/cs/consultant).
 *
 * Payload: { from_iso: string, to_iso: string, user_ids?: string[], roles?: string[] }
 *   - from_iso/to_iso: range de busca (ISO 8601). Recomendado 1 mês.
 *   - user_ids: filtra para subset; omitido = todos os conectados dos `roles`.
 *   - roles: papéis cujos calendários listar; default ["cs"] (agenda do CORE).
 *     A agenda do Vanguard passa ["consultant"] pra exibir os eventos dos
 *     consultores. Resolve sobre `shared.user_roles_v2` (produto vanguard).
 *
 * Retorno: {
 *   users: [{
 *     user_id, email, full_name, connected,
 *     events: [{ id, summary, description?, start, end, htmlLink?, status, all_day }]
 *   }]
 * }
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "core-list-cs-calendar-events";
const log = createLogger(FN);

// Hoje TODOS os CS que conectam o Google Calendar viram fonte de eventos
// pra agenda compartilhada do CORE. A whitelist hardcoded original (Rafa,
// Kamila, Juliano) foi removida em favor de "qualquer CS com
// staff_profiles.google_calendar_connected = true".

interface ListPayload {
  from_iso: string;
  to_iso: string;
  user_ids?: string[];
  roles?: string[];
}

interface GCalEventTime {
  dateTime?: string;
  date?: string;
  timeZone?: string;
}

interface GCalEvent {
  id: string;
  summary?: string;
  description?: string;
  start: GCalEventTime;
  end: GCalEventTime;
  htmlLink?: string;
  status?: string;
  hangoutLink?: string;
}

interface UserEventsResult {
  user_id: string;
  email: string;
  full_name: string | null;
  connected: boolean;
  events: Array<{
    id: string;
    summary: string;
    description: string | null;
    start: string; // ISO
    end: string;   // ISO
    all_day: boolean;
    html_link: string | null;
    status: string;
  }>;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function refreshAccessToken(refreshToken: string): Promise<string | null> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID")!;
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
  try {
    const resp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      log.warn("user_token_refresh_failed", { status: resp.status, body: errText.slice(0, 200) });
      return null;
    }
    const data = await resp.json();
    return data.access_token ?? null;
  } catch (e) {
    log.warn("user_token_refresh_throw", { error: String(e) });
    return null;
  }
}

async function listEventsForUser(
  accessToken: string,
  fromIso: string,
  toIso: string,
): Promise<GCalEvent[] | null> {
  const params = new URLSearchParams({
    timeMin: fromIso,
    timeMax: toIso,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "2500",
  });
  try {
    const resp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!resp.ok) {
      const errText = await resp.text();
      log.warn("gcal_events_list_failed", { status: resp.status, body: errText.slice(0, 200) });
      return null;
    }
    const data = await resp.json();
    return (data.items ?? []) as GCalEvent[];
  } catch (e) {
    log.warn("gcal_events_list_throw", { error: String(e) });
    return null;
  }
}

function normalizeEvent(e: GCalEvent): UserEventsResult["events"][number] {
  const isAllDay = !!e.start.date && !e.start.dateTime;
  const startIso = e.start.dateTime ?? e.start.date ?? "";
  const endIso = e.end.dateTime ?? e.end.date ?? "";
  return {
    id: e.id,
    summary: e.summary ?? "(sem título)",
    description: e.description ?? null,
    start: startIso,
    end: endIso,
    all_day: isAllDay,
    html_link: e.htmlLink ?? null,
    status: e.status ?? "confirmed",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) {
      return jsonResponse({ error: "Invalid token" }, 401);
    }
    const callerId = userRes.user.id;

    const { data: isStaff } = await admin.rpc("is_internal_staff", { _user_id: callerId });
    if (isStaff !== true) {
      return jsonResponse({ error: "Apenas staff pode acessar a agenda CS." }, 403);
    }

    const payload = (await req.json()) as ListPayload;
    if (!payload.from_iso || !payload.to_iso) {
      return jsonResponse({ error: "from_iso e to_iso são obrigatórios." }, 400);
    }

    // Resolve TODOS os usuários dos `roles` conectados ao Google Calendar.
    // Default ["cs"] (agenda do CORE); o Vanguard passa ["consultant"].
    const roles = Array.isArray(payload.roles) && payload.roles.length > 0
      ? payload.roles
      : ["cs"];
    // Na v2 'director' colapsa em 'admin'.
    const rolesV2 = Array.from(
      new Set(roles.map((r) => (r === "director" ? "admin" : r))),
    );
    const { data: csRoles, error: rolesErr } = await admin
      .schema("shared")
      .from("user_roles_v2")
      .select("user_id")
      .eq("product", "vanguard")
      .in("role", rolesV2);
    if (rolesErr) {
      return jsonResponse({ error: `user_roles_v2: ${rolesErr.message}` }, 500);
    }
    const csIds = Array.from(
      new Set((csRoles ?? []).map((r) => r.user_id as string)),
    );
    if (csIds.length === 0) {
      return jsonResponse({ users: [] });
    }

    // 2) Filtra pelos que têm google_calendar_connected = true
    const { data: connectedStaff } = await admin
      .from("staff_profiles")
      .select("id")
      .in("id", csIds)
      .eq("google_calendar_connected", true);
    const connectedIds = new Set(
      (connectedStaff ?? []).map((s) => s.id as string),
    );
    const csIdsConnected = csIds.filter((id) => connectedIds.has(id));
    if (csIdsConnected.length === 0) {
      return jsonResponse({ users: [] });
    }

    // 3) Resolve profile info pra response
    const { data: profiles, error: profileErr } = await admin
      .schema("shared")
      .from("profiles")
      .select("id, email, full_name")
      .in("id", csIdsConnected);
    if (profileErr) {
      return jsonResponse({ error: `profiles: ${profileErr.message}` }, 500);
    }
    const allConnected = (profiles ?? []) as Array<{
      id: string;
      email: string;
      full_name: string | null;
    }>;

    // Optional filter por user_ids vindo do frontend
    const targets = payload.user_ids && payload.user_ids.length > 0
      ? allConnected.filter((p) => payload.user_ids!.includes(p.id))
      : allConnected;

    if (targets.length === 0) {
      return jsonResponse({ users: [] });
    }

    // Fetch tokens em batch
    const { data: staffRows } = await admin
      .from("staff_profiles")
      .select("id, google_refresh_token, google_calendar_connected")
      .in("id", targets.map((t) => t.id));
    const tokenByUserId = new Map<string, string | null>();
    for (const row of (staffRows ?? []) as Array<{
      id: string;
      google_refresh_token: string | null;
      google_calendar_connected: boolean | null;
    }>) {
      tokenByUserId.set(row.id, row.google_calendar_connected ? row.google_refresh_token : null);
    }

    // Fan-out: para cada target, refresh + list em paralelo
    const results = await Promise.all(
      targets.map(async (t): Promise<UserEventsResult> => {
        const refreshToken = tokenByUserId.get(t.id) ?? null;
        if (!refreshToken) {
          return {
            user_id: t.id,
            email: t.email,
            full_name: t.full_name,
            connected: false,
            events: [],
          };
        }
        const accessToken = await refreshAccessToken(refreshToken);
        if (!accessToken) {
          return {
            user_id: t.id,
            email: t.email,
            full_name: t.full_name,
            connected: false,
            events: [],
          };
        }
        const rawEvents = await listEventsForUser(accessToken, payload.from_iso, payload.to_iso);
        if (rawEvents === null) {
          return {
            user_id: t.id,
            email: t.email,
            full_name: t.full_name,
            connected: true,
            events: [],
          };
        }
        return {
          user_id: t.id,
          email: t.email,
          full_name: t.full_name,
          connected: true,
          events: rawEvents
            .filter((e) => e.status !== "cancelled")
            .map(normalizeEvent),
        };
      }),
    );

    log.info("success", {
      callerId,
      durationMs: performance.now() - t0,
      targets: targets.length,
      totalEvents: results.reduce((acc, r) => acc + r.events.length, 0),
    });
    return jsonResponse({ users: results });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(err), durationMs: performance.now() - t0 });
    await flush();
    return jsonResponse({ error: "Erro interno ao listar eventos GCal." }, 500);
  }
});
