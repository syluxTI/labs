import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, X } from "lucide-react";
import { promptInstall, useInstallState } from "../lib/pwa";
import { useMatchNav } from "../lib/nav";

const DISMISS_KEY = "brl.matchPwa.installBannerDismissedAt";
const DISMISS_DAYS = 7;

function recentlyDismissed(): boolean {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

/** Convite para instalar o app (some por 7 dias ao fechar). */
export function InstallBanner() {
  const { paths, platform } = useMatchNav();
  const navigate = useNavigate();
  const { installed, canPrompt, needsIosInstructions } = useInstallState();
  const [hidden, setHidden] = useState(recentlyDismissed);
  // No site (/match) o "instalar" do navegador instalaria o site inteiro, não o Match.
  if (platform === "web" || installed || hidden || (!canPrompt && !needsIosInstructions)) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ok
    }
    setHidden(true);
  }

  return (
    <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-[var(--match-navy)] px-4 py-3 text-white shadow-md">
      <img src="/m/icons/icon-192.png" alt="" className="h-10 w-10 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Instale o BRL Match</p>
        <p className="text-xs text-white/75">Abra direto da tela inicial e receba avisos.</p>
      </div>
      <button
        type="button"
        onClick={() => (canPrompt ? promptInstall() : navigate(paths.instalar))}
        className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[var(--match-navy)]"
      >
        <Download className="h-3.5 w-3.5" /> Instalar
      </button>
      <button type="button" aria-label="Fechar" onClick={dismiss} className="text-white/70">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
