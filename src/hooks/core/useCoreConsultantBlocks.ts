import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuthContext } from "@/contexts/AuthContext";

export interface CoreConsultantBlockedTime {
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

const sharedClient = () => (supabase as any).schema("shared");

const PRODUCT = "core";

/**
 * Mirror de `useConsultantBlocks` para o portal core. Desde a unificação em
 * `shared.consultant_blocked_times` (migration 20260707150000), um bloqueio
 * criado aqui fecha o slot em TODOS os produtos (disponibilidade é global),
 * mas a agenda do core exibe só bloqueios com `product='core'`.
 */
export function useCoreConsultantBlocksRange(
  fromDate: string,
  untilDate: string,
  consultantIds?: string[],
) {
  return useQuery({
    queryKey: [
      "core",
      "consultant_blocked_times",
      fromDate,
      untilDate,
      consultantIds?.join(",") ?? "all",
    ] as const,
    queryFn: async (): Promise<CoreConsultantBlockedTime[]> => {
      let q = sharedClient()
        .from("consultant_blocked_times")
        .select("*")
        .eq("product", PRODUCT)
        .gte("block_date", fromDate)
        .lte("block_date", untilDate)
        .order("block_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (consultantIds && consultantIds.length > 0) {
        q = q.in("consultant_id", consultantIds);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as CoreConsultantBlockedTime[];
    },
  });
}

interface CreateCoreBlockInput {
  /** consultant_ids alvos do bloqueio. Se vazio, usa o caller. */
  consultant_ids: string[];
  block_date: string;     // YYYY-MM-DD
  start_time: string;     // HH:MM[:SS]
  end_time: string;       // HH:MM[:SS]
  reason: string | null;
}

export function useCreateCoreConsultantBlock() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (input: CreateCoreBlockInput) => {
      if (!user?.id) throw new Error("Não autenticado.");
      const targets = input.consultant_ids.length > 0
        ? input.consultant_ids
        : [user.id];
      const rows = targets.map((cid) => ({
        consultant_id: cid,
        block_date: input.block_date,
        start_time: input.start_time,
        end_time: input.end_time,
        reason: input.reason,
        product: PRODUCT,
        created_by: user.id,
      }));
      const { data, error } = await sharedClient()
        .from("consultant_blocked_times")
        .insert(rows)
        .select();
      if (error) throw error;
      return data ?? [];
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "consultant_blocked_times"] });
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      toast({
        title: "Horário bloqueado",
        description: "Esse slot fica indisponível em todos os produtos.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao bloquear",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

export function useDeleteCoreConsultantBlock() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (blockId: string) => {
      const { error } = await sharedClient()
        .from("consultant_blocked_times")
        .delete()
        .eq("id", blockId);
      if (error) throw error;
      return blockId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "consultant_blocked_times"] });
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      toast({ title: "Bloqueio removido" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao remover bloqueio",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
