/**
 * Hooks da aba Eventos — o catálogo de checkouts que a equipe interna cria.
 *
 * Usa o client primário com `.schema("shared")` (padrão do repo, ex.
 * useCSOptions/useConsultantBlocks), e não um client por schema: os clients por
 * schema pegam o JWT emprestado sem renovar, e token vencido cai pra anon, que
 * com RLS devolve zero linhas sem erro nenhum.
 *
 * O acesso é barrado no BANCO, não aqui: as policies exigem
 * `is_internal_staff(auth.uid())`, e o SELECT em payment_orders tem GRANT por
 * coluna que exclui magic_link_token e status_token. Mesmo que esta tela pedisse
 * essas colunas, o Postgres recusaria.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Os tipos gerados do client primário só conhecem `public` e `vanguard` — o
 * schema `shared` nunca entrou neles. Por isso todo `.schema("shared")` do repo
 * (useCSOptions, useCompany, useConsultantBlocks…) gera erro de tsc e engorda o
 * backlog. Regenerar não resolve: `npm run db:types:shared` lê da PRODUÇÃO, e
 * estas tabelas ainda não estão lá.
 *
 * Então o cast fica AQUI, uma vez, explicado — em vez de espalhar mais uma
 * dúzia de erros. Quando o checkout chegar em prod e os tipos forem
 * regenerados, é só apagar este helper e usar `supabase.schema("shared")`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sharedDb = () => (supabase as any).schema("shared");

/** Produtos vendáveis. `salus` aparece como Pulso — é o mesmo produto rebatizado. */
export const SELLABLE_PRODUCTS = [
  { value: "vanguard", label: "Vanguard" },
  { value: "maestro", label: "Maestro IA" },
  { value: "core", label: "Core" },
  { value: "atlas", label: "Atlas" },
  { value: "salus", label: "Pulso" },
  { value: "match", label: "Match" },
] as const;

/** Nome de exibição de um produto. Cai no próprio valor se for desconhecido. */
export function productLabel(product: string | null | undefined): string {
  if (!product) return "—";
  return SELLABLE_PRODUCTS.find((p) => p.value === product)?.label ?? product;
}

export type PaymentMethod = "pix" | "credit_card" | "boleto";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  credit_card: "Cartão de crédito",
  pix: "Pix",
  boleto: "Boleto",
};

export interface CheckoutOfferAdmin {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /**
   * XOR no banco (checkout_offers_grant_target_check): ou a oferta vende um
   * produto avulso (product + plan_id), ou vende um PROGRAMA (bundle_id) —
   * Vanguard libera vanguard+match, IRON libera core+match+maestro.
   */
  bundle_id: string | null;
  product: string | null;
  plan_id: string | null;
  amount_cents: number;
  access_days: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;

  // Apresentação
  banner_url: string | null;
  headline: string | null;
  cta_label: string;
  seller_name: string | null;
  support_email: string | null;

  // Evento
  event_starts_at: string | null;
  event_ends_at: string | null;
  event_location: string | null;

  // Pagamento
  payment_methods: PaymentMethod[];
  max_installments: number;
  interest_free_installments: number;
  monthly_interest: number | string;

  // Quantidade
  max_quantity: number;
  quantity_label: string;
}

const OFFER_COLUMNS = `
  id, slug, name, description, bundle_id, product, plan_id, amount_cents, access_days, is_active,
  created_at, updated_at,
  banner_url, headline, cta_label, seller_name, support_email,
  event_starts_at, event_ends_at, event_location,
  payment_methods, max_installments, interest_free_installments, monthly_interest,
  max_quantity, quantity_label
`;

export interface ProductPlan {
  id: string;
  product: string;
  name: string;
}

/**
 * Programa vendável (shared.product_bundles) com os produtos que libera.
 *
 * Somente LEITURA aqui: mudar o que o IRON libera muda quem tem acesso a quê,
 * para todo mundo que comprar dali em diante, e passa por migration — que fica
 * no histórico e no code review. As policies do banco recusam INSERT/UPDATE de
 * `authenticated`, então não adianta tentar por aqui.
 */
export interface ProductBundle {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  items: Array<{ product: string; plan_id: string }>;
}

