// Cliente da API pagar.me v5 (https://docs.pagar.me/reference) — Pix, cobrança única.
//
// Usado pelo checkout público (`pagarme-create-order`) para abrir um pedido Pix
// e pelo `pagarme-webhook` para RE-CONSULTAR o pedido antes de liberar acesso.
// Essa re-consulta é a regra de ouro da integração: o corpo do webhook nunca é
// tratado como verdade — quem decide se o dinheiro entrou é o GET /orders/{id}.
//
// O QUE ESTÁ VERIFICADO vs. SUPOSTO:
//   - Verificado na doc: forma do payload de pedido Pix (items/customer/payments),
//     `amount` em centavos, `customer.type` obrigatório junto de `document`, e a
//     resposta trazendo qr_code/qr_code_url em charges[].last_transaction.
//   - Verificado na doc: autenticação é HTTP Basic, e o sandbox usa chaves
//     `sk_test_*` (produção usa `sk_*`).
//   - SUPOSTO: que a senha do Basic é vazia (usuário = chave secreta). É o padrão
//     da pagar.me e o erro silencioso mais provável desta integração inteira —
//     por isso tem teste dedicado.
//   - AMBÍGUO: a doc só declara o host de sandbox (`sdx-api.pagar.me`)
//     explicitamente na página de payment links; boa parte da referência v5
//     mostra `api.pagar.me` como servidor único. Por isso a base é resolvida por
//     prefixo de chave e sobrescrevível por `PAGARME_API_URL`. A primeira chamada
//     real resolve — aí é só fixar.
//
// Só usa APIs web (fetch, btoa, URL). Sem `Deno.*` no topo, de propósito: o
// vitest importa este módulo direto, do mesmo jeito que
// `src/__tests__/pick-primary-conference-record.test.ts` importa google-workspace.ts.

export const PAGARME_PROD_BASE = "https://api.pagar.me/core/v5";
export const PAGARME_SANDBOX_BASE = "https://sdx-api.pagar.me/core/v5";

/** Segundos de validade do QR code quando o chamador não especifica. */
export const DEFAULT_PIX_EXPIRES_IN = 3600;

/** Dias até o vencimento do boleto quando o chamador não especifica. */
export const DEFAULT_BOLETO_DUE_DAYS = 3;

/**
 * Assinatura mínima de fetch, injetável. Espelha o `FetchLike` de
 * google-workspace.ts, mas com `method`/`body` (aqui tem POST) e `text()` em vez
 * de `json()` — o corpo cru é o que salva o debug quando a pagar.me recusa.
 */
export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

export interface PagarmeResult<T> {
  ok: boolean;
  data?: T;
  status?: number;
  /** Corpo cru quando a resposta não é 2xx (truncado). */
  raw?: string;
  /** Preenchido quando nem chegou a haver resposta (rede/parse). */
  error?: string;
}

export interface PagarmeOptions {
  /** Sobrescreve a base resolvida pelo prefixo da chave (`PAGARME_API_URL`). */
  baseUrl?: string | null;
}

export type PaymentMethod = "pix" | "credit_card" | "boleto";

export interface OrderCustomer {
  name: string;
  email: string;
  /** CPF, só dígitos. */
  document: string;
  /** Telefone BR, só dígitos, com ou sem o 55 na frente. */
  phone?: string | null;
}

