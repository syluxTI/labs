import { useQueries } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

// Produtos disponíveis através de CADA empresa da lista, via a mesma RPC
// get_company_products de useCompanyProducts (inclusive a MESMA queryKey, pra
// compartilhar cache com o grid de /produtos). Usado pelos cards de
// /selecionar-empresa, onde precisamos dos produtos de todas as empresas do
// usuário de uma vez — não só da ativa.
export function useProductsByCompany(companyIds: string[]): {
  productsByCompany: Record<string, string[]>;
  isLoading: boolean;
} {
  const { user } = useAuth();

  const results = useQueries({
    queries: companyIds.map((companyId) => ({
      queryKey: ["company-products", user?.id, companyId],
      queryFn: async (): Promise<string[]> => {
        const { data, error } = await supabase.rpc("get_company_products", {
          p_company_id: companyId,
        });
        if (error) throw error;
        return (data ?? []) as string[];
      },
      enabled: !!user && !!companyId,
      staleTime: 5 * 60 * 1000,
    })),
  });

  const productsByCompany: Record<string, string[]> = {};
  companyIds.forEach((companyId, i) => {
    productsByCompany[companyId] = results[i]?.data ?? [];
  });

  return {
    productsByCompany,
    isLoading: results.some((r) => r.isLoading),
  };
}
