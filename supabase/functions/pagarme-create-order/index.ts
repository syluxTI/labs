// Abre um pedido na pagar.me para uma oferta do checkout público — Pix, cartão
// ou boleto.
//
// Público (o comprador vem de uma LP externa e não tem conta), então é o
// endpoint mais exposto da integração. As defesas, em ordem:
//
//   1. O PREÇO É RECALCULADO AQUI. O corpo manda o que quer comprar (oferta,
//      quantidade, cupom, parcelas) — nunca valor. E o cálculo passa pela mesma
//      `quoteCheckout` que a tela usou, então não há como a cotação exibida e a
//      cobrança divergirem.
//   2. Rate limit por e-mail e por IP.
//   3. Validação de CPF/e-mail antes de falar com a pagar.me, para transformar
//      um 422 opaco de gateway em mensagem legível.
//
// O número do cartão NUNCA passa por aqui: o browser tokeniza direto na
// pagar.me com a chave pública e manda só o `card_token`. É o que mantém o
// servidor fora do escopo PCI.
//
// Este endpoint NÃO libera nada. Quem libera é o pagarme-webhook, e só depois
// de re-consultar o pedido.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { isValidCpfOrCnpj, onlyDigits } from "../_shared/cpf.ts";
import { createOrder, extractCharge, type PaymentMethod } from "../_shared/pagarme.ts";
import { quoteCheckout } from "../_shared/checkout-quote.ts";
import { sanitizeLpAnswers } from "../_shared/lp-answers.ts";

const FN = "pagarme-create-order";
const log = createLogger(FN);

/** Janela e tetos do rate limit. */
const RATE_WINDOW_MINUTES = 15;
const MAX_ORDERS_PER_EMAIL = 5;
const MAX_ORDERS_PER_IP = 15;

