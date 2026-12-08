import { parsePandaInput, pandaThumbnailUrl } from "@/lib/panda-video";

/**
 * A capa da aula: qual imagem vale, e em quais aulas uma aplicação em lote mexe.
 *
 * Duas responsabilidades, e as duas erram CALADAS — nenhuma quebra a tela, as
 * duas ficam simplesmente erradas:
 *
 * 1. A PRECEDÊNCIA entre a capa enviada pela equipe e o frame do Panda. Se o
 *    admin e a trilha do aluno resolverem isso cada um do seu jeito, a equipe
 *    troca a capa, vê a nova na tela dela, e o aluno continua vendo a antiga.
 * 2. O CONJUNTO ALVO de uma aplicação em lote. Aplicar no conjunto errado grava
 *    no banco sem erro nenhum.
 */

/**
 * O mínimo para resolver QUAL IMAGEM a aula mostra.
 *
 * Sem `id` de propósito: quem só quer a imagem — o `AulaThumb`, o pôster do
 * player — não tem por que inventar um id para satisfazer o tipo. O `id` entra
 * em `AulaComCapa`, que é o que as funções de lote precisam.
 */
export interface ImagemDaAula {
  /** Enviada pela equipe. Tem precedência. */
  capa_url?: string | null;
  /** O frame do Panda. Reescrito pelos sincronizadores — ver a migration. */
  thumbnail_url?: string | null;
  /** De onde a miniatura é derivada quando não há nenhuma das duas. */
  panda_video_url?: string | null;
}

/** Uma aula identificável, para as funções que trabalham em lote. */
export interface AulaComCapa extends ImagemDaAula {
  id: string;
}

/**
 * A imagem que vale para esta aula.
 *
 * `capa_url` primeiro porque é escolha humana; `thumbnail_url` é o que a
 * máquina achou. Devolver `null` é resposta legítima: `AulaThumb` sabe derivar
 * do `panda_video_url` e, se nem isso, desenha o bloco neutro.
 */
export function capaDaAula(aula: ImagemDaAula): string | null {
  return aula.capa_url ?? aula.thumbnail_url ?? null;
}

/**
 * A imagem que representa a aula na tela, com a queda completa.
 *
 * `capaDaAula` decide entre a capa enviada e o frame que o Panda gravou na
 * linha. Falta o terceiro nível: quando a linha não tem nenhum dos dois, a
 * miniatura ainda pode ser DERIVADA do id do vídeo. Essa queda vivia dentro do
 * `AulaThumb` e agora é uma só, porque o player da aula passou a precisar dela
 * também — e capa que aparece na lista mas não no player é o tipo de diferença
 * que ninguém liga a uma linha de código.
 *
 * Devolver `null` é resposta legítima: quem chama decide se desenha um bloco
 * neutro ou não desenha nada.
 */
export function imagemDaAula(aula: ImagemDaAula): string | null {
  const escolhida = capaDaAula(aula);
  if (escolhida) return escolhida;
  const info = aula.panda_video_url ? parsePandaInput(aula.panda_video_url) : null;
  return info ? pandaThumbnailUrl(info.videoId, info.workspace) : null;
}

/** A aula tem capa ENVIADA — não a automática. É isso que "preservar" protege. */
export function temCapaPropria(aula: ImagemDaAula): boolean {
  return !!aula.capa_url;
}

/**
 * O que fazer com as aulas que já têm capa própria.
 *
 * Não há um terceiro modo "perguntar": perguntar é da tela. Aqui só chegam as
 * duas respostas possíveis.
 */
export type ModoDeAplicacao = "preservar" | "substituir";

export interface ResumoDaAplicacao {
  /** Aulas no escopo. */
  total: number;
  /** Quantas já têm capa enviada pela equipe. */
  comCapaPropria: number;
  /** Quantas realmente serão escritas, no modo escolhido. */
  seraoAfetadas: number;
}

/**
 * Os números que o diálogo mostra, e o rótulo do botão de confirmar.
 *
 * Existe porque a conta muda quando o modo muda, e mostrar "aplicar em 18" para
 * depois escrever em 13 é pior do que não mostrar número nenhum.
 */
export function resumirAplicacao(
  aulas: AulaComCapa[],
  modo: ModoDeAplicacao,
): ResumoDaAplicacao {
  const comCapaPropria = aulas.filter(temCapaPropria).length;
  return {
    total: aulas.length,
    comCapaPropria,
    seraoAfetadas: modo === "substituir" ? aulas.length : aulas.length - comCapaPropria,
  };
}

/**
 * Onde a aplicação em lote pega as aulas.
 *
 * A disciplina é o caso que erra fácil: ela não tem aulas: tem módulos, que têm
 * aulas. Atravessar os dois níveis num lugar só evita que a tela reconstrua
 * essa travessia — e esqueça um módulo — a cada botão novo.
 */
export interface ModuloComAulas<A extends AulaComCapa> {
  id: string;
  disciplina_id: string;
  aulas: A[];
}

export type EscopoDaCapa =
  | { tipo: "aula"; id: string }
  | { tipo: "modulo"; id: string }
  | { tipo: "disciplina"; id: string };

/**
 * As aulas do escopo, e os ids de módulo que a gravação vai usar como filtro.
 *
 * A gravação filtra PELO PAI (`modulo_id`), e não pela lista de ids de aula. São
 * duas razões: a lista de ids vai na URL do PostgREST, e `.in()` com centenas de
 * UUIDs já devolveu 400 no gateway neste repositório; e filtrando pelo pai a
 * escrita inteira cabe num `UPDATE` só, que é atômico — fatiar uma lista de
 * aulas em lotes de 100 quebraria isso em N transações, deixando a disciplina
 * pela metade se uma falhasse.
 */
export function alvosDoEscopo<A extends AulaComCapa>(
  escopo: EscopoDaCapa,
  modulos: ModuloComAulas<A>[],
): { aulas: A[]; moduloIds: string[] } {
  if (escopo.tipo === "aula") {
    const aula = modulos.flatMap((m) => m.aulas).find((a) => a.id === escopo.id);
    return { aulas: aula ? [aula] : [], moduloIds: [] };
  }

  const alvo =
    escopo.tipo === "modulo"
      ? modulos.filter((m) => m.id === escopo.id)
      : modulos.filter((m) => m.disciplina_id === escopo.id);

  return { aulas: alvo.flatMap((m) => m.aulas), moduloIds: alvo.map((m) => m.id) };
}
