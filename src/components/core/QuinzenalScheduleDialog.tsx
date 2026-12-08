import { useEffect, useMemo, useState } from "react";
import { format, startOfDay } from "date-fns";
import { CalendarClock } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useAuthContext } from "@/contexts/AuthContext";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import {
  QUINZENAL_DURATION_MINUTES,
  addMinutesToTime,
  useScheduleQuinzenalMeeting,
} from "@/hooks/core/useCoreMeetings";

interface QuinzenalScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cycleId: string;
  engagementId: string;
  /** Dono do engagement — convidado principal da reunião. */
  ownerUserId: string | null;
  ownerName: string | null;
  /** Líderes ativos do engagement (apenas pra exibir no resumo). */
  leaderCount: number;
  /** CS/consultor padrão pra hospedar (engagement.cs ?? ciclo.consultor). */
  defaultHost: { id: string; name: string | null } | null;
  /** Data sugerida (última quinzenal + 14 dias). */
  defaultDate?: string;
  /** Horário sugerido (mesmo da última quinzenal). */
  defaultTime?: string;
}

const todayIso = () => format(startOfDay(new Date()), "yyyy-MM-dd");

/** "HH:MM:SS" → "HH:MM" pra exibição. */
const hhmm = (t: string) => t.slice(0, 5);

/**
 * Agenda a PRÓXIMA reunião quinzenal da Execução Guiada: o staff escolhe a
 * data, o horário (fim = +1h30 fixo) e quem hospeda. Uma reunião por vez —
 * a seguinte só pode ser marcada depois que esta for concluída (a conclusão
 * acontece quando a transcrição é puxada, ou manualmente).
 */
export function QuinzenalScheduleDialog({
  open,
  onOpenChange,
  cycleId,
  engagementId,
  ownerUserId,
  ownerName,
  leaderCount,
  defaultHost,
  defaultDate,
  defaultTime,
}: QuinzenalScheduleDialogProps) {
  const { user } = useAuthContext();
  const consultantOptionsQuery = useConsultantOptions({
    enabled: open,
    forCore: true,
  });

  const [sessionDate, setSessionDate] = useState<string>("");
  const [startTime, setStartTime] = useState<string>("14:30");
  const [hostId, setHostId] = useState<string>("");
  const [title, setTitle] = useState<string>("Reunião Quinzenal");
  const [formError, setFormError] = useState<string | null>(null);

  // Opções de host: consultores do CORE + garante que o host padrão e o
  // usuário atual apareçam mesmo que não estejam na lista de consultores
  // (ex.: CS com role `cs`, não `consultant`).
  const hostOptions = useMemo(() => {
    const out: Array<{ id: string; full_name: string }> = [];
    const seen = new Set<string>();
    const add = (id: string | null | undefined, name: string | null) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      out.push({ id, full_name: name?.trim() || "Sem nome" });
    };
    if (defaultHost) add(defaultHost.id, defaultHost.name ?? "CS responsável");
    if (user?.id) add(user.id, "Você");
    for (const c of consultantOptionsQuery.data ?? []) add(c.id, c.full_name);
    return out;
  }, [consultantOptionsQuery.data, defaultHost, user?.id]);

  useEffect(() => {
    if (!open) return;
    // Sugestão: última quinzenal + 14 dias (quando no passado, cai pra hoje).
    setSessionDate(
      defaultDate && defaultDate >= todayIso() ? defaultDate : todayIso(),
    );
    setStartTime(defaultTime ? hhmm(defaultTime) : "14:30");
    setHostId(defaultHost?.id ?? user?.id ?? "");
    setTitle("Reunião Quinzenal");
    setFormError(null);
  }, [open, defaultDate, defaultTime, defaultHost?.id, user?.id]);

  const schedule = useScheduleQuinzenalMeeting();

  const endTime = startTime ? hhmm(addMinutesToTime(startTime, QUINZENAL_DURATION_MINUTES)) : "";

  const canSubmit =
    !!sessionDate && !!startTime && !!hostId && !schedule.isPending;

  const handleSubmit = async () => {
    setFormError(null);
    if (!canSubmit) return;
    try {
      await schedule.mutateAsync({
        cycle_id: cycleId,
        engagement_id: engagementId,
        consultant_user_id: hostId,
        participant_user_id: ownerUserId,
        session_date: sessionDate,
        start_time: startTime,
        title,
      });
      onOpenChange(false);
    } catch {
      // toast já mostrado pelo hook
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            Agendar reunião quinzenal
          </DialogTitle>
          <DialogDescription>
            Reunião de acompanhamento de 1h30 entre o consultor e o dono +
            líderes. A próxima só pode ser marcada depois que esta for
            concluída — a ata é gerada automaticamente a partir da
            transcrição.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="quinzenal-date">Data *</Label>
              <Input
                id="quinzenal-date"
                type="date"
                value={sessionDate}
                min={todayIso()}
                onChange={(e) => setSessionDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quinzenal-time">Horário *</Label>
              <Input
                id="quinzenal-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
          </div>

          {startTime ? (
            <p className="text-xs text-muted-foreground -mt-1">
              A reunião dura 1h30 — termina às{" "}
              <span className="font-medium text-foreground">{endTime}</span>.
            </p>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="quinzenal-host">Host (consultor/CS) *</Label>
            <Select value={hostId} onValueChange={setHostId}>
              <SelectTrigger id="quinzenal-host">
                <SelectValue placeholder="Selecione o host" />
              </SelectTrigger>
              <SelectContent>
                {hostOptions.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="quinzenal-title">Título</Label>
            <Input
              id="quinzenal-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Reunião Quinzenal"
            />
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            <p>
              Reunião quinzenal de 1h30 com{" "}
              <span className="font-medium text-foreground">
                {ownerName || "o dono"}
              </span>
              {leaderCount > 0
                ? ` + ${leaderCount} líder(es)`
                : " (nenhum líder ativo ainda)"}
              .
            </p>
          </div>

          {formError ? (
            <p className="text-sm text-destructive">{formError}</p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            {schedule.isPending ? "Agendando..." : "Agendar reunião"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
