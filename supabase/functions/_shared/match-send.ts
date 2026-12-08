// Dar match de uma empresa em outra e avisar quem recebeu (e-mail, WhatsApp
// via uazapi, push do PWA). Usado por:
//   - match-notify: o usuário deu match no app/web (já autenticado e validado);
//   - match-whatsapp-webhook: a empresa tocou "Match" no aviso de nova
//     empresa do interesse que chegou pelo WhatsApp.
// Quem chama confere o acesso ao Match e a empresa de origem; aqui ficam as
// regras do match em si (destino na vitrine, anúncio do próprio destino) e as
// notificações.

import { formatPhone, sendWhatsApp } from "./uazapi.ts";
import { loadMatchWhatsAppInstance } from "./match-whatsapp.ts";
import { loadAndRenderTemplate } from "./match-templates.ts";
import { matchUsersOfCompanies, pushToUsers } from "./match-push.ts";

const APP_URL =
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br";
const EMAIL_FROM =
  Deno.env.get("MATCH_EMAIL_FROM") ??
  Deno.env.get("COMPANY_EMAIL_FROM") ??
  "BRL Match <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

async function sendResendEmail(
  to: string,
  subject: string,
  html: string,
): Promise<string> {
  if (!RESEND_KEY) return "failed:no_resend_key";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_KEY}`,
      },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html }),
    });
    if (!r.ok) {
      const body = await r.text();
      console.error("match-send email send failed", body);
      return `failed:resend_${r.status}`;
    }
    return "sent";
  } catch (e) {
    console.error("match-send email exception", e);
    return `failed:${(e as Error).message}`;
  }
}

function toDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = formatPhone(raw);
  return digits || null;
}

export interface SendMatchInput {
  fromCompanyId: string;
  toCompanyId: string;
  /** Quem deu o match (match.interests.from_user_id). */
  fromUserId: string;
  listingId?: string | null;
}

export interface SendMatchResult {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Cria o match (match.interests) e avisa a empresa que recebeu. Devolve o
 * status HTTP e o corpo que a edge function responde.
 */
export async function sendMatch(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  { fromCompanyId, toCompanyId, fromUserId, listingId }: SendMatchInput,
): Promise<SendMatchResult> {
  if (fromCompanyId === toCompanyId) {
    return { status: 400, body: { error: "Cannot match your own company" } };
  }

  const matchSchema = supabase.schema("match");

  // Destino precisa estar na vitrine — exceto quando é a resposta a um match
  // que ele mesmo mandou (o perfil pode ter saído do ar depois).
  const { data: targetProfile } = await matchSchema
    .from("profiles")
    .select("is_published")
    .eq("company_id", toCompanyId)
    .maybeSingle();
  if (!targetProfile?.is_published) {
    const { data: reverse } = await matchSchema
      .from("interests")
      .select("id")
      .eq("from_company_id", toCompanyId)
      .eq("to_company_id", fromCompanyId)
      .maybeSingle();
    if (!reverse) {
      return { status: 404, body: { error: "Esta empresa não está disponível no BRL Match." } };
    }
  }

  let validatedListingId: string | null = null;
  if (listingId) {
    const { data: lookup, error: lookupError } = await matchSchema
      .from("profile_products")
      .select("id, profile_id")
      .eq("id", listingId)
      .maybeSingle();
    if (lookupError) {
      console.error("listing lookup error", lookupError);
      return { status: 500, body: { error: "Failed to verify listing" } };
    }
    if (!lookup) return { status: 404, body: { error: "Listing not found" } };
    const { data: ownerProfile, error: ownerError } = await matchSchema
      .from("profiles")
      .select("company_id")
      .eq("id", lookup.profile_id)
      .maybeSingle();
    if (ownerError || ownerProfile?.company_id !== toCompanyId) {
      return { status: 400, body: { error: "Listing does not belong to the target company" } };
    }
    validatedListingId = listingId;
  }

  const { data: inserted, error: insertError } = await matchSchema
    .from("interests")
    .insert({
      from_company_id: fromCompanyId,
      to_company_id: toCompanyId,
      from_user_id: fromUserId,
      listing_id: validatedListingId,
      notified_at: new Date().toISOString(),
    })
    .select("*")
    .maybeSingle();

  if (insertError) {
    if (insertError.code === "23505") {
      return { status: 409, body: { error: "Você já enviou um match para essa empresa." } };
    }
    console.error("insert interest error", insertError);
    return { status: 500, body: { error: insertError.message } };
  }

  const interestId = inserted!.id as string;

  const { data: finalInterest } = await matchSchema
    .from("interests")
    .select("*")
    .eq("id", interestId)
    .maybeSingle();

  const isMutual = finalInterest?.status === "mutual";

  const { data: recipientProfile } = await matchSchema
    .from("profiles")
    .select("whatsapp_contact, email_contact")
    .eq("company_id", toCompanyId)
    .maybeSingle();

  const { data: recipientCompany } = await supabase
    .schema("shared")
    .from("companies")
    .select("name, trading_name")
    .eq("id", toCompanyId)
    .maybeSingle();

  const recipientName =
    recipientCompany?.trading_name || recipientCompany?.name || "Empresa";

  const recipientContact = {
    whatsapp: recipientProfile?.whatsapp_contact ?? null,
    email: recipientProfile?.email_contact ?? null,
  };

  let emailStatus = "skipped_no_email";
  let whatsappStatus = "skipped_no_phone";

  try {
    const { data: senderProfile } = await supabase
      .schema("shared")
      .from("profiles")
      .select("full_name, email, phone")
      .eq("id", fromUserId)
      .maybeSingle();
    const { data: senderCompany } = await supabase
      .schema("shared")
      .from("companies")
      .select("name, trading_name")
      .eq("id", fromCompanyId)
      .maybeSingle();
    const { data: senderMatchProfile } = await matchSchema
      .from("profiles")
      .select("whatsapp_contact, email_contact, display_name")
      .eq("company_id", fromCompanyId)
      .maybeSingle();
    // Contatos comerciais do perfil do Match. (A busca antiga pelo login do
    // destinatário lia shared.profiles.company_id, coluna removida na Fase 3
    // de entitlements — na prática sempre caía aqui.)
    const recipientEmail = recipientProfile?.email_contact ?? null;
    const recipientPhoneRaw = recipientProfile?.whatsapp_contact ?? null;
    const recipientPhoneDigits = toDigits(recipientPhoneRaw);

    let productName: string | null = null;
    if (validatedListingId) {
      const { data: prod } = await matchSchema
        .from("profile_products")
        .select("name")
        .eq("id", validatedListingId)
        .maybeSingle();
      productName = (prod as { name?: string } | null)?.name ?? null;
    }

    const senderName =
      senderProfile?.full_name ??
      senderCompany?.trading_name ??
      senderCompany?.name ??
      "Alguém";
    const senderCompanyName =
      senderMatchProfile?.display_name ??
      senderCompany?.trading_name ??
      senderCompany?.name ??
      "Empresa";
    const senderWhatsAppRaw =
      senderMatchProfile?.whatsapp_contact ?? senderProfile?.phone ?? null;
    const senderEmailContact =
      senderMatchProfile?.email_contact ?? senderProfile?.email ?? null;
    const senderPhoneDigits = toDigits(senderWhatsAppRaw);

    const matchesUrl = `${APP_URL.replace(/\/$/, "")}/match/matches`;
    const listingTitle = productName ?? "perfil";

    const replyMailtoUrl = senderEmailContact
      ? `mailto:${senderEmailContact}?subject=${encodeURIComponent(
          `BRL Match — ${listingTitle}`,
        )}`
      : null;

    const waMeText = `Oi ${senderName}, vi seu interesse no BRL Match no anúncio "${listingTitle}". Posso te apresentar mais detalhes?`;
    const waMeLink = senderPhoneDigits
      ? `https://wa.me/${senderPhoneDigits}?text=${encodeURIComponent(waMeText)}`
      : null;

    const productLineHtml = productName
      ? `<p style="margin:8px 0;color:#374151"><strong>Sobre:</strong> ${productName}</p>`
      : "";
    const contactsBlockHtml =
      (senderWhatsAppRaw
        ? `<p style="margin:8px 0;color:#374151;font-size:13px"><strong>WhatsApp:</strong> ${senderWhatsAppRaw}</p>`
        : "") +
      (senderEmailContact
        ? `<p style="margin:8px 0;color:#374151;font-size:13px"><strong>Email:</strong> ${senderEmailContact}</p>`
        : "");
    const productLineText = productName ? `\n📦 Sobre: ${productName}\n` : "";
    const contactsLineText =
      (senderWhatsAppRaw ? `\n📱 WhatsApp: ${senderWhatsAppRaw}` : "") +
      (senderEmailContact ? `\n✉️ Email: ${senderEmailContact}` : "");

    const tplVars = {
      sender_name: senderName,
      sender_company: senderCompanyName,
      product_line: productLineHtml,
      product_text: productLineText,
      contacts_block: contactsBlockHtml,
      contacts_text: contactsLineText,
      matches_url: matchesUrl,
      reply_mailto_url: replyMailtoUrl ?? "",
      wa_me_link: waMeLink ?? "",
      listing_title: listingTitle,
    };

    const templateKey = isMutual ? "match_mutual" : "match_received";

    if (recipientEmail) {
      const emailTpl = await loadAndRenderTemplate(
        supabase,
        templateKey,
        "email",
        tplVars,
      );
      if (emailTpl) {
        emailStatus = await sendResendEmail(
          recipientEmail,
          emailTpl.subject ?? "",
          emailTpl.body,
        );
      } else {
        emailStatus = "failed:no_template";
      }
    }

    if (recipientPhoneDigits) {
      const waTpl = await loadAndRenderTemplate(
        supabase,
        templateKey,
        "whatsapp",
        tplVars,
      );
      if (!waTpl) {
        whatsappStatus = "failed:no_template";
      } else {
        // A instância escolhida em Match › Configurações › WhatsApp.
        const wa = await loadMatchWhatsAppInstance(supabase);
        if (!wa) {
          whatsappStatus = "skipped_not_configured";
        } else {
          const res = await sendWhatsApp(
            wa,
            recipientPhoneDigits,
            waTpl.body,
            undefined,
            { trackSource: "brl_match_notify", trackId: interestId },
          );
          whatsappStatus = res.status;
        }
      }
    }
  } catch (notifyErr) {
    console.error("match-send notification failed (non-blocking)", notifyErr);
  }

  // Push para o PWA de quem recebeu (melhor esforço).
  let pushStatus: Record<string, unknown> = { skipped: "not_attempted" };
  try {
    const { data: senderView } = await matchSchema
      .from("profiles")
      .select("display_name")
      .eq("company_id", fromCompanyId)
      .maybeSingle();
    const { data: senderCo } = await supabase
      .schema("shared")
      .from("companies")
      .select("name, trading_name")
      .eq("id", fromCompanyId)
      .maybeSingle();
    const senderLabel =
      senderView?.display_name || senderCo?.trading_name || senderCo?.name || "Uma empresa";
    const recipients = await matchUsersOfCompanies(supabase, [toCompanyId], fromUserId);
    pushStatus = { ...(await pushToUsers(supabase, recipients, "matches", isMutual
      ? {
          title: "Match mútuo! 🎉",
          body: `${senderLabel} também deu match com você. Que tal puxar conversa?`,
          url: "/m/matches?aba=mutuos",
          tag: `match-${fromCompanyId}`,
        }
      : {
          title: "Nova empresa deu match com você",
          body: `${senderLabel} quer fazer negócio com a sua empresa.`,
          url: "/m/matches",
          tag: `match-${fromCompanyId}`,
        })) };
  } catch (pushErr) {
    console.error("match-send push failed (non-blocking)", pushErr);
    pushStatus = { failed: 1 };
  }

  try {
    await matchSchema
      .from("interests")
      .update({
        notify_email_status: emailStatus,
        notify_whatsapp_status: whatsappStatus,
      })
      .eq("id", interestId);
  } catch (e) {
    console.error("match-send audit update failed", e);
  }

  return {
    status: 200,
    body: {
      success: true,
      isMutual,
      recipientName,
      recipientContact,
      notify_email_status: emailStatus,
      notify_whatsapp_status: whatsappStatus,
      push: pushStatus,
    },
  };
}
