// onboarding-form-context
//
// Fase 4 ClickSign: valida o magic link do formulário de onboarding e devolve
// o contexto para a página pública /onboarding/<token>.
//
// POST { token, email } →
//   * o token NUNCA é armazenado nem logado: vira sha256 e a RPC
//     get_onboarding_form_context resolve tudo atomicamente (expiração,
//     uso único, DESAFIO DO E-MAIL com bloqueio no 5º erro);
//   * desafio ok → devolve produto + prefill (dados extraídos do contrato)
//     + signed upload URLs do bucket onboarding-uploads (foto/logo), já que
//     o cliente é anônimo e o bucket não tem policies.
//
// Erros de desafio retornam 200 com {status} — o front trata; nada de
// diferenciar por HTTP status para não virar oráculo de existência de link.
//
// Precisa de `[functions.onboarding-form-context] verify_jwt = false` — quem
// chama é a página pública com o anon key; a autenticação É o token + desafio.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";

const log = createLogger("onboarding-form-context");

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const UPLOAD_BUCKET = "onboarding-uploads";
const UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60; // 2h de sessão de preenchimento

const TOKEN_RE = /^[0-9a-f]{64}$/;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let body: { token?: string; email?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const token = (body.token ?? "").trim().toLowerCase();
  const email = (body.email ?? "").trim();
  if (!TOKEN_RE.test(token) || !email) {
    return jsonResponse({ status: "not_found" });
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: context, error: rpcErr } = await admin.rpc(
    "get_onboarding_form_context",
    { p_token_hash: await sha256Hex(token), p_email: email },
  );
  if (rpcErr) {
    log.error("get_onboarding_form_context failed", { error: rpcErr.message });
    return jsonResponse({ error: "Internal error" }, 500);
  }

  // Sem PII no log: nem token, nem e-mail — só o desfecho.
  log.info("context request", { status: context?.status ?? "(none)" });

  if (context?.status !== "ok") {
    return jsonResponse(context ?? { status: "not_found" });
  }

  // Uploads: URLs assinadas para foto pessoal e logo da empresa. Paths fixos
  // por contrato — reupload sobrescreve, nada de lixo acumulando.
  const uploads: Record<string, { path: string; token: string }> = {};
  for (const kind of ["foto", "logo"]) {
    const path = `${context.document_key}/${kind}`;
    const { data: signed, error: signErr } = await admin.storage
      .from(UPLOAD_BUCKET)
      .createSignedUploadUrl(path, { upsert: true });
    if (signErr || !signed) {
      log.error("failed to create signed upload url", {
        kind,
        error: signErr?.message ?? "no data",
      });
      continue; // form segue sem upload desse tipo — campo vira opcional
    }
    uploads[kind] = { path: signed.path, token: signed.token };
  }

  return jsonResponse({
    status: "ok",
    produto: context.produto,
    prefill: context.prefill,
    uploads,
    upload_url_ttl_seconds: UPLOAD_URL_TTL_SECONDS,
  });
});