export interface OrderInput {
  /**
   * Valor TOTAL a cobrar, em centavos — já com quantidade, desconto e juros de
   * parcelamento resolvidos por `checkout-pricing.ts`.
   *
   * Vai como um item único de quantity 1, de propósito: se mandássemos preço
   * unitário × quantidade, o arredondamento da pagar.me poderia divergir em
   * centavos do valor que a página anunciou. Um item fechado elimina isso.
   */
  amountCents: number;
  /** Descrição do item, aparece pro comprador. */
  description: string;
  /** Código do item no nosso sistema (slug da oferta). */
  code?: string;
  customer: OrderCustomer;
  method: PaymentMethod;
  /** Só para method "pix". Segundos até o QR code expirar. */
  expiresIn?: number;
  /** Só para method "credit_card". */
  card?: {
    /** token_… gerado no browser com a chave pública. O PAN nunca vem pra cá. */
    token: string;
    installments: number;
    statementDescriptor?: string;
  };
  /** Só para method "boleto". */
  boleto?: {
    /** Dias até o vencimento. */
    dueDays?: number;
    instructions?: string;
  };
  /** Vai no `metadata` do pedido — é como reencontramos nosso payment_orders. */
  metadata?: Record<string, string>;
}

/** Entrada legada, só Pix. Mantida porque o smoke script e os testes usam. */
export interface PixOrderInput {
  amountCents: number;
  description: string;
  code?: string;
  customer: OrderCustomer;
  expiresIn?: number;
  metadata?: Record<string, string>;
}

export interface PagarmeCharge {
  id?: string;
  status?: string;
  payment_method?: string;
  last_transaction?: {
    // pix
    qr_code?: string;
    qr_code_url?: string;
    expires_at?: string;
    // boleto
    url?: string;
    pdf?: string;
    line?: string;
    barcode?: string;
    due_at?: string;
    // cartão
    card?: { brand?: string; last_four_digits?: string; [k: string]: unknown };
    installments?: number;
    status?: string;
    [k: string]: unknown;
  };
  [k: string]: unknown;
}

export interface PagarmeOrder {
  id?: string;
  code?: string;
  status?: string;
  amount?: number;
  charges?: PagarmeCharge[];
  metadata?: Record<string, unknown>;
  [k: string]: unknown;
}

/**
 * Base da API para essa chave. `sk_test_` → sandbox; qualquer outra coisa →
 * produção. Um override explícito ganha de tudo.
 *
 * O default conservador é produção: uma chave com prefixo inesperado é tratada
 * como chave real, então o pior caso é a chamada falhar — não cobrar de verdade
 * achando que era teste.
 */
export function resolveBaseUrl(secretKey: string, override?: string | null): string {
  const trimmed = (override ?? "").trim();
  if (trimmed) return trimmed.replace(/\/+$/, "");
  return secretKey.startsWith("sk_test_") ? PAGARME_SANDBOX_BASE : PAGARME_PROD_BASE;
}

/**
 * HTTP Basic com a chave secreta como usuário e SENHA VAZIA — daí o `:` no fim,
 * que é justamente o detalhe fácil de perder.
 */
export function authHeader(secretKey: string): string {
  return `Basic ${btoa(`${secretKey}:`)}`;
}

/** True quando a chave é de sandbox — o smoke script usa isso pra avisar. */
export function isSandboxKey(secretKey: string): boolean {
  return secretKey.startsWith("sk_test_");
}

/**
 * Quebra um telefone BR em country/area/number como a pagar.me espera.
 * Devolve null quando não dá pra ter confiança — telefone é opcional no pedido,
 * então é melhor omitir do que mandar lixo e tomar 422.
 */
function buildPhones(raw?: string | null): Record<string, unknown> | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  // Tira o 55 só quando sobra um nacional plausível (10 ou 11 dígitos).
  const national = digits.startsWith("55") && digits.length > 11 ? digits.slice(2) : digits;
  if (national.length < 10 || national.length > 11) return null;
  return {
    mobile_phone: {
      country_code: "55",
      area_code: national.slice(0, 2),
      number: national.slice(2),
    },
  };
}

/**
 * Monta o corpo do POST /orders. Puro, sem rede — é a peça que vale testar a
 * fundo, porque errar centavos ou omitir `customer.type` só aparece como 422
 * genérico lá na ponta.
 */
