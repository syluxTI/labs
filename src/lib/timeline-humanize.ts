import {
  JOURNEY_STATUSES,
  JOURNEY_STATUS_LABELS,
  type JourneyStatus,
} from "./journey-status";

const STATUS_LABEL_MAP: Record<string, string> = JOURNEY_STATUS_LABELS;

const STATUS_REGEX = new RegExp(
  `\\b(${[...JOURNEY_STATUSES].join("|")})\\b`,
  "g",
);

/**
 * Replace any journey-status key inside a free-text string with its
 * human-readable label. Backend-generated strings like
 * "Status alterado para client_approved_cs" or
 * "Transição de client_pending_approval para client_approved_cs"
 * become "Status alterado para Aprovado" / "Transição de Pendente Aprovação
 * para Aprovado".
 */
export function humanizeStatusReferences(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(STATUS_REGEX, (key) => STATUS_LABEL_MAP[key] ?? key);
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  journey_status_change: "Mudança de etapa",
  diagnostic_started: "Diagnóstico iniciado",
  diagnostic_completed: "Diagnóstico concluído",
  diagnostic_progress: "Progresso do diagnóstico",
  session_scheduled: "Sessão agendada",
  session_completed: "Sessão realizada",
  note_added: "Nota adicionada",
  task_created: "Tarefa criada",
  task_completed: "Tarefa concluída",
  document_uploaded: "Documento enviado",
  message_sent: "Mensagem enviada",
  message_received: "Mensagem recebida",
  onboarding_completed: "Onboarding concluído",
  churn_registered: "Churn registrado",
  renewal: "Renovação",
  upsell: "Upsell",
  planning_started: "Planejamento iniciado",
  custom: "Evento",
};

export function humanizeEventType(eventType: string): string {
  return EVENT_TYPE_LABELS[eventType] ?? eventType.replace(/_/g, " ");
}

/**
 * Friendlier titles for journey_status_change events. If the backend stored
 * something like "Status alterado para client_approved_cs", we replace the
 * raw key with its label. If the title is missing or itself a status key,
 * we fall back to the standard "Etapa atualizada para X" phrasing.
 */
export function humanizeTimelineTitle(
  eventType: string,
  title: string | null | undefined,
  metadata?: Record<string, unknown> | null,
): string {
  const raw = (title ?? "").trim();

  if (eventType === "journey_status_change") {
    const target = pickStatus(metadata, ["to_status", "new_status", "status"]);
    if (!raw) {
      return target
        ? `Etapa atualizada para ${STATUS_LABEL_MAP[target]}`
        : "Etapa atualizada";
    }
    return humanizeStatusReferences(raw);
  }

  return raw ? humanizeStatusReferences(raw) : humanizeEventType(eventType);
}

export function humanizeTimelineDescription(
  eventType: string,
  description: string | null | undefined,
  metadata?: Record<string, unknown> | null,
): string {
  const raw = (description ?? "").trim();

  if (eventType === "journey_status_change") {
    const from = pickStatus(metadata, ["from_status", "old_status", "previous_status"]);
    const to = pickStatus(metadata, ["to_status", "new_status", "status"]);
    if (!raw && from && to) {
      return `De ${STATUS_LABEL_MAP[from]} para ${STATUS_LABEL_MAP[to]}`;
    }
    if (!raw && to) {
      return `Etapa atual: ${STATUS_LABEL_MAP[to]}`;
    }
  }

  return humanizeStatusReferences(raw);
}

function pickStatus(
  metadata: Record<string, unknown> | null | undefined,
  keys: string[],
): JourneyStatus | null {
  if (!metadata) return null;
  for (const k of keys) {
    const v = metadata[k];
    if (typeof v === "string" && v in STATUS_LABEL_MAP) {
      return v as JourneyStatus;
    }
  }
  return null;
}

const METADATA_KEY_LABELS: Record<string, string> = {
  from_status: "De",
  to_status: "Para",
  old_status: "De",
  new_status: "Para",
  previous_status: "Etapa anterior",
  status: "Status",
  score: "Pontuação",
  consultant: "Consultor",
  meeting_url: "Link da reunião",
  notes: "Notas",
  session_type: "Tipo de sessão",
  session_id: "ID da sessão",
  reason: "Motivo",
  source: "Origem",
  triggered_by: "Disparado por",
};

const METADATA_HIDDEN_KEYS = new Set([
  "session_id",
  "company_id",
  "actor_id",
  "user_id",
  "diagnostic_id",
  "task_id",
]);

const SESSION_TYPE_LABELS: Record<string, string> = {
  devolutiva: "Devolutiva",
  consultoria: "Consultoria",
  kickoff: "Kickoff",
  alinhamento: "Alinhamento",
  follow_up: "Follow-up",
};

export function humanizeMetadataKey(key: string): string {
  return METADATA_KEY_LABELS[key] ?? key.replace(/_/g, " ");
}

export function humanizeMetadataValue(key: string, value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string") {
    if (value in STATUS_LABEL_MAP) return STATUS_LABEL_MAP[value];
    if (key === "session_type" && value in SESSION_TYPE_LABELS) {
      return SESSION_TYPE_LABELS[value];
    }
    if (key === "score") {
      const n = Number(value);
      if (!Number.isNaN(n)) return `${n.toFixed(1)}%`;
    }
    return value;
  }
  if (typeof value === "number") {
    if (key === "score") return `${value.toFixed(1)}%`;
    return String(value);
  }
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Filter out internal IDs/keys we don't want to surface to humans. */
export function shouldHideMetadataKey(key: string): boolean {
  return METADATA_HIDDEN_KEYS.has(key);
}
