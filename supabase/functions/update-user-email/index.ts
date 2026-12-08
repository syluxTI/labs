import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "update-user-email";
const log = createLogger(FN);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

    const { userId, email } = await req.json();

    if (!userId || !UUID_RE.test(userId)) {
      return jsonResponse({ error: "ID de usuário inválido" }, 400);
    }

    if (!email || typeof email !== "string" || !EMAIL_RE.test(email)) {
      return jsonResponse({ error: "Email inválido" }, 400);
    }

    // Authorization: admin can update anyone. CS can update any user who is
    // NOT internal staff (clients, event sign-ups, orphan accounts) — the Hub
    // "Usuários" tab lets the CS edit client profiles like the admin does, and
    // the portfolio no longer limits it (clients without a CS assignment were
    // un-editable). Staff accounts stay admin-only so a CS can't change a
    // colleague's (or an admin's) login e-mail.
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

    const normalizedEmail = email.trim().toLowerCase();

    // Pre-check: auth.users has a unique index on (email) for non-SSO users
    // (users_email_partial_key). If the target email already belongs to a
    // different account, updateUserById fails with a generic 500 "Error
    // updating user", which is useless to the admin. Detect it up front and
    // return a clear message instead.
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", normalizedEmail)
      .neq("id", userId)
      .maybeSingle();
    if (existingProfile) {
      return jsonResponse(
        { error: "Este email já está em uso por outro usuário." },
        409
      );
    }

    // email_confirm: true applies the new login email immediately, skipping
    // the double-opt-in confirmation flow. This matches the admin's intent
    // when manually overriding a user's email.
    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      email: normalizedEmail,
      email_confirm: true,
    });

    if (updateErr) {
      log.error("auth_update_failed", {
        error: String(updateErr),
        userId,
        durationMs: performance.now() - t0,
      });
      // GoTrue collapses an auth.users email unique-constraint violation
      // (SQLSTATE 23505 on users_email_partial_key) into a generic
      // "Error updating user". profiles.email may be stale, so the pre-check
      // above can miss it — map the generic failure to a clear message.
      const raw = `${updateErr.message ?? ""} ${(updateErr as { code?: string }).code ?? ""}`.toLowerCase();
      const isDuplicate =
        raw.includes("duplicate") ||
        raw.includes("already") ||
        raw.includes("email_exists") ||
        raw.includes("error updating user");
      return jsonResponse(
        {
          error: isDuplicate
            ? "Este email já está em uso por outro usuário."
            : updateErr.message || "Não foi possível atualizar o email.",
        },
        isDuplicate ? 409 : 400
      );
    }

    // Keep public.profiles.email in sync with the new auth email.
    const { error: profileErr } = await supabaseAdmin
      .from("profiles")
      .update({ email: normalizedEmail })
      .eq("id", userId);

    if (profileErr) {
      log.warn("profile_email_sync_failed", {
        error: String(profileErr),
        userId,
      });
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
