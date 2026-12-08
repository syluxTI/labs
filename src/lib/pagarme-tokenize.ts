/**
 * Tokenização de cartão no NAVEGADOR, direto na pagar.me.
 *
 * Por que isto existe: o número do cartão vai do browser para a pagar.me sem
 * nunca passar pelo nosso servidor. O que chega até nós é um `token_…` de uso
 * único. É isso que mantém o BRL Labs fora do escopo PCI — se o PAN trafegasse
 * pela nossa edge function, mesmo sem ser gravado, a certificação passaria a
 * ser exigida.
 *
 * Usa a CHAVE PÚBLICA (`pk_…`), que é feita para ficar exposta no front. A
 * chave secreta (`sk_…`) nunca aparece aqui — ela só existe nas edge functions.
 *
 * Não usamos o `tokenizecard.js` da pagar.me de propósito: aquele script exige
 * marcar os inputs com `data-pagarmecheckout-element` e assume o controle do
 * form, o que não combina com um formulário React controlado. O endpoint é
 * público e documentado, então falamos com ele direto.
 */

const PAGARME_PROD_BASE = "https://api.pagar.me/core/v5";
const PAGARME_SANDBOX_BASE = "https://sdx-api.pagar.me/core/v5";

/** Chave pública, de `.env` (VITE_PAGARME_PUBLIC_KEY). */
export function pagarmePublicKey(): string {
  return (import.meta.env.VITE_PAGARME_PUBLIC_KEY as string | undefined) ?? "";
}

/** Mesma regra do servidor: `pk_test_` → sandbox; o resto → produção. */
export function pagarmeBaseUrl(publicKey: string): string {
  const override = (import.meta.env.VITE_PAGARME_API_URL as string | undefined) ?? "";
  if (override.trim()) return override.trim().replace(/\/+$/, "");
  return publicKey.startsWith("pk_test_") ? PAGARME_SANDBOX_BASE : PAGARME_PROD_BASE;
}

export interface CardInput {
  number: string;
  holderName: string;
  /** "MM/AA" ou "MM/AAAA". */
  expiry: string;
  cvv: string;
}

export type TokenizeResult =
  | { ok: true; token: string; lastFour: string; brand: string | null }
  | { ok: false; error: string };

/** Separa "12/28" em mês e ano de 4 dígitos. */
export function parseExpiry(expiry: string): { month: number; year: number } | null {
  const digits = expiry.replace(/\D/g, "");
  if (digits.length < 4) return null;
  const month = Number.parseInt(digits.slice(0, 2), 10);
  const rawYear = digits.slice(2);
  if (!Number.isFinite(month) || month < 1 || month > 12) return null;
  const year = rawYear.length === 2 ? 2000 + Number.parseInt(rawYear, 10) : Number.parseInt(rawYear.slice(0, 4), 10);
  if (!Number.isFinite(year)) return null;
  return { month, year };
}

/** Luhn — pega dígito trocado antes de gastar uma ida à pagar.me. */
export function isPlausibleCardNumber(number: string): boolean {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/**
 * Gera o token do cartão.
 *
 * O token vale cerca de 60 segundos, então isto tem que rodar no submit — não
 * no blur do campo, não ao montar a tela.
 */
export async function tokenizeCard(card: CardInput): Promise<TokenizeResult> {
  const publicKey = pagarmePublicKey();
  if (!publicKey) {
    return { ok: false, error: "Pagamento com cartão indisponível no momento." };
  }

  const number = card.number.replace(/\D/g, "");
  if (!isPlausibleCardNumber(number)) {
    return { ok: false, error: "Número do cartão inválido." };
  }
  const exp = parseExpiry(card.expiry);
  if (!exp) return { ok: false, error: "Validade inválida." };
  const cvv = card.cvv.replace(/\D/g, "");
  if (cvv.length < 3 || cvv.length > 4) return { ok: false, error: "CVV inválido." };
  if (card.holderName.trim().length < 3) {
    return { ok: false, error: "Informe o nome impresso no cartão." };
  }

  const url = `${pagarmeBaseUrl(publicKey)}/tokens?appId=${encodeURIComponent(publicKey)}`;

  let resp: Response;
  try {
    resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "card",
        card: {
          number,
          holder_name: card.holderName.trim(),
          exp_month: exp.month,
          exp_year: exp.year,
          cvv,
        },
      }),
    });
  } catch {
    return { ok: false, error: "Falha de conexão ao validar o cartão." };
  }

  if (!resp.ok) {
    // A pagar.me devolve detalhes do campo recusado, mas nada disso deve
    // aparecer para o comprador — e o número do cartão jamais vai para log.
    return { ok: false, error: "Não foi possível validar o cartão. Confira os dados." };
  }

  const data = (await resp.json().catch(() => null)) as {
    id?: string;
    card?: { last_four_digits?: string; brand?: string };
  } | null;

  if (!data?.id) return { ok: false, error: "Não foi possível validar o cartão." };

  return {
    ok: true,
    token: data.id,
    lastFour: data.card?.last_four_digits ?? number.slice(-4),
    brand: data.card?.brand ?? null,
  };
}
