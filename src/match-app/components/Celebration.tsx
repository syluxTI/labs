import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import { MessageCircle } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { useOpenOrCreateDmThread } from "@/hooks/match/useMatchDm";
import { getMatchDisplayName } from "@/components/match/display-name";
import { CompanyAvatar, PrimaryButton } from "./ui";
import { useGoToThread } from "../lib/nav";

// "Deu Match!" em tela cheia — aparece quando um match vira mútuo, de
// qualquer tela (Descobrir, empresa, Matches).

export interface CelebrationPartner {
  companyId: string;
  name: string;
  avatar: string | null;
}

const CelebrationContext = createContext<(p: CelebrationPartner) => void>(() => {});

export function useCelebrate() {
  return useContext(CelebrationContext);
}

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [partner, setPartner] = useState<CelebrationPartner | null>(null);
  const celebrate = useCallback((p: CelebrationPartner) => setPartner(p), []);
  return (
    <CelebrationContext.Provider value={celebrate}>
      {children}
      {partner ? <ItsAMatch partner={partner} onClose={() => setPartner(null)} /> : null}
    </CelebrationContext.Provider>
  );
}

function ItsAMatch({ partner, onClose }: { partner: CelebrationPartner; onClose: () => void }) {
  const goToThread = useGoToThread();
  const { company } = useAuthContext();
  const { data: myProfile } = useMyMatchProfile();
  const openThread = useOpenOrCreateDmThread();
  const qc = useQueryClient();
  const myName = getMatchDisplayName(myProfile ?? null, company ?? null);

  useEffect(() => {
    const colors = ["#ffffff", "#9cc0ff", "#2e7d4f", "#ffd166"];
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.35 }, colors, zIndex: 9999 });
    const t = setTimeout(
      () => confetti({ particleCount: 80, spread: 110, origin: { y: 0.4 }, colors, zIndex: 9999 }),
      350,
    );
    navigator.vibrate?.([40, 60, 40]);
    return () => {
      clearTimeout(t);
      confetti.reset();
    };
  }, []);

  async function talk() {
    const threadId = await openThread.mutateAsync(partner.companyId);
    await qc.invalidateQueries({ queryKey: ["match-dm-threads"] });
    onClose();
    goToThread(threadId);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Deu match"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center px-8 text-center text-white"
      style={{
        background: "linear-gradient(160deg, var(--match-navy) 0%, #23509e 60%, #3f74c9 100%)",
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "max(24px, env(safe-area-inset-bottom))",
      }}
    >
      <p className="text-sm font-semibold uppercase tracking-[0.25em] text-white/70">BRL Match</p>
      <h2 className="mt-2 text-[42px] font-extrabold leading-none">Deu Match!</h2>
      <p className="mt-3 max-w-xs text-[15px] text-white/85">
        Você e <strong>{partner.name}</strong> querem fazer negócio. Que tal começar a conversa?
      </p>

      <div className="mt-10 flex items-center">
        <CompanyAvatar
          src={myProfile?.featured_image_url ?? company?.logo_url}
          name={myName}
          size={104}
          className="-rotate-6 border-4 border-white shadow-2xl"
        />
        <CompanyAvatar
          src={partner.avatar}
          name={partner.name}
          size={104}
          className="-ml-6 rotate-6 border-4 border-white shadow-2xl"
        />
      </div>

      <div className="mt-12 w-full max-w-xs space-y-3">
        <PrimaryButton
          onClick={talk}
          loading={openThread.isPending}
          className="bg-white text-[var(--match-navy)]"
        >
          <MessageCircle className="h-5 w-5" /> Mandar mensagem
        </PrimaryButton>
        <button type="button" onClick={onClose} className="h-12 w-full text-[15px] font-semibold text-white/90">
          Continuar descobrindo
        </button>
      </div>
    </div>
  );
}
