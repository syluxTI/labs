import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { SALUS_CAMPAIGN } from "../_shared/salus-blast.ts";
import { FOCUS_CAMPAIGN } from "../_shared/focus-blast.ts";
import { parseSheet, type ParsedRow } from "../_shared/blast-sheet.ts";
import {
  getWhatsAppConfig,
  normalizeBrPhone,
  sendMarketingTemplate,
  sendTemplate,
  sendTemplateMessage,
  sendTemplateSimple,
  type SendResult,
  type TemplateParam,
  type WhatsAppConfig,
} from "../_shared/whatsapp.ts";

// whatsapp-blast (Etapa 1)
//
// Imports an .xls/.xlsx with columns `nome` and `telefone`, persists each
// contact into leads.whatsapp_blast, then drains pending rows at 1 send/second
// firing the `salus_sao_paulo_junho` template ({{customer_name}} = nome).
//
// Long lists won't finish in one invocation (1 send/sec + function wall-clock
// limit). The import is persisted first, so re-invoking the function (with or
// without a file) just resumes draining the remaining `pending` rows. The
// response reports `remaining` so the caller knows to call again.
//
// Trigger auth: requires the X-Blast-Token header to equal WHATSAPP_BLAST_TOKEN
// (this function is verify_jwt=false at the gateway, so it guards itself).
//
// Env: WHATSAPP_BLAST_TOKEN, plus the WHATSAPP_* vars used by _shared/whatsapp.

const FN = "whatsapp-blast";
const log = createLogger(FN);

// --- Campaign registry -------------------------------------------------------
//
// A campaign key is the stable DB partition in leads.whatsapp_blast and is
// shared with whatsapp-webhook, which routes an inbound reply by looking the
// phone up against these keys. Keep a key constant once it has sent anything —
// renaming it orphans every row already in the table.
//
// `edge` picks the Graph endpoint. MM Lite templates (the "MM Lite" tab in
// WhatsApp Manager) must go to /marketing_messages to earn Meta's delivery
// optimization and click reporting; the older campaigns predate MM Lite and
// stay on /messages.

// SALUS_CAMPAIGN vem de _shared/salus-blast.ts, o mesmo módulo que o
// whatsapp-webhook importa. Escrever a string aqui de novo permitiria que as
// duas funções divergissem em silêncio: o blast gravaria as linhas sob uma
// chave que o webhook nunca procura, e nenhuma resposta seria respondida.
type CampaignKey = "salus_sao_paulo_junho" | typeof SALUS_CAMPAIGN | typeof FOCUS_CAMPAIGN;

interface CampaignConfig {
  /** Approved template name, exactly as it appears in WhatsApp Manager. */
  template: string;
  /** Template language code (pt_BR unless the template says otherwise). */
  lang: string;
  /** "mm_lite" = POST /marketing_messages; "cloud" = POST /messages. */
  edge: "mm_lite" | "cloud";
  /** Body parameters, built per contact. Empty for templates with no variables. */
  params: (nome: string | null) => TemplateParam[];
  /**
   * Public https URL of the IMAGE header, for templates that have one.
   * Required on EVERY send — the asset uploaded when the template was approved
   * is only the review sample, Meta does not attach it for you.
   */
  headerImage?: string;
}

