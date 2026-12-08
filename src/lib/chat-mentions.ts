/**
 * BRL-348 — helpers de @menção do chat do CORE.
 *
 * Modelo simples e robusto: o autocomplete insere `@PrimeiroNome` (token de
 * uma palavra só) e a UI guarda os ids selecionados. Na hora de enviar,
 * `resolveMentionIds` mantém só os ids cujo token ainda aparece no texto
 * (evita "fantasmas" quando o autor apaga a menção). O destaque visual é
 * feito por regex de `@token`, sem depender de resolução de nome no render.
 */

export interface MentionMember {
  id: string;
  name: string;
}

/** Regex que casa um token de menção (`@joao`) no conteúdo, pra destaque. */
export const MENTION_TOKEN_REGEX = /@[\p{L}\p{N}_]+/gu;

/** Primeiro nome sanitizado (só letras/números/_) usado como token da menção. */
export function firstNameToken(name: string | null | undefined): string {
  const first = (name || "").trim().split(/\s+/)[0] || "";
  // Remove acentos p/ o token ficar previsível, mantém letras/números.
  const normalized = first.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return normalized.replace(/[^\p{L}\p{N}_]/gu, "");
}

/**
 * Detecta a query de menção ativa logo antes do cursor. Retorna o texto
 * digitado após um `@` (ex.: "jo" em "oi @jo"), ou null se não há menção
 * sendo digitada. Só ativa quando o `@` inicia palavra (começo do texto ou
 * após espaço/quebra de linha).
 */
export function getMentionQuery(
  text: string,
  caret: number,
): { query: string; start: number } | null {
  const before = text.slice(0, caret);
  const match = before.match(/(?:^|\s)@([\p{L}\p{N}_]*)$/u);
  if (!match) return null;
  const query = match[1] ?? "";
  // start = índice do '@' (o match inclui o espaço/começo antes do @).
  const start = caret - query.length - 1;
  return { query, start };
}

/**
 * Substitui a query de menção ativa por `@Token ` e devolve o novo texto +
 * a posição do cursor. Usado quando o usuário escolhe alguém no autocomplete.
 */
export function applyMention(
  text: string,
  caret: number,
  member: MentionMember,
): { text: string; caret: number } {
  const active = getMentionQuery(text, caret);
  const token = `@${firstNameToken(member.name)} `;
  if (!active) {
    // Fallback: só insere no cursor.
    const next = text.slice(0, caret) + token + text.slice(caret);
    return { text: next, caret: caret + token.length };
  }
  const next = text.slice(0, active.start) + token + text.slice(caret);
  return { text: next, caret: active.start + token.length };
}

/**
 * Filtra os ids selecionados mantendo só os que ainda têm o token presente
 * no conteúdo final. Chamado no envio.
 */
export function resolveMentionIds(
  content: string,
  selected: MentionMember[],
): string[] {
  const ids = new Set<string>();
  for (const m of selected) {
    const token = `@${firstNameToken(m.name)}`;
    if (token.length > 1 && content.includes(token)) ids.add(m.id);
  }
  return Array.from(ids);
}

/** Divide o conteúdo em partes texto/menção pra render com destaque. */
export function splitMentionParts(
  content: string,
): Array<{ text: string; isMention: boolean }> {
  const parts: Array<{ text: string; isMention: boolean }> = [];
  let last = 0;
  for (const match of content.matchAll(MENTION_TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > last) parts.push({ text: content.slice(last, idx), isMention: false });
    parts.push({ text: match[0], isMention: true });
    last = idx + match[0].length;
  }
  if (last < content.length) parts.push({ text: content.slice(last), isMention: false });
  return parts;
}
