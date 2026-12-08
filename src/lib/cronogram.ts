import { getStatusIndex } from "./journey-status";
import type { ConsultingSession } from "@/hooks/useConsulting";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type CronogramMeetingStatus =
  | "concluido"
  | "agendado"
  | "disponivel"
  | "em_andamento"
  | "bloqueado";

export interface MeetingDefinition {
  number: number;
  title: string;
  description: string;
  sessionType: "devolutiva" | "followup";
  krNumber: number | null;
  /** Journey status at which the client can schedule this meeting */
  availableWhen: string;
  /** Journey status that means this meeting is already done */
  completedWhen: string;
  /** Journey status where client is actively working on this phase */
  inProgressWhen: string | null;
  scheduleRoute: string;
}

export interface CronogramMeeting extends MeetingDefinition {
  status: CronogramMeetingStatus;
  session: ConsultingSession | null;
}

// ---------------------------------------------------------------------------
// Meeting definitions (7 meetings)
// ---------------------------------------------------------------------------

export const CRONOGRAM_MEETINGS: MeetingDefinition[] = [
  {
    number: 1,
    title: "Devolutiva",
    description: "Reunião de devolutiva do diagnóstico estratégico.",
    sessionType: "devolutiva",
    krNumber: null,
    availableWhen: "devolutiva_awaiting_schedule",
    completedWhen: "devolutiva_completed",
    inProgressWhen: null,
    scheduleRoute: "/vanguard/agendar-devolutiva",
  },
  {
    number: 2,
    title: "KR 1",
    description: "Acompanhamento do primeiro resultado-chave.",
    sessionType: "followup",
    krNumber: 1,
    availableWhen: "meeting_kr1_pending_schedule",
    completedWhen: "action_plan_kr2_doing",
    inProgressWhen: "action_plan_kr1_doing",
    scheduleRoute: "/vanguard/agendar-reuniao/1",
  },
  {
    number: 3,
    title: "KR 2",
    description: "Acompanhamento do segundo resultado-chave.",
    sessionType: "followup",
    krNumber: 2,
    availableWhen: "meeting_kr2_pending_schedule",
    completedWhen: "action_plan_kr3_doing",
    inProgressWhen: "action_plan_kr2_doing",
    scheduleRoute: "/vanguard/agendar-reuniao/2",
  },
  {
    number: 4,
    title: "KR 3",
    description: "Acompanhamento do terceiro resultado-chave.",
    sessionType: "followup",
    krNumber: 3,
    availableWhen: "meeting_kr3_pending_schedule",
    completedWhen: "action_plan_kr4_doing",
    inProgressWhen: "action_plan_kr3_doing",
    scheduleRoute: "/vanguard/agendar-reuniao/3",
  },
  {
    number: 5,
    title: "KR 4",
    description: "Acompanhamento do quarto resultado-chave.",
    sessionType: "followup",
    krNumber: 4,
    availableWhen: "meeting_kr4_pending_schedule",
    completedWhen: "action_plan_kr5_doing",
    inProgressWhen: "action_plan_kr4_doing",
    scheduleRoute: "/vanguard/agendar-reuniao/4",
  },
  {
    number: 6,
    title: "KR 5",
    description: "Acompanhamento do quinto resultado-chave.",
    sessionType: "followup",
    krNumber: 5,
    availableWhen: "meeting_kr5_pending_schedule",
    completedWhen: "final_devolutiva",
    inProgressWhen: "action_plan_kr5_doing",
    scheduleRoute: "/vanguard/agendar-reuniao/5",
  },
  {
    number: 7,
    title: "Reunião Final",
    description: "Revisão abrangente de fim de ciclo.",
    sessionType: "followup",
    krNumber: 6,
    availableWhen: "final_meeting_pending_schedule",
    completedWhen: "cycle_completed",
    inProgressWhen: "final_devolutiva",
    scheduleRoute: "/vanguard/agendar-reuniao/6",
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function findSessionForMeeting(
  sessions: ConsultingSession[],
  meeting: MeetingDefinition
): ConsultingSession | null {
  const matches = sessions.filter((s) => {
    if (s.status === "cancelled" || s.status === "no_show") return false;
    if (meeting.sessionType === "devolutiva") {
      return s.session_type === "devolutiva";
    }
    return s.session_type === "followup" && s.kr_number === meeting.krNumber;
  });
  // Return the most recent match (sessions are ordered asc by date)
  return matches.length > 0 ? matches[matches.length - 1] : null;
}

export function deriveMeetingStatus(
  meeting: MeetingDefinition,
  sessions: ConsultingSession[],
  journeyStatus: string
): CronogramMeetingStatus {
  const session = findSessionForMeeting(sessions, meeting);

  // 1. Session-based statuses take precedence
  if (session) {
    if (session.status === "completed") return "concluido";
    if (session.status === "scheduled" || session.status === "confirmed")
      return "agendado";
  }

  // 2. Journey-status-based derivation
  const currentIdx = getStatusIndex(journeyStatus);
  const completedIdx = getStatusIndex(meeting.completedWhen);
  const availableIdx = getStatusIndex(meeting.availableWhen);

  if (completedIdx >= 0 && currentIdx >= completedIdx) return "concluido";
  if (availableIdx >= 0 && currentIdx >= availableIdx) return "disponivel";

  // 3. "Em andamento" — client is working on this OKR phase
  if (meeting.inProgressWhen && journeyStatus === meeting.inProgressWhen)
    return "em_andamento";

  return "bloqueado";
}

export function buildCronogram(
  sessions: ConsultingSession[],
  journeyStatus: string
): CronogramMeeting[] {
  return CRONOGRAM_MEETINGS.map((def) => ({
    ...def,
    status: deriveMeetingStatus(def, sessions, journeyStatus),
    session: findSessionForMeeting(sessions, def),
  }));
}
