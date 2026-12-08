import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ClipboardList, RefreshCw, Video } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { openLeaderMeetWithRoteiro } from "@/lib/core/openLeaderMeet";
import { empresaEngagementBase } from "@/lib/core/toolRoutes";

export const CORE_MEETING_KIND_LABELS: Record<string, string> = {
  entrevista_dono: "Entrevista — Dono",
  entrevista_lider: "Entrevista — Líder",
  reuniao_quinzenal: "Quinzenal",
  devolutiva: "Devolutiva",
  consolidacao: "Consolidação",
  other: "Reunião",
};

const STATUS_BADGES: Record<string, { label: string; tone: Tone }> = {
  scheduled: { label: "Agendada", tone: "blue" },
  confirmed: { label: "Confirmada", tone: "blue" },
  completed: { label: "Concluída", tone: "green" },
  cancelled: { label: "Cancelada", tone: "red" },
  no_show: { label: "Não compareceu", tone: "red" },
};

export interface CoreMeetingRowMeeting {
  id: string;
  kind: string;
  session_date: string;
  start_time: string;
  end_time: string;
  status: string;
  meeting_url: string | null;
  consultant_user_id: string;
  participant_user_id: string | null;
  leader_contact_id: string | null;
  engagement_id?: string | null;
  extraction_status?: string | null;
}

/**
 * Linha de reunião do CORE usada nas telas de staff (Empresas / console de
 * engagement): tipo + participante, data/host, status, Entrar (com roteiro
 * automático pra entrevistas de líder) e Reagendar.
 *
 * `showRoteiro` adiciona o botão "Roteiro"/"Ver roteiro" das entrevistas —
 * ferramenta do consultor, nunca exposta ao cliente.
 */
export function CoreMeetingRow({
  m,
  profiles,
  leaderContacts,
  onReagendar,
  showRoteiro = false,
  companyId,
}: {
  m: CoreMeetingRowMeeting;
  profiles: Map<string, { name: string | null; email: string | null }>;
  leaderContacts: Array<{ id: string; cargo: string | null }>;
  onReagendar: (meetingId: string) => void;
  showRoteiro?: boolean;
  /** Com companyId, o Roteiro abre dentro da seção Empresas. */
  companyId?: string;
}) {
  const navigate = useNavigate();
  const dt = new Date(`${m.session_date}T${m.start_time}`);
  // Reagendar enquanto status é scheduled/confirmed — a consultora
  // pode remarcar mesmo uma reunião do dia que já passou — ou no_show,
  // que existe justamente para forçar o reagendamento.
  const isActive =
    m.status === "scheduled" ||
    m.status === "confirmed" ||
    m.status === "no_show";
  const consultantName = profiles.get(m.consultant_user_id)?.name ?? "—";
  const participantName = m.participant_user_id
    ? profiles.get(m.participant_user_id)?.name ?? null
    : null;
  const isEntrevista =
    m.kind === "entrevista_dono" || m.kind === "entrevista_lider";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">
          {CORE_MEETING_KIND_LABELS[m.kind] ?? m.kind}
          {participantName ? ` · ${participantName}` : ""}
        </p>
        <p className="text-xs text-muted-foreground truncate">
          <span className="tabular-nums">
            {format(dt, "EEE, dd 'de' MMM, HH:mm", { locale: ptBR })}
          </span>{" "}
          · Host: {consultantName}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <Chip tone={STATUS_BADGES[m.status]?.tone ?? "neutral"}>
          {STATUS_BADGES[m.status]?.label ?? m.status}
        </Chip>
        {m.meeting_url ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const leader = m.leader_contact_id
                ? leaderContacts.find((c) => c.id === m.leader_contact_id)
                : null;
              openLeaderMeetWithRoteiro(
                {
                  kind: m.kind ?? "",
                  meeting_url: m.meeting_url,
                  leader_contact_id: m.leader_contact_id,
                },
                leader?.cargo ?? null,
                navigate,
              );
            }}
          >
            <Video className="h-3 w-3 mr-1" />
            Entrar
          </Button>
        ) : null}
        {showRoteiro && isEntrevista && m.engagement_id ? (
          <Button size="sm" variant="outline" asChild>
            <Link
              to={`${
                companyId
                  ? empresaEngagementBase(companyId, m.engagement_id)
                  : `/core/engagements/${m.engagement_id}`
              }/entrevistas/${m.id}/roteiro`}
            >
              <ClipboardList className="h-3 w-3 mr-1" />
              {m.extraction_status === "ready" ? "Ver roteiro" : "Roteiro"}
            </Link>
          </Button>
        ) : null}
        {isActive ? (
          <Button
            size="sm"
            variant="outline"
            className="gap-1"
            onClick={() => onReagendar(m.id)}
          >
            <RefreshCw className="h-3 w-3" />
            Reagendar
          </Button>
        ) : null}
      </div>
    </div>
  );
}
