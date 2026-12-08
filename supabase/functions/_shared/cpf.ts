// Validação de CPF (dígito verificador). Usada pelo checkout público antes de
// abrir um pedido na pagar.me — o sandbox e a produção recusam CPF malformado
// com um 422 genérico, então validar aqui transforma um erro opaco de gateway
// numa mensagem clara pro comprador.
//
// Módulo puro, sem `Deno.*`: o vitest importa direto.

/** Remove tudo que não é dígito. */
export function onlyDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

/**
 * Valida CPF pelos dois dígitos verificadores.
 *
 * Rejeita também os "repetidos" (111.111.111-11, 000.000.000-00, ...): eles
 * passam na conta do DV mas não são CPFs válidos, e são exatamente o que
 * aparece quando alguém está testando ou fraudando o formulário.
 */
export function isValidCpf(value: string | null | undefined): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  const digits = cpf.split("").map(Number);

  // 1º DV: pesos 10..2 sobre os 9 primeiros dígitos.
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += digits[i] * (10 - i);
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== digits[9]) return false;

  // 2º DV: pesos 11..2 sobre os 10 primeiros.
  sum = 0;
  for (let i = 0; i < 10; i++) sum += digits[i] * (11 - i);
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === digits[10];
}

/** Formata como 000.000.000-00; devolve a entrada crua se não tiver 11 dígitos. */
export function formatCpf(value: string | null | undefined): string {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return value ?? "";
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

/**
 * Valida CNPJ pelos dois dígitos verificadores.
 *
 * O checkout aceita "CPF ou CNPJ" (compra por pessoa jurídica), então a
 * validação precisa cobrir os dois — um campo rotulado "CPF ou CNPJ" que
 * recusa CNPJ válido é pior do que não aceitar.
 */
export function isValidCnpj(value: string | null | undefined): boolean {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const digits = cnpj.split("").map(Number);

  const dv = (weights: number[]): number => {
    const sum = weights.reduce((acc, w, i) => acc + digits[i] * w, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };

  if (dv([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) !== digits[12]) return false;
  return dv([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === digits[13];
}

/** CPF (11 dígitos) ou CNPJ (14 dígitos), decidido pelo tamanho. */
export function isValidCpfOrCnpj(value: string | null | undefined): boolean {
  const digits = onlyDigits(value);
  return digits.length === 14 ? isValidCnpj(digits) : isValidCpf(digits);
}
