// Consulta o estado de um pedido do checkout público. É o endpoint que a página
// fica chamando enquanto o comprador não paga o Pix.
//
// Autenticado por `status_token` — o token opaco gerado na criação do pedido e
// conhecido só por aquele browser. Mesmo padrão do /core/book/:token.
//
// Devolve o mínimo: status, quando pagou e os dados de pagamento da tela.
// NUNCA devolve credencial de sessão: quem paga não prova ser dono do e-mail
// comprado, então o link de acesso viaja só por e-mail (pagarme-webhook).
// Nada de CPF, id da pagar.me ou qualquer coisa além do necessário pra tela.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";

const FN = "pagarme-order-status";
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

    const body = await req.json().catch(() => ({}));
    const statusToken = String((body as { status_token?: unknown }).status_token ?? "").trim();
    if (!statusToken) return json({ error: "Pedido não informado." }, 400);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: order, error } = await admin
      .schema("shared")
      .from("payment_orders")
      .select(
        "id, status, paid_at, expires_at, amount_cents, payment_method, installments, " +
          "qr_code, qr_code_url, boleto_url, boleto_line",
      )
      .eq("status_token", statusToken)
      .maybeSingle();

    if (error) {
      log.error("consulta do pedido falhou", { error: String(error.message ?? error) });
      return json({ error: "Serviço indisponível." }, 500);
    }
    if (!order) return json({ error: "Pedido não encontrado." }, 404);

    return json({
      status: order.status,
      paid_at: order.paid_at,
      expires_at: order.expires_at,
      amount_cents: order.amount_cents,
      payment_method: order.payment_method,
      installments: order.installments,
      qr_code: order.qr_code,
      qr_code_url: order.qr_code_url,
      boleto_url: order.boleto_url,
      boleto_line: order.boleto_line,
    });
  } catch (err) {
    log.error("unhandled", { error: String(err) });
    return json({ error: "Erro interno." }, 500);
  }
});
