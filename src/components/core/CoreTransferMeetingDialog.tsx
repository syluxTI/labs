import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowRightLeft, Headset, Info, Loader2, UserRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import { useCSOptions } from "@/hooks/useCSOptions";
import { KIND_LABELS } from "@/lib/core/meeting-labels";
import {
  useTransferCoreMeeting,
  type AgendaMeeting,
} from "@/hooks/core/useCoreAgenda";

interface CoreTransferMeetingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meeting: AgendaMeeting | null;
}

/**
 * Dialog pra transferir uma reunião do CORE para outro host sem mexer em
 * data/horário. O pool de destino depende do tipo: a entrevista do dono é
 * trabalho de consultor, então só consultores podem assumir; a entrevista
 * de líder (e os demais kinds) aceita consultores e CS. Chama
 * `core-transfer-meeting`, que troca a convidada no evento GCal mantendo o
 * MESMO link do Meet — a transcrição continua funcionando.
 */
export function CoreTransferMeetingDialog({
  open,
  onOpenChange,
  meeting,
}: CoreTransferMeetingDialogProps) {
  // Regra de produto: entrevista do dono só pode ir para outro consultor —
  // CS não conduz entrevista de dono. Os demais kinds aceitam os dois.
  const donoOnly = meeting?.kind === "entrevista_dono";
  const consultantsQuery = useConsultantOptions({ enabled: open, forCore: true });
  const csQuery = useCSOptions({ enabled: open && !donoOnly, forCore: true });
  const transfer = useTransferCoreMeeting();

  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => {
    if (open) setPick(null);
  }, [open, meeting?.id]);

  const consultants = (consultantsQuery.data ?? []).filter(
    (c) => c.id !== meeting?.consultant_user_id,
  );
  const csList = donoOnly
    ? []
    : (csQuery.data ?? []).filter(
        (c) =>
          c.id !== meeting?.consultant_user_id &&
          !consultants.some((k) => k.id === c.id),
      );
  const isLoading =
    consultantsQuery.isLoading || (!donoOnly && csQuery.isLoading);

  async function handleConfirm() {
    if (!meeting || !pick) return;
    try {
      await transfer.mutateAsync({
        meeting_id: meeting.id,
        new_consultant_user_id: pick,
      });
      onOpenChange(false);
    } catch {
      /* toast já tratado pelo hook */
    }
  }

  const participantLabel =
    meeting?.participant_name ?? meeting?.leader_contact_name ?? "—";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="core-theme dark sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4" />
            Transferir reunião
          </DialogTitle>
          <DialogDescription>
            Escolha quem vai assumir esta reunião. A data e o horário não
            mudam.
          </DialogDescription>
        </DialogHeader>

        {meeting ? (
          // `min-w-0` nos dois níveis é obrigatório: DialogContent é `grid`, e
          // item de grid tem `min-width: auto` (= min-content). Sem isso um
          // nome de empresa longo dita a largura da coluna, o `truncate` nunca
          // entra em ação e o conteúdo vaza pra fora da borda do modal.
          <div className="min-w-0 space-y-1 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className="font-medium text-sm truncate min-w-0">
                {meeting.company_name ?? "(sem empresa)"}
              </p>
              <Badge variant="secondary" className="text-[10px] shrink-0">
                {KIND_LABELS[meeting.kind] ?? meeting.kind}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {participantLabel} ·{" "}
              {format(parseISO(meeting.session_date), "dd 'de' MMMM", {
                locale: ptBR,
              })}{" "}
              · {meeting.start_time.slice(0, 5)}
              {meeting.end_time ? ` – ${meeting.end_time.slice(0, 5)}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              Host atual: {meeting.consultant_name ?? "—"}
            </p>
          </div>
        ) : null}

        <ScrollArea className="h-56 min-w-0 rounded-lg border border-border">
          <div className="p-2 space-y-3">
            {isLoading ? (
              <>
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </>
            ) : (
              <>
                <StaffGroup
                  label="Consultores"
                  icon={<UserRound className="h-3.5 w-3.5" />}
                  options={consultants}
                  selectedId={pick}
                  onSelect={setPick}
                />
                <StaffGroup
                  label="CS"
                  icon={<Headset className="h-3.5 w-3.5" />}
                  options={csList}
                  selectedId={pick}
                  onSelect={setPick}
                />
                {consultants.length === 0 && csList.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    Nenhum outro membro da equipe disponível.
                  </p>
                ) : null}
              </>
            )}
          </div>
        </ScrollArea>

        <div className="flex items-start gap-2 rounded-lg border border-primary/25 bg-primary/[0.06] p-3 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
          <p>
            O link do Meet não muda — a transcrição continua funcionando. O
            novo host recebe o convite no Google Agenda e deve iniciar a
            gravação manualmente na reunião.
          </p>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={transfer.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={!pick || transfer.isPending}>
            {transfer.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            Transferir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface StaffGroupProps {
  label: string;
  icon: React.ReactNode;
  options: Array<{
    id: string;
    full_name: string;
    avatar_url: string | null;
  }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function StaffGroup({ label, icon, options, selectedId, onSelect }: StaffGroupProps) {
  if (options.length === 0) return null;
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {icon}
        {label}
      </div>
      {options.map((opt) => {
        const initials = (opt.full_name || "?")
          .split(" ")
          .map((n) => n[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            className={cn(
              "w-full text-left px-2 py-1.5 rounded-md flex items-center gap-2 transition-colors",
              selectedId === opt.id
                ? "bg-primary/10 border border-primary/40 text-foreground"
                : "border border-transparent hover:bg-accent/40",
            )}
          >
            <Avatar className="h-7 w-7 shrink-0">
              <AvatarImage src={opt.avatar_url ?? undefined} />
              <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
            </Avatar>
            <span className="text-sm truncate min-w-0">
              {opt.full_name || "(sem nome)"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
