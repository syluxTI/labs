/**
 * Detalhes de uma reunião do CORE.
 *
 * O card da agenda mora numa coluna estreita e vinha truncando quase tudo
 * (empresa, participante, host) além de carregar três botões de ação. Aqui o
 * card vira só o resumo clicável e este dialog assume o papel de mostrar a
 * informação COMPLETA — nada de `truncate`, os nomes longos quebram em várias
 * linhas — junto com as ações (Entrar / Reagendar / Transferir / Excluir).
 */
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowRightLeft,
  Building2,
  CalendarDays,
  Clock,
  RefreshCw,
  Trash2,
  UserRound,
  Video,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { openLeaderMeetWithRoteiro } from "@/lib/core/openLeaderMeet";
import { PILAR_LABELS } from "@/lib/core-methodology";
import { attendanceUiState } from "@/lib/core/meeting-attendance";
import type { AgendaMeeting } from "@/hooks/core/useCoreAgenda";
import {
  KIND_LABELS,
  MEETING_STATUS_LABELS,
} from "@/lib/core/meeting-labels";

interface CoreMeetingDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meeting: AgendaMeeting | null;
  onReschedule: (meetingId: string) => void;
  onTransfer: (meeting: AgendaMeeting) => void;
  /**
   * Apagar a reunião de vez. Opcional: nem toda tela que abre este dialog
   * oferece a exclusão — sem o handler, o botão não aparece.
   */
  onDelete?: (meeting: AgendaMeeting) => void;
}

/** Linha rótulo + valor. `value` quebra livremente — é o ponto do dialog. */
function InfoRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <span className="text-muted-foreground shrink-0 mt-0.5">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <div className="text-sm break-words">{children}</div>
      </div>
    </div>
  );
}

export function CoreMeetingDetailsDialog({
  open,
  onOpenChange,
  meeting,
  onReschedule,
  onTransfer,
  onDelete,
}: CoreMeetingDetailsDialogProps) {
  const navigate = useNavigate();
  if (!meeting) return null;

  const participantLabel =
    meeting.participant_name ?? meeting.leader_contact_name ?? "—";
  const participantEmail =
    meeting.participant_email ?? meeting.leader_contact_email ?? null;
  const attState = attendanceUiState(meeting);
  const canReschedule = meeting.status !== "completed";
  const canTransfer =
    meeting.status === "scheduled" || meeting.status === "confirmed";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* `min-w-0` nos filhos: DialogContent é `grid` e item de grid tem
          `min-width: auto`, então um nome longo empurraria o conteúdo pra
          fora da borda do modal. */}
      <DialogContent className="core-theme dark sm:max-w-md">
        <DialogHeader className="min-w-0">
          <DialogTitle className="text-base break-words pr-6">
            {meeting.company_name ?? "(sem empresa)"}
          </DialogTitle>
          <DialogDescription>
            {KIND_LABELS[meeting.kind] ?? meeting.kind}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1.5 min-w-0">
          <Badge variant="secondary" className="text-[10px]">
            {MEETING_STATUS_LABELS[meeting.status] ?? meeting.status}
          </Badge>
          {meeting.pilar ? (
            <Badge variant="outline" className="text-[10px]">
              {PILAR_LABELS[meeting.pilar as keyof typeof PILAR_LABELS] ??
                meeting.pilar}
            </Badge>
          ) : null}
          {meeting.was_rescheduled ? (
            <Badge variant="outline" className="text-[10px]">
              Reagendada
            </Badge>
          ) : null}
          {attState === "awaiting_transcript" ? (
            <Badge variant="outline" className="text-[10px]">
              Compareceu · aguardando transcrição
            </Badge>
          ) : null}
          {attState === "transcript_late" ? (
            <Badge
              variant="outline"
              className="text-[10px] border-amber-500/30 bg-amber-500/10 text-amber-300"
            >
              Compareceu · transcrição atrasada há mais de 1 dia
            </Badge>
          ) : null}
          {attState === "no_show" ? (
            <Badge variant="destructive" className="text-[10px]">
              Não compareceu
            </Badge>
          ) : null}
        </div>

        <div className="min-w-0 space-y-3 rounded-lg border border-border p-3">
          <InfoRow icon={<Building2 className="h-4 w-4" />} label="Empresa">
            {meeting.company_name ?? "—"}
          </InfoRow>
          <InfoRow icon={<UserRound className="h-4 w-4" />} label="Participante">
            {participantLabel}
            {participantEmail ? (
              <span className="block text-xs text-muted-foreground break-all">
                {participantEmail}
              </span>
            ) : null}
          </InfoRow>
          <InfoRow icon={<UserRound className="h-4 w-4" />} label="Host">
            {meeting.consultant_name ?? "—"}
            {meeting.consultant_email ? (
              <span className="block text-xs text-muted-foreground break-all">
                {meeting.consultant_email}
              </span>
            ) : null}
          </InfoRow>
          <InfoRow icon={<CalendarDays className="h-4 w-4" />} label="Data">
            {format(parseISO(meeting.session_date), "EEEE, dd 'de' MMMM 'de' yyyy", {
              locale: ptBR,
            })}
          </InfoRow>
          <InfoRow icon={<Clock className="h-4 w-4" />} label="Horário">
            {meeting.start_time.slice(0, 5)}
            {meeting.end_time ? ` – ${meeting.end_time.slice(0, 5)}` : ""}
          </InfoRow>
          {meeting.meeting_url ? (
            <InfoRow icon={<Video className="h-4 w-4" />} label="Link do Meet">
              <a
                href={meeting.meeting_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline break-all"
              >
                {meeting.meeting_url}
              </a>
            </InfoRow>
          ) : null}
        </div>

        {attState === "no_show" ? (
          <p className="text-xs font-medium text-destructive">
            Cliente não compareceu — reagende a entrevista com o{" "}
            {meeting.kind === "entrevista_lider" ? "líder" : "dono"}.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {meeting.meeting_url ? (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() =>
                openLeaderMeetWithRoteiro(
                  {
                    kind: meeting.kind ?? "",
                    meeting_url: meeting.meeting_url,
                    leader_contact_id: meeting.leader_contact_id,
                  },
                  meeting.leader_contact_cargo,
                  navigate,
                )
              }
            >
              <Video className="h-3.5 w-3.5" />
              Entrar
            </Button>
          ) : null}
          {canReschedule ? (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                onOpenChange(false);
                onReschedule(meeting.id);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reagendar
            </Button>
          ) : null}
          {canTransfer ? (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                onOpenChange(false);
                onTransfer(meeting);
              }}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Transferir
            </Button>
          ) : null}
          {/* Excluir é destrutivo e irreversível: fica por último na fileira,
              longe do "Entrar", e a confirmação é de quem chamou — este dialog
              fecha e quem abriu decide o que perguntar. */}
          {onDelete ? (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => {
                onOpenChange(false);
                onDelete(meeting);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
