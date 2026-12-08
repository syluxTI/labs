/**
 * Leitura e escrita de números no formato que o aluno brasileiro digita.
 *
 * Existe porque a atividade de finanças é metade cálculo, e o aluno digita
 * `1.234,56` — que é o formato que ele vê no extrato, na nota e na aula.
 * `Number("1.234,56")` é `NaN`, e `Number("6,00")` também: sem normalizar, toda
 * questão de cálculo seria dada como errada com o aluno tendo acertado.
 *
 * A ambiguidade real está em `1.234`: pode ser mil duzentos e trinta e quatro
 * (separador de milhar) ou 1,234 (decimal em inglês). A regra abaixo decide
 * pelo formato brasileiro quando ele é inequívoco e cai no inglês só quando
 * não há vírgula alguma — que é o caso de quem digita `1234.56` no teclado
 * numérico.
 */

/** Converte o que foi digitado em número, ou `null` se não der para ler. */
export function lerNumeroPtBr(entrada: string | number | null | undefined): number | null {
  if (typeof entrada === "number") return Number.isFinite(entrada) ? entrada : null;
  if (entrada == null) return null;

  // Fora tudo que não é dígito, sinal ou separador: "R$", "%", espaços,
  // espaço fino do `toLocaleString` e o não separável que vem de copiar/colar.
  const limpo = entrada
    .trim()
    .replace(/[^\d,.\-+]/g, "")
    .replace(/^\+/, "");

  if (!limpo || limpo === "-") return null;

  const temVirgula = limpo.includes(",");
  const temPonto = limpo.includes(".");

  let normalizado: string;
  if (temVirgula && temPonto) {
    // Os dois presentes: o ÚLTIMO a aparecer é o decimal. Cobre tanto
    // "1.234,56" (pt-BR) quanto "1,234.56" (en-US) sem precisar adivinhar.
    const decimal = limpo.lastIndexOf(",") > limpo.lastIndexOf(".") ? "," : ".";
    const milhar = decimal === "," ? "." : ",";
    normalizado = limpo.split(milhar).join("").replace(decimal, ".");
  } else if (temVirgula) {
    // Só vírgula: é decimal ("6,00"). Vírgula de milhar sozinha ("1,234" para
    // mil) é uso en-US, e neste produto o aluno é brasileiro.
    normalizado = limpo.replace(/\./g, "").replace(",", ".");
  } else {
    // Só ponto, ou nenhum separador. "1.234" fica ambíguo, e aqui a decisão é
    // deliberada: trata como DECIMAL, porque quem quer mil e duzentos digita
    // "1234" ou "1.234,00" — e tratar como milhar transformaria "1.5" em 15,
    // que é um erro grosseiro e silencioso.
    normalizado = limpo;
  }

  const n = Number(normalizado);
  return Number.isFinite(n) ? n : null;
}

/** Formata para exibir na revisão da atividade. */
export function formatarNumeroPtBr(
  valor: number,
  formato?: "plain" | "brl" | "percent" | null,
): string {
  if (formato === "brl") {
    return valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (formato === "percent") {
    return valor.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  // `plain` não força casas: 6 continua "6", 6,5 vira "6,5".
  return valor.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
}
