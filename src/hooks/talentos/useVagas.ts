import { repetirConsulta } from "@/lib/talentos/consulta";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { talentosClient } from "@/integrations/supabase/talentos-client";
import { toast } from "sonner";
import type {
  TalentosStatusVaga,
  TalentosVaga,
  TalentosVagaCalculada,
} from "@/integrations/supabase/talentos-types";
import { STATUS_EM_ANDAMENTO } from "@/lib/talentos/prazos";

export const CHAVE_VAGAS = ["talentos", "vagas"] as const;

export interface FiltroDeVagas {
  status?: TalentosStatusVaga[];
  consultoraId?: string;
  busca?: string;
  apenasEmAndamento?: boolean;
}

export function useVagas(filtro: FiltroDeVagas = {}) {
  return useQuery({
    queryKey: [...CHAVE_VAGAS, filtro],
    queryFn: async (): Promise<TalentosVagaCalculada[]> => {
      let consulta = talentosClient
        .from("vw_vagas")
        .select("*")
        .order("data_abertura", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });

      const status = filtro.apenasEmAndamento ? STATUS_EM_ANDAMENTO : filtro.status;
      if (status && status.length > 0) consulta = consulta.in("status", status);
      if (filtro.consultoraId) consulta = consulta.eq("consultora_id", filtro.consultoraId);

      const { data, error } = await consulta;
      if (error) throw error;

      const linhas = data ?? [];
      const termo = filtro.busca?.trim().toLowerCase();
      if (!termo) return linhas;
      return linhas.filter((v) =>
        [v.codigo, v.cargo, v.cliente_nome, v.consultora_nome, v.familia_nome]
          .filter(Boolean)
          .some((campo) => String(campo).toLowerCase().includes(termo)),
      );
    },
    retry: repetirConsulta,
    staleTime: 60 * 1000,
  });
}

export function useVaga(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_VAGAS, "uma", id],
    enabled: Boolean(id),
    retry: repetirConsulta,
    queryFn: async (): Promise<TalentosVagaCalculada | null> => {
      const { data, error } = await talentosClient
        .from("vw_vagas")
        .select("*")
        .eq("id", id as string)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });
}

export function useSalvarVaga() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vaga: Partial<TalentosVaga>) => {
      if (vaga.id) {
        const { id, ...resto } = vaga;
        const { error } = await talentosClient.from("vagas").update(resto).eq("id", id);
        if (error) throw error;
        return id;
      }
      const { data, error } = await talentosClient
        .from("vagas")
        .insert(vaga as TalentosVaga)
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_VAGAS });
      queryClient.invalidateQueries({ queryKey: ["talentos", "painel"] });
      toast.success("Vaga salva");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function useExcluirVaga() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await talentosClient.from("vagas").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_VAGAS });
      queryClient.invalidateQueries({ queryKey: ["talentos", "painel"] });
      toast.success("Vaga excluída");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}
