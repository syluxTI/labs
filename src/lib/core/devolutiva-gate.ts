/**
 * Quando o cliente pode agendar a devolutiva (apresentação do Diagnóstico).
 *
 * Módulo puro, sem Supabase/React: a tela, o card de entrada e a edge function
 * precisam da MESMA resposta, e a regra que mora só dentro de um componente
 * vira três regras ligeiramente diferentes no mês seguinte (foi o que já
 * aconteceu com "documentos resolvidos", hoje reescrito em três telas).
 *
 * São DUAS condições, e a ordem importa: a razão devolvida é a que o card
 * mostra ao cliente, então ela vai da mais estrutural para a mais próxima de
 * resolver.
 *
 *   1. a Imersão fechou            → `current_fase !== 'imersao'` E o
 *                                    sign-off (`imersao_docs_validated_at`)
 *                                    ainda de pé
 *   2. todo líder foi entrevistado → meeting dele com extraction_status='ready'
 *
 * A carência de 15 dias NÃO está aqui, de propósito. Ela é o tempo que a
 * consultoria precisa para conferir os documentos e validar o Diagnóstico
 * antes de apresentá-lo — então limita a DATA DA REUNIÃO, não o acesso à
 * tela. Cumprindo (1) e (2) o cliente agenda na hora; o que a carência faz é
 * tirar do calendário as datas anteriores a `unlockDate` (ver
 * `isDevolutivaDateAllowed`, aplicado na tela e revalidado no servidor).
 *
 * Sobre (1): a fase só sai de 'imersao' quando `core.fase_complete` aprova, e
 * ela já exige termo assinado + entrevista do dono extraída + os 38 slots
 * resolvidos (arquivo OU marcação "não possui") + todo arquivo avaliado +
 * sign-off do consultor. Não reimplementamos nada disso aqui: a fase É o
 * resultado consolidado.
 *
 * Sobre (2): a entrevista de líder NÃO entra em `core.fase_complete` (lá ela é
 * `displayOnly`), então um ciclo chega ao Diagnóstico com líder pendente. Para
 * esta tela a checagem é explícita, por decisão de produto.
 */
import { devolutivaUnlockDate } from "./booking-rules";

export type DevolutivaBlockReason =
  | "imersao_incompleta"
  | "lideres_pendentes";

export interface DevolutivaGateInput {
  /** `core.cycles.current_fase`. */
  currentFase: string | null | undefined;
  /** `core.cycles.imersao_docs_validated_at` — âncora da carência. */
  imersaoDocsValidatedAt: string | null | undefined;
  /** `core.cycles.lideres_skipped` — cliente declarou não ter líderes. */
  lideresSkipped?: boolean | null;
  /** Líderes ativos do engagement (`leader_contacts` com removed_at NULL). */
  leaders: ReadonlyArray<{ id: string }>;
  /** Meetings kind='entrevista_lider' do ciclo. */
  liderMeetings: ReadonlyArray<{
    leader_contact_id?: string | null;
    extraction_status?: string | null;
  }>;
}

export interface DevolutivaGateResult {
  allowed: boolean;
  /** `null` quando liberado. */
  reason: DevolutivaBlockReason | null;
  /** Quando a carência destrava. `null` se a Imersão nem fechou. */
  unlockDate: Date | null;
  /** Para o card: "2 de 3 líderes entrevistados". */
  leadersInterviewed: number;
  leadersTotal: number;
}

/**
 * Líder entrevistado ⇔ existe meeting dele com a extração pronta.
 *
 * Mesma definição de `usePhaseQuests` e `getLeaderStage` (imersaoModel.ts):
 * `status='completed'` quase nunca é marcado na prática — quem sinaliza que a
 * entrevista aconteceu é o pipeline de transcrição/extração.
 */
export function isLeaderInterviewed(
  leaderId: string,
  liderMeetings: DevolutivaGateInput["liderMeetings"],
): boolean {
  return liderMeetings.some(
    (m) => m.leader_contact_id === leaderId && m.extraction_status === "ready",
  );
}

export function canScheduleDevolutiva(
  input: DevolutivaGateInput,
): DevolutivaGateResult {
  const {
    currentFase,
    imersaoDocsValidatedAt,
    lideresSkipped,
    leaders,
    liderMeetings,
  } = input;

  const leadersTotal = leaders.length;
  const leadersInterviewed = leaders.filter((l) =>
    isLeaderInterviewed(l.id, liderMeetings),
  ).length;
  const unlockDate = devolutivaUnlockDate(imersaoDocsValidatedAt);

  const base = { unlockDate, leadersInterviewed, leadersTotal };

  // 1. A Imersão fechou? A fase é o resultado consolidado de fase_complete.
  //
  // A âncora entra JUNTO com a fase, e não como condição à parte: reabrir ou
  // mover um documento zera `imersao_docs_validated_at` sem mexer em
  // `current_fase` (core-reopen-document / core-move-document), então
  // `fase=diagnostico` com âncora nula é alcançável — e significa exatamente
  // isto: o sign-off da validação foi solto, a Imersão voltou a não estar
  // concluída. Sem esta guarda a tela liberaria o calendário a partir de hoje
  // (minDate cai em hoje quando unlockDate é null) e o servidor recusaria toda
  // data, que é o "vê horário e leva 409" que este módulo existe para evitar.
  if (!currentFase || currentFase === "imersao" || !imersaoDocsValidatedAt) {
    return { allowed: false, reason: "imersao_incompleta", ...base };
  }

  // 2. Todo líder registrado foi entrevistado? "Não tenho líderes" satisfaz.
  const lideresOk =
    lideresSkipped === true ||
    (leadersTotal > 0 && leadersInterviewed === leadersTotal);
  if (!lideresOk) {
    return { allowed: false, reason: "lideres_pendentes", ...base };
  }

  // A carência não bloqueia aqui: ela vira o piso do calendário
  // (`unlockDate`, devolvido em `base`), não um "ainda não liberado".
  return { allowed: true, reason: null, ...base };
}
