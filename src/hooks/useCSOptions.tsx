import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface CSOption {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_active: boolean;
}

interface UseCSOptionsOpts {
  enabled?: boolean;
  includeInactive?: boolean;
  // Contexto CORE: filtra por `is_active_core` em vez de `is_active`. O CORE e o
  // Vanguard têm switches de disponibilidade independentes — um CS pode estar
  // ativo no Vanguard (is_active=true) mas oculto no CORE (is_active_core=false),
  // e vice-versa. Os seletores do Vanguard mantêm o padrão (is_active).
  forCore?: boolean;
}

/**
 * Mirror de `useConsultantOptions` mas filtrando por `role = 'cs'`.
 * Usado pelo `CoreVincularStaffDialog`, `LiberarCoreDialog` e forms de
 * Cadastros do CORE.
 */
export function useCSOptions(
  enabledOrOpts: boolean | UseCSOptionsOpts = true,
) {
  const opts: UseCSOptionsOpts =
    typeof enabledOrOpts === "boolean" ? { enabled: enabledOrOpts } : enabledOrOpts;
  const enabled = opts.enabled ?? true;
  const includeInactive = opts.includeInactive ?? false;
  const forCore = opts.forCore ?? false;

  return useQuery({
    queryKey: ["cs-options", { includeInactive, forCore }] as const,
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<CSOption[]> => {
      const { data: roles, error: rolesError } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("product", "vanguard")
        .eq("role", "cs");
      if (rolesError) throw rolesError;
      const ids = (roles ?? []).map((r) => r.user_id);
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

      return ((data ?? []) as Array<{
        id: string;
        full_name: string | null;
        email: string | null;
        avatar_url: string | null;
        is_active: boolean | null;
      }>).map((c) => ({
        id: c.id,
        full_name: c.full_name ?? "",
        avatar_url: c.avatar_url ?? null,
        is_active: c.is_active ?? true,
      }));
    },
  });
}
