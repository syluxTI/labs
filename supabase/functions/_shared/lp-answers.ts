// As respostas que o comprador deu no formulário da LP, a caminho do pedido.
//
// A LP acrescenta as respostas ao link do checkout — mesma convenção que já
// existia para `?name=&email=&tel=` — e o checkout manda tudo que não reconhece
// para cá. Nenhuma integração nova do lado da LP: só o link muda.
//
// ISTO É ENTRADA PÚBLICA E NÃO AUTENTICADA. `pagarme-create-order` responde a
// qualquer um na internet, e este objeto vai direto para uma coluna JSONB. Sem
// limites, um POST com alguns megabytes de lixo vira uma linha de alguns
// megabytes no banco, de graça e sem login. Por isso a sanitização é a regra e
// não o enfeite: chaves contadas, chaves e valores truncados, e um teto no
// tamanho total serializado.
//
// O que sai daqui é DECLARAÇÃO DO COMPRADOR, não fato verificado. Nada aqui
// pode influenciar preço, produto liberado ou prazo — isso tudo é decidido a
// partir da oferta, no servidor. Serve para o comercial saber com quem está
// falando, e só.

/** Teto de chaves. Formulário de LP com mais de 40 perguntas não é formulário. */
export const MAX_KEYS = 40;
/** Tamanho máximo de uma chave (o `name` do campo na LP). */
export const MAX_KEY_LENGTH = 64;
/** Tamanho máximo de uma resposta. Trunca em vez de descartar: meia resposta informa mais que nenhuma. */
export const MAX_VALUE_LENGTH = 500;
/** Itens máximos numa resposta de múltipla escolha. */
export const MAX_ARRAY_ITEMS = 20;
/** Teto do JSON final, em bytes. Última linha de defesa depois dos limites por campo. */
export const MAX_TOTAL_BYTES = 8_192;

/**
 * Campos que o checkout já trata por conta própria. Se vierem no meio das
 * respostas, são descartados: o valor que vale é o que o comprador confirmou no
 * formulário de pagamento, e uma cópia divergente ao lado só confunde quem for
 * ler depois.
 */
export const RESERVED_KEYS = new Set([
  "name",
  "email",
  "emailconfirm",
  "tel",
  "telefone",
  "phone",
  "document",
  "cpf",
  "cnpj",
  "coupon",
  "cupom",
  "quantity",
  "quantidade",
  "installments",
  "parcelas",
]);

export type LpAnswerValue = string | string[];
export type LpAnswers = Record<string, LpAnswerValue>;

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) : s;
}

/** Primitivo vira texto; qualquer outra coisa (objeto, função, null) é descartada. */
function coerce(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return String(value);
  return null;
}

/**
 * Normaliza e limita o que veio da LP.
 *
 * @returns o objeto saneado, ou `null` quando não sobrou nada — para gravar
 *   NULL na coluna em vez de um `{}` que parece resposta e não é.
 */
export function sanitizeLpAnswers(raw: unknown): LpAnswers | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const out: LpAnswers = {};
  let count = 0;

  for (const [rawKey, rawValue] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_KEYS) break;

    const key = truncate(String(rawKey).trim(), MAX_KEY_LENGTH);
    if (!key) continue;
    if (RESERVED_KEYS.has(key.toLowerCase())) continue;

    if (Array.isArray(rawValue)) {
      const items = rawValue
        .slice(0, MAX_ARRAY_ITEMS)
        .map(coerce)
        .filter((v): v is string => v !== null)
        .map((v) => truncate(v.trim(), MAX_VALUE_LENGTH))
        .filter(Boolean);
      if (items.length === 0) continue;
      out[key] = items;
    } else {
      const value = coerce(rawValue);
      if (value === null) continue;
      const trimmed = truncate(value.trim(), MAX_VALUE_LENGTH);
      // Campo vazio da LP não é resposta — não vale ocupar espaço no pedido.
      if (!trimmed) continue;
      out[key] = trimmed;
    }

    count += 1;
  }

  if (count === 0) return null;

  // Teto final. Os limites por campo já seguram o caso normal; este pega a
  // combinação extrema (40 chaves cheias) sem precisar apertar os outros.
  // Descarta as últimas chaves até caber, em vez de jogar tudo fora.
  let keys = Object.keys(out);
  while (keys.length > 0 && byteLength(JSON.stringify(out)) > MAX_TOTAL_BYTES) {
    delete out[keys[keys.length - 1]];
    keys = Object.keys(out);
  }

  return keys.length > 0 ? out : null;
}

function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}
