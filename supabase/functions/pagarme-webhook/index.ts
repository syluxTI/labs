// Webhook da pagar.me — é aqui que uma compra vira acesso.
//
// Substitui o botão "Confirmar que o pagamento foi recebido?" que um admin
// clicava depois de alguém avisar que o dinheiro tinha caído.
//
// A REGRA CENTRAL: o corpo do webhook NÃO é fonte da verdade. Ao receber uma
// notificação, este handler RE-CONSULTA `GET /orders/{id}` na pagar.me e só
// libera se aquela consulta — autenticada com a nossa chave secreta — disser
// que o pedido está pago. Consequência prática: um webhook forjado não libera
// nada, e a checagem de credencial abaixo é defesa em profundidade, não o
// único portão.
//
// Idempotência em duas camadas: a PK de pagarme_webhook_deliveries (a pagar.me
// reenvia entregas) e o `localStatus` em decideFulfillment (pedido já liberado
// não libera de novo).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { captureError, flush } from "../_shared/sentry.ts";
import { bootstrapAccount, isBootstrapError } from "../_shared/bootstrap-account.ts";
import { ensureMembership, ensureUserCompanies } from "../_shared/entitlements.ts";
import { applyProductGrants, loadOfferGrants } from "../_shared/product-grants.ts";
import { findSignatureHeader, verifyWebhookSignature } from "../_shared/gsengage.ts";
import { decideFulfillment } from "../_shared/checkout-fulfillment.ts";
import { getOrder } from "../_shared/pagarme.ts";
import { sendPurchaseEmail } from "../_shared/checkout-email.ts";

const FN = "pagarme-webhook";
const log = createLogger(FN);

/** Valida o id vindo do metadata antes de usá-lo numa query (é texto de fora). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Compara em tempo constante (sem early-return no primeiro byte diferente). */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Confere a credencial da entrega.
 *
 * A pagar.me v5 protege o endpoint de webhook com Basic auth configurada no
 * dashboard dela (usuário/senha que você define lá) — diferente da Meta e da
 * Resend, que assinam o corpo com HMAC. Como a doc pública não é explícita
 * sobre isso, aceitamos os dois formatos e registramos qual validou; a primeira
 * entrega real diz qual é.
 *
 * Retorna a nota de auditoria. `verified: false` NÃO impede o processamento —
 * quem autoriza a liberação é a re-consulta na pagar.me, não este check.
 */
