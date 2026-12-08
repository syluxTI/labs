import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export type SalusAppRole = "student" | "admin";

// Mirrors useMaestroRole: read shared.user_roles_v2 scoped to product='salus';
// if no row exists, call salus.ensure_user_role() which self-heals the
// (entitlement exists, role row missing) state and returns the freshly
// provisioned 'student' role. Failures of the RPC are swallowed and treated
// as "no role" to avoid hard-locking the page.
export function useSalusRole() {
  const { user } = useAuthContext();

  const { data: role, isLoading } = useQuery({
    queryKey: ["salus-role", user?.id],
    queryFn: async (): Promise<SalusAppRole | null> => {
      if (!user) return null;

      const { data, error } = await supabase
        .schema("shared" as never)
        .from("user_roles_v2" as never)
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "salus")
        .maybeSingle();

      if (error) throw error;
      const row = data as { role?: string } | null;
      if (row?.role === "admin") return "admin";
      if (row?.role === "client") return "student";

      try {
        const { data: healed, error: rpcErr } = await supabase
          .schema("salus" as never)
          .rpc("ensure_user_role" as never);
        if (rpcErr) return null;
        return (healed as SalusAppRole | null) ?? null;
      } catch {
        return null;
      }
    },
    enabled: !!user,
  });

  return {
    role: role ?? null,
    isLoading,
    isSalusAdmin: role === "admin",
    isSalusStudent: role === "student",
    hasSalusAccess: role !== null,
  };
}
