import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface CompanyListItem {
  id: string;
  name: string;
  trading_name: string | null;
  cnpj: string | null;
  journey_status: string | null;
}

/**
 * Lista enxuta de empresas para pickers de CS/admin (ex.: marcar reunião pela
 * Agenda). Retorna apenas os campos necessários para busca/identificação.
 */
export function useCompaniesList() {
  return useQuery({
    queryKey: ["companies-list"],
    queryFn: async (): Promise<CompanyListItem[]> => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, name, trading_name, cnpj, journey_status")
        .order("name", { ascending: true });

      if (error) throw error;
      return (data || []) as CompanyListItem[];
    },
  });
}
