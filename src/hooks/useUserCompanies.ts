import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface UserCompany {
  id: string;
  name: string;
  trading_name: string | null;
  cnpj: string | null;
  logo_url: string | null;
  journey_status: string | null;
}

// Lists every company the current user belongs to, from BOTH association
// sources, de-duplicated:
//   1. profiles.company_id — the user's single "primary" company (an FK with no
//      product attached). A client may have a primary company even before any
//      product is granted, so it must show up on its own.
//   2. shared.users_companies — a pertença empresa↔usuário (1 linha por par;
//      desde a Fase 1 da unificação de entitlements não há mais produto na
//      relação — os donos também têm linha aqui, via backfill + trigger).
// The dropdown only disappears when neither source yields a company.
// users_companies é tabela do schema `shared` (acessada via .schema), enquanto
// `profiles`/`companies` resolvem no schema default. RLS escopa toda leitura ao
// usuário atual.
export function useUserCompanies() {
  const { user, loading: authLoading } = useAuth();

  const query = useQuery({
    queryKey: ["user-companies", user?.id],
    queryFn: async (): Promise<UserCompany[]> => {
      if (!user) return [];

      const [
        { data: profileRow, error: profileError },
        { data: memberships, error: membershipsError },
      ] = await Promise.all([
        supabase.from("profiles").select("company_id").eq("id", user.id).maybeSingle(),
        supabase
          .schema("shared")
          .from("users_companies")
          .select("company_id")
          .eq("user_id", user.id),
      ]);

      if (profileError) throw profileError;
      if (membershipsError) throw membershipsError;

      const companyIds = Array.from(
        new Set(
          [
            profileRow?.company_id,
            ...(memberships ?? []).map((m) => m.company_id),
          ].filter(Boolean),
        ),
      );
      if (companyIds.length === 0) return [];

      const { data: companies, error: companiesError } = await supabase
        .from("companies")
        .select("id, name, trading_name, cnpj, logo_url, journey_status")
        .in("id", companyIds)
        .order("name", { ascending: true });

      if (companiesError) throw companiesError;

      // Empresa primária (profiles.company_id) primeiro, o resto por nome. Ela
      // vira o default auto-selecionado (useActiveCompany) e encabeça o
      // dropdown — assim, ao entrar, o usuário já cai escopado na sua empresa
      // principal em vez de ver todos os produtos sem escopo.
      const primaryId = profileRow?.company_id ?? null;
      const ordered = (companies ?? []).slice().sort((a, b) => {
        if (a.id === primaryId) return -1;
        if (b.id === primaryId) return 1;
        return a.name.localeCompare(b.name);
      });

      return ordered as UserCompany[];
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  // Enquanto a sessão ainda resolve (cada useAuth resolve getSession de forma
  // assíncrona e independente), a query fica `enabled: false` e o react-query
  // reporta isLoading=false — o que faria consumidores tratarem "lista vazia"
  // como estado final. Refletimos authLoading no isLoading pra que quem espera a
  // empresa ativa (useActiveCompany/useUserCompany/useCoreRole) só decida depois
  // de auth + dados prontos. Sem isto, há uma janela de corrida em que a empresa
  // ativa resolve nula e o Core redireciona pro engajamento errado.
  return {
    ...query,
    isLoading: authLoading || query.isLoading,
  } as typeof query;
}