// Campanha BRL FOCUS — Brasília, 28–30/08/2026 (funil de 3 mensagens em
// whatsapp-webhook, lead no Clint em "Quero participar").
//
// Template `focus_ago` criado à mão no WhatsApp Manager: header IMAGE, corpo
// com a variável NOMEADA {{customer_name}} e dois quick replies ("Quero mais
// informações" / "Não tenho interesse"). Verificado via Graph em 2026-08-26
// (POST síncrono aceito nos dois edges, /messages e /marketing_messages, com
// header de imagem + parameter_name=customer_name). Nome e edge vêm de env
// para não exigir deploy quando o marketing renomear/recriar o template:
//
//   TEMPLATE_NAME_FOCUS_AGOSTO   nome do template (default focus_ago)
//   TEMPLATE_LANG_FOCUS_AGOSTO   idioma (default pt_BR)
//   FOCUS_AGOSTO_EDGE            "mm_lite" | "cloud" (default mm_lite)
//   FOCUS_AGOSTO_HEADER_IMAGE    URL pública da imagem do header
const FOCUS_CAMPAIGN_CONFIG: CampaignConfig = {
  template: Deno.env.get("TEMPLATE_NAME_FOCUS_AGOSTO") ?? "focus_ago",
  lang: Deno.env.get("TEMPLATE_LANG_FOCUS_AGOSTO") ?? "pt_BR",
  edge: Deno.env.get("FOCUS_AGOSTO_EDGE") === "cloud" ? "cloud" : "mm_lite",
  params: (nome) => [{ name: "customer_name", text: nome ?? "" }],
  headerImage: Deno.env.get("FOCUS_AGOSTO_HEADER_IMAGE") ??
    `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/whatsapp-media/focus-agosto-header.jpg`,
};

const CAMPAIGNS: Record<CampaignKey, CampaignConfig> = {
  // Campanha original (junho/2026). Template com uma variável nomeada.
  salus_sao_paulo_junho: {
    template: Deno.env.get("TEMPLATE_NAME") ?? "salus_sao_paulo_junho",
    lang: Deno.env.get("WHATSAPP_TEMPLATE_LANG") ?? "pt_BR",
    edge: "cloud",
    params: (nome) => [{ name: "customer_name", text: nome ?? "" }],
  },
  // Campanha agosto/2026 — template MM Lite com os botões
  // "Tenho interesse" / "Não tenho interesse" (funil em whatsapp-webhook).
  // Verificado via Graph em 2026-08-18 (template id 2076912896270538):
  // APPROVED, pt_BR, MARKETING, parameter_format POSITIONAL, header IMAGE,
  // corpo SEM variáveis e dois botões QUICK_REPLY
  // ("Tenho interesse" / "Não tenho interesse").
  //
  // params é [] de propósito: o corpo é totalmente estático. Mandar qualquer
  // parâmetro faz o Graph rejeitar o envio inteiro — a contagem de parâmetros
  // precisa bater exatamente com a do template aprovado.
  [SALUS_CAMPAIGN]: {
    template: Deno.env.get("TEMPLATE_NAME_SALUS_AGOSTO") ?? "salus_agosto",
    lang: Deno.env.get("TEMPLATE_LANG_SALUS_AGOSTO") ?? "pt_BR",
    edge: "mm_lite",
    params: () => [],
    headerImage: Deno.env.get("SALUS_AGOSTO_HEADER_IMAGE") ??
      `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/whatsapp-media/salus-agosto-header.jpg`,
  },
  [FOCUS_CAMPAIGN]: FOCUS_CAMPAIGN_CONFIG,
};

const DEFAULT_CAMPAIGN: CampaignKey = SALUS_CAMPAIGN;

function resolveCampaign(raw: string | null | undefined): CampaignKey | null {
  if (!raw) return DEFAULT_CAMPAIGN;
  return raw in CAMPAIGNS ? raw as CampaignKey : null;
}

// Fires one contact's template on whichever Graph edge the campaign uses.
function sendCampaignTemplate(
  cfg: WhatsAppConfig,
  cc: CampaignConfig,
  to: string,
  nome: string | null,
): Promise<SendResult> {
  const params = cc.params(nome);
  if (cc.edge === "mm_lite") {
    return sendMarketingTemplate(cfg, to, cc.template, params, cc.lang, cc.headerImage);
  }
  // Header de imagem no edge comum: precisa do envio genérico, que monta os
  // dois blocos (header + body) no mesmo components[].
  if (cc.headerImage) {
    return sendTemplateMessage(cfg, "messages", to, cc.template, params, cc.lang, cc.headerImage);
  }
  return sendTemplate(cfg, to, cc.template, params[0]?.text ?? "", cc.lang);
}

