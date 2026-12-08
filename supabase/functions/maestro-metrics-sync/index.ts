import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  type AccountOption,
  META_REFRESH_WINDOW_MS,
  type Provider,
  PROVIDERS,
  readSnapshot,
  refreshGoogleToken,
  refreshMetaToken,
} from "../_shared/maestro-metrics.ts";

const FN = "maestro-metrics-sync";
const log = createLogger(FN);
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("MAESTRO_METRICS_CRON_SECRET");
const CRON_DAYS = 30;
const CRON_MAX_CONNECTIONS = 200;
type AdminClient = { from: (table: string) => any };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type ConnectionRow = {
  id: string;
  user_id: string;
  provider: Provider;
  account_id: string | null;
  account_name: string | null;
  account_options: AccountOption[] | null;
  status: string;
};

type SyncOutcome =
  | { ok: true; snapshot: unknown }
  | { ok: false; status: number; code: "expired" | "provider" | "needs_account" | "internal"; error: string; detail?: string };

function pickAccount(conn: ConnectionRow, accountId?: string): AccountOption | undefined {
  const options = conn.account_options ?? [];
  if (accountId) return options.find((o) => o.id === accountId);
  if (conn.account_id) {
    return {
      id: conn.account_id,
      name: conn.account_name ?? conn.account_id,
      currency: options.find((o) => o.id === conn.account_id)?.currency,
    };
  }
  return options.length === 1 ? options[0] : undefined;
}

async function markExpired(admin: AdminClient, connId: string, message: string) {
  await admin.from("metric_connections").update({ status: "expired", last_error: message }).eq("id", connId);
}

async function resolveAccessToken(admin: AdminClient, conn: ConnectionRow): Promise<{ token: string } | { error: SyncOutcome }> {
  const { data: secret } = await admin
    .from("metric_connection_secrets")
    .select("access_token, refresh_token, expires_at")
    .eq("connection_id", conn.id)
    .maybeSingle();
  if (!secret?.access_token) {
    await markExpired(admin, conn.id, "Sem token. Reconecte.");
    return { error: { ok: false, status: 409, code: "expired", error: "A conexão expirou. Reconecte a plataforma." } };
  }

  const accessToken = secret.access_token as string;
  const expiresAt = secret.expires_at ? new Date(secret.expires_at as string).getTime() : 0;
  const remaining = expiresAt ? expiresAt - Date.now() : Infinity;

  const persist = async (fresh: { access_token: string; expires_at: string }) => {
    await admin
      .from("metric_connection_secrets")
      .update({ access_token: fresh.access_token, expires_at: fresh.expires_at, updated_at: new Date().toISOString() })
      .eq("connection_id", conn.id);
  };

  if (conn.provider === "meta") {
    if (remaining > META_REFRESH_WINDOW_MS) return { token: accessToken };
    try {
      const fresh = await refreshMetaToken(accessToken);
      await persist(fresh);
      log.info("meta_token_refreshed", { connectionId: conn.id });
      return { token: fresh.access_token };
    } catch (err) {
      log.warn("meta_refresh_failed", { connectionId: conn.id, error: String(err).slice(0, 300) });
      if (remaining > 120_000) return { token: accessToken };
      await markExpired(admin, conn.id, "Token vencido. Reconecte.");
      return { error: { ok: false, status: 409, code: "expired", error: "A autorização venceu. Reconecte a plataforma." } };
    }
  }

  if (remaining > 120_000) return { token: accessToken };
  if (!secret.refresh_token) {
    await markExpired(admin, conn.id, "Token vencido. Reconecte.");
    return { error: { ok: false, status: 409, code: "expired", error: "A autorização venceu. Reconecte a plataforma." } };
  }
  const fresh = await refreshGoogleToken(secret.refresh_token as string);
  await persist(fresh);
  return { token: fresh.access_token };
}

