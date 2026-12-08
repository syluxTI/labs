/**
 * Centralized client journey status definitions.
 *
 * The canonical pipeline:
 *
 *   CLIENT_PENDING_APPROVAL → CLIENT_APPROVED_CS →
 *   RESPONDING_FORMS → RESPONDING_DEVOLUTIVA →
 *   DEVOLUTIVA_AWAITING_SCHEDULE → DEVOLUTIVA_SCHEDULED →
 *   DEVOLUTIVA_COMPLETED → DEVOLUTIVA_PENDING_APPROVAL →
 *   ACTION_PLAN_KR1_DOING → MEETING_KR1_PENDING_SCHEDULE → MEETING_KR1_SCHEDULED →
 *   ACTION_PLAN_KR2_DOING → MEETING_KR2_PENDING_SCHEDULE → MEETING_KR2_SCHEDULED →
 *   ACTION_PLAN_KR3_DOING → MEETING_KR3_PENDING_SCHEDULE → MEETING_KR3_SCHEDULED →
 *   ACTION_PLAN_KR4_DOING → MEETING_KR4_PENDING_SCHEDULE → MEETING_KR4_SCHEDULED →
 *   ACTION_PLAN_KR5_DOING → MEETING_KR5_PENDING_SCHEDULE → MEETING_KR5_SCHEDULED →
 *   FINAL_DEVOLUTIVA → CYCLE_COMPLETED
 *
 * Triggers:
 *   - client_pending_approval   → register-company edge function (signup)
 *   - client_reproved_cs        → AdminCadastros (admin rejects)
 *   - client_approved_cs        → AdminCadastros (admin approves)
 *   - responding_forms           → (future: form filling step)
 *   - responding_devolutiva      → useDiagnosticFlow (client starts insight 360°)
 *   - devolutiva_awaiting_schedule → useDiagnosticFlow (client completes insight 360°)
 *   - devolutiva_scheduled       → assign-consultant edge function (client schedules devolutiva)
 *   - devolutiva_completed       → ClienteRelatorios (reports published, no timeline)
 *   - devolutiva_pending_approval → (future: reports pending approval)
 *   - action_plan_kr1_doing      → ClienteRelatorios (reports published, with timeline)
 *   - meeting_krN_pending_schedule → (future: KR meeting scheduling)
 *   - meeting_krN_scheduled      → (future: KR meeting scheduled)
 *   - action_plan_kr2..5_doing   → usePlanejamento (client submits evidence, phase completed)
 *   - final_devolutiva           → (future: final review session)
 *   - cycle_completed            → usePlanejamento (all phases completed)
 */

export const JOURNEY_STATUSES = [
  "client_registered",
  "client_pending_approval",
  "client_reproved_cs",
  "client_approved_cs",
  "responding_forms",
  "responding_devolutiva",
  "devolutiva_awaiting_schedule",
  "devolutiva_scheduled",
  "devolutiva_completed",
  "devolutiva_pending_approval",
  "action_plan_kr1_doing",
  "meeting_kr1_pending_schedule",
  "meeting_kr1_scheduled",
  "action_plan_kr2_doing",
  "meeting_kr2_pending_schedule",
  "meeting_kr2_scheduled",
  "action_plan_kr3_doing",
  "meeting_kr3_pending_schedule",
  "meeting_kr3_scheduled",
  "action_plan_kr4_doing",
  "meeting_kr4_pending_schedule",
  "meeting_kr4_scheduled",
  "action_plan_kr5_doing",
  "meeting_kr5_pending_schedule",
  "meeting_kr5_scheduled",
  "final_devolutiva",
  "final_meeting_pending_schedule",
  "final_meeting_scheduled",
  "cycle_completed",
] as const;

export type JourneyStatus = (typeof JOURNEY_STATUSES)[number];

