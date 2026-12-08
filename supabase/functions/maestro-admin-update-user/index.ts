import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { checkPassword } from "../_shared/password.ts";

const FN = "maestro-admin-update-user";
const log = createLogger(FN);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !caller) {
      return new Response(JSON.stringify({ error: "Token inválido" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Authorize: caller must have an 'admin' row for maestro in shared.user_roles_v2.
    const { data: callerRole, error: roleErr } = await supabaseAdmin
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", caller.id)
      .eq("product", "maestro")
      .eq("role", "admin")
      .maybeSingle();

    if (roleErr || !callerRole) {
      return new Response(JSON.stringify({ error: "Acesso negado" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { userId, email, password } = await req.json();

    if (!userId || !UUID_RE.test(userId)) {
      return new Response(JSON.stringify({ error: "ID de usuário inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const updates: { email?: string; password?: string } = {};

    if (email !== undefined) {
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return new Response(JSON.stringify({ error: "Email inválido" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      updates.email = email.trim().toLowerCase();
    }

    if (password !== undefined) {
      const passwordError = await checkPassword(password, { email: updates.email ?? email });
      if (passwordError) {
        return new Response(JSON.stringify({ error: passwordError }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      updates.password = password;
    }

    if (Object.keys(updates).length === 0) {
      return new Response(JSON.stringify({ error: "Informe email e/ou senha para atualizar" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Target must be a maestro user (has a maestro row in shared.user_roles_v2).
    const { data: target, error: targetErr } = await supabaseAdmin
      .schema("shared")
      .from("user_roles_v2")
      .select("user_id")
      .eq("user_id", userId)
      .eq("product", "maestro")
      .limit(1)
      .maybeSingle();

    if (targetErr || !target) {
      return new Response(JSON.stringify({ error: "Usuário não pertence ao Maestro" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(userId, updates);

    if (updateErr) {
      log.error("update_failed", {
        error: String(updateErr),
        userId,
        fields: Object.keys(updates),
        durationMs: performance.now() - t0,
      });
      return new Response(
        JSON.stringify({ error: updateErr.message ?? "Não foi possível atualizar o usuário." }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // (removido — BRL-223 Fase 2b) O sync de email para
    // maestro.business_profiles saiu: a tabela foi quarentenada e o trigger
    // shared.sync_profile_email_from_auth (20260703140000) já mantém
    // shared.profiles.email em dia com o auth.

    log.info("success", {
      userId,
      fields: Object.keys(updates),
      durationMs: performance.now() - t0,
    });
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(JSON.stringify({ error: "Erro interno. Tente novamente." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
