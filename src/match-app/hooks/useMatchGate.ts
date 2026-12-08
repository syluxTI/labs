import { useEffect, useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useActiveCompany } from "@/hooks/useActiveCompany";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import type { UserCompany } from "@/hooks/useUserCompanies";

// Porta de entrada do PWA: decide o que a pessoa vê.
//
//   signed-out    → tela de login
//   no-access     → nenhuma empresa dela tem o Match liberado
//   no-company    → equipe BRL sem empresa vinculada (o PWA opera por empresa)
//   needs-profile → a empresa ainda não tem perfil no Match (primeiro acesso)
//   ready         → app liberado
//
// O acesso é por EMPRESA: só as empresas do usuário com a liberação do Match
// (get_company_products) contam. Se a empresa ativa não tem o Match mas outra
// tem, o PWA troca para ela — senão a pessoa operaria no Match em nome de uma
// empresa que não paga por ele. A equipe interna (staff) vê todas as empresas.

export type GateStatus =
  | "loading"
  | "signed-out"
  | "no-access"
  | "no-company"
  | "needs-profile"
  | "ready";

export interface MatchGate {
  status: GateStatus;
  /** Empresas do usuário que podem usar o Match (para o seletor). */
  matchCompanies: UserCompany[];
  activeCompanyId: string | null;
  selectCompany: (companyId: string) => void;
}

export function useMatchGate(): MatchGate {
  const { isAuthenticated, isLoading: authLoading, isStaff, user, company } = useAuthContext();
  const { companies, activeCompanyId, select, isLoading: companiesLoading } = useActiveCompany();

  const products = useQueries({
    queries: companies.map((c) => ({
      // Mesma chave do useCompanyProducts: compartilha o cache com o resto do app.
      queryKey: ["company-products", user?.id, c.id],
      queryFn: async (): Promise<string[]> => {
        const { data, error } = await supabase.rpc("get_company_products", {
          p_company_id: c.id,
        });
        if (error) throw error;
        return (data ?? []) as string[];
      },
      enabled: !!user && !isStaff,
      staleTime: 5 * 60 * 1000,
    })),
  });
  const productsLoading = !isStaff && products.some((p) => p.isLoading);

  const matchCompanies = useMemo(
    () =>
      isStaff
        ? companies
        : companies.filter((_, i) => (products[i]?.data ?? []).includes("match")),
    // `products` muda de identidade a cada render; as datas são o que importa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStaff, companies, products.map((p) => p.dataUpdatedAt).join(",")],
  );

  const activeIsMatch = matchCompanies.some((c) => c.id === activeCompanyId);

  useEffect(() => {
    if (authLoading || companiesLoading || productsLoading) return;
    if (!activeIsMatch && matchCompanies.length > 0) {
      select(matchCompanies[0].id);
    } else if (activeIsMatch && activeCompanyId && company && company.id !== activeCompanyId) {
      // Sem escolha salva, o AuthContext usa a empresa principal e o seletor a
      // primeira da lista — podem divergir. Gravar a escolha alinha os dois.
      select(activeCompanyId);
    }
  }, [
    authLoading,
    companiesLoading,
    productsLoading,
    activeIsMatch,
    activeCompanyId,
    company,
    matchCompanies,
    select,
  ]);

  const profile = useMyMatchProfile();

  let status: GateStatus;
  if (authLoading) status = "loading";
  else if (!isAuthenticated) status = "signed-out";
  else if (companiesLoading || productsLoading) status = "loading";
  else if (matchCompanies.length === 0) status = isStaff ? "no-company" : "no-access";
  else if (!activeIsMatch || !company || company.id !== activeCompanyId) status = "loading";
  else if (profile.isLoading) status = "loading";
  else if (!profile.data) status = "needs-profile";
  else status = "ready";

  return { status, matchCompanies, activeCompanyId, selectCompany: select };
}
