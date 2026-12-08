import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

// Lists the products available *through a given company*, via the
// get_company_products RPC. Fase 2 TI-390: são os entitlements ativos DA
// empresa (shared.company_entitlements); a RPC só responde para membros da
// empresa (users_companies) ou staff interno. Filters what the /produtos grid
// shows for the active company and, via useEffectiveProductAccess, alimenta
// os gates de entrada dos produtos (todo membro herda os produtos da
// empresa).
export function useCompanyProducts(companyId: string | null | undefined) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["company-products", user?.id, companyId],
    queryFn: async (): Promise<string[]> => {
      if (!user || !companyId) return [];

      const { data, error } = await supabase.rpc("get_company_products", {
        p_company_id: companyId,
      });

      if (error) throw error;

      return (data ?? []) as string[];
    },
    enabled: !!user && !!companyId,
    staleTime: 5 * 60 * 1000,
  });
}
