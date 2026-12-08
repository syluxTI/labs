// Regras de estilo que valem para TODO texto produzido por IA na BRL Labs.
//
// Hoje a regra é uma só: nenhum travessão. O " — " é a marca d'água do texto
// gerado por modelo e o cliente pediu que nunca apareça em nada que a
// plataforma entrega (relatórios, atividades do Maestro/Atlas/Pulso, atas,
// devolutivas, respostas do Turing, feedback de redes sociais…).
//
// Duas camadas, porque instrução sozinha não é garantia:
//   1. `comRegrasDeEstilo(system)` anexa a regra ao system prompt. Toda
//      function que chama a Messages API passa o `system` por aqui.
//   2. `semTravessao(valor)` é a rede de segurança: troca o travessão que
//      escapou por vírgula (ou por "a" em intervalos numéricos), em qualquer
//      string, por mais fundo que esteja no JSON. Os helpers compartilhados
//      (`anthropic-tool`, `parse-ai-json`) aplicam no resultado.

export const REGRA_SEM_TRAVESSAO =
  'REGRA DE ESTILO OBRIGATÓRIA: nunca use travessão ("—", em dash) nem meia-risca ("–", en dash) em NENHUM texto que você produzir: nem em títulos, listas, tabelas, campos de JSON ou exemplos. Para separar ou enfatizar ideias use vírgula, ponto, dois-pontos ou parênteses. Para intervalos use "a" (ex.: "10 a 20", "9h a 18h"). Para pausas em diálogo use vírgula ou ponto. Texto com travessão será rejeitado.';

/** Anexa as regras de estilo da BRL Labs a um system prompt. Idempotente. */
export function comRegrasDeEstilo(systemPrompt: string): string {
  const base = (systemPrompt ?? "").trimEnd();
  if (base.includes(REGRA_SEM_TRAVESSAO)) return base;
  return base ? `${base}\n\n${REGRA_SEM_TRAVESSAO}` : REGRA_SEM_TRAVESSAO;
}

/** Remove travessão/meia-risca de uma string, preservando o sentido. */
export function textoSemTravessao(texto: string): string {
  if (!texto || !/[—–]/.test(texto)) return texto;
  return (
    texto
      // intervalos numéricos: "10–20", "9h — 18h", "R$ 5 — R$ 10" → " a "
      .replace(/(\d\w*)\s*[—–]\s*(?=(?:R\$\s*)?\d)/g, "$1 a ")
      // travessão no começo de linha (lista de diálogo) vira hífen
      .replace(/^(\s*)[—–](\s+)/gm, "$1-$2")
      // qualquer outro travessão vira vírgula
      .replace(/\s*[—–]\s*/g, ", ")
      // limpa o que a troca pode ter deixado estranho
      .replace(/,\s*,/g, ",")
      .replace(/\(\s*,\s*/g, "(")
      .replace(/,\s*\)/g, ")")
      .replace(/,\s*([.!?;:])/g, "$1")
      .replace(/:\s*,\s*/g, ": ")
  );
}

/** Aplica `textoSemTravessao` a toda string de um valor (recursivo em arrays e objetos). */
export function semTravessao<T>(valor: T): T {
  if (typeof valor === "string") return textoSemTravessao(valor) as unknown as T;
  if (Array.isArray(valor)) return valor.map((v) => semTravessao(v)) as unknown as T;
  if (valor && typeof valor === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) out[k] = semTravessao(v);
    return out as T;
  }
  return valor;
}
