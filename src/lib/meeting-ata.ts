import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

export interface MeetingAta {
  version?: number;
  generated_at?: string;
  model?: string;
  participants: string[];
  summary: string;
  next_steps: Array<{ atividade: string; data: string | null }>;
}

/**
 * Numbered meeting label rule (per client spec):
 * - Devolutiva (session_type='devolutiva' or kr_number=null) → "Reunião 1 de 6"
 * - OKR 1..5 (session_type='followup', kr_number=1..5) → "Reunião (kr+1) de 6"
 * - Reunião Final (kr_number=6) → "Reunião Final" (no counter)
 */
export function getMeetingLabel(sessionType: string | null | undefined, krNumber: number | null | undefined): string {
  if (sessionType === "devolutiva" || krNumber == null) {
    return "Reunião 1 de 6";
  }
  if (krNumber === 6) {
    return "Reunião Final";
  }
  if (krNumber >= 1 && krNumber <= 5) {
    return `Reunião ${krNumber + 1} de 6`;
  }
  return "Reunião";
}

/** "15 de abril de 2026" */
export function formatMeetingDate(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
}

/** ISO date (YYYY-MM-DD) → "15/04/2026", returns empty string if null/invalid */
export function formatShortDate(date: string | null | undefined): string {
  if (!date) return "";
  try {
    const d = parseISO(date);
    return format(d, "dd/MM/yyyy", { locale: ptBR });
  } catch {
    return "";
  }
}

export function getAtaFilename(companyName: string, meetingLabel: string, date: string): string {
  const safeCompany = companyName.replace(/[^a-zA-Z0-9-]+/g, "_").slice(0, 40);
  const safeLabel = meetingLabel.replace(/[^a-zA-Z0-9-]+/g, "_");
  return `ATA-${safeCompany}-${safeLabel}-${date}.pdf`;
}
