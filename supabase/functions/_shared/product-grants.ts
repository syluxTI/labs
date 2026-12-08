// Conceder um PROGRAMA (bundle) a alguém: o que "comprar o IRON" ou "assinar o
// contrato Vanguard" significa em termos de acesso.
//
// Existe porque a mesma pergunta — quais produtos este programa libera? — é
// feita por dois caminhos independentes:
//
//   assinatura de contrato  → onboarding-form-submit
//   compra no checkout      → pagarme-webhook
//
// Antes o mapa vivia cravado num deles. Duas cópias de "IRON = core + match +
// maestro" divergem em silêncio: alguém acrescenta um produto ao programa, o
// contrato passa a liberar quatro coisas e o checkout continua liberando três,
// e ninguém descobre até um cliente reclamar. Agora o mapa é dado
// (shared.product_bundles) e este módulo é o único que o lê.
//
// Conceder é mais do que escrever o entitlement. São três coisas, e as três
// precisam acontecer para o acesso funcionar de ponta a ponta:
//
//   1. shared.company_entitlements  — o gate real (empresa tem o produto)
//   2. shared.user_roles_v2         — o papel do usuário DENTRO do produto
//   3. maestro.paid_subscriptions   — marcador de coorte, só no Maestro pago
//
// O checkout fazia só (1). Um comprador ganhava o entitlement e ficava sem
// papel nenhum no produto que acabou de pagar.
// deno-lint-ignore-file no-explicit-any

import { grantEntitlement } from "./entitlements.ts";

export interface ProductGrant {
  product: string;
  planId: string;
}

/**
 * Planos do Maestro que representam assinatura PAGA. `maestro:event` fica de
 * fora de propósito: participante de evento é a outra coorte, e as duas são
 * mutuamente exclusivas (trigger check_user_single_cohort). Marcar um
 * participante como assinante pago derrubaria o INSERT.
 */
const MAESTRO_PAID_PLANS = new Set(["maestro:pro", "maestro:business", "maestro:enterprise"]);

/**
 * Lê os produtos de um programa.
 *
 * Devolve `[]` quando o bundle não existe — quem chama decide se isso é erro.
 * Nunca devolve um fallback silencioso: adivinhar o que um programa
 * desconhecido libera é exatamente o tipo de chute que faz alguém ganhar
 * acesso que não comprou.
 *
 * `product_bundles.is_active` NÃO filtra aqui. Ele é filtro de vitrine (o que
 * aparece no seletor da aba Eventos); aplicá-lo na concessão faria um contrato
 * já assinado deixar de liberar acesso porque alguém desativou o programa para
 * novas vendas — some o acesso e não aparece erro nenhum.
 */
export async function loadBundleGrants(
  admin: any,
  bundleId: string,
): Promise<ProductGrant[]> {
  if (!bundleId) return [];

  const { data, error } = await admin
    .schema("shared")
    .from("product_bundle_items")
    .select("product, plan_id, sort_order")
    .eq("bundle_id", bundleId)
    .order("sort_order");

  if (error || !data) return [];
  return (data as Array<{ product: string; plan_id: string }>).map((r) => ({
    product: r.product,
    planId: r.plan_id,
  }));
}

/**
 * O que uma oferta de checkout libera.
 *
 * A oferta é XOR no banco (bundle_id, ou product+plan_id). Aqui isso vira uma
 * lista dos dois jeitos, para que o fulfillment não precise saber a diferença.
 */
export async function loadOfferGrants(
  admin: any,
  offer: { bundle_id?: string | null; product?: string | null; plan_id?: string | null },
): Promise<ProductGrant[]> {
  if (offer.bundle_id) return await loadBundleGrants(admin, offer.bundle_id);
  if (offer.product && offer.plan_id) {
    return [{ product: offer.product, planId: offer.plan_id }];
  }
  return [];
}

/**
 * Aplica os grants numa empresa: entitlement + papel por produto (+ coorte do
 * Maestro pago quando for o caso).
 *
 * @param expiresAt ISO de expiração. `undefined` preserva o expires_at que já
 *   estiver na linha (é o que o caminho do contrato quer: acesso sem prazo);
 *   `null` zera o prazo explicitamente.
 * @returns mensagem de erro, ou null se deu tudo certo.
 */
export async function applyProductGrants(
  admin: any,
  params: {
    userId: string;
    companyId: string;
    grants: ProductGrant[];
    expiresAt?: string | null;
  },
): Promise<string | null> {
  const { userId, companyId, grants, expiresAt } = params;

  for (const g of grants) {
    // Papel: só cria se ainda não existe. Nunca REBAIXA — um consultor que
    // compra o produto continua consultor (padrão do create-user e do
    // maestro-admin-grant).
    const { data: existingRole, error: checkErr } = await admin
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", userId)
      .eq("product", g.product)
      .limit(1)
      .maybeSingle();
    if (checkErr) return `role check ${g.product}: ${checkErr.message}`;

    if (!existingRole) {
      const { error } = await admin
        .schema("shared")
        .from("user_roles_v2")
        .insert({ user_id: userId, product: g.product, role: "client" });
      if (error) return `role ${g.product}: ${error.message}`;
    }

    const entErr = await grantEntitlement(admin, companyId, g.product, g.planId, expiresAt);
    if (entErr) return `entitlement ${g.product}: ${entErr}`;
  }

  const maestroErr = await markMaestroPaidCohort(admin, userId, grants);
  if (maestroErr) return maestroErr;

  return null;
}

/**
 * Marcador de coorte do Maestro pago.
 *
 * `maestro.paid_subscriptions` é XOR com `maestro.event_enrollments`: um
 * trigger recusa quem está nas duas. Quem veio de evento e depois compra um
 * programa mantém a coorte de evento — o entitlement já subiu para o plano
 * comprado, que é o que decide o acesso; converter a coorte é decisão
 * comercial, não efeito colateral de um webhook.
 */
async function markMaestroPaidCohort(
  admin: any,
  userId: string,
  grants: ProductGrant[],
): Promise<string | null> {
  const paidMaestro = grants.some(
    (g) => g.product === "maestro" && MAESTRO_PAID_PLANS.has(g.planId),
  );
  if (!paidMaestro) return null;

  const { data: enrolled, error: enrollErr } = await admin
    .schema("maestro")
    .from("event_enrollments")
    .select("user_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (enrollErr) return `event_enrollments: ${enrollErr.message}`;
  if (enrolled) return null;

  const { error } = await admin
    .schema("maestro")
    .from("paid_subscriptions")
    .upsert(
      { user_id: userId, granted_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  return error ? `paid_subscriptions: ${error.message}` : null;
}
