/**
 * O nome do bloco do diagnóstico como o ALUNO lê nos cards de etapa.
 *
 * POR QUE ISTO EXISTE, e por que NÃO é um rename no banco:
 *
 * `academia.diagnostico_blocos.title` não é só rótulo — é a ENTRADA de
 * `academia.area_do_titulo`, que classifica a dor do aluno por palavra-chave
 * sobre o título e escolhe o consultor da devolutiva. Renomear lá muda o
 * roteamento, e os dois casos pedidos se comportam de formas opostas:
 *
 *   • "Vendas" → "Comercial" seria inofensivo: `comercial` está na lista de
 *     palavras da área `vendas`, então a classificação continuaria a mesma.
 *   • "Processos" → "Planejamento Estratégico" QUEBRARIA: nem `planejamento`
 *     nem `estrateg` estão em lista nenhuma. O bloco cairia em `geral`, que é
 *     o único caso que desliga a regra estrita e devolve o POOL INTEIRO — o
 *     aluno com dor de processos passaria a marcar com qualquer consultor.
 *
 * Então o título no banco fica como está e a troca acontece aqui, na leitura.
 * É o mesmo princípio de `AREA_LABELS` em `preparacao-devolutiva.ts`: a chave
 * é o vocabulário do banco, o rótulo é o nome da especialidade que atende.
 *
 * Se algum dia o rename no banco for mesmo desejado, ele exige uma migração
 * que adicione `planejamento`/`estrateg` às palavras da área `processos` em
 * `area_do_titulo` — sem isso, a classificação some em silêncio.
 */

/** Título normalizado → nome que o aluno lê. Chaves sem acento, minúsculas. */
const RENOMEADOS: Record<string, string> = {
  processos: "Planejamento Estratégico",
  vendas: "Comercial",
};

/**
 * Minúsculas, sem acento, sem o prefixo `[demo]` do seed e sem espaço
 * duplicado — a mesma normalização que `area_do_titulo` faz no SQL, para os
 * dois lados concordarem sobre o que é "o bloco de Processos".
 */
function normalizar(title: string): string {
  return title
    .replace(/\[[^\]]*\]/g, " ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * O rótulo de exibição do bloco.
 *
 * Casamento EXATO sobre o título normalizado, de propósito: "Processos" vira
 * "Planejamento Estratégico", mas "Processos de Vendas" fica como está. Um
 * casamento por substring renomearia blocos que só mencionam a palavra, e
 * renomear errado é pior do que não renomear — o aluno leria uma etapa que
 * não corresponde ao que ele está respondendo.
 *
 * Título desconhecido volta intacto: bloco novo aparece com o nome que quem
 * cadastrou escreveu, nunca vazio.
 */
export function rotuloDoBloco(title: string | null | undefined): string {
  if (!title) return "";
  return RENOMEADOS[normalizar(title)] ?? title;
}
