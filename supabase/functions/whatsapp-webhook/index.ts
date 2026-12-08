import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import {
  brPhoneVariants,
  getWhatsAppConfig,
  normalizeBrPhone,
  sendButtons,
  sendCtaUrl,
  sendText,
  type WhatsAppConfig,
} from "../_shared/whatsapp.ts";
import {
  classifySalusButton,
  MSG_SALUS_INTERESSE,
  MSG_SALUS_SEM_INTERESSE,
  SALUS_CAMPAIGN,
  SALUS_TAG,
} from "../_shared/salus-blast.ts";
import {
  classifyFocusReply,
  FOCUS_BTN_NO,
  FOCUS_BTN_YES,
  FOCUS_CAMPAIGN,
  FOCUS_DEPOIMENTO_DRIVE_URL,
  FOCUS_T_PARTICIPAR,
  FOCUS_T_SEM_INTERESSE,
  FOCUS_TAG,
  MSG_FOCUS_DEPOIMENTO,
  MSG_FOCUS_RAVELL,
} from "../_shared/focus-blast.ts";
import {
  addTagToContact,
  createDeal,
  ensureTag,
  findContactByPhone,
  findOrCreateContact,
  getOrigin,
  resolveStageByLabel,
} from "../_shared/clint.ts";

// Official WhatsApp Cloud API (Meta Graph) webhook — funis dos disparos
// (TURBO, salus_agosto, focus_agosto).
//
//   GET  — verification handshake. Echoes hub.challenge when hub.verify_token
//          matches WHATSAPP_VERIFY_TOKEN.
//   POST — live events. We process ONLY `messages` events (inbound messages),
//          ignoring `statuses` (delivered/read/sent).
//
// Máquina de estados (leads.turbo_funnel, uma linha por telefone):
//
//   qualquer mensagem de um número novo
//        → msg 1: abertura ("Quanto você deixou na mesa...") + botões  [stage 1]
//   "Pode me contar como?"
//        → msg 2: vídeo Depoimento_Kathy + botões                      [stage 2]
//   "Quero participar" (msg 2)
//        → msg 3: vídeo ravel_video_turbo + botões                     [stage 3]
//   "Quero participar" (msg 3)
//        → msg 4: link de inscrição do TURBO (CTA URL)                 [stage 4]
//   "Não tenho interesse" (qualquer etapa)
//        → mensagem de despedida; opted_out_at marcado, funil encerra.
//
// Em QUALQUER clique de botão o contato é marcado: nome do perfil WhatsApp +
// tag 'disparo_turbo' em public.clint_forwarded_deals (via RPC
// leads.turbo_tag_clint_deals, que casa o telefone nos dois formatos).
//
// Idempotência: cada transição é um UPDATE condicional (WHERE stage = N /
// opted_out_at IS NULL) — Postgres re-checa o predicado sob o row lock, então
// retries da Meta nunca reenviam uma etapa. A entrada no funil é um INSERT
// ... ON CONFLICT DO NOTHING; só quem inseriu envia a msg 1.
//
// Env:
//   WHATSAPP_VERIFY_TOKEN   Verify token (also pasted into Meta).
//   WHATSAPP_APP_SECRET     App secret — verifies X-Hub-Signature-256 on POSTs.
//   WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID  (see _shared/whatsapp.ts)
//   WHATSAPP_MEDIA_BASE     Optional base URL dos vídeos; default = bucket
//                           público whatsapp-media do próprio projeto.
//   LINK_TURBO              Optional; default https://brleducacao.com.br/turbo/

const FN = "whatsapp-webhook";
const log = createLogger(FN);

const TURBO_LINK = Deno.env.get("LINK_TURBO") ?? "https://brleducacao.com.br/turbo/";
const MEDIA_BASE = Deno.env.get("WHATSAPP_MEDIA_BASE") ??
  `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/whatsapp-media`;
const VIDEO_KATHY = `${MEDIA_BASE}/Depoimento_Kathy.mp4`;
const VIDEO_RAVEL = `${MEDIA_BASE}/ravel_video_turbo.mp4`;

// Vídeos do funil FOCUS. O depoimento vem do Google Drive (49 MB, acima do
// limite de 16 MB da Cloud API); a cópia recodificada precisa estar no bucket
// whatsapp-media. Enquanto FOCUS_VIDEO_DEPOIMENTO não apontar para um .mp4
// público (ou o arquivo não existir), a msg 2 sai como texto com o link do
// Drive — melhor um link que uma mensagem que a Meta recusa.
const FOCUS_VIDEO_DEPOIMENTO = Deno.env.get("FOCUS_VIDEO_DEPOIMENTO") ??
  `${MEDIA_BASE}/focus-depoimento.mp4`;
