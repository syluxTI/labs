// Para onde as funções de importação de vídeo (AlpaClass / PandaVideo) gravam.
//
// Vanguard e Academia do Gestor consomem o mesmo conteúdo do AlpaClass, mas em
// schemas diferentes. Clonamos as funções? Não: as ~500 linhas duplicadas
// custariam caro justamente porque a API do AlpaClass MUDA DE FORMA — o
// `unwrap()` do sync-alpaclass existe porque ela às vezes devolve
// `{data:{contents:[]}}`, às vezes `{data:[]}`, às vezes o array pelado. Com um
// clone, a próxima mudança dessas conserta um produto e quebra o outro em
// silêncio (a função engole erros em `errors[]` e devolve 200).
//
// O default é 'vanguard': uma chamada sem `target` se comporta exatamente como
// antes desta mudança, então nada no admin das Trilhas precisou ser tocado.

export interface SyncTarget {
  schema: string;
  /** Tabela de módulos. */
  modulos: string;
  /** Tabela de aulas. */
  aulas: string;
  /** Nome da FK de aulas → módulos (diverge entre os schemas). */
  aulaModuloFk: string;
  /**
   * Prefixar o título do módulo com o nome do conteúdo (`Programa | Módulo`).
   * É a convenção do Vanguard, onde `groupByProgram` fatia esse prefixo para
   * montar a grade de programas. A Academia não tem "programa" — herdar o
   * prefixo importaria um bug.
   */
  prefixContentName: boolean;
}

export const SYNC_TARGETS: Record<string, SyncTarget> = {
  vanguard: {
    schema: "vanguard",
    modulos: "trilha_modulos",
    aulas: "trilha_aulas",
    aulaModuloFk: "module_id",
    prefixContentName: true,
  },
  academia: {
    schema: "academia",
    modulos: "modulos",
    aulas: "aulas",
    aulaModuloFk: "modulo_id",
    prefixContentName: false,
  },
};

export const DEFAULT_SYNC_TARGET = "vanguard";

/** Resolve o target pedido. Entrada ausente cai no Vanguard; inválida é erro. */
export function resolveSyncTarget(raw: unknown): SyncTarget {
  const key = typeof raw === "string" && raw.length > 0 ? raw : DEFAULT_SYNC_TARGET;
  const target = SYNC_TARGETS[key];
  if (!target) {
    throw new Error(
      `target inválido: "${key}". Use um de: ${Object.keys(SYNC_TARGETS).join(", ")}.`,
    );
  }
  return target;
}
