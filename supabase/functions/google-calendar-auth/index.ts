import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "google-calendar-auth";
const log = createLogger(FN);

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/google-calendar-auth`;

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);

  // ── Step 1: Generate OAuth URL (POST from frontend) ──
  if (req.method === "POST") {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Origem do frontend (passada no body) é encodada no `state` pra que o
    // GET callback saiba pra qual URL redirecionar — Supabase Functions
    // gateway força text/plain em respostas HTML, então a UI de "conectado"
    // precisa rodar dentro do SPA, não na Function.
    let appOrigin = "https://brllabs.com.br";
    try {
      const body = (await req.json().catch(() => ({}))) as { origin?: string };
      if (body.origin && typeof body.origin === "string") {
        appOrigin = body.origin;
      }
    } catch (_e) {
      /* body opcional */
    }

    // Build Google OAuth URL with state = base64({uid, origin}).
    // `hd` is a belt-and-suspenders alongside the OAuth consent screen's
    // "Internal" user-type setting in the Cloud Console — it tells Google
    // to short-circuit the consent flow if the signed-in account isn't on
    // the Workspace domain `brleducacao.com.br`.
    const statePayload = btoa(
      JSON.stringify({ uid: user.id, origin: appOrigin }),
    );
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/calendar.events",
      access_type: "offline",
      prompt: "consent",
      hd: "brleducacao.com.br",
      state: statePayload,
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

    return new Response(JSON.stringify({ auth_url: authUrl }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ── Step 2: Handle Google OAuth callback (GET redirect) ──
  if (req.method === "GET") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    // Decoda state: base64(JSON({uid, origin})) — formato novo. Fallback
    // pro formato antigo (state = user.id direto) pra não quebrar popups
    // mid-flow no momento do deploy.
    let userId: string | null = null;
    let appOrigin = "https://brllabs.com.br";
    if (state) {
      try {
        const decoded = JSON.parse(atob(state)) as {
          uid?: string;
          origin?: string;
        };
        if (decoded.uid) userId = decoded.uid;
        if (decoded.origin) appOrigin = decoded.origin;
      } catch (_e) {
        userId = state;
      }
    }

    const redirectTo = (status: "success" | "error", message: string) => {
      const target = new URL(`${appOrigin}/google-callback`);
      target.searchParams.set("status", status);
      target.searchParams.set("message", message);
      return new Response(null, {
        status: 302,
        headers: { Location: target.toString() },
      });
    };

    if (error) {
      return redirectTo("error", "Autorização cancelada.");
    }
    if (!code || !userId) {
      return redirectTo("error", "Parâmetros inválidos.");
    }

    try {
      // Exchange code for tokens
      const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: REDIRECT_URI,
          grant_type: "authorization_code",
        }),
      });

      if (!tokenResp.ok) {
        const errText = await tokenResp.text();
        log.error("token_exchange_failed", { error: errText });
        return redirectTo("error", "Erro ao trocar código por token.");
      }

      const tokens = await tokenResp.json();
      const refreshToken = tokens.refresh_token;
      const accessToken = tokens.access_token;

      if (!refreshToken) {
        log.error("no_refresh_token", { tokensKeys: Object.keys(tokens) });
        return redirectTo(
          "error",
          "Nenhum refresh token recebido. Tente revogar o acesso e reconectar.",
        );
      }

      // Get user's primary calendar ID (email)
      const calendarResp = await fetch(
        "https://www.googleapis.com/calendar/v3/calendars/primary",
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );

      let calendarId = "primary";
      if (calendarResp.ok) {
        const calendarData = await calendarResp.json();
        calendarId = calendarData.id || "primary";
      }

      // Save refresh token to staff_profiles
      const adminClient = createClient(
        SUPABASE_URL,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );

      // `.select()` no UPDATE para saber QUANTAS linhas casaram.
      //
      // Sem ele esta gravação falha em silêncio: no PostgREST um UPDATE que
      // não casa nenhuma linha NÃO devolve erro, então `updateError` vinha
      // null, a função redirecionava com "conectado com sucesso" e nada era
      // salvo. Acontece com quem ainda não tem linha em `staff_profiles` —
      // ela nasce do trigger `on_v2_staff_role_assigned`, que só dispara
      // quando a pessoa recebe um papel interno. O sintoma chegava longe
      // daqui: a pessoa não aparecia como elegível em produto nenhum, tendo
      // autorizado a conta Google e visto a mensagem de sucesso.
      const { data: updated, error: updateError } = await adminClient
        .from("staff_profiles")
        .update({
          google_refresh_token: refreshToken,
          google_calendar_id: calendarId,
          google_calendar_connected: true,
        })
        .eq("id", userId)
        .select("id");

      if (updateError) {
        log.error("save_token_failed", { error: String(updateError) });
        return redirectTo("error", "Erro ao salvar token no banco.");
      }

      // NÃO criamos a linha aqui de propósito: `staff_profiles` é o que
      // define quem é equipe interna, e inserir por este caminho faria
      // qualquer usuário virar staff só por autorizar o Google.
      if (!updated || updated.length === 0) {
        log.error("save_token_no_staff_profile", { userId });
        return redirectTo(
          "error",
          "Sua conta ainda não tem perfil de equipe. Peça a um admin para " +
            "definir seu papel (ex.: Consultor) e conecte novamente.",
        );
      }

      log.info("success", { userId });
      return redirectTo(
        "success",
        "Google Calendar conectado com sucesso!",
      );
    } catch (err) {
      captureError(err, { fn: FN, operation: "oauth_callback" });
      log.error("oauth_callback_error", { error: String(err) });
      await flush();
      return redirectTo("error", "Erro interno ao processar autorização.");
    }
  }

  return new Response(JSON.stringify({ error: "Method not allowed" }), {
    status: 405,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
