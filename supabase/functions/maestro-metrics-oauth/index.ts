/**
 * maestro-metrics-oauth
 *
 * OAuth das plataformas de mídia da aba Maestro › Métricas.
 *
 *   POST { provider, origin }   → { auth_url }   (chamado pelo SPA, com JWT)
 *   GET  ?code&state            → troca o código por tokens, descobre as
 *                                 contas/propriedades, grava a conexão e
 *                                 redireciona para `${origin}/maestro/metricas/callback`.
 *
 * Plataformas:
 *   meta       — Meta Business (Marketing API). Token de longa duração (60 dias).
 *   google_ads — Google Ads API. Refresh token (acesso offline).
 *   ga4        — Google Analytics Data/Admin API. Refresh token.
 *
 * O aviso de SSO fica no front: a pessoa precisa entrar com a conta que
 * administra o Business Suite / Workspace da empresa. Aqui, se a autorização
 * não enxergar nenhuma conta de anúncios ou propriedade, a conexão nasce com
 * status `needs_account` e a UI explica que foi a conta errada.
 *
 * Segredos (supabase secrets): META_APP_ID, META_APP_SECRET,
 * METRICS_GOOGLE_CLIENT_ID, METRICS_GOOGLE_CLIENT_SECRET,
 * GOOGLE_ADS_DEVELOPER_TOKEN (só para listar/ler o Google Ads).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  type Provider,
  PROVIDERS,
  discoverAccounts,
  isProvider,
  META_GRAPH,
} from "../_shared/maestro-metrics.ts";

const FN = "maestro-metrics-oauth";
const log = createLogger(FN);

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/maestro-metrics-oauth`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildAuthUrl(provider: Provider, state: string): string | null {
  if (provider === "meta") {
    const appId = Deno.env.get("META_APP_ID");
    if (!appId) return null;
    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: "ads_read,business_management,read_insights",
      state,
    });
    return `https://www.facebook.com/${META_GRAPH}/dialog/oauth?${params}`;
  }
  const clientId = Deno.env.get("METRICS_GOOGLE_CLIENT_ID");
  if (!clientId) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: PROVIDERS[provider].googleScope!,
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

type Tokens = {
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  scopes: string | null;
};

async function exchangeCode(provider: Provider, code: string): Promise<Tokens> {
  if (provider === "meta") {
    const appId = Deno.env.get("META_APP_ID")!;
    const secret = Deno.env.get("META_APP_SECRET")!;
    const short = await fetch(
      `https://graph.facebook.com/${META_GRAPH}/oauth/access_token?` +
        new URLSearchParams({ client_id: appId, client_secret: secret, redirect_uri: REDIRECT_URI, code }),
    );
    if (!short.ok) throw new Error(`meta token: ${await short.text()}`);
    const shortTok = (await short.json()) as { access_token: string };
    // Token de longa duração (~60 dias): o de curta expira em 1-2h.
    const long = await fetch(
      `https://graph.facebook.com/${META_GRAPH}/oauth/access_token?` +
        new URLSearchParams({
          grant_type: "fb_exchange_token",
          client_id: appId,
          client_secret: secret,
          fb_exchange_token: shortTok.access_token,
        }),
    );
    const longTok = long.ok
      ? ((await long.json()) as { access_token: string; expires_in?: number })
      : { access_token: shortTok.access_token, expires_in: 3600 };
    const expiresAt = longTok.expires_in
      ? new Date(Date.now() + longTok.expires_in * 1000).toISOString()
      : new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString();
    return { access_token: longTok.access_token, refresh_token: null, expires_at: expiresAt, scopes: "ads_read,business_management,read_insights" };
  }

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: Deno.env.get("METRICS_GOOGLE_CLIENT_ID")!,
      client_secret: Deno.env.get("METRICS_GOOGLE_CLIENT_SECRET")!,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });
  if (!resp.ok) throw new Error(`google token: ${await resp.text()}`);
  const tok = (await resp.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };
  return {
    access_token: tok.access_token,
    refresh_token: tok.refresh_token ?? null,
    expires_at: new Date(Date.now() + (tok.expires_in ?? 3600) * 1000).toISOString(),
    scopes: tok.scope ?? null,
  };
}

/** Quem autorizou: e-mail/nome, para a UI mostrar "conectado como…". */
async function fetchIdentity(provider: Provider, accessToken: string): Promise<Record<string, string>> {
  try {
    if (provider === "meta") {
      const r = await fetch(`https://graph.facebook.com/${META_GRAPH}/me?fields=id,name&access_token=${accessToken}`);
      const j = (await r.json()) as { id?: string; name?: string };
      return { id: j.id ?? "", name: j.name ?? "" };
    }
    const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const j = (await r.json()) as { email?: string; name?: string; hd?: string };
    return { email: j.email ?? "", name: j.name ?? "", domain: j.hd ?? "" };
  } catch {
    return {};
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();

  // ── 1. SPA pede a URL de autorização ────────────────────────────────────
  if (req.method === "POST") {
    try {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader?.startsWith("Bearer ")) return json({ error: "Não autorizado" }, 401);
      const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error } = await userClient.auth.getUser();
      if (error || !user) return json({ error: "Não autorizado" }, 401);

      const body = (await req.json().catch(() => ({}))) as {
        provider?: string;
        origin?: string;
        companyId?: string | null;
      };
      if (!isProvider(body.provider)) return json({ error: "Plataforma inválida." }, 400);
      const origin = typeof body.origin === "string" && /^https?:\/\//.test(body.origin)
        ? body.origin
        : "https://brllabs.com.br";

      const state = btoa(JSON.stringify({
        uid: user.id,
        provider: body.provider,
        origin,
        companyId: typeof body.companyId === "string" ? body.companyId : null,
        nonce: crypto.randomUUID(),
      }));
      const authUrl = buildAuthUrl(body.provider, state);
      if (!authUrl) {
        return json({ error: `A integração com ${PROVIDERS[body.provider].label} ainda não foi configurada pela BRL Labs.` }, 503);
      }
      log.info("auth_url", { provider: body.provider, userId: user.id });
      return json({ auth_url: authUrl });
    } catch (err) {
      captureError(err, { fn: FN, operation: "start" });
      log.error("start_failed", { error: String(err) });
      await flush();
      return json({ error: "Erro interno. Tente novamente." }, 500);
    }
  }

  // ── 2. Callback da plataforma ───────────────────────────────────────────
  if (req.method === "GET") {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const stateRaw = url.searchParams.get("state");
    const oauthError = url.searchParams.get("error") ?? url.searchParams.get("error_reason");

    let state: { uid?: string; provider?: string; origin?: string; companyId?: string | null } = {};
    try {
      state = JSON.parse(atob(stateRaw ?? ""));
    } catch {
      /* state inválido: cai no erro abaixo */
    }
    const origin = state.origin && /^https?:\/\//.test(state.origin) ? state.origin : "https://brllabs.com.br";
    const provider = isProvider(state.provider) ? state.provider : null;

    const redirect = (status: "success" | "error", message: string) => {
      const target = new URL(`${origin}/maestro/metricas/callback`);
      target.searchParams.set("status", status);
      target.searchParams.set("message", message);
      if (provider) target.searchParams.set("provider", provider);
      return new Response(null, { status: 302, headers: { Location: target.toString() } });
    };

    if (oauthError) return redirect("error", "Autorização cancelada na plataforma.");
    if (!code || !state.uid || !provider) return redirect("error", "Retorno inválido da plataforma.");

    try {
      const tokens = await exchangeCode(provider, code);
      const identity = await fetchIdentity(provider, tokens.access_token);
      const accounts = await discoverAccounts(provider, tokens.access_token);

      const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
        db: { schema: "maestro" },
      });

      const single = accounts.length === 1 ? accounts[0] : null;
      const status = accounts.length === 0 ? "needs_account" : single ? "connected" : "needs_account";
      const { data: conn, error: upErr } = await admin
        .from("metric_connections")
        .upsert(
          {
            user_id: state.uid,
            company_id: state.companyId ?? null,
            provider,
            identity,
            account_options: accounts,
            account_id: single?.id ?? null,
            account_name: single?.name ?? null,
            status,
            last_error: accounts.length === 0
              ? `A conta autorizada não enxerga nenhuma ${PROVIDERS[provider].accountNoun}. Entre com a conta da empresa.`
              : null,
          },
          { onConflict: "user_id,provider" },
        )
        .select("id")
        .single();
      if (upErr || !conn) throw new Error(`salvar conexão: ${upErr?.message}`);

      const { error: secErr } = await admin.from("metric_connection_secrets").upsert({
        connection_id: conn.id,
        access_token: tokens.access_token,
        // Reautorização do Google sem `prompt=consent` não devolve refresh
        // token: mantém o que já havia.
        ...(tokens.refresh_token ? { refresh_token: tokens.refresh_token } : {}),
        expires_at: tokens.expires_at,
        scopes: tokens.scopes,
        updated_at: new Date().toISOString(),
      });
      if (secErr) throw new Error(`salvar token: ${secErr.message}`);

      log.info("connected", { provider, userId: state.uid, accounts: accounts.length, durationMs: performance.now() - t0 });
      if (accounts.length === 0) {
        return redirect(
          "error",
          `Conectou, mas essa conta não tem acesso a nenhuma ${PROVIDERS[provider].accountNoun}. Saia da plataforma e entre com a conta da empresa.`,
        );
      }
      return redirect("success", single ? `${PROVIDERS[provider].label} conectado: ${single.name}.` : `${PROVIDERS[provider].label} conectado. Escolha a conta no Maestro.`);
    } catch (err) {
      captureError(err, { fn: FN, operation: "callback", extra: { provider } });
      log.error("callback_failed", { provider, error: String(err) });
      await flush();
      return redirect("error", "Não foi possível concluir a conexão. Tente de novo.");
    }
  }

  return json({ error: "Método não suportado" }, 405);
});