const SEND_INTERVAL_MS = 1000; // rate limit: 1 envio/segundo
const TIME_BUDGET_MS = 110_000; // stop draining before the wall-clock limit
const DRAIN_PAGE = 100;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Admin = ReturnType<typeof createClient>;

// Sends the template to each pending row, one per second, until the campaign is
// drained or the time budget runs out. Returns counts + how many remain.
async function drain(admin: Admin, campaign: CampaignKey, startedAt: number) {
  const cc = CAMPAIGNS[campaign];
  const cfg = getWhatsAppConfig();
  if (!cfg) {
    return { sent: 0, failed: 0, remaining: -1, error: "whatsapp_not_configured" };
  }

  let sent = 0;
  let failed = 0;

  while (performance.now() - startedAt < TIME_BUDGET_MS) {
    const { data: batch, error } = await admin
      .schema("leads")
      .from("whatsapp_blast")
      .select("id, nome, phone")
      .eq("campaign", campaign)
      .eq("template_status", "pending")
      .order("created_at", { ascending: true })
      .limit(DRAIN_PAGE);

    if (error) {
      log.error("drain_query_failed", { error: String(error) });
      break;
    }
    if (!batch || batch.length === 0) break;

    for (const row of batch) {
      if (performance.now() - startedAt >= TIME_BUDGET_MS) break;

      const res = await sendCampaignTemplate(
        cfg,
        cc,
        row.phone as string,
        (row.nome as string) ?? null,
      );

      if (res.ok) {
        sent++;
        await admin.schema("leads").from("whatsapp_blast").update({
          template_status: "sent",
          template_message_id: res.messageId ?? null,
          template_error: null,
          template_sent_at: new Date().toISOString(),
        }).eq("id", row.id);
      } else {
        failed++;
        await admin.schema("leads").from("whatsapp_blast").update({
          template_status: "failed",
          template_error: (res.error ?? `http ${res.status}`).slice(0, 500),
        }).eq("id", row.id);
        log.warn("template_send_failed", { phone: row.phone, status: res.status, error: res.error });
      }

      await sleep(SEND_INTERVAL_MS);
    }
  }

  const { count } = await admin
    .schema("leads")
    .from("whatsapp_blast")
    .select("id", { count: "exact", head: true })
    .eq("campaign", campaign)
    .eq("template_status", "pending");

  return { sent, failed, remaining: count ?? 0 };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  // Self-guard (gateway is verify_jwt=false).
  const expected = Deno.env.get("WHATSAPP_BLAST_TOKEN");
  if (!expected || req.headers.get("x-blast-token") !== expected) {
    return json({ error: "Unauthorized" }, 401);
  }

  const startedAt = performance.now();
  // Which campaign this invocation touches. Set from the JSON body or the
  // multipart form below; null falls back to DEFAULT_CAMPAIGN.
  let campaignRaw: string | null = null;
  try {
    // Test mode: JSON body {template_name, test_to} sends the template to a
    // single number and returns — never touches the campaign queue. Templates
    // sent this way must have no body variables (sendTemplateSimple).
    const reqContentType = req.headers.get("content-type") ?? "";
    if (reqContentType.includes("application/json")) {
      let body: {
        template_name?: string;
        test_to?: string;
        test_nome?: string;
        header_image?: string;
        campaign?: string;
      };
      try {
        body = await req.json();
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      campaignRaw = body.campaign ?? null;

      if (body.test_to) {
        const to = normalizeBrPhone(body.test_to);
        if (!to) return json({ error: "invalid_test_to" }, 400);
        const cfg = getWhatsAppConfig();
        if (!cfg) return json({ error: "whatsapp_not_configured" }, 500);

        // Preferred form: {campaign, test_to} sends through the campaign's own
        // config — same template, language, body params and Graph edge the real
        // blast will use. That makes the test a genuine rehearsal instead of a
        // send that merely proves the token works.
        if (body.campaign) {
          const key = resolveCampaign(body.campaign);
          if (!key) return json({ error: "unknown_campaign", campaign: body.campaign }, 400);
          const cc = CAMPAIGNS[key];
          const res = await sendCampaignTemplate(cfg, cc, to, body.test_nome ?? null);
          log.info("test_send", {
            to, campaign: key, template: cc.template, edge: cc.edge,
            ok: res.ok, status: res.status, error: res.error,
          });
          return json({
            ok: res.ok,
            mode: "test",
            campaign: key,
            template: cc.template,
            edge: cc.edge,
            to,
            messageId: res.messageId ?? null,
            error: res.error ?? null,
          }, res.ok ? 200 : 502);
        }

        // Legacy form: {template_name, test_to} for a no-variable template with
        // an IMAGE header (turbo_invite). Every send must carry the image — the
        // one uploaded at approval time is only the sample.
        if (!body.template_name) {
          return json({ error: "template_name_or_campaign_required" }, 400);
        }
        const headerImage = body.header_image ??
          `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/whatsapp-media/turbo-invite-header.jpeg`;
        const res = await sendTemplateSimple(cfg, to, body.template_name, headerImage);
        log.info("test_send", { to, template: body.template_name, ok: res.ok, status: res.status });
        return json({
          ok: res.ok,
          mode: "test",
          to,
          template: body.template_name,
          messageId: res.messageId ?? null,
          error: res.error ?? null,
        }, res.ok ? 200 : 502);
      }
      // JSON without test_to → fall through to resume-only drain below.
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    // Import phase — only when a spreadsheet is attached. Without one, we just
    // resume draining whatever's still pending.
    let imported = 0;
    let skippedInvalid = 0;
    const contentType = req.headers.get("content-type") ?? "";

    let fileBuf: ArrayBuffer | null = null;
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (file instanceof File) fileBuf = await file.arrayBuffer();
      const formCampaign = form.get("campaign");
      if (typeof formCampaign === "string" && formCampaign) campaignRaw = formCampaign;
    } else if (
      contentType.includes("spreadsheet") ||
      contentType.includes("excel") ||
      contentType.includes("octet-stream")
    ) {
      fileBuf = await req.arrayBuffer();
    }
    // else: JSON/empty body → resume-only.

    // Só agora o campaign está completo: o multipart acima também o carrega.
    // Resolver antes de ler o form (bug até 2026-08-27) jogava todo upload com
    // `-F campaign=...` na DEFAULT_CAMPAIGN, com o template errado.
    const campaign = resolveCampaign(campaignRaw);
    if (!campaign) return json({ error: "unknown_campaign", campaign: campaignRaw }, 400);

    if (fileBuf && fileBuf.byteLength > 0) {
      const parsed = parseSheet(fileBuf);
      skippedInvalid = parsed.skippedInvalid;

      if (parsed.rows.length > 0) {
        // Dedup within the upload (last nome wins) before hitting the DB so the
        // ON CONFLICT target never sees duplicate (campaign,phone) in one batch.
        const byPhone = new Map<string, ParsedRow>();
        for (const r of parsed.rows) byPhone.set(r.phone, r);

        const payload = [...byPhone.values()].map((r) => ({
          campaign,
          nome: r.nome,
          phone: r.phone,
        }));

        const { error } = await admin
          .schema("leads")
          .from("whatsapp_blast")
          .upsert(payload, { onConflict: "campaign,phone", ignoreDuplicates: true });

        if (error) {
          log.error("import_upsert_failed", { error: String(error) });
          return json({ error: "import_failed", detail: String(error) }, 500);
        }
        imported = payload.length;
      }
      log.info("imported", {
        imported,
        skippedInvalid,
        sheet: parsed.sheet,
        headerRow: parsed.headerRow,
        parsedRows: parsed.rows.length,
      });
    }

    const result = await drain(admin, campaign, startedAt);

    return json({
      ok: true,
      campaign,
      imported,
      skippedInvalid,
      ...result,
      durationMs: Math.round(performance.now() - startedAt),
    }, 200);
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error) });
    await flush();
    return json({ error: "internal" }, 500);
  }
});

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
