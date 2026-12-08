// Cotação do checkout: dado o que o comprador escolheu (quantidade, meio,
// parcelas, cupom), devolve quanto isso custa.
//
// É o que alimenta o "RESUMO DA COMPRA" e o retorno do botão de cupom. Público,
// como o resto do checkout — e sem efeito nenhum: não cria pedido, não reserva
// nada, não incrementa uso de cupom. Só calcula.
//
// Usa exatamente a mesma função que a criação do pedido (`quoteCheckout`), então
// o que a tela mostra é o que vai ser cobrado.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { quoteCheckout } from "../_shared/checkout-quote.ts";
import { buildInstallmentOptions } from "../_shared/checkout-pricing.ts";

const FN = "checkout-quote";
const log = createLogger(FN);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      log.error("supabase env ausente");
      return json({ error: "Serviço indisponível." }, 500);
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const outcome = await quoteCheckout(
      admin,
      {
        slug: String(body.slug ?? ""),
        quantity: Number(body.quantity ?? 1),
        paymentMethod: String(body.payment_method ?? "pix"),
        installments: Number(body.installments ?? 1),
        couponCode: body.coupon_code ? String(body.coupon_code) : null,
      },
      new Date().toISOString(),
    );

    if (!outcome.ok) return json({ error: outcome.error }, outcome.status);

    // Opções de parcela recalculadas sobre a base JÁ com desconto — aplicar um
    // cupom tem que mexer no "12x de R$ X" exibido, senão a tela mente.
    const installmentOptions = buildInstallmentOptions(
      {
        amountCents: outcome.offer.amount_cents,
        maxQuantity: outcome.offer.max_quantity,
        paymentMethods: outcome.offer.payment_methods,
        maxInstallments: outcome.offer.max_installments,
        interestFreeInstallments: outcome.offer.interest_free_installments,
        monthlyInterest: Number(outcome.offer.monthly_interest),
      },
      outcome.breakdown.netCents,
    );

    return json({
      pricing: outcome.breakdown,
      installment_options: installmentOptions,
      coupon: outcome.coupon
        ? {
            code: outcome.coupon.code,
            discount_type: outcome.coupon.discount_type,
            discount_value: outcome.coupon.discount_value,
          }
        : null,
    });
  } catch (err) {
    log.error("unhandled", { error: String(err) });
    return json({ error: "Erro interno." }, 500);
  }
});
