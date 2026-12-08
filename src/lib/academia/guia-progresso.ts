/**
 * As contas do guia de progresso da faixa.
 *
 * Vivem fora do componente porque é aqui que estão os erros que ENGANAM o
 * aluno: contar aula de outro módulo, marcar um módulo como concluído com a
 * prova pendente, ou apontar a disciplina errada como "a atual". Um guia que
 * mente sobre o progresso é pior que nenhum guia.
 *
 * A conta da serpente entra junto por outro motivo: dividir por uma largura
 * ainda não medida deixa a faixa em branco, e isso acontece no primeiro quadro
 * de todo carregamento.
 */

interface AulaMin {
  id: string;
}
interface ModuloMin {
  id: string;
  title: string;
  aulas: AulaMin[];
}
interface DisciplinaMin {
  id: string;
  title: string;
  modulos: ModuloMin[];
}

/* ==========================================================================
 * Qual disciplina o guia mostra
 * ========================================================================== */

/**
 * A disciplina em que o aluno está.
 *
 * Sem aula em curso — curso recém-aberto ou tudo concluído, que a árvore não
 * distingue — vale a primeira liberada, a mesma regra dos painéis
 * (`painel-inicial.ts`). Nada liberado devolve `null`, e o guia não desenha
 * caminho nenhum: melhor vazio do que apontar para uma porta fechada.
 */
export function disciplinaEmCurso<D extends DisciplinaMin>(
  disciplinas: D[] | undefined,
  proximaAulaId: string | null | undefined,
  disciplinaLiberada: (id: string) => boolean,
): D | null {
  const lista = disciplinas ?? [];
  if (proximaAulaId) {
    const dona = lista.find((d) =>
      d.modulos.some((m) => m.aulas.some((a) => a.id === proximaAulaId)),
    );
    if (dona) return dona;
  }
  return lista.find((d) => disciplinaLiberada(d.id)) ?? null;
}

/* ==========================================================================
 * O caminho
 * ========================================================================== */

export type EstadoNo = "concluida" | "atual" | "aberta" | "trancada";

export interface NoDoCaminho {
  aulaId: string;
  titulo: string;
  estado: EstadoNo;
  /** Índice na disciplina inteira — é ele que escalona a animação. */
  ordem: number;
}

export interface ModuloDoGuia {
  id: string;
  titulo: string;
  nos: NoDoCaminho[];
  feitas: number;
  total: number;
  /** Verdade do SERVIDOR: inclui a prova do módulo, quando existe uma. */
  concluido: boolean;
}

/**
 * Monta o caminho da disciplina, módulo a módulo.
 *
 * `concluido` vem de `moduloVencido` e não de "todas as aulas feitas". Os dois
 * divergem exatamente quando existe prova pendente — e é aí que a diferença
 * importa, porque marcar o módulo como vencido nesse caso promete um portão
 * aberto que o servidor vai recusar.
 */
export function montarCaminho(
  disciplina: DisciplinaMin | null,
  opts: {
    concluidas: Set<string>;
    aulaAtualId: string | null | undefined;
    aulaLiberada: (id: string) => boolean;
    moduloVencido: (id: string) => boolean;
  },
): ModuloDoGuia[] {
  if (!disciplina) return [];

  let ordem = 0;
  return disciplina.modulos.map((modulo) => {
    const nos = modulo.aulas.map((aula) => {
      const estado: EstadoNo = opts.concluidas.has(aula.id)
        ? "concluida"
        : aula.id === opts.aulaAtualId
          ? "atual"
          : opts.aulaLiberada(aula.id)
            ? "aberta"
            : "trancada";
      return { aulaId: aula.id, titulo: (aula as { title?: string }).title ?? "", estado, ordem: ordem++ };
    });

    return {
      id: modulo.id,
      titulo: modulo.title,
      nos,
      feitas: nos.filter((n) => n.estado === "concluida").length,
      total: nos.length,
      concluido: opts.moduloVencido(modulo.id),
    };
  });
}

/* ==========================================================================
 * A serpente
 * ========================================================================== */

/**
 * Quantos nós cabem numa linha.
 *
 * O piso de 1 não é preciosismo: `largura` chega como 0 no primeiro quadro,
 * antes de o `ResizeObserver` medir. Sem o piso, o `Math.floor` devolve 0, o
 * fatiamento entra em laço infinito ou devolve linhas vazias, e a faixa abre
 * em branco — bem no momento em que o aluno acabou de clicar para vê-la.
 */
export function quantosCabem(largura: number, passo: number): number {
  if (!Number.isFinite(largura) || !Number.isFinite(passo) || passo <= 0) return 1;
  return Math.max(1, Math.floor(largura / passo));
}

/**
 * Quantos nós por linha, EQUILIBRANDO as linhas.
 *
 * Encher cada linha até o limite deixa um toco no fim: medido num container de
 * 728px, 15 nós viravam 13 + 2 — uma linha cheia e duas bolinhas soltas na
 * ponta, que numa linha invertida ainda por cima aparecem encostadas na borda
 * direita. Dividir pelo número de linhas dá 8 + 7, que lê como caminho.
 */
export function distribuir(total: number, maximoPorLinha: number): number {
  const max = Math.max(1, Math.floor(maximoPorLinha) || 1);
  if (total <= max) return max;
  const linhas = Math.ceil(total / max);
  return Math.ceil(total / linhas);
}

/**
 * Fatia os nós em linhas para o caminho serpentear.
 *
 * O componente inverte a direção das linhas ÍMPARES no render, e é isso que
 * mantém o traçado contínuo: com todas as linhas indo para a direita, o
 * caminho salta do fim de uma para o começo da outra.
 */
export function emLinhas<T>(itens: T[], porLinha: number): T[][] {
  const n = Math.max(1, Math.floor(porLinha) || 1);
  const linhas: T[][] = [];
  for (let i = 0; i < itens.length; i += n) linhas.push(itens.slice(i, i + n));
  return linhas;
}
