import type { AtaConteudo } from "@/hooks/academia/useAcademiaAta";

/**
 * Higiene da ata antes de gravar.
 *
 * O editor tem campos de LISTA, e lista de texto livre acumula lixo invisível:
 * a pessoa clica em "adicionar" e não preenche, ou apaga o texto e deixa a
 * linha. Nada disso quebra a tela — ela só desenha um marcador vazio na ata do
 * ALUNO, num documento que a equipe achou que tinha revisado.
 *
 * Aqui é onde isso morre, e não em cada `onChange`: limpar enquanto a pessoa
 * digita apagaria a linha que ela acabou de criar para preencher.
 */

/** Tira espaços das pontas, descarta o que ficou vazio. */
function limparLista(itens: string[] | undefined): string[] {
  return (itens ?? []).map((i) => i.trim()).filter((i) => i.length > 0);
}

/**
 * A ata pronta para gravar.
 *
 * Chave que fica vazia é REMOVIDA em vez de virar `[]` ou `""`: a tela do aluno
 * testa `ata.resumo &&` e `areas.length > 0` para decidir se desenha a seção, e
 * o PDF faz o mesmo. Guardar `""` e `[]` funcionaria hoje e passaria a existir
 * como um segundo jeito de dizer "não tem" — que é como se ganha um `IS NULL`
 * errado três meses depois.
 */
export function limparAta(ata: AtaConteudo): AtaConteudo {
  const limpa: AtaConteudo = {};

  const resumo = (ata.resumo ?? "").trim();
  if (resumo) limpa.resumo = resumo;

  const participantes = limparLista(ata.participantes);
  if (participantes.length) limpa.participantes = participantes;

  const areas = limparLista(ata.areas_prioritarias);
  if (areas.length) limpa.areas_prioritarias = areas;

  const passos = (ata.proximos_passos ?? [])
    .map((p) => ({ acao: (p.acao ?? "").trim(), prazo: (p.prazo ?? "").trim() }))
    // O prazo é opcional; a AÇÃO é o que dá sentido à linha. Sem ela, um prazo
    // solto na ata do aluno é uma data sem tarefa.
    .filter((p) => p.acao.length > 0)
    .map((p) => (p.prazo ? p : { acao: p.acao }));
  if (passos.length) limpa.proximos_passos = passos;

  return limpa;
}

/**
 * Não há nada que valha a pena publicar.
 *
 * Serve para desabilitar o "Liberar para o aluno": publicar uma ata vazia
 * entrega ao aluno um documento em branco, e o estado `approved` faz ela sumir
 * da fila da equipe — some do radar de todo mundo ao mesmo tempo.
 */
export function ataVazia(ata: AtaConteudo): boolean {
  return Object.keys(limparAta(ata)).length === 0;
}

/** A ata tem o mínimo para ser útil: um resumo. */
export function ataTemResumo(ata: AtaConteudo): boolean {
  return !!limparAta(ata).resumo;
}