export const JOURNEY_STATUS_LABELS: Record<JourneyStatus, string> = {
  client_registered: "Cadastro — Registrado",
  client_pending_approval: "Cadastro — Pendente Aprovação",
  client_reproved_cs: "Cadastro — Reprovado",
  client_approved_cs: "Cadastro — Aprovado",
  responding_forms: "Insight 360° — Preenchendo Formulário",
  responding_devolutiva: "Insight 360° — Em Andamento",
  devolutiva_awaiting_schedule: "Devolutiva — Aguardando Agendamento",
  devolutiva_scheduled: "Devolutiva — Agendada",
  devolutiva_completed: "Devolutiva — Realizada",
  devolutiva_pending_approval: "Devolutiva — Pendente Aprovação",
  action_plan_kr1_doing: "Execução — KR 1",
  meeting_kr1_pending_schedule: "Reunião KR1 — Ag. Agendamento",
  meeting_kr1_scheduled: "Reunião KR1 — Agendada",
  action_plan_kr2_doing: "Execução — KR 2",
  meeting_kr2_pending_schedule: "Reunião KR2 — Ag. Agendamento",
  meeting_kr2_scheduled: "Reunião KR2 — Agendada",
  action_plan_kr3_doing: "Execução — KR 3",
  meeting_kr3_pending_schedule: "Reunião KR3 — Ag. Agendamento",
  meeting_kr3_scheduled: "Reunião KR3 — Agendada",
  action_plan_kr4_doing: "Execução — KR 4",
  meeting_kr4_pending_schedule: "Reunião KR4 — Ag. Agendamento",
  meeting_kr4_scheduled: "Reunião KR4 — Agendada",
  action_plan_kr5_doing: "Execução — KR 5",
  meeting_kr5_pending_schedule: "Reunião KR5 — Ag. Agendamento",
  meeting_kr5_scheduled: "Reunião KR5 — Agendada",
  final_devolutiva: "Devolutiva Final",
  final_meeting_pending_schedule: "Reunião Final — Ag. Agendamento",
  final_meeting_scheduled: "Reunião Final — Agendada",
  cycle_completed: "Ciclo Concluído",
};

export const JOURNEY_STATUS_COLORS: Record<JourneyStatus, string> = {
  client_registered: "bg-[#686868]",
  client_pending_approval: "bg-[#686868]",
  client_reproved_cs: "bg-red-600",
  client_approved_cs: "bg-[#686868]",
  responding_forms: "bg-[#686868]",
  responding_devolutiva: "bg-[#686868]",
  devolutiva_awaiting_schedule: "bg-[#93000E]",
  devolutiva_scheduled: "bg-[#93000E]",
  devolutiva_completed: "bg-[#93000E]",
  devolutiva_pending_approval: "bg-[#93000E]",
  action_plan_kr1_doing: "bg-[#93000E]",
  meeting_kr1_pending_schedule: "bg-[#93000E]",
  meeting_kr1_scheduled: "bg-[#93000E]",
  action_plan_kr2_doing: "bg-[#93000E]",
  meeting_kr2_pending_schedule: "bg-[#93000E]",
  meeting_kr2_scheduled: "bg-[#93000E]",
  action_plan_kr3_doing: "bg-[#93000E]",
  meeting_kr3_pending_schedule: "bg-[#93000E]",
  meeting_kr3_scheduled: "bg-[#93000E]",
  action_plan_kr4_doing: "bg-[#93000E]",
  meeting_kr4_pending_schedule: "bg-[#93000E]",
  meeting_kr4_scheduled: "bg-[#93000E]",
  action_plan_kr5_doing: "bg-[#93000E]",
  meeting_kr5_pending_schedule: "bg-[#93000E]",
  meeting_kr5_scheduled: "bg-[#93000E]",
  final_devolutiva: "bg-[#93000E]",
  final_meeting_pending_schedule: "bg-[#93000E]",
  final_meeting_scheduled: "bg-[#93000E]",
  cycle_completed: "bg-[#93000E]",
};

export const JOURNEY_STATUS_BORDER_COLORS: Record<JourneyStatus, string> = {
  client_registered: "border-l-[#686868]",
  client_pending_approval: "border-l-[#686868]",
  client_reproved_cs: "border-l-red-600",
  client_approved_cs: "border-l-[#686868]",
  responding_forms: "border-l-[#686868]",
  responding_devolutiva: "border-l-[#686868]",
  devolutiva_awaiting_schedule: "border-l-[#93000E]",
  devolutiva_scheduled: "border-l-[#93000E]",
  devolutiva_completed: "border-l-[#93000E]",
  devolutiva_pending_approval: "border-l-[#93000E]",
  action_plan_kr1_doing: "border-l-[#93000E]",
  meeting_kr1_pending_schedule: "border-l-[#93000E]",
  meeting_kr1_scheduled: "border-l-[#93000E]",
  action_plan_kr2_doing: "border-l-[#93000E]",
  meeting_kr2_pending_schedule: "border-l-[#93000E]",
  meeting_kr2_scheduled: "border-l-[#93000E]",
  action_plan_kr3_doing: "border-l-[#93000E]",
  meeting_kr3_pending_schedule: "border-l-[#93000E]",
  meeting_kr3_scheduled: "border-l-[#93000E]",
  action_plan_kr4_doing: "border-l-[#93000E]",
  meeting_kr4_pending_schedule: "border-l-[#93000E]",
  meeting_kr4_scheduled: "border-l-[#93000E]",
  action_plan_kr5_doing: "border-l-[#93000E]",
  meeting_kr5_pending_schedule: "border-l-[#93000E]",
  meeting_kr5_scheduled: "border-l-[#93000E]",
  final_devolutiva: "border-l-[#93000E]",
  final_meeting_pending_schedule: "border-l-[#93000E]",
  final_meeting_scheduled: "border-l-[#93000E]",
  cycle_completed: "border-l-[#93000E]",
};

