// Contexto público da página de checkout: dado o slug que a LP externa linkou,
// devolve tudo que a página precisa PINTAR — textos, imagem, dados do evento,
// meios de pagamento habilitados e a tabela de parcelas.
//
// Público de propósito: o comprador não tem sessão. Mesmo padrão do
// `core-get-booking`, que serve a página de agendamento por token sem login.
//
// As parcelas são calculadas AQUI, não no navegador. A vitrine e a cobrança
// saem da mesma função (`checkout-pricing.ts`), então é impossível a tela
// anunciar "12x de R$ 39,69" e a fatura chegar diferente.
//
// Não sai daqui nada que ajude a forjar uma liberação: sem plan_id, sem
// product. O que a compra concede é decidido no webhook, lendo a oferta de novo.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { buildInstallmentOptions } from "../_shared/checkout-pricing.ts";

const FN = "checkout-offer";
const log = createLogger(FN);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Colunas de vitrine. Nunca inclui plan_id/product. */
const OFFER_COLUMNS = `
  slug, name, description, headline, banner_url, cta_label,
  seller_name, support_email,
  amount_cents, max_quantity, quantity_label,
  event_starts_at, event_ends_at, event_location,
  payment_methods, max_installments, interest_free_installments, monthly_interest
`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // Env lido como nullable dentro do handler: segredo faltando vira 500 com
    // CORS em vez de derrubar o Deno na carga do módulo (que aparece no browser
    // como um "CORS error" opaco).
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      log.error("supabase env ausente");
      return json({ error: "Serviço indisponível." }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const slug = String((body as { slug?: unknown }).slug ?? "").trim();
    if (!slug) return json({ error: "Oferta não informada." }, 400);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: offer, error } = await admin
      .schema("shared")
      .from("checkout_offers")
      .select(OFFER_COLUMNS)
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      log.error("consulta da oferta falhou", { slug, error: String(error.message ?? error) });
      return json({ error: "Serviço indisponível." }, 500);
    }
    if (!offer) {
      // Mesma resposta para "não existe" e "inativa" — não vale revelar qual é
      // o caso para quem está sondando slugs.
      return json({ error: "Oferta não encontrada." }, 404);
    }

    const installmentOptions = buildInstallmentOptions(
      {
        amountCents: offer.amount_cents,
        maxQuantity: offer.max_quantity,
        paymentMethods: offer.payment_methods,
        maxInstallments: offer.max_installments,
        interestFreeInstallments: offer.interest_free_installments,
        monthlyInterest: Number(offer.monthly_interest),
      },
      offer.amount_cents,
    );

    // `monthly_interest` VAI na resposta: a página imprime a taxa no rodapé
    // ("*Sua compra possui acréscimo de até X% a.m…"), como todo checkout
    // brasileiro — não é segredo, é informação obrigatória pro comprador.
    return json({
      offer,
      installment_options: installmentOptions,
    });
  } catch (err) {
    log.error("unhandled", { error: String(err) });
    return json({ error: "Erro interno." }, 500);
  }
});
