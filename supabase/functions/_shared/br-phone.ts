// Normalização de telefone BR para E.164 (+55DDDNUMERO), espelho de
// src/lib/br-phone.ts (brPhoneToE164) para uso nas edge functions (Deno).
// É o formato canônico de storage em shared.profiles.phone — o que os CTAs
// wa.me, o match e o envio via uazapi esperam. Ver BRL-207.

/** Só os dígitos nacionais (DDD + número), removendo o 55 de país já presente. */
function nationalDigits(value: string): string {
  let d = value.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    d = d.slice(2);
  }
  return d.slice(0, 11);
}

/**
 * Converte um telefone (cru, mascarado ou já em E.164) para E.164 "+55...".
 * Retorna null quando não há dígitos suficientes para um número BR válido
 * (DDD + 8/9 dígitos) — assim lixo/campo vazio vira null em vez de dado sujo.
 */
export function toE164BrPhone(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = nationalDigits(value);
  if (d.length < 10) return null;
  return `+55${d}`;
}