async function verifyOrigin(
  req: Request,
  rawBody: string,
): Promise<{ verified: boolean; note: string }> {
  const user = Deno.env.get("PAGARME_WEBHOOK_USER");
  const password = Deno.env.get("PAGARME_WEBHOOK_PASSWORD");
  const hmacSecret = Deno.env.get("PAGARME_WEBHOOK_SECRET");

  if (user && password) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth.toLowerCase().startsWith("basic ")) {
      let decoded = "";
      try {
        decoded = atob(auth.slice(6).trim());
      } catch {
        return { verified: false, note: "basic_malformado" };
      }
      if (timingSafeEqual(decoded, `${user}:${password}`)) {
        return { verified: true, note: "verified:basic" };
      }
      return { verified: false, note: "basic_incorreto" };
    }
  }

  if (hmacSecret) {
    const found = findSignatureHeader(req.headers);
    if (found) {
      const ok = await verifyWebhookSignature(hmacSecret, rawBody, found.value);
      return { verified: ok, note: ok ? `verified:${found.name}` : "hmac_incorreto" };
    }
  }

  if (!user && !password && !hmacSecret) {
    return { verified: false, note: "sem_credencial_configurada" };
  }
  return { verified: false, note: "credencial_ausente_na_requisicao" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const pagarmeKey = Deno.env.get("PAGARME_SECRET_KEY");
  const pagarmeBase = Deno.env.get("PAGARME_API_URL") ?? null;

  if (!supabaseUrl || !serviceKey) {
    log.error("supabase env ausente");
    return json({ error: "Serviço indisponível." }, 500);
  }

  // Client sem tipos: as tabelas de `shared` usadas aqui (checkout_offers,
  // payment_orders, pagarme_webhook_deliveries) não estão nos tipos gerados.
  // Mesmo contorno documentado no gsengage-webhook.
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createClient<any, any, any>(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // Os bytes crus, lidos ANTES de qualquer parse — o HMAC (quando houver) é
    // calculado sobre exatamente o que foi enviado, e um objeto re-serializado
    // nunca bateria.
    const rawBody = await req.text();
    const { verified, note } = await verifyOrigin(req, rawBody);

    if (!verified) {
      // Não é fatal: a re-consulta é o portão real. Mas registrar alto, porque
      // em produção isso significa credencial mal configurada.
      log.warn("entrega sem credencial válida — seguindo porque a liberação depende da re-consulta", {
        note,
      });
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      log.warn("corpo não é JSON");
      return json({ error: "Payload inválido." }, 400);
    }

    const hookId = String(payload.id ?? "");
    const type = String(payload.type ?? "");
    const data = (payload.data ?? {}) as Record<string, unknown>;
    // O id do PEDIDO, que muda de lugar conforme o evento. Confirmado nos
    // payloads reais da pagar.me:
    //
    //   order.created / order.paid   data.id = or_…   (não existe data.order)
    //   charge.*                     data.id = ch_…   data.order.id = or_…
    //   order_item.created           data.id = oi_…   data.order.id = or_…
    //
    // Ou seja: `data.id ?? data.order.id` NÃO serve, porque data.id nunca é
    // nulo — em evento de charge ele é o id da cobrança. Todo charge.* acabava
    // procurando o pedido por `ch_…` e não achando, o que fazia
    // `charge.payment_failed` nunca marcar o pedido como falho.
    // Por isso data.order.id vem primeiro: quando existe, ele é o pedido.
    const orderNode = (data.order ?? {}) as Record<string, unknown>;
    const pagarmeOrderId = String(orderNode.id ?? data.id ?? "");

    // A NOSSA referência, mandada na criação do pedido (`metadata` em
    // pagarme-create-order). Permite reencontrar a linha quando o
    // `pagarme_order_id` ainda não foi gravado — veja o fallback abaixo.
    // Procura nos dois lugares porque nem todo evento traz os dois:
    // order_item.created só tem em data.order.metadata.
    const metaCandidates = [
      data.metadata as Record<string, unknown> | undefined,
      orderNode.metadata as Record<string, unknown> | undefined,
    ];
    const localOrderId = String(
      metaCandidates.find((m) => m?.payment_order_id)?.payment_order_id ?? "",
    );

    if (!hookId) {
      log.warn("entrega sem id");
      return json({ error: "Payload inválido." }, 400);
    }

    // Dedup: o INSERT é a reivindicação. Conflito = já processamos.
    const { error: dupErr } = await admin
      .schema("shared")
      .from("pagarme_webhook_deliveries")
      .insert({
        id: hookId,
        type,
        order_id: pagarmeOrderId || null,
        payload,
        note,
      });

    if (dupErr) {
      // 23505 = unique_violation. Reentrega — responder 200 pra pagar.me parar.
      if (String((dupErr as { code?: string }).code) === "23505") {
        log.info("entrega repetida ignorada", { hookId, type });
        return json({ ok: true, deduped: true });
      }
      log.error("insert da entrega falhou", { error: String(dupErr.message ?? dupErr) });
      return json({ error: "Erro interno." }, 500);
    }

    const finish = async (applied: boolean, resultNote: string) => {
      await admin
        .schema("shared")
        .from("pagarme_webhook_deliveries")
        .update({ applied, note: `${note} | ${resultNote}` })
        .eq("id", hookId);
    };

    if (!pagarmeOrderId) {
      await finish(false, "sem order id no payload");
      return json({ ok: true, ignored: true });
    }

    // ── Acha o nosso pedido ────────────────────────────────────────────────
    const ORDER_COLUMNS =
      "id, status, amount_cents, buyer_name, buyer_email, buyer_phone, offer_id, coupon_id, quantity";

    let { data: order, error: orderErr } = await admin
      .schema("shared")
      .from("payment_orders")
      .select(ORDER_COLUMNS)
      .eq("pagarme_order_id", pagarmeOrderId)
      .maybeSingle();

    // CORRIDA: `pagarme-create-order` grava a linha ANTES de chamar a pagar.me
    // e só preenche `pagarme_order_id` depois da resposta. Entre as duas coisas
    // a linha existe sem o id — e a pagar.me já pode ter disparado eventos.
    //
    // No Pix a janela é inofensiva (o pagamento vem minutos depois). No CARTÃO
    // não: a aprovação é imediata e `order.paid` pode cair aí dentro. Sem este
    // fallback aquilo viraria "pedido desconhecido" com resposta 200 — e 200 faz
    // a pagar.me parar de reenviar. Cliente cobrado, sem acesso, sem retentativa.
    //
    // Por isso mandamos o nosso id em `metadata` na criação: é a segunda chave.
    if (!orderErr && !order && UUID_RE.test(localOrderId)) {
      const byLocal = await admin
        .schema("shared")
        .from("payment_orders")
        .select(ORDER_COLUMNS)
        .eq("id", localOrderId)
        .maybeSingle();
      order = byLocal.data;
      orderErr = byLocal.error;

      if (order) {
        log.warn("pedido reencontrado pelo metadata — id da pagar.me ainda não gravado", {
          orderId: order.id,
          pagarmeOrderId,
          type,
        });
        // Preenche o id para as próximas entregas casarem direto. O guard
        // `is(null)` evita sobrescrever um id já gravado por outra corrida.
        await admin
          .schema("shared")
          .from("payment_orders")
          .update({ pagarme_order_id: pagarmeOrderId })
          .eq("id", order.id)
          .is("pagarme_order_id", null);
      }
    }

    if (orderErr) {
      log.error("consulta do pedido falhou", { error: String(orderErr.message ?? orderErr) });
      await finish(false, "erro ao consultar pedido");
      return json({ error: "Erro interno." }, 500);
    }
    if (!order) {
      // Pedido de outra origem (ou de outro ambiente apontando pra cá).
      log.warn("pedido desconhecido", { pagarmeOrderId, type });
      await finish(false, "pedido desconhecido");
      return json({ ok: true, ignored: true });
    }

    const { data: offer, error: offerErr } = await admin
      .schema("shared")
      .from("checkout_offers")
      .select("product, plan_id, bundle_id, access_days, name")
      .eq("id", order.offer_id)
      .maybeSingle();

    if (offerErr || !offer) {
      log.error("oferta do pedido não encontrada", { orderId: order.id });
      await finish(false, "oferta não encontrada");
      return json({ error: "Erro interno." }, 500);
    }

    // ── A RE-CONSULTA: é ela que autoriza ──────────────────────────────────
    let remoteStatus: string | null = null;
    if (!pagarmeKey) {
      log.error("PAGARME_SECRET_KEY não configurada — impossível confirmar o pedido");
    } else {
      const fresh = await getOrder(pagarmeKey, pagarmeOrderId, { baseUrl: pagarmeBase });
      if (fresh.ok) {
        remoteStatus = String(fresh.data?.status ?? "");
      } else {
        log.error("re-consulta do pedido falhou", {
          pagarmeOrderId,
          status: fresh.status,
          raw: fresh.raw?.slice(0, 300),
          error: fresh.error,
        });
      }
    }

    // O que esta oferta libera: um produto avulso ou o programa inteiro
    // (Vanguard = vanguard+match, IRON = core+match+maestro). A oferta é XOR no
    // banco; `loadOfferGrants` resolve os dois casos na mesma lista.
    const grants = await loadOfferGrants(admin, offer);

    const decision = decideFulfillment(
      { remoteStatus, localStatus: order.status },
      { grants, accessDays: offer.access_days },
      new Date().toISOString(),
    );

    if (!decision.grant) {
      if (decision.markFailed) {
        await admin
          .schema("shared")
          .from("payment_orders")
          .update({ status: "failed", raw_webhook: payload })
          .eq("id", order.id);
      }
      log.info("sem liberação", { orderId: order.id, reason: decision.reason, remoteStatus });
      await finish(decision.markFailed, decision.reason);
      return json({ ok: true, granted: false });
    }

    // ── Fulfillment ────────────────────────────────────────────────────────
    const boot = await bootstrapAccount(admin, {
      email: order.buyer_email,
      full_name: order.buyer_name,
      phone: order.buyer_phone,
      // `reuse`: cliente que já existe comprando outro produto tem que funcionar.
      on_existing: "reuse",
      auth: { kind: "magic_link" },
      user_metadata: { source: "checkout", offer: offer.name },
    });

    if (isBootstrapError(boot)) {
      log.error("bootstrapAccount falhou", { orderId: order.id, code: boot.code, error: boot.error });
      await finish(false, `bootstrap: ${boot.code}`);
      return json({ error: "Erro interno." }, 500);
    }

    const userId = boot.user_id;

    // Empresa + acesso. Comprador vindo de LP normalmente não tem empresa, e
    // `ensureUserCompanies` cria a de fallback; quem já tem, recebe em todas.
    const { companyIds, error: companiesErr } = await ensureUserCompanies(
      admin,
      userId,
      `Empresa de ${order.buyer_name}`,
      "checkout",
    );

    let grantErr: string | null = companiesErr ?? null;
    const grantedCompanyId: string | null = companyIds[0] ?? null;

    for (const companyId of companyIds) {
      if (grantErr) break;
      grantErr = await ensureMembership(admin, companyId, userId);
      if (grantErr) break;
      // Entitlement + papel por produto (+ coorte do Maestro pago). O papel é
      // o que faltava aqui: sem ele o comprador entrava sem nada no produto
      // que acabou de pagar.
      grantErr = await applyProductGrants(admin, {
        userId,
        companyId,
        grants: decision.grants,
        expiresAt: decision.expiresAt,
      });
    }

    if (grantErr) {
      log.error("concessão do entitlement falhou", { orderId: order.id, error: grantErr });
      await finish(false, `grant: ${grantErr}`);
      return json({ error: "Erro interno." }, 500);
    }

    await admin
      .schema("shared")
      .from("payment_orders")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
        granted_user_id: userId,
        granted_company_id: grantedCompanyId,
        granted_at: new Date().toISOString(),
        raw_webhook: payload,
      })
      .eq("id", order.id);

    // Consumo do cupom: só agora, quando o dinheiro entrou de fato. Contar no
    // momento da tentativa deixaria um cupom limitado esgotado por gente que
    // abriu o checkout e nunca pagou.
    if (order.coupon_id) {
      const { data: usos, error: couponErr } = await admin
        .schema("shared")
        .rpc("consume_checkout_coupon", { p_coupon_id: order.coupon_id });
      if (couponErr) {
        // Não desfaz a liberação: o acesso já foi concedido e o pagamento é real.
        log.warn("falha ao consumir cupom", { orderId: order.id, error: String(couponErr.message) });
      } else {
        log.info("cupom consumido", { orderId: order.id, usos });
      }
    }

    // Acesso viaja SÓ por e-mail, pra caixa de entrada do dono do endereço.
    // O pedido não guarda o token e o polling não o devolve — senão pagar a
    // oferta mais barata com o e-mail de outra pessoa viraria takeover da
    // conta dela. O link é o /auth/v1/verify do GoTrue: verifica o hash e
    // redireciona já logado.
    const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? Deno.env.get("SITE_URL") ?? "https://brllabs.com.br";
    const accessUrl = boot.magic_link?.hashed_token
      ? `${supabaseUrl}/auth/v1/verify?token=${encodeURIComponent(boot.magic_link.hashed_token)}` +
        `&type=magiclink&redirect_to=${encodeURIComponent(appUrl)}`
      : undefined;

    // Best-effort: e-mail que falha não desfaz um acesso já concedido.
    const mail = await sendPurchaseEmail(order.buyer_email, {
      full_name: order.buyer_name,
      offer_name: offer.name,
      amount_cents: order.amount_cents,
      access_url: accessUrl,
    });
    if (mail.status === "failed") {
      log.warn("e-mail de confirmação falhou", { orderId: order.id, error: mail.error });
    }

    // O desfecho do envio vai para o PEDIDO, não só para o log. Log ninguém lê
    // até o cliente reclamar; a aba Clientes alguém abre. Para um comprador
    // NOVO este e-mail é a única entrega prática do meio de entrar — a conta
    // nasce com senha aleatória descartada —, então e-mail que não sai é
    // cliente pagante trancado do lado de fora, e isso precisa ser visível.
    //
    // Best-effort de novo: falhar ao registrar o desfecho não desfaz o acesso.
    const { error: mailLogErr } = await admin
      .schema("shared")
      .from("payment_orders")
      .update({
        email_status: mail.status,
        email_error: mail.error ? String(mail.error).slice(0, 300) : null,
        email_sent_at: mail.status === "sent" ? new Date().toISOString() : null,
      })
      .eq("id", order.id);
    if (mailLogErr) {
      log.warn("não foi possível registrar o desfecho do e-mail", {
        orderId: order.id,
        error: String(mailLogErr.message ?? mailLogErr),
      });
    }

    log.info("acesso liberado", {
      orderId: order.id,
      userId,
      companyId: grantedCompanyId,
      products: decision.grants.map((g) => g.product),
      expiresAt: decision.expiresAt,
    });

    await finish(true, "acesso liberado");
    return json({ ok: true, granted: true });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(err) });
    await flush();
    return json({ error: "Erro interno." }, 500);
  }
});
