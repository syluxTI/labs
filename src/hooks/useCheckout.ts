/**
 * Hooks do checkout público (pagar.me).
 *
 * A página que usa isto é pública — o comprador vem de uma LP externa e não tem
 * sessão. Por isso tudo passa por edge functions: o anon client não enxerga
 * nenhuma das tabelas de pagamento (RLS service-role only), e a chave secreta da
 * pagar.me nunca chega perto do browser.
 *
 * NENHUM VALOR É CALCULADO AQUI. Quantidade, cupom e parcelas viram uma cotação
 * no servidor (`checkout-quote`), e o mesmo cálculo é refeito na criação do
 * pedido. O front só exibe o que recebeu.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type PaymentMethod = "pix" | "credit_card" | "boleto";

export interface CheckoutOffer {
  slug: string;
  name: string;
  description: string | null;
  headline: string | null;
  banner_url: string | null;
  cta_label: string;
  seller_name: string | null;
  support_email: string | null;
  amount_cents: number;
  max_quantity: number;
  quantity_label: string;
  event_starts_at: string | null;
  event_ends_at: string | null;
  event_location: string | null;
  payment_methods: PaymentMethod[];
  max_installments: number;
  interest_free_installments: number;
  /** Taxa a.m. do parcelamento — impressa no rodapé, como manda a praxe. */
  monthly_interest: number | string;
}

export interface InstallmentOption {
  installments: number;
  installmentCents: number;
  totalCents: number;
  hasInterest: boolean;
}

export interface Pricing {
  unitAmountCents: number;
  quantity: number;
  subtotalCents: number;
  discountCents: number;
  netCents: number;
  installments: number;
  installmentCents: number;
  interestCents: number;
  totalCents: number;
  installmentExact: boolean;
}

export interface CreatedOrder {
  status_token: string;
  payment_method: PaymentMethod;
  offer_name: string;
  pricing: Pricing;
  qr_code: string | null;
  qr_code_url: string | null;
  boleto_url: string | null;
  boleto_line: string | null;
  expires_at: string | null;
  charge_status: string | null;
}

export type OrderStatus = "pending" | "paid" | "failed" | "canceled" | "expired";

export interface OrderStatusResponse {
  status: OrderStatus;
  paid_at: string | null;
  expires_at: string | null;
  amount_cents: number;
  payment_method: PaymentMethod;
  installments: number;
  qr_code: string | null;
  qr_code_url: string | null;
  boleto_url: string | null;
  boleto_line: string | null;
}

export interface BuyerInput {
  name: string;
  email: string;
  document: string;
  phone: string;
}

/**
 * As edge functions devolvem `{ error: "mensagem" }` com status não-2xx. O
 * supabase-js embrulha isso num FunctionsHttpError cujo `message` é genérico
 * ("Edge Function returned a non-2xx status code"), então a mensagem real
 * precisa ser lida do corpo da resposta — senão o comprador vê "erro" em vez de
 * "CPF inválido".
 */
async function readFunctionError(error: unknown, fallback: string): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } })?.context;
  if (ctx?.json) {
    try {
      const body = (await ctx.json()) as { error?: string };
      if (body?.error) return body.error;
    } catch {
      /* corpo não-JSON: cai no fallback */
    }
  }
  return fallback;
}

/** Tudo que a página precisa pintar. */
export function useCheckoutOffer(slug: string | undefined) {
  return useQuery({
    queryKey: ["checkout-offer", slug],
    enabled: Boolean(slug),
    retry: false,
    queryFn: async (): Promise<{ offer: CheckoutOffer; installmentOptions: InstallmentOption[] }> => {
      const { data, error } = await supabase.functions.invoke("checkout-offer", { body: { slug } });
      if (error) throw new Error(await readFunctionError(error, "Oferta não encontrada."));
      const d = data as { offer: CheckoutOffer; installment_options: InstallmentOption[] };
      return { offer: d.offer, installmentOptions: d.installment_options };
    },
  });
}

