import type { Etapa } from "@/hooks/academia/useAcademiaJornada";

/**
 * Quais abas estão abertas, e o que falta para as fechadas.
 *
 * QUEM DECIDE É O SERVIDOR. `academia.minha_jornada()` devolve a lista de abas
 * já resolvida, e este arquivo não recalcula a regra — só a lê e traduz em
 * texto. A tentação de decidir aqui é grande e é o erro: metade da condição da
 * trilha é temporal («a devolutiva já aconteceu»), e o relógio do browser não é
 * o mesmo do servidor. Essa regra já vivia reescrita em três lugares no
 * frontend antes desta entrega.
 *
 * O que ESTE arquivo decide é só a redação — e mesmo isso importa: um cadeado
 * que diz "conclua a etapa anterior" não diz nada a quem não sabe qual é.
 */

export type AbaId =
  | "boas_vindas"
  | "inicio"
  | "diagnostico"
  | "reunioes"
  | "trilha"
  | "suporte";

/** O que a RPC devolve. */
export interface Jornada {
  etapa: Etapa;
  /** A etapa realmente alcançada — a guardada para em `devolutiva`. */
  etapa_efetiva: Etapa;
  boas_vindas_ok: boolean;
  diagnostico_ok: boolean;
  devolutiva_ok: boolean;
  devolutiva_marcada: boolean;
  relatorio_ok: boolean;
  /**
   * O carimbo `trilha_aberta_em`. É ELE o portão da trilha, e não
   * `relatorio_ok`: a equipe reabre o relatório para corrigir texto, e um
   * portão derivado fecharia a trilha embaixo de um aluno estudando.
   */
  trilha_aberta: boolean;
  abas: AbaId[];
}

export function abaLiberada(jornada: Jornada | undefined, aba: AbaId): boolean {
  // Sem jornada carregada ainda, NADA é decidido — nem liberado, nem travado.
  // Quem chama distingue os dois casos; ver `oQueFalta`.
  return !!jornada?.abas?.includes(aba);
}

/**
 * A frase do cadeado: o que falta para esta aba abrir.
 *
 * `null` quando a aba está aberta (ou quando ainda não se sabe). O texto sempre
 * aponta a PRÓXIMA ação da pessoa, e não o estado do sistema: "responda o
 * diagnóstico" em vez de "diagnóstico não concluído".
 */
export function oQueFalta(jornada: Jornada | undefined, aba: AbaId): string | null {
  if (!jornada) return null;
  if (abaLiberada(jornada, aba)) return null;

  if (!jornada.boas_vindas_ok) {
    return "Assista aos vídeos de boas-vindas para abrir esta parte.";
  }

  if (aba === "reunioes" || !jornada.diagnostico_ok) {
    return "Responda o diagnóstico da sua empresa para abrir esta parte.";
  }

  // Daqui para baixo só sobra a trilha — o suporte abre com a matrícula.
  if (!jornada.devolutiva_marcada) {
    return "Marque a sua devolutiva em Reuniões — esta parte abre depois dela.";
  }
  if (!jornada.devolutiva_ok) {
    return "Esta parte abre depois da sua devolutiva com o consultor.";
  }
  // A devolutiva aconteceu e ainda não abriu: o relatório está com a equipe.
  // É o único estado em que a espera NÃO depende do aluno, e dizer isso evita
  // que ele fique procurando o que fazer.
  return "O consultor está finalizando o seu relatório. Assim que ele sair, esta parte abre.";
}

/** Rótulo curto para o `title` do item travado. */
export function resumoDoCadeado(jornada: Jornada | undefined, aba: AbaId): string {
  return oQueFalta(jornada, aba) ?? "Disponível";
}
