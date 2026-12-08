import type { Avaliacao } from "@/hooks/academia/useAcademiaAvaliacoes";

/**
 * Separa as avaliações publicadas por papel: prova, atividade, Perguntas.
 *
 * Existe por causa de um bug real. A trilha montava a lista de provas com
 * `avaliacoes.filter(a => a.scope !== "aula" && a.is_published)` — sem olhar o
 * `kind`, porque na época só existiam dois tipos e "não é de aula" bastava para
 * dizer "é prova". Com a chegada das Atividades isso deixou de ser verdade: uma
 * atividade de módulo publicada seria exibida como PROVA DO MÓDULO, travada até
 * todas as aulas serem concluídas e aberta no player que corrige só no envio —
 * o oposto do que uma atividade é.
 *
 * A regra fica aqui, e não dentro do componente, porque é de negócio: o que
 * conta como prova e o que conta como atividade decide o que o aluno pode
 * abrir e quando. Aqui ela entra no vitest; lá dentro, só olho humano pegaria.
 *
 * Só entram avaliações PUBLICADAS: rascunho do admin não aparece para o aluno.
 */
export interface AvaliacoesSeparadas {
  /** A prova final da trilha, se houver uma publicada. */
  provaDaTrilha: Avaliacao | null;
  /** A prova de um módulo — a que fecha o módulo depois das aulas. */
  provaDoModulo: (moduloId: string) => Avaliacao | null;
  /** A prova da disciplina — o portão para a disciplina seguinte. */
  provaDaDisciplina: (disciplinaId: string) => Avaliacao | null;
  /** Atividades presas ao módulo, ainda sem aula definida. */
  atividadesDoModulo: (moduloId: string) => Avaliacao[];
  /**
   * Quantas Perguntas e Atividades publicadas uma aula tem.
   *
   * O cartão da trilha anuncia isso ANTES do clique, para o aluno saber no que
   * está se metendo. É contagem, e não a lista: quem abre cada uma é a tela da
   * aula, que já filtra por conta própria.
   */
  contarPorAula: (aulaId: string) => ContagemDaAula;
}

export interface ContagemDaAula {
  /** `kind: "exercicio"` — abrem sozinhas no meio do vídeo. */
  perguntas: number;
  /** `kind: "atividade"` — abrem pelo botão, com o vídeo reduzido. */
  atividades: number;
}

export function separarAvaliacoes(avaliacoes: Avaliacao[] | undefined): AvaliacoesSeparadas {
  const publicadas = (avaliacoes ?? []).filter((a) => a.is_published);

  const provaDaTrilha =
    publicadas.find((a) => a.scope === "trilha" && a.kind === "prova") ?? null;

  const provasDeModulo = publicadas.filter((a) => a.scope === "modulo" && a.kind === "prova");
  const provasDeDisciplina = publicadas.filter(
    (a) => a.scope === "disciplina" && a.kind === "prova",
  );

  const atividadesDeModulo = publicadas
    .filter((a) => a.scope === "modulo" && a.kind === "atividade")
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title, "pt-BR"));

  // Uma passada só, indexada por aula: a trilha chama isto uma vez por linha,
  // e refiltrar o array inteiro a cada chamada seria O(aulas × avaliações) num
  // curso que cresce nas duas dimensões.
  const porAula = new Map<string, ContagemDaAula>();
  for (const a of publicadas) {
    if (a.scope !== "aula" || !a.aula_id) continue;
    const atual = porAula.get(a.aula_id) ?? { perguntas: 0, atividades: 0 };
    if (a.kind === "exercicio") atual.perguntas += 1;
    else if (a.kind === "atividade") atual.atividades += 1;
    // `prova` de aula não existe hoje; se passar a existir, cai aqui sem virar
    // uma das duas contagens em silêncio.
    porAula.set(a.aula_id, atual);
  }

  return {
    provaDaTrilha,
    provaDoModulo: (moduloId) => provasDeModulo.find((p) => p.modulo_id === moduloId) ?? null,
    provaDaDisciplina: (disciplinaId) =>
      provasDeDisciplina.find((p) => p.disciplina_id === disciplinaId) ?? null,
    atividadesDoModulo: (moduloId) => atividadesDeModulo.filter((a) => a.modulo_id === moduloId),
    contarPorAula: (aulaId) => porAula.get(aulaId) ?? { perguntas: 0, atividades: 0 },
  };
}