const FOCUS_VIDEO_RAVELL = Deno.env.get("FOCUS_VIDEO_RAVELL") ??
  `${MEDIA_BASE}/focus-ravell.mp4`;

// Button ids carry the stage they were rendered at, so a late click on an old
// message can't advance the wrong stage.
const BTN_YES_1 = "turbo_yes_1";
const BTN_YES_2 = "turbo_yes_2";
const BTN_YES_3 = "turbo_yes_3";
const BTN_NO = ["turbo_no_1", "turbo_no_2", "turbo_no_3"];

// Button titles: Graph hard-limits reply-button titles to 20 chars.
const T_CONTA_COMO = "Pode me contar como?"; // 20
const T_PARTICIPAR = "Quero participar"; // 16
const T_SEM_INTERESSE = "Não tenho interesse"; // 19

const MSG_1 = `Quanto você deixou na mesa nos últimos 3 meses?

❌ Marketing que sangra dinheiro.
❌ Vendas no improviso.
❌ Entrega que não escala.

Não é falta de esforço. É falta de processo.

O TURBO muda isso em 3 dias.

A Formação presencial com IA aplicada em marketing, vendas que entrega - Um ano de vendas em 3 meses.`;

const MSG_2 = "Veja o que essa empresária disse:";
const MSG_3 = "Dá o play 👇";
const MSG_FINAL = "Excelente decisão! Garanta sua vaga no TURBO tocando no botão abaixo.";
const MSG_FINAL_BUTTON = "Me inscrever"; // CTA display text, 20-char limit
const MSG_OPT_OUT = "Obrigado pelo contato, nos vemos na próxima!";

function textResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/plain" } });
}

// Verifies Meta's X-Hub-Signature-256 ("sha256=<hex>") over the raw bytes.
async function verifyMetaSignature(
  appSecret: string,
  signatureHeader: string | null,
  rawBody: string,
): Promise<boolean> {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const provided = signatureHeader.slice("sha256=".length);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < provided.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// --- WhatsApp webhook payload (only the bits we use) -------------------------
interface WaMessage {
  from?: string;
  id?: string;
  type?: string;
  interactive?: { type?: string; button_reply?: { id?: string; title?: string } };
  // Quick-reply de TEMPLATE chega como type "button" (não "interactive").
  button?: { payload?: string; text?: string };
  text?: { body?: string };
}
interface WaStatus {
  id?: string;
  status?: string; // sent | delivered | read | failed
  recipient_id?: string;
  errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[];
}
interface WaChange {
  field?: string;
  value?: {
    messages?: WaMessage[];
    statuses?: WaStatus[];
    contacts?: { wa_id?: string; profile?: { name?: string } }[];
  };
}
interface WaPayload { object?: string; entry?: { changes?: WaChange[] }[] }

interface Inbound {
  phone: string;
  nome: string | null;
  buttonId: string | null; // null = free-form message (texto, áudio, etc.)
  // Texto cru do botão do template, antes de qualquer mapeamento. O funil TURBO
  // usa buttonId; a campanha salus_agosto classifica pelo texto, porque seus
  // botões são outros ("Tenho interesse" / "Não tenho interesse").
  buttonText: string | null;
  // Corpo de uma mensagem de texto digitada (null para botão, áudio, mídia).
  // O funil FOCUS aceita "1"/"2" digitados como equivalentes aos botões.
  text: string | null;
}

// Clique em botão do TEMPLATE (turbo_invite) — a Meta entrega como
// type "button" com o texto do botão, sem id nosso. O template é a mensagem de
// abertura do funil, então "Posso te contar como?" equivale ao yes da etapa 1
// (handleButton garante a linha do funil antes de avançar 1→2).
function mapTemplateButton(text: string | null | undefined): string | null {
  const t = (text ?? "").toLowerCase();
  if (t.includes("te contar como") || t.includes("me contar como")) return BTN_YES_1;
  if (t.includes("tenho interesse")) return BTN_NO[0]; // "não tenho interesse"
  return null; // botão desconhecido → tratado como entrada comum no funil
}

// Pulls the inbound messages out of a payload, ignoring status events. Button
// clicks come through as `interactive.button_reply` (our funnel messages) or
// as type "button" (template quick replies).
function extractInbound(payload: WaPayload): Inbound[] {
  const out: Inbound[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const value = change.value ?? {};
      if (!value.messages || value.messages.length === 0) continue; // statuses-only
      const nameByWaId = new Map<string, string | null>();
      for (const c of value.contacts ?? []) {
        if (c.wa_id) nameByWaId.set(c.wa_id, c.profile?.name ?? null);
      }
      for (const m of value.messages) {
        const phone = normalizeBrPhone(m.from);
        if (!phone) continue;
        let buttonId = m.interactive?.button_reply?.id ?? null;
        let buttonText: string | null = null;
        if (m.type === "button") {
          buttonText = m.button?.text ?? m.button?.payload ?? null;
          if (!buttonId) buttonId = mapTemplateButton(buttonText);
        } else if (m.interactive?.button_reply?.title) {
          buttonText = m.interactive.button_reply.title;
        }
        out.push({
          phone,
          nome: nameByWaId.get(m.from ?? "") ?? null,
          buttonId,
          buttonText,
          text: m.type === "text" ? (m.text?.body ?? null) : null,
        });
      }
    }
  }
  return out;
}

