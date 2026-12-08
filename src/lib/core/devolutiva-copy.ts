/**
 * Texto do estado bloqueado da devolutiva, num lugar só.
 *
 * O card de entrada e a tela de agendamento mostram a MESMA pendência; se
 * cada um escrever a sua, o cliente lê duas explicações diferentes para o
 * mesmo bloqueio. E a regra é dizer o motivo: um botão que some sem explicar
 * vira chamado pro CS.
 */
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { DevolutivaBlockReason } from "./devolutiva-gate";

export interface DevolutivaBlockContext {
  unlockDate: Date | null;
  leadersInterviewed: number;
  leadersTotal: number;
}

export const DEVOLUTIVA_BLOCK_TEXT: Record<
  DevolutivaBlockReason,
  (ctx: DevolutivaBlockContext) => string
> = {
  imersao_incompleta: () =>
    "A apresentação do Diagnóstico é liberada quando a Imersão termina: todas as entrevistas realizadas e todos os documentos enviados ou marcados como não possuídos.",

  lideres_pendentes: ({ leadersInterviewed, leadersTotal }) =>
    leadersTotal > 0
      ? `Faltam entrevistas de líderes (${leadersInterviewed} de ${leadersTotal} realizadas). Assim que todas acontecerem, o agendamento é liberado.`
      : "Cadastre os líderes e realize as entrevistas, ou informe que a empresa não tem líderes, para liberar o agendamento.",

};

/** Versão curta, para o subtítulo do card. */
export const DEVOLUTIVA_BLOCK_SHORT: Record<DevolutivaBlockReason, string> = {
  imersao_incompleta: "Conclua a Imersão",
  lideres_pendentes: "Entrevistas de líderes pendentes",
};

/**
 * Explica o piso do calendário — não é bloqueio, é a primeira data possível.
 *
 * Sem isso o cliente abre o agendamento, vê as duas primeiras semanas
 * apagadas e conclui que a agenda está lotada. O motivo é trabalho nosso: são
 * os 15 dias de conferência dos documentos e validação do Diagnóstico.
 */
export function devolutivaCarenciaHint(unlockDate: Date | null): string {
  if (!unlockDate) {
    return "As datas abrem 15 dias após a conclusão da Imersão — é o tempo de conferirmos seus documentos e validarmos o Diagnóstico.";
  }
  return `As datas abrem em ${format(unlockDate, "dd 'de' MMMM", { locale: ptBR })}: são 15 dias após a conclusão da Imersão para conferirmos seus documentos e validarmos o Diagnóstico.`;
}
