import { repetirConsulta } from "@/lib/talentos/consulta";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { talentosClient } from "@/integrations/supabase/talentos-client";
import { toast } from "sonner";
import type {
  TalentosCheckin,
  TalentosPosContratacao,
  TalentosPosContratacaoCalculada,
} from "@/integrations/supabase/talentos-types";

export const CHAVE_POS = ["talentos", "pos-contratacao"] as const;
export const CHAVE_CHECKINS = ["talentos", "checkins"] as const;

export interface FiltroDePosContratacao {
  consultoraId?: string;
  apenasEmGarantia?: boolean;
  apenasDesligados?: boolean;
  busca?: string;
}

export function usePosContratacao(filtro: FiltroDePosContratacao = {}) {
  return useQuery({
    queryKey: [...CHAVE_POS, filtro],
    queryFn: async (): Promise<TalentosPosContratacaoCalculada[]> => {
      let consulta = talentosClient
        .from("vw_pos_contratacao")
        .select("*")
        .order("data_inicio", { ascending: false });

      if (filtro.consultoraId) consulta = consulta.eq("consultora_id", filtro.consultoraId);
      if (filtro.apenasDesligados) consulta = consulta.eq("ativo", false);

      const { data, error } = await consulta;
      if (error) throw error;

      let linhas = data ?? [];
      if (filtro.apenasEmGarantia) {
        linhas = linhas.filter((p) => !p.garantia_vencida && p.ativo);
      }
      const termo = filtro.busca?.trim().toLowerCase();
      if (!termo) return linhas;
      return linhas.filter((p) =>
        [p.candidato_nome, p.vaga_cargo, p.cliente_nome, p.consultora_nome]
          .filter(Boolean)
          .some((campo) => String(campo).toLowerCase().includes(termo)),
      );
    },
    retry: repetirConsulta,
    staleTime: 60 * 1000,
  });
}

export function useSalvarPosContratacao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (registro: Partial<TalentosPosContratacao>) => {
      if (registro.id) {
        const { id, fim_da_garantia: _calculado, ...resto } = registro;
        const { error } = await talentosClient
          .from("pos_contratacao")
          .update(resto)
          .eq("id", id);
        if (error) throw error;
        return id;
      }
      const { fim_da_garantia: _ignorado, ...novo } = registro;
      const { data, error } = await talentosClient
        .from("pos_contratacao")
        .insert(novo as TalentosPosContratacao)
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_POS });
      queryClient.invalidateQueries({ queryKey: ["talentos", "painel"] });
      toast.success("Pós-contratação salva");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function useCheckins(posContratacaoId: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_CHECKINS, posContratacaoId],
    enabled: Boolean(posContratacaoId),
    retry: repetirConsulta,
    queryFn: async (): Promise<TalentosCheckin[]> => {
      const { data, error } = await talentosClient
        .from("checkins")
        .select("*")
        .eq("pos_contratacao_id", posContratacaoId as string)
        .order("marco");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSalvarCheckin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (checkin: Partial<TalentosCheckin> & { pos_contratacao_id: string }) => {
      const { data, error } = await talentosClient
        .from("checkins")
        .upsert(checkin as TalentosCheckin, { onConflict: "pos_contratacao_id,marco" })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (_id, variaveis) => {
      queryClient.invalidateQueries({
        queryKey: [...CHAVE_CHECKINS, variaveis.pos_contratacao_id],
      });
      queryClient.invalidateQueries({ queryKey: CHAVE_POS });
      queryClient.invalidateQueries({ queryKey: ["talentos", "painel"] });
      toast.success("Check-in registrado");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}
