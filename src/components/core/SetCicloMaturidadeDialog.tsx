import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSetCicloMaturidade } from "@/hooks/core/useCycles";
import {
  CICLOS_MATURIDADE,
  CICLO_LABELS,
  CICLO_FOCO,
  type CicloMaturidade,
} from "@/lib/core-methodology";

interface SetCicloMaturidadeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cycleId: string;
  /** Valor atual do ciclo (NULL enquanto não definido). */
  currentValue?: CicloMaturidade | null;
  companyName?: string;
}

/**
 * Dialog staff-only para o consultor definir (ou ajustar) o
 * `ciclo_maturidade` de um ciclo CORE — feito após a primeira reunião com o
 * dono. Reusado pela página de Priorização e pelo CTA da sidebar.
 */
export function SetCicloMaturidadeDialog({
  open,
  onOpenChange,
  cycleId,
  currentValue,
  companyName,
}: SetCicloMaturidadeDialogProps) {
  const setCiclo = useSetCicloMaturidade();
  const [pick, setPick] = useState<CicloMaturidade | null>(
    currentValue ?? null,
  );

  useEffect(() => {
    if (open) setPick(currentValue ?? null);
  }, [open, cycleId, currentValue]);

  const dirty = !!pick && pick !== currentValue;

  async function handleSave() {
    if (!pick) return;
    try {
      await setCiclo.mutateAsync({ cycleId, ciclo_maturidade: pick });
      onOpenChange(false);
    } catch {
      /* toast já tratado pelo hook */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Definir ciclo de maturidade{companyName ? ` · ${companyName}` : ""}
          </DialogTitle>
          <DialogDescription>
            Classifique o momento do negócio após a primeira reunião com o dono.
            Isso orienta o foco do ciclo e pode ser ajustado depois.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {CICLOS_MATURIDADE.map((c) => {
            const selected = pick === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setPick(c)}
                className={cn(
                  "w-full rounded-lg border px-3 py-2.5 text-left transition-colors",
                  selected
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border hover:border-primary/30 hover:bg-muted/50",
                )}
              >
                <span className="text-sm font-medium">{CICLO_LABELS[c]}</span>
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {CICLO_FOCO[c]}
                </span>
              </button>
            );
          })}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={setCiclo.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={!dirty || setCiclo.isPending}>
            {setCiclo.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
