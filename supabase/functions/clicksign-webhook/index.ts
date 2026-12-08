// clicksign-webhook
//
// Receives ClickSign document events and persists every verified delivery to
// `automations.clicksign_events` via the `public.ingest_clicksign_event` RPC
// (the `automations` schema is deliberately NOT exposed on PostgREST).
//
// PHASE 2 — PDF capture, gated on the CONTRATANTE's own signature. The
// payload's download URLs are SHORT-LIVED links; the function downloads
// immediately and stores the PDF in the private `contratos-clicksign` bucket
// (path `<document_key>.pdf`), recording it in
// automations.clicksign_signed_contracts via record_clicksign_signed_contract.
// Two triggers:
//   * `sign` events — extraction does NOT wait for the document to close.
//     The delivery's PDF (signed_file_url when present, else
//     original_file_url — same contract text) is fetched IN MEMORY, the
//     representative is read from the text (extract.ts) and matched against
//     THIS event's signer (signature-match.ts). Only the contratante's own
//     signature stores the PDF and seeds the 5-min extraction cron; a
//     witness/BRL signature stores nothing. If the representative can't be
//     identified in the text (unknown product, broken PDF), the file is
//     stored anyway so the cron surfaces a visible needs_review/failed row
//     instead of a silent black hole.
//   * close events (auto_close/close/document_closed) — overwrite with the
//     FINAL fully-signed PDF (signature log included), only for documents
//     already downloaded (= contratante signed; clicksign_contract_downloaded
//     RPC). A deadline-expired close with no contratante signature stores
//     nothing. A close event may arrive without the URL (ClickSign still
//     processing) — acked normally; the later document_closed carries it.
// A failed download/upload returns 500 so ClickSign redelivers and the
// download is retried with a fresh link. Phase 3's gate remains the final
// authority for the onboarding email.
//
// Events of interest for the business flow (contract signed by ALL parties):
//   * `auto_close`       — fired right after the LAST signature closes the doc
//   * `close`            — doc closed manually by an operator
//   * `document_closed`  — doc finalized and the signed PDF is ready for download
//   * `deadline`         — deadline reached (doc may close with PARTIAL signatures
//                          if the minimum was met — NOT the same as fully signed)
//
// SECURITY — FAIL-CLOSED. ClickSign signs each delivery with HMAC-SHA256 over
// the RAW request body using the webhook's secret, sent as:
//   Content-Hmac: sha256=<hex digest>
// A delivery is rejected with 401 when CLICKSIGN_WEBHOOK_SECRET is unset,
// when the header is missing, or when the digest doesn't match. Payloads are
// never dumped to logs — signer PII (name, email, CPF) lives only in the DB
// row; logs carry non-PII fields (event name, document key, status, counts).
//
// Needs `[functions.clicksign-webhook] verify_jwt = false` in config.toml —
// ClickSign sends no Supabase JWT; without the entry the gateway rejects the
// request before it ever reaches this code.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { extractText, getDocumentProxy } from "npm:unpdf@0.11.0";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
// Reuso deliberado dos módulos PUROS da fase 3: o gate de assinatura precisa
// da mesma leitura de representante e do mesmo match usados na extração.
import { extractContract } from "../clicksign-extract-contract/extract.ts";
import {
  matchContratante,
  type SignedSigner,
} from "../clicksign-extract-contract/signature-match.ts";

const log = createLogger("clicksign-webhook");

const SIGNATURE_HEADER = "Content-Hmac";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SIGNED_PDF_BUCKET = "contratos-clicksign";
// Eventos que fecham o documento. `deadline` fica de fora: pode fechar com
// assinaturas parciais — se fechar de fato, o document_closed vem depois.
const CLOSE_EVENTS = ["auto_close", "close", "document_closed"];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ClickSign envelope: { event: { name, data, occurred_at }, document: {...} }
interface ClicksignPayload {
  event?: { name?: string; occurred_at?: string; data?: Record<string, unknown> };
  document?: {
    key?: string;
    filename?: string;
    status?: string;
    signers?: Array<{ email?: string; sign_at?: string | null }>;
    downloads?: {
      original_file_url?: string;
      signed_file_url?: string;
    };
  };
}

