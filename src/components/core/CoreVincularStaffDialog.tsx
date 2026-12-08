import { useEffect, useState } from "react";
import { Headset, Loader2, UserX } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useCSOptions } from "@/hooks/useCSOptions";
import { useUpdateEngagementStaff } from "@/hooks/core/useEngagements";

interface CoreVincularStaffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  engagementId: string;
  currentCSId: string | null;
  companyName?: string;
}

/**
 * Dialog pra vincular o CS responsável de um cliente CORE. Grava em
 * `core.engagements.cs_user_id`. Reuso de "Vincular Time" original — o
 * consultor responsável foi removido do modelo (todos os consultores são
 * responsáveis por todos os clientes).
 */
export function CoreVincularStaffDialog({
  open,
  onOpenChange,
  engagementId,
  currentCSId,
  companyName,
}: CoreVincularStaffDialogProps) {
  const csQuery = useCSOptions({ enabled: open, forCore: true });
  const updateStaff = useUpdateEngagementStaff();

  const [csPick, setCsPick] = useState<string | null>(currentCSId);

  useEffect(() => {
    if (open) {
      setCsPick(currentCSId);
    }
  }, [open, engagementId, currentCSId]);

  const dirty = csPick !== currentCSId;

  async function handleSave() {
    try {
      await updateStaff.mutateAsync({
        engagementId,
        cs_user_id: csPick,
      });
      onOpenChange(false);
    } catch {
      /* toast já tratado pelo hook */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="core-theme dark sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Vincular CS responsável {companyName ? `· ${companyName}` : ""}
          </DialogTitle>
          <DialogDescription>
            Escolha o CS que vai cuidar desse cliente. Ele passará a ver o
            cliente na carteira e a hostear as entrevistas.
          </DialogDescription>
        </DialogHeader>

        <div>
          <PickerColumn
            label="CS responsável"
            icon={<Headset className="h-4 w-4" />}
            options={csQuery.data ?? []}
            selectedId={csPick}
            onSelect={setCsPick}
            isLoading={csQuery.isLoading}
            emptyHint="Nenhum CS disponível."
          />
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={updateStaff.isPending}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={!dirty || updateStaff.isPending}
          >
            {updateStaff.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface PickerColumnProps {
  label: string;
  icon: React.ReactNode;
  options: Array<{
    id: string;
    full_name: string;
    avatar_url: string | null;
    is_active: boolean;
  }>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  isLoading: boolean;
  emptyHint: string;
}

function PickerColumn({
  label,
  icon,
  options,
  selectedId,
  onSelect,
  isLoading,
  emptyHint,
}: PickerColumnProps) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
        {icon}
        {label}
      </div>
      <ScrollArea className="h-64 rounded-md border">
        <div className="p-2 space-y-1">
          <PickerOption
            label="Nenhum"
            icon={<UserX className="h-4 w-4 text-muted-foreground" />}
            selected={selectedId === null}
            onClick={() => onSelect(null)}
          />

          {isLoading ? (
            <>
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </>
          ) : options.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              {emptyHint}
            </p>
          ) : (
            options.map((opt) => {
              const initials = (opt.full_name || "?")
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              return (
                <PickerOption
                  key={opt.id}
                  selected={selectedId === opt.id}
                  onClick={() => onSelect(opt.id)}
                  icon={
                    <Avatar className="h-7 w-7 shrink-0">
                      <AvatarImage src={opt.avatar_url ?? undefined} />
                      <AvatarFallback className="text-[10px]">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                  }
                  label={opt.full_name || "(sem nome)"}
                />
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function PickerOption({
  selected,
  onClick,
  icon,
  label,
}: {
  selected: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full text-left px-2 py-1.5 rounded-md flex items-center gap-2 transition-colors",
        selected
          ? "bg-primary/10 border border-primary/40 text-foreground"
          : "border border-transparent hover:bg-accent/40",
      )}
    >
      {icon}
      <span className="text-sm truncate">{label}</span>
    </button>
  );
}