export function buildOrderPayload(input: OrderInput): Record<string, unknown> {
  const amount = input.amountCents;
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error(`amountCents deve ser inteiro > 0 (recebido: ${String(input.amountCents)})`);
  }

  const document = (input.customer.document ?? "").replace(/\D/g, "");
  const phones = buildPhones(input.customer.phone);

  return {
    items: [
      {
        amount,
        description: input.description,
        quantity: 1,
        ...(input.code ? { code: input.code } : {}),
      },
    ],
    customer: {
      name: input.customer.name,
      email: input.customer.email,
      // `type` é obrigatório sempre que `document` vai junto. 14 dígitos é
      // CNPJ (pessoa jurídica comprando) — a pagar.me exige type "company".
      ...(document
        ? document.length === 14
          ? { type: "company", document, document_type: "CNPJ" }
          : { type: "individual", document, document_type: "CPF" }
        : {}),
      ...(phones ? { phones } : {}),
    },
    payments: [buildPaymentBlock(input)],
    ...(input.metadata ? { metadata: input.metadata } : {}),
  };
}

function buildPaymentBlock(input: OrderInput): Record<string, unknown> {
  switch (input.method) {
    case "pix":
      return {
        payment_method: "pix",
        pix: { expires_in: input.expiresIn ?? DEFAULT_PIX_EXPIRES_IN },
      };

    case "credit_card": {
      if (!input.card?.token) {
        throw new Error("cartão exige card.token (tokenizado no browser)");
      }
      const installments = input.card.installments;
      if (!Number.isInteger(installments) || installments < 1) {
        throw new Error(`installments inválido (recebido: ${String(installments)})`);
      }
      return {
        payment_method: "credit_card",
        credit_card: {
          installments,
          card_token: input.card.token,
          ...(input.card.statementDescriptor
            ? { statement_descriptor: input.card.statementDescriptor }
            : {}),
        },
      };
    }

    case "boleto":
      return {
        payment_method: "boleto",
        boleto: {
          due_at: dueAtIso(input.boleto?.dueDays ?? DEFAULT_BOLETO_DUE_DAYS),
          instructions: input.boleto?.instructions ?? "Pagar até o vencimento.",
        },
      };
  }
}

/**
 * Vencimento do boleto em ISO. Recebe dias e devolve data — a pagar.me rejeita
 * `due_at` no passado, então o mínimo é 1 dia.
 */
