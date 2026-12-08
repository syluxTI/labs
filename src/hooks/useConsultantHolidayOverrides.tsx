import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface ConsultantHolidayOverride {
  id: string;
  consultant_id: string;
  override_date: string;
  created_by: string | null;
  created_at: string;
}

const TABLE = "consultant_holiday_overrides";
const QUERY_ROOT = "consultant-holiday-overrides";

export function useConsultantHolidayOverridesRange(
  startDate: string | null,
  endDate: string | null,
  consultantIds?: string[],
) {
  const idsKey = consultantIds && consultantIds.length > 0 ? [...consultantIds].sort() : null;
  return useQuery({
    queryKey: [QUERY_ROOT, "range", startDate, endDate, idsKey],
    enabled: !!startDate && !!endDate,
    staleTime: 30_000,
    queryFn: async (): Promise<ConsultantHolidayOverride[]> => {
      if (!startDate || !endDate) return [];
      const client = supabase as any;
      let q = client
        .from(TABLE)
        .select("*")
        .gte("override_date", startDate)
        .lte("override_date", endDate);
      if (consultantIds && consultantIds.length > 0) {
        q = q.in("consultant_id", consultantIds);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as ConsultantHolidayOverride[];
    },
  });
}

function invalidate(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: [QUERY_ROOT] });
  qc.invalidateQueries({ queryKey: ["all-consultant-holiday-overrides"] });
}

export function useCreateHolidayOverride() {
  const { user } = useAuthContext();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (overrideDate: string): Promise<ConsultantHolidayOverride> => {
      if (!user?.id) throw new Error("Você precisa estar autenticado");
      const client = supabase as any;
      const { data, error } = await client
        .from(TABLE)
        .insert({
          consultant_id: user.id,
          override_date: overrideDate,
          created_by: user.id,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as ConsultantHolidayOverride;
    },
    onSuccess: () => {
      invalidate(qc);
      toast.success("Feriado liberado para agendamento");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Não foi possível liberar o feriado");
    },
  });
}

export function useDeleteHolidayOverride() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<string> => {
      const client = supabase as any;
      const { error } = await client.from(TABLE).delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      invalidate(qc);
      toast.success("Feriado bloqueado novamente");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Não foi possível bloquear o feriado");
    },
  });
}
