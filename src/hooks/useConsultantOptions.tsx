import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ConsultantOption {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_active: boolean;
}

interface UseConsultantOptionsOpts {
  enabled?: boolean;
  // Por padrão lista só consultores ativos. O inbox usa `includeInactive: true`
  // para o CS poder adicionar ex-consultores ao chat se necessário.
  includeInactive?: boolean;
  // Contexto CORE: filtra por `is_active_core` em vez de `is_active`. O CORE e o
  // Vanguard têm switches de disponibilidade independentes — um consultor pode
  // estar desativado no Vanguard (is_active=false) mas visível no CORE, e
  // vice-versa. Os seletores do Vanguard mantêm o padrão (is_active).
  forCore?: boolean;
}

// Lista consultores para seletores (bloquear horário, convidar para cronograma,
// adicionar ao chat, etc.). Exclui contas de teste
// (.teste@vanguard.com.br / .test@vanguard.com.br).
export function useConsultantOptions(
  enabledOrOpts: boolean | UseConsultantOptionsOpts = true,
) {
  const opts: UseConsultantOptionsOpts =
    typeof enabledOrOpts === "boolean" ? { enabled: enabledOrOpts } : enabledOrOpts;
  const enabled = opts.enabled ?? true;
  const includeInactive = opts.includeInactive ?? false;
  const forCore = opts.forCore ?? false;

  return useQuery({
    queryKey: ["consultant-options", { includeInactive, forCore }],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ConsultantOption[]> => {
      const { data: roles, error: rolesError } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("product", "vanguard")
        .eq("role", "consultant");
      if (rolesError) throw rolesError;
      const ids = (roles || []).map((r) => r.user_id);
      if (ids.length === 0) return [];
      let query = supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url, is_active, is_active_core")
        .in("id", ids);
      // CORE filtra por `is_active_core`; o Vanguard (padrão) por `is_active`.
      if (forCore) query = query.eq("is_active_core", true);
      else if (!includeInactive) query = query.eq("is_active", true);
      const { data, error } = await query;
      if (error) throw error;
      return ((data || []) as any[])
        .filter(
          (c) =>
            !c.email?.endsWith(".teste@vanguard.com.br") &&
            !c.email?.endsWith(".test@vanguard.com.br"),
        )
        .map((c) => ({
          id: c.id,
          full_name: c.full_name ?? "",
          avatar_url: c.avatar_url ?? null,
          is_active: !!c.is_active,
        }));
    },
  });
}