type Admin = ReturnType<typeof createClient>;

async function recordError(admin: Admin, phone: string, error: string) {
  await admin.schema("leads").from("turbo_funnel")
    .update({ last_error: error.slice(0, 500) })
    .eq("phone", phone);
}

// Marca o contato: nome + tag 'disparo_turbo' em clint_forwarded_deals.
// Roda em todo clique de botão; o RPC é idempotente, e tagged_at só registra a
// primeira vez.
async function tagContact(admin: Admin, phone: string, nome: string | null) {
  const { data, error } = await admin
    .schema("leads")
    .rpc("turbo_tag_clint_deals", { p_phone: phone, p_nome: nome });
  if (error) {
    log.error("tag_failed", { phone, error: String(error) });
    return;
  }
  await admin.schema("leads").from("turbo_funnel")
    .update({ tagged_at: new Date().toISOString(), nome })
    .eq("phone", phone).is("tagged_at", null);
  log.info("tagged", { phone, dealsUpdated: data });
}

// Entrada no funil: primeiro contato de um número → msg 1. O INSERT com
// ignoreDuplicates é o claim — só quem criou a linha envia.
async function handleEntry(admin: Admin, cfg: WhatsAppConfig, inbound: Inbound) {
  const { data, error } = await admin.schema("leads").from("turbo_funnel")
    .upsert(
      { phone: inbound.phone, nome: inbound.nome, stage: 1 },
      { onConflict: "phone", ignoreDuplicates: true },
    )
    .select("phone");

  if (error) {
    log.error("entry_claim_failed", { phone: inbound.phone, error: String(error) });
    return;
  }
  if (!data || data.length === 0) return; // já está no funil — ignora

  const res = await sendButtons(cfg, inbound.phone, MSG_1, [
    { id: BTN_YES_1, title: T_CONTA_COMO },
    { id: BTN_NO[0], title: T_SEM_INTERESSE },
  ]);
  if (!res.ok) {
    log.error("msg1_send_failed", { phone: inbound.phone, status: res.status, error: res.error });
    await recordError(admin, inbound.phone, res.error ?? `http ${res.status}`);
  }
}

