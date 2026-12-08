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
import { useCreateCoreConsultantBlock } from "@/hooks/core/useCoreConsultantBlocks";
import { SkeletonRows } from "@/components/shared/Skeletons";

interface CoreBlockTimeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate?: Date | null;
}

const todayIso = () => format(startOfDay(new Date()), "yyyy-MM-dd");

/**
 * Mirror visual do `BlockTimeDialog` (Vanguard) mas escreve com
 * `product='core'` na tabela unificada `shared.consultant_blocked_times` —
 * o bloqueio fecha o slot em todos os produtos.
 */
export function CoreBlockTimeDialog({
  open,
  onOpenChange,
  defaultDate,
}: CoreBlockTimeDialogProps) {
  const { user, isStaff } = useAuthContext();
  const consultantOptionsQuery = useConsultantOptions(open && isStaff);
  const otherConsultants = useMemo(
    () => (consultantOptionsQuery.data ?? []).filter((c) => c.id !== user?.id),
    [consultantOptionsQuery.data, user?.id],
  );

  const [reason, setReason] = useState<string>("Bloqueio de horário");
  const [eventDate, setEventDate] = useState<string>("");
  const [startTime, setStartTime] = useState<string>("");
  const [endTime, setEndTime] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [attendeeIds, setAttendeeIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setReason("Bloqueio de horário");
    setEventDate(
      defaultDate ? format(startOfDay(defaultDate), "yyyy-MM-dd") : todayIso(),
    );
    setStartTime("");
    setEndTime("");
    setDescription("");
    setAttendeeIds([]);
    setFormError(null);
  }, [open, defaultDate]);

  const createBlock = useCreateCoreConsultantBlock();

  const toggleAttendee = (id: string) => {
    setAttendeeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const canSubmit =
    !!reason.trim() &&
    !!eventDate &&
    !!startTime &&
    !!endTime &&
    !createBlock.isPending;

  const handleSubmit = async () => {
    setFormError(null);
    if (!canSubmit) return;
    if (endTime <= startTime) {
      setFormError("O horário de fim deve ser maior que o início.");
      return;
    }
    if (!user?.id) {
      setFormError("Sessão expirada.");
      return;
    }
    const targets = [user.id, ...attendeeIds];
    const reasonText = description.trim()
      ? `${reason.trim()} — ${description.trim()}`
      : reason.trim();
    try {
      await createBlock.mutateAsync({
        consultant_ids: targets,
        block_date: eventDate,
        start_time: `${startTime}:00`,
        end_time: `${endTime}:00`,
        reason: reasonText,
      });
      onOpenChange(false);
    } catch {
      // toast já mostrado pelo hook
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="core-theme dark sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            Bloquear horário
          </DialogTitle>
          <DialogDescription>
            O horário bloqueado fica indisponível em todos os produtos
            (CORE, Vanguard etc).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="core-block-title">Título *</Label>
            <Input
              id="core-block-title"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Bloqueio de horário"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-2 sm:col-span-1">
              <Label htmlFor="core-block-date">Data *</Label>
              <Input
                id="core-block-date"
                type="date"
                value={eventDate}
                min={todayIso()}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="core-block-start">Início *</Label>
              <Input
                id="core-block-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="core-block-end">Fim *</Label>
              <Input
                id="core-block-end"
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
              Marque outros consultores para bloquear a agenda do CORE deles no
              mesmo horário. Se nenhum for marcado, o bloqueio será só pra você.
            </p>
            {consultantOptionsQuery.isLoading ? (
              <SkeletonRows rows={3} rowClassName="h-8" />
            ) : otherConsultants.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhum outro consultor disponível.
              </p>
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
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:border-primary/50",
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
            <Label htmlFor="core-block-description">Descrição (opcional)</Label>
            <Textarea
              id="core-block-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: férias, treinamento, indisponível"
              rows={2}
            />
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
            {createBlock.isPending ? "Bloqueando..." : "Bloquear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