export function useProductBundles() {
  return useQuery({
    queryKey: ["product-bundles"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ProductBundle[]> => {
      // Duas consultas em vez de um embed do PostgREST: a junção é de dezenas
      // de linhas, e não depender da detecção de relacionamento no schema
      // `shared` evita a lista voltar vazia sem erro quando o cache do schema
      // ainda não pegou a FK nova.
      const [bundles, items] = await Promise.all([
        sharedDb().from("product_bundles").select("id, name, description, is_active").order("name"),
        sharedDb().from("product_bundle_items").select("bundle_id, product, plan_id").order("sort_order"),
      ]);
      if (bundles.error) throw bundles.error;
      if (items.error) throw items.error;

      const rows = (items.data ?? []) as Array<{ bundle_id: string; product: string; plan_id: string }>;
      return ((bundles.data ?? []) as Omit<ProductBundle, "items">[]).map((b) => ({
        ...b,
        items: rows.filter((r) => r.bundle_id === b.id).map(({ product, plan_id }) => ({ product, plan_id })),
      }));
    },
  });
}

export interface OfferOrder {
  id: string;
  status: string;
  amount_cents: number;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string | null;
  paid_at: string | null;
  granted_at: string | null;
  created_at: string;
}

const OFFERS_KEY = ["checkout-offers-admin"] as const;

export function useCheckoutOffersAdmin() {
  return useQuery({
    queryKey: OFFERS_KEY,
    queryFn: async (): Promise<CheckoutOfferAdmin[]> => {
      const { data, error } = await sharedDb()
        .from("checkout_offers")
        .select(OFFER_COLUMNS)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CheckoutOfferAdmin[];
    },
  });
}

export function useProductPlans() {
  return useQuery({
    queryKey: ["product-plans"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ProductPlan[]> => {
      const { data, error } = await sharedDb()
        .from("product_plans")
        .select("id, product, name")
        .eq("is_active", true)
        .order("id");
      if (error) throw error;
      return (data ?? []) as ProductPlan[];
    },
  });
}

export interface OfferInput {
  slug: string;
  name: string;
  description: string | null;
  // XOR: programa OU produto avulso. A CHECK do banco recusa os dois juntos e
  // recusa nenhum dos dois — uma oferta que não sabe o que libera é uma
  // cobrança sem entrega.
  bundle_id: string | null;
  product: string | null;
  plan_id: string | null;
  amount_cents: number;
  /**
   * SEMPRE null hoje: a expiração não foi implementada e o campo saiu da tela.
   * A coluna fica para quando a regra existir — ver migration 20260826120000.
   */
  access_days: number | null;
  is_active: boolean;

  banner_url: string | null;
  headline: string | null;
  cta_label: string;
  seller_name: string | null;
  support_email: string | null;

  event_starts_at: string | null;
  event_ends_at: string | null;
  event_location: string | null;

  payment_methods: PaymentMethod[];
  max_installments: number;
  interest_free_installments: number;
  monthly_interest: number;

  max_quantity: number;
  quantity_label: string;
}

// ── Cupons ──────────────────────────────────────────────────────────────────

export interface CheckoutCoupon {
  id: string;
  offer_id: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  max_uses: number | null;
  used_count: number;
  valid_until: string | null;
  is_active: boolean;
}

export function useOfferCoupons(offerId: string | null) {
  return useQuery({
    queryKey: ["checkout-coupons", offerId],
    enabled: Boolean(offerId),
    queryFn: async (): Promise<CheckoutCoupon[]> => {
      const { data, error } = await sharedDb()
        .from("checkout_coupons")
        .select("id, offer_id, code, discount_type, discount_value, max_uses, used_count, valid_until, is_active")
        .eq("offer_id", offerId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CheckoutCoupon[];
    },
  });
}

export interface CouponInput {
  id?: string;
  offer_id: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  max_uses: number | null;
  valid_until: string | null;
  is_active: boolean;
}

export function useSaveCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CouponInput) => {
      const { id, ...fields } = input;
      // Guardado em maiúsculas: a validação no servidor compara upper(code).
      const payload = { ...fields, code: fields.code.trim().toUpperCase() };
      if (id) {
        const { error } = await sharedDb().from("checkout_coupons").update(payload).eq("id", id);
        if (error) throw error;
        return id;
      }
      const { error } = await sharedDb().from("checkout_coupons").insert(payload);
      if (error) throw error;
    },
    onSuccess: (_d, vars) =>
      qc.invalidateQueries({ queryKey: ["checkout-coupons", vars.offer_id] }),
  });
}