// Avança o funil em um clique de botão. Cada transição é um UPDATE condicional
// — o caller que não satisfaz o predicado perde o claim e não envia nada.
async function handleButton(admin: Admin, cfg: WhatsAppConfig, inbound: Inbound) {
  const { phone, buttonId, nome } = inbound;
  const nowIso = new Date().toISOString();

  // Clique de botão sem linha no funil não deveria acontecer (o funil é quem
  // manda os botões), mas garante a linha para os UPDATEs abaixo.
  await admin.schema("leads").from("turbo_funnel").upsert(
    { phone, nome, stage: 1 },
    { onConflict: "phone", ignoreDuplicates: true },
  );

  // Qualquer clique marca o contato (nome + tag em clint_forwarded_deals).
  await tagContact(admin, phone, nome);

  if (BTN_NO.includes(buttonId ?? "")) {
    const { data, error } = await admin.schema("leads").from("turbo_funnel")
      .update({ opted_out_at: nowIso })
      .eq("phone", phone).is("opted_out_at", null)
      .select("phone");
    if (error) {
      log.error("optout_claim_failed", { phone, error: String(error) });
      return;
    }
    if (!data || data.length === 0) return; // já tinha optado por sair
    const res = await sendText(cfg, phone, MSG_OPT_OUT);
    if (!res.ok) await recordError(admin, phone, res.error ?? `http ${res.status}`);
    log.info("opted_out", { phone });
    return;
  }

  // Transições positivas: (botão, stage esperado) → próxima mensagem.
  let expectedStage: number;
  let nextStage: number;
  if (buttonId === BTN_YES_1) {
    expectedStage = 1;
    nextStage = 2;
  } else if (buttonId === BTN_YES_2) {
    expectedStage = 2;
    nextStage = 3;
  } else if (buttonId === BTN_YES_3) {
    expectedStage = 3;
    nextStage = 4;
  } else {
    log.warn("unknown_button", { phone, buttonId });
    return;
  }

  const patch: Record<string, unknown> = { stage: nextStage };
  if (nextStage === 4) patch.completed_at = nowIso;

  const { data, error } = await admin.schema("leads").from("turbo_funnel")
    .update(patch)
    .eq("phone", phone).eq("stage", expectedStage).is("opted_out_at", null)
    .select("phone");
  if (error) {
    log.error("advance_claim_failed", { phone, buttonId, error: String(error) });
    return;
  }
  if (!data || data.length === 0) return; // retry da Meta ou clique atrasado

  let res;
  if (nextStage === 2) {
    res = await sendButtons(cfg, phone, MSG_2, [
      { id: BTN_YES_2, title: T_PARTICIPAR },
      { id: BTN_NO[1], title: T_SEM_INTERESSE },
    ], VIDEO_KATHY);
  } else if (nextStage === 3) {
    res = await sendButtons(cfg, phone, MSG_3, [
      { id: BTN_YES_3, title: T_PARTICIPAR },
      { id: BTN_NO[2], title: T_SEM_INTERESSE },
    ], VIDEO_RAVEL);
  } else {
    res = await sendCtaUrl(cfg, phone, MSG_FINAL, MSG_FINAL_BUTTON, TURBO_LINK);
  }

  if (!res.ok) {
    log.error("advance_send_failed", { phone, nextStage, status: res.status, error: res.error });
    await recordError(admin, phone, res.error ?? `http ${res.status}`);
  } else {
    log.info("advanced", { phone, stage: nextStage });
  }
}

// --- Campanha salus_agosto ---------------------------------------------------
//
// O template MM Lite do disparo de agosto/2026 traz dois botões de resposta
// rápida. Diferente do funil TURBO (várias etapas), aqui cada botão tem um
// desfecho único e o funil termina na primeira resposta:
//
//   "Tenho interesse"      → mensagem de espera + lead no Clint na fase SDR,
//                            com a tag disparo_salus_agosto
//   "Não tenho interesse"  → mensagem de despedida; sai da lista
//
// Idempotência: reply_sent_at em leads.whatsapp_blast é o claim, no mesmo
// padrão do funil TURBO — um UPDATE condicional (WHERE reply_sent_at IS NULL)
// que o Postgres re-checa sob o row lock, então entregas duplicadas da Meta
// nunca respondem duas vezes.

// Pipeline Clint "SDR" (grupo Comercial) e sua fase de entrada.
//
// Cuidado com o vocabulário: no Clint "SDR" é uma ORIGIN (o funil inteiro), não
// uma fase. A primeira fase dele, order=1 tipo BASE, chama-se "NOVO LEAD" — é
// onde um lead recém-chegado deve nascer. Ambos são sobrescrevíveis por env
// para que trocar de funil não exija deploy.
const SALUS_ORIGIN_ID = Deno.env.get("CLINT_SALUS_ORIGIN_ID") ??
  "f9809b84-e5df-49e3-8d69-7eab93eadb9c";
const SALUS_STAGE_LABEL = Deno.env.get("CLINT_SALUS_STAGE_LABEL") ?? "NOVO LEAD";

/**
 * Cria o lead no Clint: contato (achado ou criado), tag da campanha e deal na
 * fase SDR. Devolve o que gravar em leads.whatsapp_blast. Compartilhado pelas
 * campanhas salus_agosto e focus_agosto — só a tag muda.
 *
 * Nenhuma falha aqui é fatal para a conversa — a mensagem de espera já foi
 * enviada. Cada erro é persistido em clint_error para reprocessamento manual,
 * em vez de derrubar a entrega do webhook.
 */
