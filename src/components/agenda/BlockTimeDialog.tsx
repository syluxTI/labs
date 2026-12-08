import { useEffect, useMemo, useState } from "react";
import { format, startOfDay } from "date-fns";
import { Lock, UserPlus } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { useAuthContext } from "@/contexts/AuthContext";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import { useCreateConsultantBlocks } from "@/hooks/useConsultantBlocks";
import { SkeletonRows } from "@/components/shared/Skeletons";

interface BlockTimeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate?: Date | null;
}

const todayIso = () => format(startOfDay(new Date()), "yyyy-MM-dd");

export function BlockTimeDialog({
  open,
  onOpenChange,
  defaultDate,
}: BlockTimeDialogProps) {
  const { user, isConsultant } = useAuthContext();

  const consultantOptionsQuery = useConsultantOptions(open && !!isConsultant);
  const otherConsultants = useMemo(
    () => (consultantOptionsQuery.data ?? []).filter((c) => c.id !== user?.id),
    [consultantOptionsQuery.data, user?.id],
  );

  const [title, setTitle] = useState<string>("Bloqueio de horário");
  const [eventDate, setEventDate] = useState<string>("");
  const [startTime, setStartTime] = useState<string>("");
  const [endTime, setEndTime] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [attendeeIds, setAttendeeIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  // Initialize / reset when the dialog opens.
  useEffect(() => {
    if (!open) return;
    setTitle("Bloqueio de horário");
    setEventDate(defaultDate ? format(startOfDay(defaultDate), "yyyy-MM-dd") : todayIso());
    setStartTime("");
    setEndTime("");
    setDescription("");
    setAttendeeIds([]);
    setFormError(null);
  }, [open, defaultDate]);

  const createBlocks = useCreateConsultantBlocks();

  const toggleAttendee = (id: string) => {
    setAttendeeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const canSubmit =
    !!title.trim() &&
    !!eventDate &&
    !!startTime &&
    !!endTime &&
    !createBlocks.isPending;

  const handleSubmit = async () => {
    setFormError(null);
    if (!canSubmit || !user?.id) return;
    if (endTime <= startTime) {
      setFormError("O horário de fim deve ser maior que o início.");
      return;
    }
    // Uma linha em shared.consultant_blocked_times por consultor (autor +
    // marcados); título/descrição viram o `reason` do bloqueio.
    const reason = [title.trim(), description.trim()].filter(Boolean).join(" — ");
    const targetIds = Array.from(new Set([user.id, ...attendeeIds]));
    try {
      await createBlocks.mutateAsync(
        targetIds.map((consultantId) => ({
          consultant_id: consultantId,
          block_date: eventDate,
          start_time: `${startTime}:00`,
          end_time: `${endTime}:00`,
          reason: reason || null,
        })),
      );
      onOpenChange(false);
    } catch {
      // toast already shown by mutation onError
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#93000E]" />
            Bloquear horário
          </DialogTitle>
          <DialogDescription>
            O horário bloqueado ficará indisponível para clientes agendarem reuniões.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="block-title">Título *</Label>
            <Input
              id="block-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Bloqueio de horário"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-2 sm:col-span-1">
              <Label htmlFor="block-date">Data *</Label>
              <Input
                id="block-date"
                type="date"
                value={eventDate}
                min={todayIso()}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="block-start">Início *</Label>
              <Input
                id="block-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="block-end">Fim *</Label>
              <Input
                id="block-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <UserPlus className="h-3.5 w-3.5" />
              Outros consultores
            </Label>
            <p className="text-xs text-muted-foreground">
              Marque outros consultores para bloquear a agenda deles no mesmo horário.
              Se nenhum for marcado, o bloqueio será apenas para você.
            </p>
            {consultantOptionsQuery.isLoading ? (
              <SkeletonRows rows={3} rowClassName="h-8" />
            ) : otherConsultants.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhum outro consultor disponível.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {otherConsultants.map((c) => {
                  const selected = attendeeIds.includes(c.id);
                  const initials = (c.full_name || "?")
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleAttendee(c.id)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1 rounded-full border text-sm transition-colors",
                        selected
                          ? "border-[#93000E] bg-[#93000E] text-white"
                          : "border-border text-muted-foreground hover:border-[#93000E]/50",
                      )}
                    >
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={c.avatar_url || undefined} />
                        <AvatarFallback className="text-[9px] text-foreground">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      {c.full_name || "Consultor"}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="block-description">Descrição (opcional)</Label>
            <Textarea
              id="block-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: férias, treinamento, indisponível"
              rows={2}
            />
          </div>

          {formError && <p className="text-sm text-destructive">{formError}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit}
            style={{ backgroundColor: "#93000E" }}
            className="text-white hover:opacity-90"
          >
            {createBlocks.isPending ? "Bloqueando..." : "Bloquear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
