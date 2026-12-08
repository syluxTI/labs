// onboarding-form-submit
//
// Fase 4 ClickSign: recebe as respostas do formulário público de onboarding.
//
// POST { token, email, respostas } →
//   * mesmos guards do onboarding-form-context (token hasheado, expiração,
//     desafio do e-mail, bloqueio em 5 erros), atômicos na RPC
//     submit_onboarding_form;
//   * validação server-side dos campos obrigatórios mínimos por produto
//     (o front valida a lista completa; aqui é a rede contra requests
//     construídos à mão);
//   * uso único: gravou → status submitted; segunda tentativa → {status:
//     "submitted"} e nada é sobrescrito;
//   * FASE 5 — provisionamento: submissão ok cria usuário + empresa na
//     BRL Labs via register-company (com as respostas JÁ mescladas com o
//     contrato, que a RPC devolve), libera os produtos do programa contratado
//     (shared.product_bundles: vanguard → vanguard+match; iron →
//     core+match+maestro) e envia as credenciais com senha temporária por
//     e-mail.
//     CLIENTE RECORRENTE: se o e-mail e/ou o CNPJ do contrato já existirem
//     (renovação, segundo produto), nada é recriado — register-company com
//     allow_existing reaproveita conta e empresa, o usuário é vinculado a ela
//     e só os produtos do novo contrato são liberados; o e-mail vai sem senha
//     (a dele continua valendo) e o desfecho é `attached`. Best-effort: falha
//     não desfaz a submissão —
//     o desfecho fica em onboarding_form_links.provision_status para o time
//     agir. A senha só existe em memória e no e-mail — NUNCA em log/banco.
//
// Precisa de `[functions.onboarding-form-submit] verify_jwt = false`.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { validatePassword } from "../_shared/password.ts";
import {
  sendCredentialsEmail,
  sendProductAccessEmail,
} from "../_shared/onboarding-email.ts";
import { applyProductGrants, loadBundleGrants } from "../_shared/product-grants.ts";

const log = createLogger("onboarding-form-submit");

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL =
  Deno.env.get("PUBLIC_APP_URL") ?? Deno.env.get("SITE_URL") ?? "https://brllabs.com.br";

const TOKEN_RE = /^[0-9a-f]{64}$/;
const MAX_BODY_BYTES = 256 * 1024; // respostas são texto; 256 KB é folga

// Rede mínima server-side (a lista completa vive no front, que é quem monta o
// form). Campos aqui = o que a fase 5 não vive sem.
const REQUIRED_BY_PRODUCT: Record<string, string[]> = {
  iron: ["nome_completo", "whatsapp", "email", "cpf", "nome_empresa", "cnpj"],
  vanguard: ["nome_completo", "whatsapp", "email", "nome_empresa", "cnpj"],
};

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

// ─── Fase 5: provisionamento (usuário + empresa + credenciais) ──────────────

// Alfabetos sem caracteres ambíguos (I/l/1, O/0). As 3 primeiras posições
// garantem as classes exigidas pela política (maiúscula/minúscula/dígito).
const PW_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const PW_LOWER = "abcdefghjkmnpqrstuvwxyz";
const PW_DIGITS = "23456789";
const PW_ALL = PW_UPPER + PW_LOWER + PW_DIGITS;

function randomPasswordCandidate(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  let pw = PW_UPPER[bytes[0] % PW_UPPER.length] +
    PW_LOWER[bytes[1] % PW_LOWER.length] +
    PW_DIGITS[bytes[2] % PW_DIGITS.length];
  for (let i = 3; i < bytes.length; i++) pw += PW_ALL[bytes[i] % PW_ALL.length];
  return pw;
}

function generateTempPassword(
  context: { email?: string; full_name?: string; company?: string },
): string {
  // validatePassword é a MESMA política do register-company (BRL-183): gerar
  // até passar evita 400 por azar (sequência/token pessoal por coincidência).
  for (let i = 0; i < 10; i++) {
    const pw = randomPasswordCandidate();
    if (validatePassword(pw, context).valid) return pw;
  }
  return randomPasswordCandidate();
}