async function createClintLead(
  phone: string,
  nome: string | null,
  tagName: string,
): Promise<Record<string, unknown>> {
  const apiKey = Deno.env.get("CLINT_API_KEY");
  const originId = SALUS_ORIGIN_ID;
  const nowIso = new Date().toISOString();

  if (!apiKey) return { clint_error: "clint_api_key_unset" };

  const patch: Record<string, unknown> = {};
  // Erros se acumulam: tag e deal falham por motivos independentes, e gravar só
  // o último esconde metade da causa quando se vai reprocessar a campanha.
  const errors: string[] = [];

  // 1. Contato — reaproveita o existente para não duplicar no CRM.
  const contact = await findOrCreateContact(apiKey, phone, nome);
  if (!contact.contactId) {
    return { clint_error: (contact.error ?? "contact_failed").slice(0, 500) };
  }
  patch.clint_contact_id = contact.contactId;

  // 2. Tag da campanha (criada na primeira vez que alguém demonstra interesse).
  const tag = await ensureTag(apiKey, tagName);
  if (tag.ok && tag.data) {
    // Relê o contato: addTagToContact precisa das tags atuais para não
    // sobrescrever as que já existem.
    const full = await findContactByPhone(apiKey, phone);
    const target = full.ok && full.data ? full.data : { id: contact.contactId };
    const tagged = await addTagToContact(apiKey, target, tag.data);
    if (tagged.ok) patch.clint_tagged_at = nowIso;
    else errors.push(`tag: ${(tagged.error ?? tagged.raw ?? "").slice(0, 200)}`);
  } else {
    errors.push(`tag: ${(tag.error ?? tag.raw ?? "tag_unresolved").slice(0, 200)}`);
  }

  // 3. Deal na fase SDR. O label é resolvido para UUID em runtime (a API de
  // origins é somente leitura), então renomear a fase no Clint só quebra isto
  // se o novo nome divergir de CLINT_SALUS_STAGE_LABEL.
  let stageId: string | undefined;
  const origin = await getOrigin(apiKey, originId);
  if (origin.ok && origin.data?.stages) {
    stageId = resolveStageByLabel(origin.data.stages, SALUS_STAGE_LABEL)?.id;
    if (!stageId) {
      log.warn("salus_stage_not_found", {
        stage: SALUS_STAGE_LABEL,
        available: origin.data.stages.map((st) => st.label),
      });
    }
  }

  // Sem stage_id o deal ainda é criado — cai na primeira fase da origin, que é
  // muito melhor que perder o lead.
  const deal = await createDeal(apiKey, {
    originId,
    stageId,
    contactId: contact.contactId,
    name: nome ?? phone,
  });
  if (deal.ok && deal.data?.id) {
    patch.clint_deal_id = deal.data.id;
    patch.clint_deal_at = nowIso;
  } else {
    errors.push(`deal: ${(deal.error ?? deal.raw ?? `http ${deal.status}`).slice(0, 200)}`);
  }

  patch.clint_error = errors.length > 0 ? errors.join(" | ").slice(0, 500) : null;
  return patch;
}

/** Trata uma resposta de contato da campanha salus_agosto. */
async function handleSalusReply(
  admin: Admin,
  cfg: WhatsAppConfig,
  inbound: Inbound,
  row: { id: string; nome: string | null },
) {
  const rowId = row.id;
  const { phone, buttonText } = inbound;
  const nowIso = new Date().toISOString();
  const outcome = classifySalusButton(buttonText);

  // O nome da planilha é a fonte autoritativa — foi conferido por quem montou a
  // lista, enquanto o do perfil do WhatsApp costuma ser apelido, emoji ou nome
  // de empresa. Só usamos o perfil para PREENCHER um nome ausente, nunca para
  // substituir um existente (e nunca para sobrescrevê-lo com null).
  const nome = row.nome ?? inbound.nome;

  // Texto livre: registra que respondeu e não dispara nada automático.
  if (!outcome) {
    await admin.schema("leads").from("whatsapp_blast")
      .update({ replied_at: nowIso })
      .eq("id", rowId).is("replied_at", null);
    log.info("salus_freeform_reply", { phone });
    return;
  }

  // Claim: só a primeira entrega responde.
  const { data, error } = await admin.schema("leads").from("whatsapp_blast")
    .update({
      replied_at: nowIso,
      reply_outcome: outcome,
      reply_sent_at: nowIso,
      ...(row.nome ? {} : nome ? { nome } : {}),
    })
    .eq("id", rowId).is("reply_sent_at", null)
    .select("id");
  if (error) {
    log.error("salus_claim_failed", { phone, error: String(error) });
    return;
  }
  if (!data || data.length === 0) return; // retry da Meta ou clique repetido

  const res = await sendText(
    cfg,
    phone,
    outcome === "interested" ? MSG_SALUS_INTERESSE : MSG_SALUS_SEM_INTERESSE,
  );

  const patch: Record<string, unknown> = res.ok
    ? { reply_message_id: res.messageId ?? null, reply_error: null }
    : { reply_error: (res.error ?? `http ${res.status}`).slice(0, 500) };

  if (!res.ok) {
    log.error("salus_reply_send_failed", { phone, outcome, status: res.status, error: res.error });
  }

  if (outcome === "interested") {
    Object.assign(patch, await createClintLead(phone, nome, SALUS_TAG));
  }

  await admin.schema("leads").from("whatsapp_blast").update(patch).eq("id", rowId);
  log.info("salus_handled", { phone, outcome, replied: res.ok, deal: patch.clint_deal_id ?? null });
}

