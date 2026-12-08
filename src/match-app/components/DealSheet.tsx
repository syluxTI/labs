import { useEffect, useState } from "react";
import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useUpdateMatchDeal } from "@/hooks/match/useMatchInterests";
import type { MatchDealStatus } from "@/components/match/types";
import { cn } from "@/lib/utils";
import { PrimaryButton, inputClass } from "./ui";

export const DEAL_LABELS: Record<MatchDealStatus, string> = {
  pending: "Em negociação",
  closed: "Negócio feito",
  not_closed: "Não fechou",
};

/** Registrar o resultado do negócio de um match mútuo. */
export function DealSheet({
  interestId,
  partnerName,
  current,
  currentAmount,
  onClose,
}: {
  interestId: string | null;
  partnerName: string;
  current: MatchDealStatus;
  currentAmount: number | null;
  onClose: () => void;
}) {
  const update = useUpdateMatchDeal();
  const [status, setStatus] = useState<MatchDealStatus>(current);
  const [amount, setAmount] = useState(currentAmount != null ? String(currentAmount) : "");

  useEffect(() => {
    setStatus(current);
    setAmount(currentAmount != null ? String(currentAmount) : "");
  }, [interestId, current, currentAmount]);

  const options: { value: MatchDealStatus; icon: React.ReactNode }[] = [
    { value: "pending", icon: <CircleDashed className="h-5 w-5" /> },
    { value: "closed", icon: <CheckCircle2 className="h-5 w-5" /> },
    { value: "not_closed", icon: <XCircle className="h-5 w-5" /> },
  ];

  const parsed = Number(amount.replace(/\D/g, ""));
  const invalid = status === "closed" && !(parsed > 0);

  async function save() {
    if (!interestId) return;
    await update.mutateAsync({ interestId, status, amount: status === "closed" ? parsed : null });
    onClose();
  }

  return (
    <Drawer open={!!interestId} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent className="match-theme">
        <div className="space-y-4 px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">
          <div>
            <DrawerTitle className="text-lg font-bold text-[var(--match-grey-shadow)]">Como foi com {partnerName}?</DrawerTitle>
            <DrawerDescription className="text-sm text-[var(--match-grey-medium)]">
              Registre o resultado — ajuda a BRL a medir os negócios gerados no Match.
            </DrawerDescription>
          </div>
          <div className="space-y-2">
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => setStatus(o.value)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15px] font-medium",
                  status === o.value
                    ? "border-[var(--match-navy)] bg-[var(--match-accent-soft)] text-[var(--match-navy)]"
                    : "border-[var(--match-border)] text-[var(--match-grey-shadow)]",
                )}
              >
                {o.icon}
                {DEAL_LABELS[o.value]}
              </button>
            ))}
          </div>
          {status === "closed" ? (
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-[var(--match-grey-shadow)]">Valor do negócio (R$)</span>
              <input
                inputMode="numeric"
                value={amount ? Number(amount.replace(/\D/g, "") || 0).toLocaleString("pt-BR") : ""}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                placeholder="Ex.: 15.000"
                className={inputClass}
              />
            </label>
          ) : null}
          <PrimaryButton onClick={save} loading={update.isPending} disabled={invalid}>
            Salvar
          </PrimaryButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