interface SubmitResult {
  status?: string;
  document_key?: string;
  produto?: string;
  respostas?: Record<string, unknown>;
}

// created  = conta e empresa novas (credenciais com senha temporária)
// attached = cliente recorrente: conta e/ou empresa já existiam, o contrato só
//            acrescentou produtos (e-mail sem senha — a dele continua valendo)
type ProvisionStatus =
  | "created"
  | "attached"
  | "email_failed"
  | "products_failed"
  | "failed";

// Libera os produtos do contrato.
//
// O mapa "vanguard → vanguard+match, iron → core+match+maestro" morava AQUI,
// cravado em código. Saiu para shared.product_bundles (migration
// 20260825120000) porque o checkout público vende os mesmos programas: duas
// cópias da mesma regra divergiriam em silêncio no dia em que um programa
// mudasse. O `produto` que o extrator de contrato deduz ('iron' | 'vanguard')
// é exatamente o id do bundle, então a consulta é direta.
//
// O que a concessão faz (role por produto + entitlement na empresa + coorte do
// Maestro pago) está em `applyProductGrants`, compartilhado com o webhook da
// pagar.me.
async function grantContractProducts(
  admin: ReturnType<typeof createClient>,
  produto: string,
  userId: string,
  companyId: string,
): Promise<string | null> {
  const grants = await loadBundleGrants(admin, produto);
  // Contrato de programa desconhecido não libera nada — e isso precisa VIRAR
  // provision_status = products_failed, não passar batido. Antes, um `produto`
  // fora do mapa devolvia lista vazia e sucesso: a conta era criada, o e-mail
  // saía e o cliente entrava sem acesso a nada.
  if (grants.length === 0) return `programa sem produtos: ${produto || "(vazio)"}`;

  return await applyProductGrants(admin, { userId, companyId, grants });
}

