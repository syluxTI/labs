/**
 * Comparecimento do cliente em entrevistas do CORE (dono/líder).
 *
 * Quando a entrevista termina e a transcrição não é puxada pelo poller
 * (`core-poll-meeting-transcripts`), o staff (admin/consultor/CS) responde
 * no card da Agenda se o cliente compareceu. Este módulo é a lógica pura
 * que decide o que o card mostra; a UI só consome `attendanceUiState`.
 *
 * Datas combinam `session_date` + `end_time` como hora local do browser
 * (`new Date("YYYY-MM-DDTHH:MM:SS")`) — mesma convenção de `upcoming`/
 * `needsReschedule` na CoreAgenda; assume staff em America/Sao_Paulo.
 */

/** Espera após o fim da reunião antes de perguntar "o cliente compareceu?". */
export const ATTENDANCE_PROMPT_DELAY_MINUTES = 60;

/** "Compareceu" vira alerta de transcrição atrasada depois deste prazo. */
export const TRANSCRIPT_LATE_THRESHOLD_HOURS = 24;

const INTERVIEW_KINDS = ["entrevista_dono", "entrevista_lider"] as const;

export type AttendanceUiState =
  /** Mostrar a pergunta "O cliente compareceu à reunião?" (Sim/Não). */
  | "ask"
  /** Staff confirmou presença; transcrição ainda não chegou (<24h do fim). */
  | "awaiting_transcript"
  /** Staff confirmou presença; mais de 1 dia sem transcrição. */
  | "transcript_late"
  /** Cliente não compareceu — destaque vermelho, precisa reagendar. */
  | "no_show"
  /** Nada de comparecimento a mostrar neste card. */
  | null;

export interface MeetingAttendanceInput {
  kind: string;
  status: string;
  session_date: string;
  end_time: string;
  transcript_status: string | null;
  attendance_answer: string | null;
}

/** Fim da reunião como Date local (session_date + end_time). */
export function meetingEndDate(m: {
  session_date: string;
  end_time: string;
}): Date {
  return new Date(`${m.session_date}T${m.end_time}`);
}

export function attendanceUiState(
  m: MeetingAttendanceInput,
  now: Date = new Date(),
): AttendanceUiState {
  // Falta confirmada independe de tempo — inclusive se dados ficarem
  // inconsistentes (ex.: answer preenchida mas status mexido à mão).
  if (m.attendance_answer === "no_show" || m.status === "no_show") {
    return "no_show";
  }

  const transcriptReady = m.transcript_status === "ready";

  if (m.attendance_answer === "attended") {
    if (transcriptReady) return null;
    const lateAt =
      meetingEndDate(m).getTime() +
      TRANSCRIPT_LATE_THRESHOLD_HOURS * 60 * 60 * 1000;
    return now.getTime() >= lateAt ? "transcript_late" : "awaiting_transcript";
  }

  // Sem resposta ainda: perguntar só para entrevistas ativas cuja
  // transcrição não chegou passado o prazo de tolerância.
  if (!(INTERVIEW_KINDS as readonly string[]).includes(m.kind)) return null;
  if (m.status !== "scheduled" && m.status !== "confirmed") return null;
  if (transcriptReady) return null;

  const askAt =
    meetingEndDate(m).getTime() + ATTENDANCE_PROMPT_DELAY_MINUTES * 60 * 1000;
  return now.getTime() >= askAt ? "ask" : null;
}
