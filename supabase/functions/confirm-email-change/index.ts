// BRL-202: consome o token enviado ao email ATUAL (request-email-change) e
// aplica a troca de email via admin API (email_confirm: true — o novo endereço
// não recebe link; a autorização é do dono da caixa antiga).
//
// verify_jwt = false: o link chega por email e pode ser aberto deslogado — o
// próprio token de uso único é a credencial.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "confirm-email-change";
const log = createLogger(FN);

const TOKEN_RE = /^[0-9a-f]{64}$/;

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const { token } = await req.json();
    if (!token || typeof token !== "string" || !TOKEN_RE.test(token)) {
      return jsonResponse({ error: "Link inválido." }, 400);
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const tokenHash = await sha256Hex(token);
    const { data: request } = await supabaseAdmin
      .schema("shared")
      .from("email_change_requests")
      .select("id, user_id, old_email, new_email, expires_at, confirmed_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!request) {
      return jsonResponse({ error: "Link inválido ou já utilizado." }, 404);
    }
    if (request.confirmed_at) {
      // Reabrir o link depois de confirmado não é erro para o usuário.
      return jsonResponse({ success: true, new_email: request.new_email, already_confirmed: true }, 200);
    }
    if (new Date(request.expires_at).getTime() < Date.now()) {
      return jsonResponse({ error: "Este link expirou. Peça a troca novamente." }, 410);
    }

    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(
      request.user_id,
      { email: request.new_email, email_confirm: true },
    );
    if (updateErr) {
      log.error("auth_update_failed", { error: String(updateErr), userId: request.user_id });
      const raw = `${updateErr.message ?? ""}`.toLowerCase();
      const isDuplicate =
        raw.includes("duplicate") || raw.includes("already") ||
        raw.includes("email_exists") || raw.includes("error updating user");
      return jsonResponse(
        {
          error: isDuplicate
            ? "Este email já está em uso por outro usuário."
            : "Não foi possível aplicar a troca. Tente novamente.",
        },
        isDuplicate ? 409 : 500,
      );
    }

    // profiles.email também é sincronizado pelo trigger
    // sync_profile_email_on_auth_change; o update explícito garante
    // consistência imediata mesmo se o trigger for removido.
    await supabaseAdmin
      .from("profiles")
      .update({ email: request.new_email })
      .eq("id", request.user_id);

    await supabaseAdmin
      .schema("shared")
      .from("email_change_requests")
      .update({ confirmed_at: new Date().toISOString() })
      .eq("id", request.id);

    log.info("success", { userId: request.user_id, durationMs: performance.now() - t0 });
    return jsonResponse({ success: true, new_email: request.new_email }, 200);
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return jsonResponse({ error: "Erro interno. Tente novamente." }, 500);
  }
});
