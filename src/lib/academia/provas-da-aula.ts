import type { Avaliacao } from "@/hooks/academia/useAcademiaAvaliacoes";
import type { AvaliacoesSeparadas } from "@/lib/academia/separar-avaliacoes";

/**
 * Quais provas fecham a aula que o aluno está assistindo.
 *
 * O problema que isto resolve: as provas de módulo, de disciplina e da trilha
 * só existiam na VISÃO GERAL, o índice de disciplinas. Quem termina a última
 * aula de um módulo não está lá — está na tela da aula, clica em "Próxima
 * aula", recebe "Aula bloqueada" e não tem como saber que o que falta é uma
 * prova numa tela que ele fechou. O cadeado do servidor está certo; a tela é
 * que não dizia o que fazer.
 *
 * Então a prova passa a aparecer NA ÚLTIMA AULA que ela fecha — e só nela:
 * repetir o cartão em toda aula do módulo transformaria o fecho em ruído, e
 * pior, sugeriria que dá para fazer a prova no meio do módulo.
 *
 * Três níveis podem cair na mesma aula, e é assim mesmo: a última aula do
 * último módulo da última disciplina fecha o módulo, a disciplina e a trilha.
 * Eles vêm em ordem do mais próximo para o mais distante, que é a ordem em que
 * o aluno vai encará-los.
 */

export type EscopoDaProva = "modulo" | "disciplina" | "trilha";

export interface ProvaDaAula {
  avaliacao: Avaliacao;
  escopo: EscopoDaProva;
  /** "Prova do módulo", "Prova da disciplina", "Prova final da trilha". */
  rotulo: string;
  /** Nome do módulo/disciplina que ela fecha. Vazio na prova da trilha. */
  contexto: string | null;
  /**
   * Dá para clicar: tudo o que a prova cobra já foi concluído.
   *
   * NÃO é o mesmo que "o nível está vencido" — vencido já inclui a aprovação
   * na prova, e usar isso esconderia o botão exatamente de quem precisa dele.
   */
  liberada: boolean;
  /** O que falta, quando não está liberada. */
  pendencia: string;
}

const ROTULOS: Record<EscopoDaProva, string> = {
  modulo: "Prova do módulo",
  disciplina: "Prova da disciplina",
  trilha: "Prova final da trilha",
};

export interface DisciplinaDaTrilha {
  id: string;
  title: string;
  modulos: { id: string; title: string; aulas: { id: string }[] }[];
}

export interface EntradaProvasDaAula {
  aulaId: string;
  disciplinas: DisciplinaDaTrilha[] | undefined;
  separadas: AvaliacoesSeparadas;
  /** Aulas já concluídas pelo aluno. */
  concluidas: ReadonlySet<string>;
  /** `lock.moduloVencido` — módulo com aulas feitas E prova aprovada. */
  moduloVencido: (moduloId: string) => boolean;
}

/**
 * A última aula é a última da LISTA, que já vem ordenada do servidor
 * (`sort_order`), e não a de maior `sort_order` calculado aqui: reordenar na
 * tela é outro jeito de discordar do servidor.
 */
function ehUltimaAula(aulas: { id: string }[], aulaId: string): boolean {
  return aulas.length > 0 && aulas[aulas.length - 1].id === aulaId;
}

export function provasDaAula({
  aulaId,
  disciplinas,
  separadas,
  concluidas,
  moduloVencido,
}: EntradaProvasDaAula): ProvaDaAula[] {
  const lista = disciplinas ?? [];
  const disciplina = lista.find((d) => d.modulos.some((m) => m.aulas.some((a) => a.id === aulaId)));
  if (!disciplina) return [];

  const modulo = disciplina.modulos.find((m) => m.aulas.some((a) => a.id === aulaId))!;
  if (!ehUltimaAula(modulo.aulas, aulaId)) return [];

  const provas: ProvaDaAula[] = [];

  const doModulo = separadas.provaDoModulo(modulo.id);
  if (doModulo) {
    const faltam = modulo.aulas.filter((a) => !concluidas.has(a.id)).length;
    provas.push({
      avaliacao: doModulo,
      escopo: "modulo",
      rotulo: ROTULOS.modulo,
      contexto: modulo.title,
      liberada: faltam === 0,
      pendencia:
        faltam === 1
          ? "Conclua esta aula para liberar a prova."
          : `Faltam ${faltam} aulas deste módulo para liberar a prova.`,
    });
  }

  // Disciplina e trilha só entram quando este módulo é o ÚLTIMO do seu nível —
  // senão a prova da disciplina apareceria ao fim de cada módulo dela.
  const ultimoModulo = disciplina.modulos[disciplina.modulos.length - 1]?.id === modulo.id;
  if (!ultimoModulo) return provas;

  const daDisciplina = separadas.provaDaDisciplina(disciplina.id);
  if (daDisciplina) {
    // Todos os módulos vencidos, ESTE incluído — e vencer este módulo é passar
    // na prova dele, quando existe uma. É a cadeia que o servidor cobra em
    // `disciplina_vencida`.
    const pendentes = disciplina.modulos.filter((m) => !moduloVencido(m.id));
    provas.push({
      avaliacao: daDisciplina,
      escopo: "disciplina",
      rotulo: ROTULOS.disciplina,
      contexto: disciplina.title,
      liberada: pendentes.length === 0,
      pendencia:
        pendentes.length === 1 && pendentes[0].id === modulo.id
          ? "Termine este módulo — prova dele inclusive — para liberar."
          : "Conclua todos os módulos da disciplina para liberar.",
    });
  }

  if (separadas.provaDaTrilha && lista[lista.length - 1]?.id === disciplina.id) {
    const todas = lista.flatMap((d) => d.modulos.flatMap((m) => m.aulas));
    const faltam = todas.filter((a) => !concluidas.has(a.id)).length;
    provas.push({
      avaliacao: separadas.provaDaTrilha,
      escopo: "trilha",
      rotulo: ROTULOS.trilha,
      contexto: null,
      liberada: faltam === 0,
      pendencia:
        faltam === 1
          ? "Conclua esta aula para liberar a prova final."
          : `Faltam ${faltam} aulas da trilha para liberar a prova final.`,
    });
  }

  return provas;
}
