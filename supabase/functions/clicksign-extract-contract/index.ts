// clicksign-extract-contract
//
// Fase 3 da automação ClickSign: transforma o PDF assinado (bucket
// contratos-clicksign, gravado pela fase 2) em dados estruturados em
// `automations.clicksign_contract_data`.
//
// Invocada por pg_cron a cada 5 min (migração 20260813120000). Fluxo:
//   1. lista pendentes via RPC list_pending_contract_extractions
//      (pending/failed com attempts < 5, já com o template_key do último
//      evento do documento);
//   2. baixa o PDF do bucket (service role);
//   3. extrai o texto (unpdf/pdfjs) e roda a extração regex ancorada por
//      produto + validações determinísticas (extract.ts);
//   4. GATE: o representante extraído precisa bater com um assinante que TEM
//      evento `sign` (signature-match.ts) — sem match a linha vira `failed`
//      retryável e o e-mail de onboarding não sai;
//   5. grava via RPC record_contract_extraction com status
//      extracted | needs_review | failed.
//
// No fim de cada run também processa as filas de e-mail: pending_send (magic
// link do form, fase 4) e onboarding_notifications (avisos internos de ação do
// cliente para o time — visualizou o e-mail / preencheu o form / 1º login).
//
// SEGURANÇA — FAIL-CLOSED, padrão gsengage-sync: exige o bearer
// CLICKSIGN_EXTRACT_CRON_SECRET (mesmo valor no vault `clicksign_extract_
// cron_secret`, usado pelo job do cron). Sem o secret no env a função recusa
// rodar; até ambos serem setados o cron 401a como no-op inofensivo.
// Logs SEM PII: document_key, status e flags booleanas — nunca os valores
// extraídos (razão social, CPF, valores ficam só no banco).
//
// Precisa de `[functions.clicksign-extract-contract] verify_jwt = false` no
// config.toml — o gateway não valida o bearer do pg_cron; a função valida.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { extractText, getDocumentProxy } from "npm:unpdf@0.11.0";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { sendOnboardingEmail } from "../_shared/onboarding-email.ts";
import {
  sendStaffNotification,
  type StaffNotificationEvent,
} from "../_shared/onboarding-staff-notification.ts";
import { extractContract } from "./extract.ts";
import {
  matchContratante,
  resolveRecipientEmail,
  type SignedSigner,
} from "./signature-match.ts";

const log = createLogger("clicksign-extract-contract");

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL =
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br";

const BATCH_LIMIT = 5;
const EXTRACTOR_VERSION = "regex-v2"; // v2: + vigencia_meses (TI-505)
const SEND_BATCH_LIMIT = 5;
const LINK_TTL_DAYS = 30;