export interface QuoteInput {
  slug: string;
  quantity: number;
  paymentMethod: PaymentMethod;
  installments: number;
  couponCode: string | null;
}

export interface QuoteResponse {
  pricing: Pricing;
  installmentOptions: InstallmentOption[];
  coupon: { code: string; discount_type: string; discount_value: number } | null;
}

/**
 * Cotação no servidor. Roda a cada mudança de quantidade/meio/parcelas/cupom.
 * É o que alimenta o resumo da compra — e o número exibido é literalmente o
 * mesmo que a criação do pedido vai cobrar.
 */
export function useQuote(input: QuoteInput | null) {
  return useQuery({
    queryKey: ["checkout-quote", input],
    enabled: Boolean(input?.slug),
    retry: false,
    // Cotação errada custa dinheiro: nunca servir de cache velho.
    staleTime: 0,
    gcTime: 0,
    // Mudou quantidade/parcela: mantém a cotação anterior na tela enquanto a
    // nova chega, em vez de piscar de volta pro preço unitário.
    placeholderData: (prev: QuoteResponse | undefined) => prev,
    queryFn: async (): Promise<QuoteResponse> => {
      const { data, error } = await supabase.functions.invoke("checkout-quote", {
        body: {
          slug: input!.slug,
          quantity: input!.quantity,
          payment_method: input!.paymentMethod,
          installments: input!.installments,
          coupon_code: input!.couponCode,
        },
      });
      if (error) throw new Error(await readFunctionError(error, "Não foi possível calcular o valor."));
      const d = data as {
        pricing: Pricing;
        installment_options: InstallmentOption[];
        coupon: QuoteResponse["coupon"];
      };
      return { pricing: d.pricing, installmentOptions: d.installment_options, coupon: d.coupon };
    },
  });
}

export interface CreateOrderInput {
  offerSlug: string;
  buyer: BuyerInput;
  paymentMethod: PaymentMethod;
  quantity: number;
  installments: number;
  couponCode: string | null;
  /** token_… gerado no browser. Só para cartão. */
  cardToken?: string | null;
  /** Respostas que a LP passou na URL. O servidor limita e sanea. */
  lpAnswers?: Record<string, string | string[]> | null;
}

/** Abre o pedido. O preço é recalculado no servidor — não mandamos valor. */
export function useCreateOrder() {
  return useMutation({
    mutationFn: async (input: CreateOrderInput): Promise<CreatedOrder> => {
      const { data, error } = await supabase.functions.invoke("pagarme-create-order", {
        body: {
          offer_slug: input.offerSlug,
          buyer: input.buyer,
          payment_method: input.paymentMethod,
          quantity: input.quantity,
          installments: input.installments,
          coupon_code: input.couponCode,
          card_token: input.cardToken ?? null,
          lp_answers: input.lpAnswers ?? null,
        },
      });
      if (error) {
        throw new Error(await readFunctionError(error, "Não foi possível processar o pagamento."));
      }
      return data as CreatedOrder;
    },
  });
}

/**
 * Polling do pedido enquanto não é pago.
 *
 * Para de consultar assim que sai de `pending` — deixar o intervalo correndo
 * sozinho é o jeito clássico de essa tela virar um gerador de requisições
 * eterno numa aba esquecida aberta.
 */
export function useOrderStatus(statusToken: string | null, intervalMs = 5000) {
  return useQuery({
    queryKey: ["checkout-order-status", statusToken],
    enabled: Boolean(statusToken),
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && status !== "pending" ? false : intervalMs;
    },
    queryFn: async (): Promise<OrderStatusResponse> => {
      const { data, error } = await supabase.functions.invoke("pagarme-order-status", {
        body: { status_token: statusToken },
      });
      if (error) throw new Error(await readFunctionError(error, "Pedido não encontrado."));
      return data as OrderStatusResponse;
    },
  });
}

export function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  credit_card: "Cartão de Crédito",
  pix: "Pix",
  boleto: "Boleto",
};
