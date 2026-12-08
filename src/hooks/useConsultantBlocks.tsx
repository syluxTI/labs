import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface ConsultantBlockedTime {
  id: string;
  consultant_id: string;
  block_date: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  product: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConsultantBlockInput {
  consultant_id: string;
  block_date: string; // yyyy-MM-dd
  start_time: string; // HH:mm or HH:mm:ss
  end_time: string;
  reason?: string | null;
}

// Tabela unificada de bloqueios (shared) — um bloqueio criado em qualquer
// produto fecha o slot em todos os motores (disponibilidade é global), mas a
// AGENDA de cada produto exibe só os bloqueios criados nele (`product`).
const TABLE = "consultant_blocked_times";
const PRODUCT = "vanguard";
const QUERY_ROOT = "consultant-blocks";

export function useConsultantBlocksRange(
  startDate: string | null,
  endDate: string | null,
  consultantIds?: string[],
) {
  const idsKey = consultantIds && consultantIds.length > 0 ? [...consultantIds].sort() : null;
  return useQuery({
    queryKey: [QUERY_ROOT, "range", startDate, endDate, idsKey],
    enabled: !!startDate && !!endDate,
    staleTime: 30_000,
    queryFn: async (): Promise<ConsultantBlockedTime[]> => {
      if (!startDate || !endDate) return [];
      const client = supabase as any;
      let q = client
        .schema("shared")
        .from(TABLE)
        .select("*")
        .eq("product", PRODUCT)
        .gte("block_date", startDate)
        .lte("block_date", endDate)
        .order("block_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (consultantIds && consultantIds.length > 0) {
        q = q.in("consultant_id", consultantIds);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as ConsultantBlockedTime[];
    },
  });
}

function invalidateAvailability(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: [QUERY_ROOT] });
  qc.invalidateQueries({ queryKey: ["all-consultant-blocks"] });
  qc.invalidateQueries({ queryKey: ["all-consultant-sessions"] });
}

export function useCreateConsultantBlocks() {
  const { user } = useAuthContext();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (inputs: ConsultantBlockInput[]): Promise<number> => {
      if (!user?.id) throw new Error("Você precisa estar autenticado");
      if (!inputs.length) return 0;
      const client = supabase as any;
      const payload = inputs.map((input) => ({
        consultant_id: input.consultant_id,
        block_date: input.block_date,
        start_time: input.start_time,
        end_time: input.end_time,
        reason: input.reason ?? null,
        product: PRODUCT,
        created_by: user.id,
      }));
      const { data, error } = await client.schema("shared").from(TABLE).insert(payload).select("id");
      if (error) throw error;
      return (data || []).length;
    },
    onSuccess: (count) => {
      invalidateAvailability(qc);
      toast.success(count > 1 ? `${count} horários bloqueados` : "Horário bloqueado");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Não foi possível bloquear o horário");
    },
  });
}

export function useDeleteConsultantBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<string> => {
      const client = supabase as any;
      const { error } = await client.schema("shared").from(TABLE).delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      invalidateAvailability(qc);
      toast.success("Bloqueio removido");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Não foi possível remover o bloqueio");
    },
  });
}
