import { useState } from "react";
import {
  exitImpersonation,
  getImpersonation,
  type ImpersonationState,
} from "@/lib/impersonation";

// Reads the impersonation stash (set in localStorage by startImpersonation).
// State is established once on mount — the stash only changes across hard
// reloads (enter/exit), so there's no need to subscribe to it.
export function useImpersonation() {
  const [state] = useState<ImpersonationState | null>(() => getImpersonation());

  return {
    isImpersonating: state !== null,
    clientLabel: state?.clientLabel ?? null,
    companyId: state?.companyId ?? null,
    returnLabel: state?.returnLabel ?? "Voltar",
    exit: exitImpersonation,
  };
}
