import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { Consultant } from "./useConsulting";

/**
 * Fetches the consultant assigned to this company from the most recent devolutiva session.
 * This is the consultant the client must schedule all KR follow-up meetings with.
 */
export function useAssignedConsultant() {
  const { company } = useAuthContext();

  const query = useQuery({
    queryKey: ["assigned-consultant", company?.id],
    queryFn: async (): Promise<{ consultantId: string; consultant: Consultant } | null> => {
      if (!company?.id) return null;

      const { data, error } = await supabase
        .from("consulting_sessions")
        .select(`
          consultant_id,
          consultant:profiles!consulting_sessions_consultant_id_fkey(id, full_name, email, phone, avatar_url, bio, specialties, is_active)
        `)
        .eq("company_id", company.id)
        .eq("session_type", "devolutiva")
        .in("status", ["scheduled", "confirmed", "completed"])
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data?.consultant_id || !data?.consultant) return null;

      return {
        consultantId: data.consultant_id,
        consultant: data.consultant as unknown as Consultant,
      };
    },
    enabled: !!company?.id,
  });

  return {
    consultantId: query.data?.consultantId ?? null,
    consultant: query.data?.consultant ?? null,
    isLoading: query.isLoading,
  };
}