function dueAtIso(dueDays: number): string {
  const days = Number.isFinite(dueDays) && dueDays >= 1 ? Math.trunc(dueDays) : DEFAULT_BOLETO_DUE_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

/** Atalho legado só-Pix. Delega para {@link buildOrderPayload}. */
export function buildPixOrderPayload(input: PixOrderInput): Record<string, unknown> {
  return buildOrderPayload({ ...input, method: "pix" });
}

/** Executa a chamada e normaliza tudo em PagarmeResult — nunca lança. */
async function request<T>(
  secretKey: string,
  path: string,
  init: { method: string; body?: string },
  opts: PagarmeOptions | undefined,
  fetchImpl: FetchLike,
): Promise<PagarmeResult<T>> {
  const url = `${resolveBaseUrl(secretKey, opts?.baseUrl)}${path}`;

  let resp: { ok: boolean; status: number; text: () => Promise<string> };
  try {
    resp = await fetchImpl(url, {
      method: init.method,
      headers: {
        "Authorization": authHeader(secretKey),
        "Accept": "application/json",
        "Content-Type": "application/json",
      },
      ...(init.body ? { body: init.body } : {}),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }

  const raw = await resp.text();
  if (!resp.ok) return { ok: false, status: resp.status, raw: raw.slice(0, 2000) };

  try {
    return { ok: true, status: resp.status, data: JSON.parse(raw) as T };
  } catch {
    return { ok: false, status: resp.status, raw: raw.slice(0, 2000), error: "resposta não é JSON" };
  }
}

/** POST /orders — abre o pedido no meio de pagamento escolhido. */
export function createOrder(
  secretKey: string,
  input: OrderInput,
  opts?: PagarmeOptions,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<PagarmeResult<PagarmeOrder>> {
  let body: string;
  try {
    body = JSON.stringify(buildOrderPayload(input));
  } catch (e) {
    return Promise.resolve({ ok: false, error: String(e instanceof Error ? e.message : e) });
  }
  return request<PagarmeOrder>(secretKey, "/orders", { method: "POST", body }, opts, fetchImpl);
}

/** Atalho legado só-Pix. */
export function createPixOrder(
  secretKey: string,
  input: PixOrderInput,
  opts?: PagarmeOptions,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<PagarmeResult<PagarmeOrder>> {
  return createOrder(secretKey, { ...input, method: "pix" }, opts, fetchImpl);
}

/**
 * GET /orders/{id} — a re-consulta que autoriza a liberação de acesso.
 * O webhook chama isto antes de conceder qualquer coisa, então um webhook
 * forjado não libera nada.
 */
export function getOrder(
  secretKey: string,
  orderId: string,
  opts?: PagarmeOptions,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<PagarmeResult<PagarmeOrder>> {
  return request<PagarmeOrder>(
    secretKey,
    `/orders/${encodeURIComponent(orderId)}`,
    { method: "GET" },
    opts,
    fetchImpl,
  );
}

export interface PixChargeInfo {
  chargeId: string | null;
  chargeStatus: string | null;
  qrCode: string | null;
  qrCodeUrl: string | null;
  expiresAt: string | null;
}

/**
 * Extrai os dados do Pix da primeira charge do pedido.
 *
 * Devolve `null` em vez de lançar quando a forma não vem como esperado: a
 * resposta da pagar.me varia entre métodos e estados, e derrubar o checkout
 * inteiro porque `charges` veio vazio seria trocar um problema pequeno por um
 * grande. Quem chama decide o que fazer com o null.
 */
export function extractPixCharge(order: PagarmeOrder | null | undefined): PixChargeInfo | null {
  const charge = order?.charges?.[0];
  if (!charge) return null;
  const tx = charge.last_transaction ?? {};
  return {
    chargeId: charge.id ?? null,
    chargeStatus: charge.status ?? null,
    qrCode: tx.qr_code ?? null,
    qrCodeUrl: tx.qr_code_url ?? null,
    expiresAt: tx.expires_at ?? null,
  };
}

export interface ChargeInfo extends PixChargeInfo {
  paymentMethod: string | null;
  /** Boleto: link da fatura e linha digitável. */
  boletoUrl: string | null;
  boletoLine: string | null;
  /** Cartão: só o que é seguro guardar/exibir. */
  cardBrand: string | null;
  cardLastFour: string | null;
  installments: number | null;
}

/**
 * Extrai o que interessa da primeira charge, seja qual for o meio.
 *
 * Devolve `null` em vez de lançar quando a forma não vem como esperado — a
 * resposta varia por método e por estado, e derrubar o checkout porque um campo
 * opcional faltou seria trocar um problema pequeno por um grande.
 */
export function extractCharge(order: PagarmeOrder | null | undefined): ChargeInfo | null {
  const charge = order?.charges?.[0];
  if (!charge) return null;
  const tx = charge.last_transaction ?? {};
  return {
    chargeId: charge.id ?? null,
    chargeStatus: charge.status ?? null,
    paymentMethod: charge.payment_method ?? null,
    // pix
    qrCode: tx.qr_code ?? null,
    qrCodeUrl: tx.qr_code_url ?? null,
    expiresAt: tx.expires_at ?? tx.due_at ?? null,
    // boleto — `url` é a fatura; `line`/`barcode` variam conforme o emissor.
    boletoUrl: tx.url ?? tx.pdf ?? null,
    boletoLine: tx.line ?? tx.barcode ?? null,
    // cartão
    cardBrand: tx.card?.brand ?? null,
    cardLastFour: tx.card?.last_four_digits ?? null,
    installments: typeof tx.installments === "number" ? tx.installments : null,
  };
}