interface BlastRow {
  id: string;
  campaign: string;
  nome: string | null;
  funnelStage: number;
  replyOutcome: string | null;
  clintDealId: string | null;
}

/** Campanhas cujas respostas este webhook trata (as demais caem no TURBO). */
const ROUTED_CAMPAIGNS = [SALUS_CAMPAIGN, FOCUS_CAMPAIGN];

/**
 * Resolve a qual campanha de blast um telefone pertence.
 *
 * Roda ANTES do funil TURBO: sem isso, a resposta de quem recebeu um disparo
 * cairia em handleEntry e receberia a mensagem de abertura do TURBO. Se o
 * telefone está em mais de uma campanha, vale a mais recente — é a mensagem
 * que ele acabou de receber e está respondendo.
 */
async function findBlastRow(admin: Admin, phone: string): Promise<BlastRow | null> {
  // Casar por igualdade exata NÃO funciona: o WhatsApp entrega o remetente sem
  // o nono dígito (5561991414524 chega como 556191414524), então a linha nunca
  // era encontrada e o contato caía no funil TURBO — recebendo a mensagem de
  // despedida errada e nunca chegando ao Clint.
  const candidates = brPhoneVariants(phone);
  const { data, error } = await admin.schema("leads").from("whatsapp_blast")
    .select("id, campaign, nome, funnel_stage, reply_outcome, clint_deal_id")
    .in("campaign", ROUTED_CAMPAIGNS)
    .in("phone", candidates.length > 0 ? candidates : [phone])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    log.error("blast_lookup_failed", { phone, error: String(error) });
    return null;
  }
  if (!data?.id) return null;
  return {
    id: data.id as string,
    campaign: data.campaign as string,
    nome: (data.nome as string) ?? null,
    funnelStage: Number(data.funnel_stage ?? 1),
    replyOutcome: (data.reply_outcome as string) ?? null,
    clintDealId: (data.clint_deal_id as string) ?? null,
  };
}

// --- Campanha focus_agosto (BRL FOCUS, Brasília 28–30/08) --------------------
//
// Funil de três mensagens; ver _shared/focus-blast.ts para o desenho. Estado
// em leads.whatsapp_blast.funnel_stage. Cada avanço é um UPDATE condicional
// (WHERE funnel_stage = N AND opted_out_at IS NULL) — quem não satisfaz o
// predicado perde o claim e não envia nada, então retries da Meta e cliques
// repetidos nunca reenviam uma etapa. O lead no Clint é criado UMA vez, gateado
// por reply_sent_at (mesmo claim da salus_agosto).

/** Só a primeira vez que o contato demonstra interesse cria o lead no Clint. */
async function claimFocusLead(
  admin: Admin,
  rowId: string,
  phone: string,
  nome: string | null,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const { data, error } = await admin.schema("leads").from("whatsapp_blast")
    .update({ reply_outcome: "interested", reply_sent_at: nowIso })
    .eq("id", rowId).is("reply_sent_at", null)
    .select("id");
  if (error) {
    log.error("focus_lead_claim_failed", { phone, error: String(error) });
    return;
  }
  if (!data || data.length === 0) return; // já é lead (ou já recusou)

  const patch = await createClintLead(phone, nome, FOCUS_TAG);
  await admin.schema("leads").from("whatsapp_blast").update(patch).eq("id", rowId);
  log.info("focus_lead", { phone, deal: patch.clint_deal_id ?? null, error: patch.clint_error ?? null });
}

