import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { MaestroAppRole } from "@/integrations/supabase/maestro-types";

export function useMaestroRole() {
  const { user } = useAuthContext();

  const { data: role, isLoading } = useQuery({
    queryKey: ['maestro-role', user?.id],
    queryFn: async (): Promise<MaestroAppRole | null> => {
      if (!user) return null;

      // v2 reads: shared.user_roles_v2 scoped to product='maestro'. The legacy
      // 'student' role collapses to 'client' in app_role_v2 (per Phase 2
      // map_legacy_maestro_role); map it back here so consumers keep seeing
      // the public MaestroAppRole vocabulary.
      const { data, error } = await supabase
        .schema('shared')
        .from('user_roles_v2')
        .select('role')
        .eq('user_id', user.id)
        .eq('product', 'maestro')
        .maybeSingle();

      if (error) throw error;
      if (data?.role === 'admin') return 'admin';
      if (data?.role === 'client') return 'student';

      // Self-heal: user has no maestro role yet. If they have an active
      // entitlement for 'maestro', the RPC provisions the default 'student'
      // row in maestro.user_roles (forward triggers mirror into v2) and
      // returns it; otherwise returns null. Repairs the state where
      // enrollment partially succeeded (entitlement written but user_roles
      // upsert silently failed) and prevents /maestro ⇄ /produtos loops.
      // Failures of the RPC itself are swallowed — fall back to "no role".
      try {
        const { data: healed, error: rpcErr } = await maestroClient.rpc(
          'ensure_user_role' as never,
        );
        if (rpcErr) return null;
        return (healed as MaestroAppRole | null) ?? null;
      } catch {
        return null;
      }
    },
    enabled: !!user,
  });

  return {
    role: role ?? null,
    isLoading,
    isMaestroAdmin: role === 'admin',
    isMaestroStudent: role === 'student',
    hasMaestroAccess: role !== null,
  };
}