async function provisionAccount(
  admin: ReturnType<typeof createClient>,
  result: SubmitResult,
): Promise<ProvisionStatus> {
  const respostas = result.respostas ?? {};
  const str = (k: string) => {
    const v = respostas[k];
    return typeof v === "string" ? v.trim() : "";
  };
  const fullName = str("nome_completo");
  const email = str("email").toLowerCase();
  const companyName = str("nome_empresa");

  let status: ProvisionStatus;
  let error: string | null = null;
  let userId: string | null = null;

  try {
    const password = generateTempPassword({
      email,
      full_name: fullName,
      company: companyName,
    });
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/register-company`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: SUPABASE_SERVICE_ROLE_KEY,
      },
      body: JSON.stringify({
        company: { name: companyName, cnpj: str("cnpj").replace(/\D/g, "") },
        contact: {
          full_name: fullName,
          email,
          phone: str("whatsapp"),
          role: str("funcao_empresa") || null,
          password,
        },
        send_welcome_email: false,
        // Cliente recorrente (renovação, segundo produto): o CNPJ/e-mail do
        // contrato já estar cadastrado é o caso esperado, não uma colisão —
        // reaproveita a conta e a empresa em vez de abortar.
        allow_existing: true,
      }),
    });
    const json = await resp.json().catch(() => null);
    if (!resp.ok || !json?.success) {
      status = "failed";
      error = String(json?.error ?? `register-company http ${resp.status}`).slice(0, 300);
    } else {
      userId = json.user?.id ?? null;
      const companyId: string | null = json.company?.id ?? null;
      // Conta nova → credenciais com a senha temporária. Conta reaproveitada →
      // a senha gerada aqui NÃO foi aplicada (register-company nunca troca a
      // senha de quem já existe); mandá-la seria entregar uma senha inválida.
      const userCreated = json.user?.created === true;

      // Libera os produtos do contrato ANTES do e-mail: se falhar, o cliente
      // ainda recebe as credenciais (a conta existe) e o time corrige o
      // acesso via provision_status = products_failed.
      let productsError: string | null = null;
      if (userId && companyId) {
        productsError = await grantContractProducts(
          admin,
          result.produto ?? "",
          userId,
          companyId,
        );
      } else {
        productsError = "register-company sem user/company id";
      }

      const loginUrl = `${APP_URL.replace(/\/$/, "")}/login`;
      const sent = userCreated
        ? await sendCredentialsEmail({
            nome: fullName,
            produto: result.produto ?? "",
            to: email,
            login_url: loginUrl,
            temp_password: password,
          })
        : await sendProductAccessEmail({
            nome: fullName,
            produto: result.produto ?? "",
            to: email,
            login_url: loginUrl,
          });
      if (productsError) {
        status = "products_failed";
        error = productsError.slice(0, 300);
      } else if (sent.status === "sent") {
        status = userCreated ? "created" : "attached";
      } else {
        // Conta e produtos prontos, mas o cliente não recebeu o e-mail: o time
        // reenvia (reset de senha) — por isso o desfecho distinto de "failed".
        status = "email_failed";
        error = sent.error;
      }
    }
  } catch (e) {
    status = "failed";
    error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  }

  const { error: recErr } = await admin.rpc("record_onboarding_provision", {
    p_document_key: result.document_key,
    p_status: status,
    p_error: error,
    p_user_id: userId,
  });
  if (recErr) {
    log.error("record_onboarding_provision failed", { error: recErr.message });
  }

  // Sem PII nem senha no log — só o desfecho.
  log.info("provision", { document_key: result.document_key, status });
  return status;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: "Payload too large" }, 413);
  }

  let body: {
    token?: string;
    email?: string;
    produto?: string;
    respostas?: Record<string, unknown>;
  };
  try {
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const token = (body.token ?? "").trim().toLowerCase();
  const email = (body.email ?? "").trim();
  const respostas = body.respostas;
  if (!TOKEN_RE.test(token) || !email || !respostas || typeof respostas !== "object") {
    return jsonResponse({ status: "not_found" });
  }

  const required = REQUIRED_BY_PRODUCT[body.produto ?? ""] ?? [];
  const missing = required.filter((k) => {
    const v = respostas[k];
    return v === undefined || v === null || String(v).trim() === "";
  });
  if (missing.length > 0) {
    return jsonResponse({ status: "invalid", missing });
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: result, error: rpcErr } = await admin.rpc(
    "submit_onboarding_form",
    {
      p_token_hash: await sha256Hex(token),
      p_email: email,
      p_respostas: respostas,
    },
  );
  if (rpcErr) {
    log.error("submit_onboarding_form failed", { error: rpcErr.message });
    return jsonResponse({ error: "Internal error" }, 500);
  }

  // Sem PII no log: só o desfecho e a contagem de campos respondidos.
  log.info("submission", {
    status: result?.status ?? "(none)",
    field_count: Object.keys(respostas).length,
  });

  // Submissão gravada → provisiona usuário + empresa e envia credenciais.
  if (result?.status === "ok") {
    // Notificação interna "preencheu o formulário" (fila enviada pelo cron da
    // clicksign-extract-contract). Best-effort: falha aqui não afeta o cliente.
    const { error: notifyErr } = await admin.rpc(
      "enqueue_onboarding_notification",
      {
        p_event_type: "form_preenchido",
        p_document_key: (result as SubmitResult).document_key,
      },
    );
    if (notifyErr) {
      log.error("enqueue form_preenchido failed", {
        document_key: (result as SubmitResult).document_key,
        error: notifyErr.message,
      });
    }

    const provision = await provisionAccount(admin, result as SubmitResult);
    return jsonResponse({ status: "ok", provision });
  }

  // A RPC devolve respostas/document_key no "ok" (consumidos acima); para o
  // cliente só volta o status — nunca o payload interno.
  return jsonResponse({ status: (result as SubmitResult | null)?.status ?? "not_found" });
});
