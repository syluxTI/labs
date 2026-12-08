import { useCallback } from "react";
import { useAuth } from "./useAuth";
import { useUserCompanies, type UserCompany } from "./useUserCompanies";
import { setActiveCompanyId, useActiveCompanyId } from "@/lib/activeCompany";

export interface UseActiveCompanyResult {
  /** Companies the current user belongs to. */
  companies: UserCompany[];
  /** Resolved active company id (persisted pick, or the only company). */
  activeCompanyId: string | null;
  /** Resolved active company object, or null. */
  activeCompany: UserCompany | null;
  /** True when the user must pick: more than one company and no valid pick yet. */
  needsSelection: boolean;
  isLoading: boolean;
  /** Persist the active company for this user (reactive across the app). */
  select: (companyId: string) => void;
}

// Consumer-facing API around the localStorage active-company store. Auto-
// resolves an active company on entry: the user's saved pick if still valid,
// senão a primeira empresa da lista (que useUserCompanies já ordena com a
// empresa primária à frente). Sem isso, um usuário multi-empresa que ainda não
// escolheu ficava com activeCompanyId=null e o grid de /produtos exibia TODOS
// os produtos sem escopo. A stored pick that no longer matches a current
// membership (e.g. the user was removed from that company) is treated as unset.
export function useActiveCompany(): UseActiveCompanyResult {
  const { user, loading: authLoading } = useAuth();
  const { data: companies = [], isLoading: companiesLoading } = useUserCompanies();
  const storedId = useActiveCompanyId(user?.id);
  // authLoading cobre a janela em que esta instancia de useAuth ainda nao
  // resolveu o user (logo storedId vem null e cairiamos na primaria). Sem isto,
  // activeCompanyId resolveria para companies[0] com isLoading=false por um
  // instante — o que faz o Core redirecionar pro engajamento da primaria.
  const isLoading = authLoading || companiesLoading;

  const validStoredId =
    storedId && companies.some((c) => c.id === storedId) ? storedId : null;
  const activeCompanyId =
    validStoredId ?? (companies.length > 0 ? companies[0].id : null);

  const activeCompany =
    companies.find((c) => c.id === activeCompanyId) ?? null;

  // Com a auto-seleção acima isto é sempre false na prática (sempre há uma
  // empresa resolvida quando companies.length > 0); mantido para consumidores
  // que queiram, no futuro, optar por um gate de seleção explícito.
  const needsSelection = !isLoading && companies.length > 1 && !activeCompanyId;

  const select = useCallback(
    (companyId: string) => {
      if (user?.id) setActiveCompanyId(user.id, companyId);
    },
    [user?.id],
  );

  return {
    companies,
    activeCompanyId,
    activeCompany,
    needsSelection,
    isLoading,
    select,
  };
}