async function syncConnection(admin: AdminClient, conn: ConnectionRow, chosen: AccountOption, days: number): Promise<SyncOutcome> {
  const resolved = await resolveAccessToken(admin, conn);
  if ("error" in resolved) return resolved.error;

  let snapshot;
  try {
    snapshot = await readSnapshot(conn.provider, resolved.token, chosen, days);
  } catch (err) {
    const msg = String((err as Error)?.message ?? err);
    const expired = /401|invalid_grant|OAuthException|Error validating access token|UNAUTHENTICATED/i.test(msg);
    await admin
      .from("metric_connections")
      .update({ status: expired ? "expired" : "error", last_error: msg.slice(0, 500) })
      .eq("id", conn.id);
    log.warn("read_failed", { provider: conn.provider, connectionId: conn.id, expired, error: msg.slice(0, 300) });
    return {
      ok: false,
      status: expired ? 409 : 502,
      code: expired ? "expired" : "provider",
      error: expired ? "A autorização venceu. Reconecte a plataforma." : "A plataforma não respondeu. Tente de novo em instantes.",
      detail: msg.slice(0, 300),
    };
  }

  const { error: snapErr } = await admin.from("metric_snapshots").insert({
    connection_id: conn.id,
    period_start: snapshot.period.start,
    period_end: snapshot.period.end,
    data: snapshot,
  });
  if (snapErr) throw new Error(`salvar snapshot: ${snapErr.message}`);

  await admin
    .from("metric_connections")
    .update({
      account_id: chosen.id,
      account_name: chosen.name,
      status: "connected",
      last_error: null,
      last_sync_at: new Date().toISOString(),
    })
    .eq("id", conn.id);

  return { ok: true, snapshot };
}

async function runCron(admin: AdminClient, t0: number): Promise<Response> {
  const { data, error } = await admin
    .from("metric_connections")
    .select("id, user_id, provider, account_id, account_name, account_options, status")
    .eq("status", "connected")
    .not("account_id", "is", null)
    .order("last_sync_at", { ascending: true, nullsFirst: true })
    .limit(CRON_MAX_CONNECTIONS);
  if (error) return json({ error: error.message }, 500);

  const summary = { total: 0, synced: 0, expired: 0, failed: 0 };
  for (const conn of (data ?? []) as ConnectionRow[]) {
    summary.total += 1;
    const chosen = pickAccount(conn);
    if (!chosen) continue;
    try {
      const out = await syncConnection(admin, conn, chosen, CRON_DAYS);
      if (out.ok) summary.synced += 1;
      else if (out.code === "expired") summary.expired += 1;
      else summary.failed += 1;
    } catch (err) {
      summary.failed += 1;
      captureError(err, { fn: FN, operation: "cron", extra: { connectionId: conn.id } });
      log.error("cron_connection_failed", { connectionId: conn.id, error: String(err).slice(0, 300) });
    }
  }
  log.info("cron_done", { ...summary, durationMs: performance.now() - t0 });
  await flush();
  return json(summary);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);
    const bearer = authHeader.slice("Bearer ".length).trim();

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { db: { schema: "maestro" } });

    if (bearer === SERVICE_ROLE_KEY || (!!CRON_SECRET && bearer === CRON_SECRET)) {
      return await runCron(admin, t0);
    }

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "maestro" },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Não autorizado" }, 401);

    const body = (await req.json().catch(() => ({}))) as {
      connectionId?: string;
      accountId?: string;
      days?: number;
    };
    if (!body.connectionId) return json({ error: "Conexão não informada." }, 400);
    const days = [7, 30, 90].includes(Number(body.days)) ? Number(body.days) : 30;

    const { data: conn, error: connErr } = await userClient
      .from("metric_connections")
      .select("id, user_id, provider, account_id, account_name, account_options, status")
      .eq("id", body.connectionId)
      .maybeSingle();
    if (connErr) return json({ error: connErr.message }, 400);
    if (!conn) return json({ error: "Conexão não encontrada." }, 404);

    const row = conn as ConnectionRow;
    const chosen = pickAccount(row, body.accountId);
    if (!chosen) return json({ error: `Escolha a ${PROVIDERS[row.provider].accountNoun} para importar.`, code: "needs_account" }, 400);

    const out = await syncConnection(admin, row, chosen, days);
    if (!out.ok) return json({ error: out.error, code: out.code, detail: out.detail }, out.status);

    log.info("synced", { provider: row.provider, connectionId: row.id, days, durationMs: performance.now() - t0 });
    return json({ snapshot: out.snapshot });
  } catch (err) {
    captureError(err, { fn: FN });
    log.error("unhandled", { error: String(err) });
    await flush();
    return json({ error: "Erro interno. Tente novamente." }, 500);
  }
});
