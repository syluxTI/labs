import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Headset, ShieldCheck } from "lucide-react";
import { CoreVincularStaffDialog } from "@/components/core/CoreVincularStaffDialog";
import type { ClientMetrics } from "@/hooks/core/useCorePortfolio";
import { FASE_BG_COLORS, FASE_LABELS } from "@/lib/core-methodology";
import { cn } from "@/lib/utils";

/**
 * Lista os clientes sem CS responsável e permite atribuir um CS a cada um
 * (reusa o `CoreVincularStaffDialog`). A lista vem do portfólio filtrado e
 * encolhe sozinha conforme os CSs são atribuídos (invalidação da query).
 */
export default function SemCsDialog({
  open,
  onOpenChange,
  clients,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: ClientMetrics[];
}) {
  const [assignTarget, setAssignTarget] = useState<ClientMetrics | null>(null);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="core-theme dark sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Clientes sem CS responsável</DialogTitle>
            <DialogDescription>
              Atribua um CS para cada cliente abaixo. Ele passará a ver o cliente
              na carteira e a hostear as entrevistas.
            </DialogDescription>
          </DialogHeader>

          {clients.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
              <ShieldCheck className="mb-2 h-6 w-6 text-emerald-400" />
              <p className="text-sm">Todos os clientes têm um CS responsável.</p>
            </div>
          ) : (
            <ScrollArea className="max-h-[60vh] -mr-2 pr-2">
              <div className="space-y-2">
                {clients.map((c) => (
                  <div
                    key={c.engagement_id}
                    className="flex items-center gap-3 rounded-lg border border-border px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">
                        {c.company_name ?? "(sem empresa)"}
                      </div>
                      <div className="mt-0.5 flex min-w-0 items-center gap-2">
                        {c.current_fase ? (
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <span
                              aria-hidden
                              className={cn("h-2 w-2 rounded-full", FASE_BG_COLORS[c.current_fase])}
                            />
                            {FASE_LABELS[c.current_fase]}
                            <span aria-hidden className="text-muted-foreground/50">
                              ·
                            </span>
                          </span>
                        ) : null}
                        <span className="text-xs text-muted-foreground truncate">
                          {c.owner_name ?? c.owner_email ?? "—"}
                        </span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => setAssignTarget(c)}
                    >
                      <Headset className="h-4 w-4 mr-1.5" /> Atribuir CS
                    </Button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      {assignTarget ? (
        <CoreVincularStaffDialog
          open={!!assignTarget}
          onOpenChange={(o) => {
            if (!o) setAssignTarget(null);
          }}
          engagementId={assignTarget.engagement_id}
          currentCSId={assignTarget.cs_user_id}
          companyName={assignTarget.company_name ?? undefined}
        />
      ) : null}
    </>
  );
}