/** Validade do QR code Pix, em segundos. */
const PIX_EXPIRES_IN = 3600;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("cf-connecting-ip") ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const pagarmeKey = Deno.env.get("PAGARME_SECRET_KEY");
    const pagarmeBase = Deno.env.get("PAGARME_API_URL") ?? null;

    if (!supabaseUrl || !serviceKey) {
      log.error("supabase env ausente");
      return json({ error: "Serviço indisponível." }, 500);
    }
    if (!pagarmeKey) {
      log.error("PAGARME_SECRET_KEY não configurada");
      return json({ error: "Pagamento indisponível no momento." }, 500);
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const buyer = (body.buyer ?? {}) as Record<string, unknown>;

    const offerSlug = String(body.offer_slug ?? "").trim();
    const paymentMethod = String(body.payment_method ?? "pix") as PaymentMethod;
    const quantity = Number(body.quantity ?? 1);
    const installments = Number(body.installments ?? 1);
    const couponCode = body.coupon_code ? String(body.coupon_code) : null;
    const cardToken = body.card_token ? String(body.card_token) : null;
    // Respostas do formulário da LP. Entrada pública: saneada e limitada antes
    // de encostar no banco, e sem qualquer influência sobre preço ou produto.
    const lpAnswers = sanitizeLpAnswers(body.lp_answers);

    const name = String(buyer.name ?? "").trim();
    const email = String(buyer.email ?? "").trim().toLowerCase();
    const document = onlyDigits(String(buyer.document ?? ""));
    const phone = String(buyer.phone ?? "").trim();

    // ── Validação do comprador ─────────────────────────────────────────────
    if (name.length < 3) return json({ error: "Informe seu nome completo." }, 400);
    if (!isValidEmail(email)) return json({ error: "E-mail inválido." }, 400);
    if (!isValidCpfOrCnpj(document)) return json({ error: "CPF ou CNPJ inválido." }, 400);
    if (paymentMethod === "credit_card" && !cardToken) {
      return json({ error: "Dados do cartão inválidos." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ── Preço: recalculado no servidor ─────────────────────────────────────
    const quote = await quoteCheckout(
      admin,
      { slug: offerSlug, quantity, paymentMethod, installments, couponCode },
      new Date().toISOString(),
    );
    if (!quote.ok) return json({ error: quote.error }, quote.status);

    const { offer, coupon, breakdown } = quote;

    // ── Rate limit ─────────────────────────────────────────────────────────
    const since = new Date(Date.now() - RATE_WINDOW_MINUTES * 60_000).toISOString();

    const { count: emailCount } = await admin
      .schema("shared")
      .from("payment_orders")
      .select("id", { count: "exact", head: true })
      .eq("buyer_email", email)
      .gte("created_at", since);

    if ((emailCount ?? 0) >= MAX_ORDERS_PER_EMAIL) {
      log.warn("rate limit por e-mail", { email, count: emailCount });
      return json(
        { error: "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo." },
        429,
      );
    }

    const ip = clientIp(req);
    if (ip) {
      const { count: ipCount } = await admin
        .schema("shared")
        .from("payment_orders")
        .select("id", { count: "exact", head: true })
        .eq("buyer_ip", ip)
        .gte("created_at", since);

      if ((ipCount ?? 0) >= MAX_ORDERS_PER_IP) {
        log.warn("rate limit por IP", { ip, count: ipCount });
        return json(
          { error: "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo." },
          429,
        );
      }
    }

    // ── Reserva a linha ANTES de cobrar ────────────────────────────────────
    // O pedido é gravado como 'pending' antes da chamada à pagar.me para que um
    // timeout no meio do caminho deixe rastro em vez de virar uma cobrança órfã
    // que ninguém consegue relacionar a nada.
    const statusToken = crypto.randomUUID();

    const { data: orderRow, error: insertErr } = await admin
      .schema("shared")
      .from("payment_orders")
      .insert({
        offer_id: offer.id,
        amount_cents: breakdown.totalCents,
        unit_amount_cents: breakdown.unitAmountCents,
        quantity: breakdown.quantity,
        discount_cents: breakdown.discountCents,
        coupon_id: coupon?.id ?? null,
        coupon_code: coupon?.code ?? null,
        payment_method: paymentMethod,
        installments: breakdown.installments,
        buyer_name: name,
        buyer_email: email,
        buyer_document: document,
        buyer_phone: phone || null,
        buyer_ip: ip,
        status_token: statusToken,
        lp_answers: lpAnswers,
      })
      .select("id")
      .single();

    if (insertErr || !orderRow) {
      log.error("insert do pedido falhou", { error: String(insertErr?.message ?? insertErr) });
      return json({ error: "Não foi possível iniciar o pagamento." }, 500);
    }

    // ── pagar.me ───────────────────────────────────────────────────────────
    const description =
      breakdown.quantity > 1 ? `${offer.name} (${breakdown.quantity}x)` : offer.name;

    const result = await createOrder(
      pagarmeKey,
      {
        amountCents: breakdown.totalCents,
        description,
        code: offer.slug,
        customer: { name, email, document, phone },
        method: paymentMethod,
        expiresIn: PIX_EXPIRES_IN,
        ...(paymentMethod === "credit_card"
          ? { card: { token: cardToken!, installments: breakdown.installments } }
          : {}),
        // Volta pra nós no webhook — é como reencontramos esta linha mesmo se o
        // pagarme_order_id não tiver sido gravado.
        metadata: { payment_order_id: orderRow.id },
      },
      { baseUrl: pagarmeBase },
    );

    if (!result.ok) {
      log.error("pagar.me recusou o pedido", {
        status: result.status,
        raw: result.raw?.slice(0, 500),
        error: result.error,
        method: paymentMethod,
      });
      await admin
        .schema("shared")
        .from("payment_orders")
        .update({ status: "failed" })
        .eq("id", orderRow.id);
      return json({ error: "Não foi possível processar o pagamento. Confira os dados e tente novamente." }, 502);
    }

    const charge = extractCharge(result.data);

    // Cartão aprovado na hora não tem "próxima tela": o webhook confirma, e o
    // polling da página vê. Pix e boleto precisam do código/linha para pagar.
    if (paymentMethod === "pix" && !charge?.qrCode) {
      log.error("pedido Pix criado sem QR code", { pagarmeOrderId: result.data?.id });
      await admin
        .schema("shared")
        .from("payment_orders")
        .update({ status: "failed", pagarme_order_id: result.data?.id ?? null })
        .eq("id", orderRow.id);
      return json({ error: "Não foi possível gerar o Pix. Tente novamente." }, 502);
    }

    // O erro deste UPDATE NÃO pode passar batido: sem `pagarme_order_id` a
    // linha deixa de casar com os webhooks pelo caminho principal (sobra o
    // fallback por metadata, mas isso é a rede, não o plano). O comprador já
    // recebeu o QR a esta altura, então não dá para abortar — o que dá, e o que
    // faltava, é registrar alto o suficiente para alguém ver.
    const { error: idErr } = await admin
      .schema("shared")
      .from("payment_orders")
      .update({
        pagarme_order_id: result.data?.id ?? null,
        pagarme_charge_id: charge?.chargeId ?? null,
        qr_code: charge?.qrCode ?? null,
        qr_code_url: charge?.qrCodeUrl ?? null,
        boleto_url: charge?.boletoUrl ?? null,
        boleto_line: charge?.boletoLine ?? null,
        expires_at: charge?.expiresAt ?? null,
      })
      .eq("id", orderRow.id);

    if (idErr) {
      log.error("falha ao gravar o id da pagar.me no pedido", {
        orderId: orderRow.id,
        pagarmeOrderId: result.data?.id,
        error: String(idErr.message ?? idErr),
      });
    }

    log.info("pedido criado", {
      orderId: orderRow.id,
      pagarmeOrderId: result.data?.id,
      method: paymentMethod,
      totalCents: breakdown.totalCents,
      installments: breakdown.installments,
    });

    return json({
      status_token: statusToken,
      payment_method: paymentMethod,
      offer_name: offer.name,
      pricing: breakdown,
      qr_code: charge?.qrCode ?? null,
      qr_code_url: charge?.qrCodeUrl ?? null,
      boleto_url: charge?.boletoUrl ?? null,
      boleto_line: charge?.boletoLine ?? null,
      expires_at: charge?.expiresAt ?? null,
      charge_status: charge?.chargeStatus ?? null,
    });
  } catch (err) {
    log.error("unhandled", { error: String(err) });
    return json({ error: "Erro interno." }, 500);
  }
});