/** Trata uma resposta de contato da campanha focus_agosto. */
async function handleFocusReply(
  admin: Admin,
  cfg: WhatsAppConfig,
  inbound: Inbound,
  row: BlastRow,
) {
  const rowId = row.id;
  const { phone } = inbound;
  const nowIso = new Date().toISOString();
  // Nome da planilha é autoritativo; o do perfil do WhatsApp só preenche ausência.
  const nome = row.nome ?? inbound.nome;
  const reply = classifyFocusReply(inbound);

  // Texto livre: registra que respondeu e não dispara nada automático.
  if (!reply) {
    await admin.schema("leads").from("whatsapp_blast")
      .update({ replied_at: nowIso, ...(row.nome ? {} : nome ? { nome } : {}) })
      .eq("id", rowId).is("replied_at", null);
    log.info("focus_freeform_reply", { phone, stage: row.funnelStage });
    return;
  }

  // Primeira resposta de qualquer tipo carimba replied_at (e o nome, se faltava).
  await admin.schema("leads").from("whatsapp_blast")
    .update({ replied_at: nowIso, ...(row.nome ? {} : nome ? { nome } : {}) })
    .eq("id", rowId).is("replied_at", null);

  // --- "Não tenho interesse" / "2": encerra em silêncio ----------------------
  // Sem mensagem de despedida (decisão de 27/08): só marca opted_out_at, que
  // trava os avanços do funil, e o desfecho na linha.
  if (reply.outcome === "no") {
    const { data, error } = await admin.schema("leads").from("whatsapp_blast")
      .update({ opted_out_at: nowIso })
      .eq("id", rowId).is("opted_out_at", null)
      .select("id");
    if (error) {
      log.error("focus_optout_claim_failed", { phone, error: String(error) });
      return;
    }
    if (!data || data.length === 0) return; // já tinha optado por sair

    // reply_outcome só vira not_interested se ainda não era lead — quem já
    // entrou no Clint fica registrado como interessado + opted_out_at, para o
    // SDR ver as duas coisas.
    await admin.schema("leads").from("whatsapp_blast")
      .update({ reply_outcome: "not_interested", reply_sent_at: nowIso })
      .eq("id", rowId).is("reply_sent_at", null);
    log.info("focus_opted_out", { phone, stage: row.funnelStage });
    return;
  }

  // --- "Quero mais informações" / "Quero participar" / "1" -------------------
  // A etapa do clique vem do botão quando ele a carrega; "1" digitado usa a
  // etapa atual da linha.
  const stage = reply.stage ?? row.funnelStage;

  // Qualquer "sim" — "Quero mais informações" na etapa 1, "Quero participar"
  // nas seguintes, ou "1" digitado — já vira lead no Clint (pedido de 27/08:
  // o SDR quer o contato assim que ele demonstra interesse, sem esperar o
  // segundo clique). claimFocusLead é idempotente: uma vez por telefone.
  await claimFocusLead(admin, rowId, phone, nome);

  if (stage >= 4) return; // funil já terminou; nada mais a enviar

  const nextStage = stage + 1;
  const { data, error } = await admin.schema("leads").from("whatsapp_blast")
    .update({ funnel_stage: nextStage, funnel_stage_at: nowIso })
    .eq("id", rowId).eq("funnel_stage", stage).is("opted_out_at", null)
    .select("id");
  if (error) {
    log.error("focus_advance_claim_failed", { phone, stage, error: String(error) });
    return;
  }
  if (!data || data.length === 0) return; // retry da Meta ou clique atrasado

  // Etapa 4 = "Quero participar" no vídeo do Ravell: o lead já foi garantido
  // acima e não há mensagem final (decisão de 27/08) — só registra o avanço.
  if (nextStage === 4) {
    log.info("focus_advanced", { phone, stage: nextStage });
    return;
  }

  let res;
  if (nextStage === 2) {
    const buttons = [
      { id: FOCUS_BTN_YES[2], title: FOCUS_T_PARTICIPAR },
      { id: FOCUS_BTN_NO[2], title: FOCUS_T_SEM_INTERESSE },
    ];
    res = await sendButtons(cfg, phone, MSG_FOCUS_DEPOIMENTO, buttons, FOCUS_VIDEO_DEPOIMENTO);
    if (!res.ok) {
      // Vídeo ausente/recusado pela Meta → cai para o link do Drive em texto,
      // para o contato não ficar sem resposta.
      log.warn("focus_video_fallback", { phone, status: res.status, error: res.error });
      res = await sendButtons(
        cfg,
        phone,
        `${MSG_FOCUS_DEPOIMENTO}\n\n${FOCUS_DEPOIMENTO_DRIVE_URL}`,
        buttons,
      );
    }
  } else {
    res = await sendButtons(cfg, phone, MSG_FOCUS_RAVELL, [
      { id: FOCUS_BTN_YES[3], title: FOCUS_T_PARTICIPAR },
      { id: FOCUS_BTN_NO[3], title: FOCUS_T_SEM_INTERESSE },
    ], FOCUS_VIDEO_RAVELL);
  }

  if (!res.ok) {
    log.error("focus_advance_send_failed", { phone, nextStage, status: res.status, error: res.error });
    await admin.schema("leads").from("whatsapp_blast")
      .update({ reply_error: (res.error ?? `http ${res.status}`).slice(0, 500) })
      .eq("id", rowId);
  } else {
    log.info("focus_advanced", { phone, stage: nextStage });
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // --- GET: verification handshake -----------------------------------------
  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    const verifyToken = Deno.env.get("WHATSAPP_VERIFY_TOKEN");

    if (!verifyToken) {
      log.error("verify_token_unset");
      return textResponse("Server misconfigured", 500);
    }
    if (mode === "subscribe" && token === verifyToken && challenge) {
      log.info("handshake_ok");
      return textResponse(challenge, 200);
    }
    log.warn("handshake_rejected", { mode, hasChallenge: Boolean(challenge) });
    return textResponse("Forbidden", 403);
  }

  // --- POST: live events ----------------------------------------------------
  if (req.method === "POST") {
    const t0 = performance.now();
    try {
      const rawBody = await req.text();
      const appSecret = Deno.env.get("WHATSAPP_APP_SECRET") ?? Deno.env.get("APP_SECRET");
      if (appSecret) {
        const valid = await verifyMetaSignature(appSecret, req.headers.get("x-hub-signature-256"), rawBody);
        if (!valid) {
          log.warn("invalid_signature");
          return textResponse("Invalid signature", 401);
        }
      } else {
        log.warn("app_secret_unset_skipping_signature_check");
      }

      let payload: WaPayload;
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return textResponse("Invalid JSON", 400);
      }

      // Loga callbacks de status (sent/delivered/read/failed) — é o único
      // lugar onde a Meta explica por que uma mensagem aceita não chegou
      // (template pausado, limite de marketing por usuário, número inválido…).
      for (const entry of payload.entry ?? []) {
        for (const change of entry.changes ?? []) {
          for (const s of change.value?.statuses ?? []) {
            const level = s.status === "failed" ? "error" : "info";
            log[level]("message_status", {
              status: s.status,
              recipient: s.recipient_id,
              messageId: s.id,
              errors: s.errors ?? null,
            });
          }
        }
      }

      const inbounds = extractInbound(payload);
      if (inbounds.length > 0) {
        const cfg = getWhatsAppConfig();
        if (!cfg) {
          log.error("whatsapp_not_configured");
          return textResponse("EVENT_RECEIVED", 200);
        }
        const admin = createClient(
          Deno.env.get("SUPABASE_URL") ?? "",
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
          { auth: { autoRefreshToken: false, persistSession: false } },
        );
        for (const inbound of inbounds) {
          // As campanhas de blast têm precedência: quem está numa dessas
          // listas nunca entra no funil TURBO.
          const blastRow = await findBlastRow(admin, inbound.phone);
          if (blastRow?.campaign === FOCUS_CAMPAIGN) {
            await handleFocusReply(admin, cfg, inbound, blastRow);
            continue;
          }
          if (blastRow?.campaign === SALUS_CAMPAIGN) {
            await handleSalusReply(admin, cfg, inbound, blastRow);
            continue;
          }
          if (inbound.buttonId) await handleButton(admin, cfg, inbound);
          else await handleEntry(admin, cfg, inbound);
        }
      }

      log.info("event_processed", { inbound: inbounds.length, durationMs: performance.now() - t0 });
      return textResponse("EVENT_RECEIVED", 200);
    } catch (error) {
      captureError(error, { fn: FN, operation: "post" });
      log.error("unhandled", { error: String(error) });
      await flush();
      // 200 anyway — a 5xx makes Meta retry aggressively and can disable the
      // subscription. Logged for reprocessing.
      return textResponse("EVENT_RECEIVED", 200);
    }
  }

  return textResponse("Method not allowed", 405);
});