export function useDeleteCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; offer_id: string }) => {
      const { error } = await sharedDb().from("checkout_coupons").delete().eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: (_d, vars) =>
      qc.invalidateQueries({ queryKey: ["checkout-coupons", vars.offer_id] }),
  });
}

export function useSaveOffer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: OfferInput & { id?: string }) => {
      const { id, ...fields } = input;
      if (id) {
        const { error } = await sharedDb()
          .from("checkout_offers")
          .update(fields)
          .eq("id", id);
        if (error) throw error;
        return id;
      }
      const { data, error } = await sharedDb()
        .from("checkout_offers")
        .insert(fields)
        .select("id")
        .single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: OFFERS_KEY }),
  });
}

export function useToggleOfferActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; is_active: boolean }) => {
      const { error } = await sharedDb()
        .from("checkout_offers")
        .update({ is_active: input.is_active })
        .eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: OFFERS_KEY }),
  });
}

/** Pedidos de uma oferta. Só as colunas que o GRANT permite. */
export function useOfferOrders(offerId: string | null) {
  return useQuery({
    queryKey: ["checkout-offer-orders", offerId],
    enabled: Boolean(offerId),
    queryFn: async (): Promise<OfferOrder[]> => {
      const { data, error } = await sharedDb()
        .from("payment_orders")
        .select("id, status, amount_cents, buyer_name, buyer_email, buyer_phone, paid_at, granted_at, created_at")
        .eq("offer_id", offerId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as OfferOrder[];
    },
  });
}

// ── Compradores ─────────────────────────────────────────────────────────────

/**
 * Uma compra, com o cliente e o que ele levou.
 *
 * Atravessa as ofertas de propósito: a pergunta operacional é "quem comprou o
 * IRON?", e não "quem comprou nesta oferta específica" — que é o que o diálogo
 * de vendas por evento já responde.
 */
export interface CheckoutBuyer {
  id: string;
  status: string;
  amount_cents: number;
  quantity: number;
  payment_method: string;
  coupon_code: string | null;

  buyer_name: string;
  buyer_email: string;
  buyer_phone: string | null;
  buyer_document: string | null;

  /**
   * Respostas do formulário da LP, como vieram na URL do checkout.
   * NÃO VERIFICADAS — é o que o comprador digitou lá, não fato conferido.
   */
  lp_answers: Record<string, string | string[]> | null;

  created_at: string;
  paid_at: string | null;

  /**
   * Desfecho do e-mail de acesso. `null` = pedido anterior a esta coluna ou
   * ainda não liberado — NÃO é falha, e a tela não o trata como tal.
   */
  email_status: "sent" | "failed" | "skipped" | null;
  email_error: string | null;

  /** Quando o acesso foi de fato concedido. Pago sem isto = fulfillment falhou. */
  granted_at: string | null;
  granted_user_id: string | null;
  granted_company_id: string | null;
  company_name: string | null;

  offer_id: string;
  offer_name: string;
  offer_slug: string;
  bundle_id: string | null;
  bundle_name: string | null;
  /**
   * Produtos que esta oferta libera HOJE. Se o programa mudar de composição
   * depois, esta lista muda junto — o que foi concedido de fato na época está
   * em shared.company_entitlements. Para conferência comercial (quem comprou o
   * quê) a composição atual é a resposta certa; para auditoria de acesso, não.
   */
  products: string[];
}

const BUYER_COLUMNS = `
  id, offer_id, status, amount_cents, quantity, payment_method, coupon_code,
  buyer_name, buyer_email, buyer_phone, buyer_document, lp_answers,
  email_status, email_error,
  created_at, paid_at, granted_at, granted_user_id, granted_company_id
`;

export function useCheckoutBuyers() {
  return useQuery({
    queryKey: ["checkout-buyers"],
    queryFn: async (): Promise<CheckoutBuyer[]> => {
      const { data: rows, error } = await sharedDb()
        .from("payment_orders")
        .select(BUYER_COLUMNS)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;

      const orders = (rows ?? []) as Array<Record<string, unknown>>;
      const companyIds = [
        ...new Set(orders.map((o) => o.granted_company_id).filter(Boolean)),
      ] as string[];

      const [offersRes, bundlesRes, itemsRes, companiesRes] = await Promise.all([
        sharedDb().from("checkout_offers").select("id, name, slug, bundle_id, product"),
        sharedDb().from("product_bundles").select("id, name"),
        sharedDb().from("product_bundle_items").select("bundle_id, product, sort_order").order("sort_order"),
        // Só as empresas citadas — a tabela inteira não interessa aqui.
        companyIds.length
          ? sharedDb().from("companies").select("id, name").in("id", companyIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      for (const res of [offersRes, bundlesRes, itemsRes, companiesRes]) {
        if (res.error) throw res.error;
      }

      const offers = new Map(
        ((offersRes.data ?? []) as Array<{ id: string; name: string; slug: string; bundle_id: string | null; product: string | null }>)
          .map((o) => [o.id, o]),
      );
      const bundleNames = new Map(
        ((bundlesRes.data ?? []) as Array<{ id: string; name: string }>).map((b) => [b.id, b.name]),
      );
      const bundleProducts = new Map<string, string[]>();
      for (const it of (itemsRes.data ?? []) as Array<{ bundle_id: string; product: string }>) {
        bundleProducts.set(it.bundle_id, [...(bundleProducts.get(it.bundle_id) ?? []), it.product]);
      }
      const companyNames = new Map(
        ((companiesRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]),
      );

      return orders.map((o) => {
        const offer = offers.get(o.offer_id as string);
        const bundleId = offer?.bundle_id ?? null;
        return {
          ...(o as unknown as Omit<CheckoutBuyer, "offer_name" | "offer_slug" | "bundle_id" | "bundle_name" | "products" | "company_name">),
          company_name: o.granted_company_id
            ? companyNames.get(o.granted_company_id as string) ?? null
            : null,
          offer_name: offer?.name ?? "(oferta removida)",
          offer_slug: offer?.slug ?? "",
          bundle_id: bundleId,
          bundle_name: bundleId ? bundleNames.get(bundleId) ?? bundleId : null,
          products: bundleId
            ? bundleProducts.get(bundleId) ?? []
            : offer?.product
              ? [offer.product]
              : [],
        } as CheckoutBuyer;
      });
    },
  });
}

/**
 * Compra liberada cujo e-mail de acesso não foi entregue.
 *
 * `null` NÃO conta: é pedido anterior à coluna, não falha. Tratar desconhecido
 * como problema encheria a tela de alarme falso e treinaria o time a ignorar.
 */
export function emailNaoEntregue(b: CheckoutBuyer): boolean {
  return b.status === "paid" && (b.email_status === "failed" || b.email_status === "skipped");
}

/**
 * Filtro da lista de clientes. Pura e exportada porque é a parte que erra
 * calado: campo nulo (telefone, documento) não pode derrubar a busca, e "só
 * pagos" precisa recortar antes do resto.
 */
export function filterBuyers(
  buyers: CheckoutBuyer[],
  opts: { query?: string; onlyPaid?: boolean; offerId?: string },
): CheckoutBuyer[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  return buyers.filter((b) => {
    if (opts.onlyPaid && b.status !== "paid") return false;
    if (opts.offerId && b.offer_id !== opts.offerId) return false;
    if (!q) return true;
    return [b.buyer_name, b.buyer_email, b.buyer_phone, b.buyer_document, b.offer_name].some(
      (v) => (v ?? "").toLowerCase().includes(q),
    );
  });
}

/** O link que vai no botão "Comprar" da LP externa. */
export function checkoutUrlFor(slug: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/checkout/${slug}`;
}

export function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "1.234,56" → 123456 centavos. Aceita o que o usuário digitar com máscara. */
export function parseBrlToCents(input: string): number {
  const digits = input.replace(/\D/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
}

/** Máscara de moeda enquanto digita: sempre em centavos. */
export function maskBrl(input: string): string {
  const cents = parseBrlToCents(input);
  return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
