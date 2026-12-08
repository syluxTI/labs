import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { checkPassword } from "../_shared/password.ts";

const FN = "reset-password";
const log = createLogger(FN);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(body: unknown, status: number) {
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
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Não autorizado" }, 401);
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !caller) {
      return jsonResponse({ error: "Token inválido" }, 401);
    }

    const { userId, password } = await req.json();

    // Input validation
    if (!userId || !UUID_RE.test(userId)) {
      return jsonResponse({ error: "ID de usuário inválido" }, 400);
    }

    const passwordError = await checkPassword(password);
    if (passwordError) {
      return jsonResponse({ error: passwordError }, 400);
    }

    // Authorization: admin can reset anyone. CS can reset the password of any
    // user who is NOT internal staff (clients, event sign-ups, orphan
    // accounts) — same rule as update-user-email: the Hub "Usuários" tab lets
    // the CS edit client accounts like the admin, and the portfolio no longer
    // limits it. Staff accounts stay admin-only so a CS can't take over a
    // colleague's (or an admin's) login.
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
      _user_id: caller.id,
      _role: "admin",
    });

    if (!isAdmin) {
      const { data: isCs } = await supabaseAdmin.rpc("has_role", {
        _user_id: caller.id,
        _role: "cs",
      });
      if (!isCs) return jsonResponse({ error: "Acesso negado" }, 403);

      const { data: targetIsStaff } = await supabaseAdmin.rpc("is_internal_staff", {
        _user_id: userId,
      });
      if (targetIsStaff) return jsonResponse({ error: "Acesso negado" }, 403);
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password,
    });

    if (error) {
      log.error("password_reset_failed", { error: String(error), userId, durationMs: performance.now() - t0 });
      return jsonResponse({ error: "Não foi possível redefinir a senha. Tente novamente." }, 400);
    }

    log.info("success", { userId, callerId: caller.id, durationMs: performance.now() - t0 });
    return jsonResponse({ success: true }, 200);
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return jsonResponse({ error: "Erro interno. Tente novamente." }, 500);
  }
});
