import { useState } from "react";
import { Eye, LogOut, Loader2 } from "lucide-react";
import { useImpersonation } from "@/hooks/useImpersonation";

// Persistent bar shown across the client portal while a staff member is
// "inside" a client account (BRL-46). Always visible so they can't forget
// they're impersonating, with a one-click return to their own portal.
export function ImpersonationBanner() {
  const { isImpersonating, clientLabel, returnLabel, exit } = useImpersonation();
  const [leaving, setLeaving] = useState(false);

  if (!isImpersonating) return null;

  const handleExit = () => {
    setLeaving(true);
    void exit(); // hard-redirects on completion
  };

  return (
    <div className="flex items-center justify-between gap-3 bg-amber-500 px-4 py-2 text-sm text-amber-950">
      <span className="flex items-center gap-2 font-medium">
        <Eye className="h-4 w-4" />
        Você está visualizando como <strong>{clientLabel}</strong>
      </span>
      <button
        onClick={handleExit}
        disabled={leaving}
        className="flex items-center gap-1.5 rounded-md bg-amber-950/10 px-3 py-1 font-semibold transition-colors hover:bg-amber-950/20 disabled:opacity-60"
      >
        {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
        {returnLabel}
      </button>
    </div>
  );
}