function randomTokenHex(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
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

interface PendingSendRow {
  id: string;
  document_key: string;
  produto: string;
  email_destino: string;
  representante_nome: string | null;
  razao_social: string | null;
}

// FASE 4: fila pending_send → e-mail com o magic link do formulário. O token
// nasce AQUI, no momento do envio (só o hash vai para o banco; um retry gera
// token novo e o anterior morre). Ordem deliberada: envia primeiro, marca
// depois — se a marcação falhar, o próximo tick manda outro link válido; o
// contrário deixaria um link "enviado" que nunca chegou.
async function processPendingSends(
  admin: SupabaseClient,
): Promise<{ emails_sent: number; emails_failed: number }> {
  const counts = { emails_sent: 0, emails_failed: 0 };

  const { data: pendingSends, error: listErr } = await admin.rpc(
    "list_pending_onboarding_sends",
    { p_limit: SEND_BATCH_LIMIT },
  );
  if (listErr) {
    log.error("failed to list pending onboarding sends", { error: listErr.message });
    return counts;
  }

  for (const row of (pendingSends ?? []) as PendingSendRow[]) {
    const token = randomTokenHex();
    const result = await sendOnboardingEmail({
      nome: row.representante_nome ?? row.razao_social ?? "",
      produto: row.produto,
      to: row.email_destino,
      form_url: `${APP_URL}/onboarding/${token}`,
      expires_days: LINK_TTL_DAYS,
      // Pixel de visualização: carrega o UUID do link (não o token secreto);
      // ao abrir o e-mail, o time é notificado (fila onboarding_notifications).
      track_url: `${SUPABASE_URL}/functions/v1/onboarding-track?l=${row.id}`,
    });

    if (result.status === "sent") {
      const expiresAt = new Date(
        Date.now() + LINK_TTL_DAYS * 24 * 60 * 60 * 1000,
      ).toISOString();
      const { error: markErr } = await admin.rpc("mark_onboarding_link_sent", {
        p_id: row.id,
        p_token_hash: await sha256Hex(token),
        p_expires_at: expiresAt,
      });
      if (markErr) {
        // Link enviado mas não ativado — o próximo tick reenvia um novo.
        log.error("failed to mark onboarding link sent", {
          document_key: row.document_key,
          error: markErr.message,
        });
        counts.emails_failed++;
        continue;
      }
      counts.emails_sent++;
      log.info("onboarding email sent", { document_key: row.document_key });
    } else {
      counts.emails_failed++;
      log.error("onboarding email send failed", {
        document_key: row.document_key,
        reason: result.status,
        error: result.error?.slice(0, 200) ?? null,
      });
      const { error: failErr } = await admin.rpc("record_onboarding_send_failure", {
        p_id: row.id,
        p_error: `${result.status}: ${result.error ?? ""}`.slice(0, 500),
      });
      if (failErr) {
        log.error("failed to record send failure", {
          document_key: row.document_key,
          error: failErr.message,
        });
      }
    }
  }

  return counts;
}

interface PendingNotificationRow {
  id: string;
  event_type: StaffNotificationEvent;
  event_at: string;
  attempts: number;
  document_key: string;
  produto: string;
  email_destino: string;
  representante_nome: string | null;
  razao_social: string | null;
}

// Fila de notificações internas de ação do cliente (visualizou o e-mail /
// preencheu o form / primeiro login) → e-mail para o time fixo
// (_shared/onboarding-staff-notification.ts). Falha re-tenta até 5x via
// mark_onboarding_notification_result.
async function processPendingNotifications(
  admin: SupabaseClient,
): Promise<{ notifications_sent: number; notifications_failed: number }> {
  const counts = { notifications_sent: 0, notifications_failed: 0 };

  const { data: pending, error: listErr } = await admin.rpc(
    "list_pending_onboarding_notifications",
    { p_limit: 10 },
  );
  if (listErr) {
    log.error("failed to list pending staff notifications", {
      error: listErr.message,
    });
    return counts;
  }

  for (const row of (pending ?? []) as PendingNotificationRow[]) {
    const result = await sendStaffNotification({
      event_type: row.event_type,
      event_at: row.event_at,
      produto: row.produto,
      cliente_nome: row.representante_nome,
      razao_social: row.razao_social,
      cliente_email: row.email_destino,
      document_key: row.document_key,
    });

    const ok = result.status === "sent";
    if (ok) counts.notifications_sent++;
    else counts.notifications_failed++;

    const { error: markErr } = await admin.rpc(
      "mark_onboarding_notification_result",
      {
        p_id: row.id,
        p_ok: ok,
        p_error: ok ? null : `${result.status}: ${result.error ?? ""}`.slice(0, 500),
      },
    );
    if (markErr) {
      log.error("failed to mark staff notification result", {
        id: row.id,
        error: markErr.message,
      });
    }
    log[ok ? "info" : "error"]("staff notification", {
      id: row.id,
      event_type: row.event_type,
      document_key: row.document_key,
      status: result.status,
      attempt: row.attempts + 1,
    });
  }

  return counts;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface PendingRow {
  document_key: string;
  storage_bucket: string;
  storage_path: string;
  attempts: number;
  template_key: string | null;
  // Assinantes com evento `sign` do documento (quem DE FATO assinou).
  signed_signers: SignedSigner[] | null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const cronSecret = Deno.env.get("CLICKSIGN_EXTRACT_CRON_SECRET");
  if (!cronSecret) {
    log.error("CLICKSIGN_EXTRACT_CRON_SECRET not set — refusing to run");
    return jsonResponse({ error: "Unauthorized" }, 401);
  }
  const bearer = req.headers.get("authorization");
  const got = bearer?.toLowerCase().startsWith("bearer ")
    ? bearer.slice(7).trim()
    : null;
  if (got !== cronSecret) {
    log.warn("unauthorized invocation");
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: pending, error: listErr } = await admin.rpc(
    "list_pending_contract_extractions",
    { p_limit: BATCH_LIMIT },
  );
  if (listErr) {
    log.error("failed to list pending extractions", { error: listErr.message });
    return jsonResponse({ error: "List failure" }, 500);
  }

  const rows = (pending ?? []) as PendingRow[];
  const counts = { processed: 0, extracted: 0, needs_review: 0, failed: 0 };

  for (const row of rows) {
    counts.processed++;
    try {
      const { data: blob, error: dlErr } = await admin.storage
        .from(row.storage_bucket)
        .download(row.storage_path);
      if (dlErr || !blob) {
        throw new Error(`storage download failed: ${dlErr?.message ?? "no data"}`);
      }

      const pdfBytes = new Uint8Array(await blob.arrayBuffer());
      const pdf = await getDocumentProxy(pdfBytes);
      const { text } = await extractText(pdf, { mergePages: true });

      // Produto detectado pelo próprio texto do contrato (extract.ts) — o
      // template_key segue apenas como registro de auditoria no raw.
      const result = extractContract(text);

      // GATE DE ASSINATURA DO CONTRATANTE: o representante extraído do PDF
      // precisa bater (telefone/e-mail/nome) com um assinante que tem evento
      // `sign`. Sem match → `failed` retryável (o cron re-tenta até 5x, o que
      // cobre um evento `sign` entregue fora de ordem); persistindo, a linha
      // fica visível como failed e o e-mail de onboarding nunca sai.
      const gate = result.status === "extracted"
        ? matchContratante(row.signed_signers, {
            telefone: result.fields.representante_telefone,
            email: result.fields.representante_email,
            nome: result.fields.representante_nome,
          })
        : null;
      const gateBlocked = gate !== null && !gate.matched;
      const effectiveStatus = gateBlocked ? "failed" : result.status;
      const recipientEmail = resolveRecipientEmail(
        {
          telefone: result.fields.representante_telefone,
          email: result.fields.representante_email,
          nome: result.fields.representante_nome,
        },
        row.signed_signers,
        gate?.matched ?? false,
      );

      const { error: recErr } = await admin.rpc("record_contract_extraction", {
        p_document_key: row.document_key,
        p_status: effectiveStatus,
        p_produto: result.fields.produto,
        p_razao_social: result.fields.razao_social,
        p_cnpj: result.fields.cnpj,
        p_representante_nome: result.fields.representante_nome,
        p_representante_email: recipientEmail,
        p_representante_telefone: result.fields.representante_telefone,
        p_valor_total_centavos: result.fields.valor_total_centavos,
        p_entrada_centavos: result.fields.entrada_centavos,
        p_parcelas_qtd: result.fields.parcelas_qtd,
        p_parcela_valor_centavos: result.fields.parcela_valor_centavos,
        p_forma_pagamento_descricao: result.fields.forma_pagamento_descricao,
        p_data_contrato: result.fields.data_contrato,
        p_vigencia_meses: result.fields.vigencia_meses,
        p_extraction_raw: {
          template_key: row.template_key,
          contratante_assinatura: gate
            ? {
                matched: gate.matched,
                matched_by: gate.matched_by,
                sign_events: (row.signed_signers ?? []).length,
              }
            : null,
          ...result.raw,
        },
        p_extraction_error: gateBlocked
          ? "contratante sem evento de assinatura (sign) correspondente — telefone/e-mail/nome não batem com nenhum assinante"
          : null,
        p_extractor_version: EXTRACTOR_VERSION,
      });
      if (recErr) {
        throw new Error(`record_contract_extraction failed: ${recErr.message}`);
      }

      // FASE 4: extração completa E contratante assinou → nasce o link de
      // onboarding (pending_send; o e-mail sai no processamento da fila,
      // abaixo). Se a extração não capturou o e-mail do representante, usamos o
      // e-mail do signer confirmado pela ClickSign — evita o caso em que o link
      // nunca é enviado mesmo com a assinatura válida.
      if (effectiveStatus === "extracted" && recipientEmail) {
        const { error: linkErr } = await admin.rpc("create_onboarding_form_link", {
          p_document_key: row.document_key,
          p_produto: result.fields.produto,
          p_email: recipientEmail,
        });
        if (linkErr) {
          // Não derruba a extração (já gravada); a linha só não terá link —
          // visível no painel/SQL, recuperável com a RPC manual.
          log.error("failed to create onboarding link", {
            document_key: row.document_key,
            error: linkErr.message,
          });
        }
      }

      counts[effectiveStatus]++;
      // Flags são booleanas (sem PII); é o que se precisa para debugar uma
      // needs_review pelo log sem abrir o banco.
      log.info("contract processed", {
        document_key: row.document_key,
        produto: result.fields.produto,
        status: effectiveStatus,
        attempt: row.attempts + 1,
        missing: result.raw.missing,
        flags: result.raw.flags,
        contratante_assinou: gate?.matched ?? null,
        contratante_matched_by: gate?.matched_by ?? null,
        sign_events: (row.signed_signers ?? []).length,
      });
    } catch (err) {
      counts.failed++;
      const message = err instanceof Error ? err.message : String(err);
      log.error("contract extraction failed", {
        document_key: row.document_key,
        attempt: row.attempts + 1,
        error: message.slice(0, 300),
      });
      const { error: failErr } = await admin.rpc("record_contract_extraction", {
        p_document_key: row.document_key,
        p_status: "failed",
        p_produto: null,
        p_razao_social: null,
        p_cnpj: null,
        p_representante_nome: null,
        p_representante_email: null,
        p_representante_telefone: null,
        p_valor_total_centavos: null,
        p_entrada_centavos: null,
        p_parcelas_qtd: null,
        p_parcela_valor_centavos: null,
        p_forma_pagamento_descricao: null,
        p_data_contrato: null,
        p_vigencia_meses: null,
        p_extraction_raw: null,
        p_extraction_error: message.slice(0, 500),
        p_extractor_version: EXTRACTOR_VERSION,
      });
      if (failErr) {
        log.error("failed to record failure", {
          document_key: row.document_key,
          error: failErr.message,
        });
      }
    }
  }

  const sendCounts = await processPendingSends(admin);
  const notifyCounts = await processPendingNotifications(admin);

  log.info("run complete", { ...counts, ...sendCounts, ...notifyCounts });
  return jsonResponse({ ok: true, ...counts, ...sendCounts, ...notifyCounts });
});
