// CNPJ brasileiro: o usuário digita com máscara ("00.000.000/0000-00") e o
// storage guarda só os 14 dígitos — formato alinhado com a validação do
// register-company e com a constraint de banco recomendada (`^[0-9]{14}$`).

/** Só os dígitos, no máximo 14. */
export function cnpjDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 14);
}

/** Máscara progressiva pro input: "00.000.000/0000-00". */
export function formatCNPJ(value: string): string {
  return cnpjDigits(value)
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/** Válido = exatamente 14 dígitos (qualquer máscara é ignorada). */
export function isValidCNPJ(value: string): boolean {
  return /^\d{14}$/.test(cnpjDigits(value));
}
