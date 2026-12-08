import { useAuthContext } from "@/contexts/AuthContext";

export interface AcessoTalentos {
  isLoading: boolean;
  isAuthenticated: boolean;
  temAcesso: boolean;
  podeConfigurar: boolean;
  souConsultora: boolean;
  userId: string | null;
}

export function useTalentosAcesso(): AcessoTalentos {
  const { isAuthenticated, isLoading, isStaff, isAdmin, isDirector, isConsultant, user } =
    useAuthContext();

  return {
    isLoading,
    isAuthenticated,
    temAcesso: isStaff,
    podeConfigurar: isAdmin || isDirector,
    souConsultora: isConsultant,
    userId: user?.id ?? null,
  };
}
