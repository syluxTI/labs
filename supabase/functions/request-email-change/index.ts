// BRL-202: o usuário logado pede a troca do próprio email de acesso.
// O link de confirmação vai SOMENTE para o email ATUAL (antigo) — é o dono da
// caixa atual quem autoriza. A troca em si acontece na confirm-email-change.
//
// verify_jwt = false no config.toml (gateway não valida JWT ES256 de usuário);
// o bearer é validado aqui dentro, como nas demais functions maestro.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { sendEmailChangeEmail } from "../_shared/email-change-email.ts";

const FN = "request-email-change";
const log = createLogger(FN);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_TTL_MINUTES = 60;

const APP_URL =
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br";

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
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Não autorizado" }, 401);

    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } =
      await supabaseAdmin.auth.getUser(token);
    if (authError || !caller?.email) {
      return jsonResponse({ error: "Token inválido" }, 401);
    }

    const { new_email } = await req.json();
    if (!new_email || typeof new_email !== "string" || !EMAIL_RE.test(new_email)) {
      return jsonResponse({ error: "Email inválido" }, 400);
    }

    const normalizedEmail = new_email.trim().toLowerCase();
    const currentEmail = caller.email.toLowerCase();

    if (normalizedEmail === currentEmail) {
      return jsonResponse({ error: "O novo email é igual ao atual." }, 400);
    }

    // Pré-checagem de unicidade (mesmo racional da update-user-email: o
    // updateUserById falha com erro genérico se o email já existir).
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", normalizedEmail)
      .neq("id", caller.id)
      .maybeSingle();
    if (existingProfile) {
      return jsonResponse(
        { error: "Este email já está em uso por outro usuário." },
        409,
      );
    }

    // Um pedido pendente por usuário: os anteriores deixam de valer.
    await supabaseAdmin
      .schema("shared")
      .from("email_change_requests")
      .delete()
      .eq("user_id", caller.id)
      .is("confirmed_at", null);

    // Token de uso único: viaja no link; só o hash fica no banco.
    const rawToken = Array.from(
      crypto.getRandomValues(new Uint8Array(32)),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60_000);

    const { error: insertErr } = await supabaseAdmin
      .schema("shared")
      .from("email_change_requests")
      .insert({
        user_id: caller.id,
        old_email: currentEmail,
        new_email: normalizedEmail,
        token_hash: tokenHash,
        expires_at: expiresAt.toISOString(),
      });
    if (insertErr) {
      log.error("insert_failed", { error: String(insertErr), userId: caller.id });
      return jsonResponse({ error: "Não foi possível registrar o pedido." }, 500);
    }

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", caller.id)
      .maybeSingle();

    const confirmUrl = `${APP_URL.replace(/\/$/, "")}/conta/confirmar-email?token=${rawToken}`;
    const sendResult = await sendEmailChangeEmail({
      full_name: profile?.full_name ?? "",
      old_email: currentEmail,
      new_email: normalizedEmail,
      confirm_url: confirmUrl,
      expires_minutes: TOKEN_TTL_MINUTES,
    });

    if (sendResult.status !== "sent") {
      log.error("email_send_failed", {
        status: sendResult.status,
        error: sendResult.error,
        userId: caller.id,
      });
      return jsonResponse(
        { error: "Não foi possível enviar o email de confirmação. Tente novamente." },
        502,
      );
    }

    log.info("success", { userId: caller.id, durationMs: performance.now() - t0 });
    return jsonResponse({ success: true, sent_to: currentEmail }, 200);
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return jsonResponse({ error: "Erro interno. Tente novamente." }, 500);
  }
});
