import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  TriangleAlert,
  UserX,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useStaffUpcomingMeetings,
  type AgendaMeeting,
} from "@/hooks/core/useCoreAgenda";
import { CoreTransferMeetingDialog } from "@/components/core/CoreTransferMeetingDialog";
import { KIND_LABELS } from "@/lib/core/meeting-labels";

interface CoreDesativarStaffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staffId: string | null;
  staffName: string | null;
  /** Chamado quando o gate libera (nenhuma reunião futura pendente). */
  onConfirmDeactivate: () => void;
  isDeactivating?: boolean;
}

/**
 * Gate de desativação de staff no CORE. Desativar (`is_active_core=false`)
 * tira a pessoa da agenda E de novos agendamentos — então reuniões futuras
 * dela ficariam órfãs. Este dialog lista todas as reuniões futuras
 * (scheduled/confirmed, de hoje em diante) e exige que cada uma seja
 * transferida manualmente para outro consultor/CS (via
 * CoreTransferMeetingDialog, que mantém o link do Meet). O botão "Desativar"
 * só habilita com a lista vazia.
 */
export function CoreDesativarStaffDialog({
  open,
  onOpenChange,
  staffId,
  staffName,
  onConfirmDeactivate,
  isDeactivating = false,
}: CoreDesativarStaffDialogProps) {
  const meetingsQuery = useStaffUpcomingMeetings(staffId, open);
  const meetings = meetingsQuery.data ?? [];
  const [transferTarget, setTransferTarget] = useState<AgendaMeeting | null>(
    null,
  );

  const isLoading = meetingsQuery.isLoading;
  const blocked = meetings.length > 0;
  const displayName = staffName ?? "este membro";

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="core-theme dark sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserX className="h-4 w-4" />
              Desativar {displayName} no CORE
            </DialogTitle>
            <DialogDescription>
              Quem está desativado sai da agenda do CORE e não recebe novos
              agendamentos. Reuniões futuras precisam ser transferidas para
              outro membro da equipe antes de desativar.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : blocked ? (
            <>
              <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                <p className="text-muted-foreground">
                  {displayName} tem{" "}
                  <span className="font-medium text-foreground">
                    {meetings.length}{" "}
                    {meetings.length === 1
                      ? "reunião futura marcada"
                      : "reuniões futuras marcadas"}
                  </span>
                  . Transfira uma a uma para liberar a desativação.
                </p>
              </div>

              <ScrollArea className="max-h-64 rounded-md border">
                <div className="p-2 space-y-1.5">
                  {meetings.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-md border p-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-sm truncate">
                            {m.company_name ?? "(sem empresa)"}
                          </p>
                          <Badge
                            variant="secondary"
                            className="text-[10px] shrink-0"
                          >
                            {KIND_LABELS[m.kind] ?? m.kind}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <CalendarClock className="h-3 w-3 shrink-0" />
                          {format(parseISO(m.session_date), "dd 'de' MMMM", {
                            locale: ptBR,
                          })}{" "}
                          · {m.start_time.slice(0, 5)}
                          {m.participant_name || m.leader_contact_name
                            ? ` · ${m.participant_name ?? m.leader_contact_name}`
                            : ""}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => setTransferTarget(m)}
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5 mr-1.5" />
                        Transferir
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </>
          ) : (
            <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
              <p>
                Nenhuma reunião futura marcada. Pode desativar — as reuniões já
                realizadas não são afetadas, e a reativação pode ser feita a
                qualquer momento por este mesmo painel.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isDeactivating}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={onConfirmDeactivate}
              disabled={blocked || isLoading || isDeactivating}
            >
              {isDeactivating ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              {blocked
                ? `Transfira ${meetings.length} ${
                    meetings.length === 1 ? "reunião" : "reuniões"
                  } para desativar`
                : "Desativar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CoreTransferMeetingDialog
        open={!!transferTarget}
        onOpenChange={(o) => {
          if (!o) setTransferTarget(null);
        }}
        meeting={transferTarget}
      />
    </>
  );
}
