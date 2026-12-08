import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

// Empresa de teste usada quando o admin entra no Modo Cliente do Match.
// É a Tech Distribuidora — perfil já está publicado e tem dados de exemplo
// (vide migration 20260501020000_match_vanguard_seed_tech_distribuidora.sql).
const PREVIEW_COMPANY_ID = "c0000000-0000-0000-0000-000000000001";

export interface EffectiveMatchCompany {
  id: string | null;
  name: string;
  isPreview: boolean;
}

// Resolve a empresa que o cliente "está vendo" no Match.
// - Admin em rota /match/admin/* → empresa real do admin.
// - Admin em /match (modo cliente) → Tech Distribuidora (preview).
// - Não-admin → empresa real.
export function useMatchClientCompany(): EffectiveMatchCompany {
  const { isAdmin, company } = useAuthContext();
  const location = useLocation();
  const isClientView = !location.pathname.startsWith("/match/admin");

  const usePreview = isAdmin && isClientView;

  const { data: previewName } = useQuery({
    enabled: usePreview,
    queryKey: ["match-preview-company-name", PREVIEW_COMPANY_ID],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("name")
        .eq("id", PREVIEW_COMPANY_ID)
        .maybeSingle();
      return (data?.name as string | null) ?? "Tech Distribuidora";
    },
    staleTime: 60 * 60_000,
  });

  if (usePreview) {
    return {
      id: PREVIEW_COMPANY_ID,
      name: previewName ?? "Tech Distribuidora",
      isPreview: true,
    };
  }
  return {
    id: (company as any)?.id ?? null,
    name: (company as any)?.name ?? "Sua empresa",
    isPreview: false,
  };
}