export const JOURNEY_PHASE_GROUPINGS = [
  {
    key: "cadastro",
    label: "Cadastro",
    color: "#686868",
    statuses: ["client_registered", "client_pending_approval", "client_reproved_cs", "client_approved_cs"] as JourneyStatus[],
  },
  {
    key: "insight360",
    label: "Insight 360°",
    color: "#8b5cf6",
    statuses: ["responding_forms", "responding_devolutiva"] as JourneyStatus[],
  },
  {
    key: "devolutiva",
    label: "Devolutiva",
    color: "#f59e0b",
    statuses: [
      "devolutiva_awaiting_schedule",
      "devolutiva_scheduled",
      "devolutiva_completed",
      "devolutiva_pending_approval",
    ] as JourneyStatus[],
  },
  {
    key: "execucao",
    label: "Execução KRs",
    color: "#3b82f6",
    statuses: [
      "action_plan_kr1_doing", "meeting_kr1_pending_schedule", "meeting_kr1_scheduled",
      "action_plan_kr2_doing", "meeting_kr2_pending_schedule", "meeting_kr2_scheduled",
      "action_plan_kr3_doing", "meeting_kr3_pending_schedule", "meeting_kr3_scheduled",
      "action_plan_kr4_doing", "meeting_kr4_pending_schedule", "meeting_kr4_scheduled",
      "action_plan_kr5_doing", "meeting_kr5_pending_schedule", "meeting_kr5_scheduled",
    ] as JourneyStatus[],
  },
  {
    key: "final",
    label: "Final",
    color: "#93000E",
    statuses: ["final_devolutiva", "final_meeting_pending_schedule", "final_meeting_scheduled"] as JourneyStatus[],
  },
  {
    key: "concluido",
    label: "Concluído",
    color: "#10b981",
    statuses: ["cycle_completed"] as JourneyStatus[],
  },
] as const;

/** Get the label for a journey status, with fallback */
export function getStatusLabel(status: string): string {
  return JOURNEY_STATUS_LABELS[status as JourneyStatus] || status;
}

/** Get the bg color class for a journey status, with fallback */
export function getStatusColor(status: string): string {
  return JOURNEY_STATUS_COLORS[status as JourneyStatus] || "bg-[#686868]";
}

/** Get the border-l color class for a journey status, with fallback */
export function getStatusBorderColor(status: string): string {
  return JOURNEY_STATUS_BORDER_COLORS[status as JourneyStatus] || "border-l-[#686868]";
}

/** Returns the index in the pipeline (0-based), or -1 if not found */
export function getStatusIndex(status: string): number {
  return JOURNEY_STATUSES.indexOf(status as JourneyStatus);
}

/**
 * True when the journey has reached (or passed) `target` in the canonical
 * pipeline. Unknown statuses (index -1) return false. Use this to derive
 * milestone completion authoritatively from journey_status instead of relying
 * on derived row state (diagnostic_sessions / consulting_sessions) that can
 * lag, be re-seeded, or be filtered by RLS.
 */
export function isStatusAtOrAfter(status: string, target: JourneyStatus): boolean {
  const idx = getStatusIndex(status);
  return idx >= 0 && idx >= getStatusIndex(target);
}

/**
 * Onboarding ("Boas Vindas") is implicitly complete once the journey has moved
 * past the cadastro/approval stage into actively responding (responding_forms or
 * beyond). Completing onboarding doesn't itself advance journey_status, so for a
 * freshly approved client the user_onboarding table remains the source of truth;
 * but once the journey has clearly progressed (Insight 360°, devolutiva, KR
 * execution…) the client is past the welcome stage and the nav must not stay
 * locked just because no user_onboarding row was ever marked complete.
 */
export function isOnboardingCompleteByJourney(status: string): boolean {
  return isStatusAtOrAfter(status, "responding_forms");
}

/**
 * Insight 360° (the diagnostic) is complete once the client has been moved to
 * the devolutiva-scheduling step or beyond.
 */
export function isInsightCompleteByJourney(status: string): boolean {
  return isStatusAtOrAfter(status, "devolutiva_awaiting_schedule");
}

/**
 * The devolutiva (return meeting) is done once the journey reaches
 * `devolutiva_completed` or any later execution/KR status.
 */
export function isDevolutivaCompleteByJourney(status: string): boolean {
  return isStatusAtOrAfter(status, "devolutiva_completed");
}

/** Computes journey progress as 0–100 percentage */
export function getJourneyProgress(status: string): number {
  const idx = getStatusIndex(status);
  if (idx < 0) return 0;
  return Math.round((idx / (JOURNEY_STATUSES.length - 1)) * 100);
}
