import { Link } from "react-router-dom";
import { CalendarClock, CheckCircle2, RefreshCw, Video, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  useCancelCoreMeeting,
  useCompleteCoreMeeting,
  useRetryCoreMeetingLink,
  type CoreMeeting,
} from "@/hooks/core/useCoreMeetings";
import { cn } from "@/lib/utils";

const MEETING_STATUS: Record<string, { label: string; tone: Tone }> = {
  scheduled: { label: "Agendada", tone: "blue" },
  confirmed: { label: "Confirmada", tone: "yellow" },
  completed: { label: "Concluída", tone: "green" },
  cancelled: { label: "Cancelada", tone: "red" },
  no_show: { label: "Faltou", tone: "red" },
};

/** "HH:MM:SS" → "HH:MM". */
const hhmm = (t: string) => t.slice(0, 5);

/**
 * Linha de uma reunião quinzenal: data, horário, status e link do Meet.
 * Pro staff, expõe gerar link (quando faltou), reagendar (tela existente)
 * e cancelar (com confirmação).
 */
export function QuinzenalMeetingRow({
  meeting,
  canManage,
}: {
  meeting: CoreMeeting;
  /** Pode gerar link, reagendar e cancelar. Staff-editor; CS: false. */
  canManage: boolean;
}) {
  const cancel = useCancelCoreMeeting();
  const retry = useRetryCoreMeetingLink();
  const complete = useCompleteCoreMeeting();
  const status = MEETING_STATUS[meeting.status] ?? MEETING_STATUS.scheduled;
  const dateLabel = new Date(
    `${meeting.session_date}T00:00:00`,
  ).toLocaleDateString("pt-BR");
  const isCancelled = meeting.status === "cancelled";
  const isCompleted = meeting.status === "completed";
  const isOpen =
    meeting.status === "scheduled" || meeting.status === "confirmed";
  // Fallback: a conclusão automática depende da transcrição ser puxada; se o
  // Google não gerou (not_available), o staff conclui manualmente pra liberar
  // o agendamento da próxima quinzenal.
  const isPast =
    new Date(`${meeting.session_date}T${meeting.end_time}`) < new Date();
  const canComplete = canManage && isOpen && isPast;

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p
          className={cn(
            "flex items-center gap-2 text-sm font-medium tabular-nums",
            isCancelled && "line-through text-muted-foreground",
          )}
        >
          <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
          {dateLabel} · {hhmm(meeting.start_time)}–{hhmm(meeting.end_time)}
        </p>
        <div className="mt-1 flex items-center gap-2 flex-wrap">
          <Chip tone={status.tone}>{status.label}</Chip>
          {meeting.meeting_url ? (
            <a
              href={meeting.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-primary inline-flex items-center gap-1 hover:underline"
            >
              <Video className="h-3.5 w-3.5" /> Entrar no Meet
            </a>
          ) : !isCancelled ? (
            <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
              link pendente
              {canManage ? (
                <button
                  type="button"
                  onClick={() => retry.mutate(meeting.id)}
                  disabled={retry.isPending}
                  className="text-primary inline-flex items-center gap-0.5 hover:underline disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" /> gerar
                </button>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>

      {canManage && !isCancelled && !isCompleted ? (
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {canComplete ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => complete.mutate(meeting.id)}
              disabled={complete.isPending}
              title="Use quando a transcrição não foi puxada — libera o agendamento da próxima quinzenal."
            >
              <CheckCircle2 className="h-4 w-4 mr-1" />
              Marcar concluída
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" asChild>
            <Link to={`/core/agenda/reagendar/${meeting.id}`}>Reagendar</Link>
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancelar reunião?</AlertDialogTitle>
                <AlertDialogDescription>
                  A reunião de {dateLabel} será cancelada e o evento no Google
                  Calendar removido. Esta ação não pode ser desfeita.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => cancel.mutate(meeting.id)}
                  disabled={cancel.isPending}
                >
                  Cancelar reunião
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}
    </li>
  );
}
