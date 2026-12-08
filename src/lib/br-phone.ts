// Formatação de telefone brasileiro pro BRL Match.
// O usuário digita só DDD + número — "(61) 98385-9034" — e o storage guarda
// E.164 ("+5561983859034"), que é o formato que os CTAs de wa.me e o envio
// de WhatsApp via uazapi (match-notify) esperam.

/** Só os dígitos, removendo o prefixo 55 de números já em E.164. */
function nationalDigits(value: string): string {
  let d = value.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    d = d.slice(2);
  }
  return d.slice(0, 11);
}

/**
 * Máscara progressiva pro input: "(61) 98385-9034" (celular, 11 dígitos)
 * ou "(61) 3385-9034" (fixo, 10). Aceita colar números com +55.
 */
export function formatBrPhoneInput(value: string): string {
  const d = nationalDigits(value);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/**
 * Display de um valor já salvo (E.164 ou dígitos). Valores que não parecem
 * um número BR (DDD + 8/9 dígitos) voltam como vieram.
 */
export function formatBrPhoneDisplay(stored: string | null | undefined): string {
  if (!stored) return "";
  const d = nationalDigits(stored);
  if (d.length < 10) return stored;
  return formatBrPhoneInput(d);
}

/**
 * Converte o valor do input pra E.164 (+55...). Retorna null quando não há
 * dígitos suficientes pra um número válido (DDD + 8/9 dígitos).
 */
export function brPhoneToE164(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = nationalDigits(value);
  if (d.length < 10) return null;
  return `+55${d}`;
}
