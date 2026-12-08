import { Loader2 } from "lucide-react";

/** Tela de abertura (enquanto login, acesso e perfil carregam). */
export function SplashScreen() {
  return (
    <div
      className="flex h-[100dvh] flex-col items-center justify-center gap-6"
      style={{ background: "var(--match-navy)" }}
    >
      <img src="/m/icons/icon-192.png" alt="BRL Match" className="h-20 w-20 rounded-[22px] shadow-2xl" />
      <Loader2 className="h-6 w-6 animate-spin text-white/80" />
    </div>
  );
}