// Gate do evento `sign`: este assinante é o CONTRATANTE do contrato?
//   "sim"           — representante do texto casa com o assinante do evento;
//   "nao"           — representante identificado, mas é OUTRA pessoa;
//   "indeterminado" — sem dados do assinante, representante ilegível no PDF
//                     ou PDF que não parseia. Quem chama grava mesmo assim,
//                     para a falha aparecer como linha needs_review/failed do
//                     cron em vez de sumir em silêncio.
// Sem PII nos logs: a decisão sai como enum; nomes/telefones ficam no banco.
async function signerIsContratante(
  pdfBytes: Uint8Array,
  payload: ClicksignPayload,
): Promise<"sim" | "nao" | "indeterminado"> {
  const signer = (payload.event?.data as { signer?: SignedSigner } | undefined)
    ?.signer;
  if (!signer) return "indeterminado";

  try {
    // slice(): o pdfjs transfere o buffer que recebe; os bytes originais
    // ainda serão enviados ao storage.
    const pdf = await getDocumentProxy(pdfBytes.slice());
    const { text } = await extractText(pdf, { mergePages: true });
    const { fields } = extractContract(text);
    const representante = {
      telefone: fields.representante_telefone,
      email: fields.representante_email,
      nome: fields.representante_nome,
    };
    if (!representante.telefone && !representante.email && !representante.nome) {
      return "indeterminado";
    }
    return matchContratante([signer], representante).matched ? "sim" : "nao";
  } catch (err) {
    log.warn("sign gate: PDF parse failed", {
      error: (err instanceof Error ? err.message : String(err)).slice(0, 200),
    });
    return "indeterminado";
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // Raw bytes BEFORE any parsing — the HMAC is computed over exactly what was
  // sent; a re-serialized object would never match.
  const rawBody = await req.text();

  const secret = Deno.env.get("CLICKSIGN_WEBHOOK_SECRET");
  if (!secret) {
    // Fail closed: an unverifiable delivery is never accepted. This also
    // covers the deploy-before-secret window — the function just 401s until
    // CLICKSIGN_WEBHOOK_SECRET is set.
    log.error("CLICKSIGN_WEBHOOK_SECRET not set — delivery rejected");
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const header = req.headers.get(SIGNATURE_HEADER);
  if (!header) {
    log.warn("delivery without Content-Hmac header — rejected");
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const expected = await hmacSha256Hex(secret, rawBody);
  const received = header.replace(/^sha256=/i, "").trim().toLowerCase();
  if (!timingSafeEqual(expected, received)) {
    log.warn("signature mismatch — rejected");
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  let payload: ClicksignPayload;
  try {
    payload = JSON.parse(rawBody) as ClicksignPayload;
  } catch {
    log.warn("unparseable body on a correctly signed delivery");
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const eventName = payload.event?.name ?? "(none)";
  const doc = payload.document;
  const signers = doc?.signers ?? [];
  const fullySigned = signers.length > 0 && signers.every((s) => !!s.sign_at);

  log.info("clicksign delivery", {
    event: eventName,
    occurred_at: payload.event?.occurred_at ?? null,
    document_key: doc?.key ?? null,
    status: doc?.status ?? null,
    signer_count: signers.length,
    fully_signed: fullySigned,
  });

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: eventId, error: insertErr } = await admin.rpc(
    "ingest_clicksign_event",
    {
      p_event_name: eventName,
      p_occurred_at: payload.event?.occurred_at ?? null,
      p_document_key: doc?.key ?? null,
      p_document_filename: doc?.filename ?? null,
      p_document_status: doc?.status ?? null,
      p_fully_signed: fullySigned,
      p_payload: payload,
    },
  );

  if (insertErr) {
    log.error("failed to persist delivery", {
      error: insertErr.message,
      event: eventName,
      document_key: doc?.key ?? null,
    });
    // Non-2xx makes ClickSign retry later; the dedupe index absorbs the
    // duplicates once persistence recovers.
    return jsonResponse({ error: "Persistence failure" }, 500);
  }

  // FASE 2: baixar o PDF do contrato enquanto o link temporário da entrega
  // está vivo — mas só GRAVAR quando for a assinatura do CONTRATANTE. Roda
  // também em entregas duplicadas (eventId null): se a primeira tentativa
  // falhou no download, o retry da ClickSign é a nossa nova chance.
  //
  //   * evento `sign` — baixa o PDF em memória (signed_file_url se já
  //     existir, senão original_file_url: o TEXTO do contrato é o mesmo),
  //     lê o representante do texto e compara com o assinante DESTE evento.
  //     Contratante → grava no bucket e semeia a fila do cron (extração sem
  //     esperar o fechamento). Testemunha/BRL → nada é gravado. Representante
  //     não identificável (produto desconhecido, PDF fora do padrão) → grava
  //     mesmo assim, para o cron produzir uma linha needs_review/failed
  //     VISÍVEL em vez de um buraco silencioso.
  //   * eventos de fechamento — gravam a versão FINAL assinada (com o log de
  //     assinaturas) por cima, apenas se o documento já foi baixado (=
  //     contratante assinou). Fechamento por prazo sem contratante → nada.
  let pdfStored = false;
  let skipReason: string | null = null;
  const signedFileUrl = doc?.downloads?.signed_file_url;
  const isClose = CLOSE_EVENTS.includes(eventName);
  const isSign = eventName === "sign";
  const downloadUrl = isClose
    ? signedFileUrl
    : (signedFileUrl ?? doc?.downloads?.original_file_url);

  if ((isClose || isSign) && doc?.key) {
    if (isClose) {
      const { data: downloaded, error: dlCheckErr } = await admin.rpc(
        "clicksign_contract_downloaded",
        { p_document_key: doc.key },
      );
      if (dlCheckErr) {
        log.error("failed to check downloaded contract", {
          document_key: doc.key,
          error: dlCheckErr.message,
        });
        // 500 → a ClickSign reentrega e o gate é reavaliado.
        return jsonResponse({ error: "Download check failure" }, 500);
      }
      if (!downloaded) {
        skipReason = "contratante_nao_assinou";
        log.info("close event sem download prévio do contratante — nada gravado", {
          event: eventName,
          document_key: doc.key,
        });
      }
    }

    if (skipReason) {
      // gate reprovou — nada a baixar
    } else if (!downloadUrl) {
      // No fechamento é normal em auto_close cedo demais (a ClickSign ainda
      // está gerando o arquivo final; o document_closed subsequente traz a
      // URL). Num `sign` sem URL nenhuma, o próximo evento cobre.
      log.info("evento sem URL de download — aguardando evento com o arquivo", {
        event: eventName,
        document_key: doc.key,
      });
    } else {
      const pdfRes = await fetch(downloadUrl);
      if (!pdfRes.ok) {
        log.error("signed PDF download failed", {
          document_key: doc.key,
          http_status: pdfRes.status,
        });
        // 500 → a ClickSign reenvia a entrega com um signed_file_url fresco.
        return jsonResponse({ error: "Signed PDF download failure" }, 500);
      }
      const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
      const storagePath = `${doc.key}.pdf`;

      if (isSign) {
        const decision = await signerIsContratante(pdfBytes, payload);
        // "sim" e "indeterminado" seguem para a gravação (indeterminado por
        // visibilidade — o cron marca needs_review/failed e alguém enxerga).
        log.info("sign gate", { document_key: doc.key, decision });
        if (decision === "nao") {
          skipReason = "assinante_nao_e_o_contratante";
        }
      }

      if (!skipReason) {
        const { error: uploadErr } = await admin.storage
          .from(SIGNED_PDF_BUCKET)
          .upload(storagePath, pdfBytes, {
            contentType: "application/pdf",
            upsert: true,
          });
        if (uploadErr) {
          log.error("signed PDF storage upload failed", {
            document_key: doc.key,
            error: uploadErr.message,
          });
          return jsonResponse({ error: "Signed PDF storage failure" }, 500);
        }

        const { error: recordErr } = await admin.rpc(
          "record_clicksign_signed_contract",
          {
            p_document_key: doc.key,
            p_storage_path: storagePath,
            p_file_size: pdfBytes.length,
            p_source_event_id: eventId ?? null,
          },
        );
        if (recordErr) {
          log.error("failed to record signed contract", {
            document_key: doc.key,
            error: recordErr.message,
          });
          return jsonResponse({ error: "Signed PDF record failure" }, 500);
        }

        pdfStored = true;
        log.info("signed PDF stored", {
          document_key: doc.key,
          storage_path: storagePath,
          file_size: pdfBytes.length,
        });
      }
    }
  }

  // eventId null = duplicate delivery (ClickSign retry) — acked, not stored.
  return jsonResponse({
    ok: true,
    event: eventName,
    stored: eventId ?? null,
    duplicate: eventId === null,
    pdf_stored: pdfStored,
    skip_reason: skipReason,
  });
});
