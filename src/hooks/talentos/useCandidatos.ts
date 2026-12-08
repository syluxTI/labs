import { repetirConsulta } from "@/lib/talentos/consulta";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { talentosClient } from "@/integrations/supabase/talentos-client";
import { toast } from "sonner";
import type {
  TalentosCandidato,
  TalentosCandidatoCalculado,
  TalentosEtapaCandidato,
  TalentosParecer,
} from "@/integrations/supabase/talentos-types";

export const CHAVE_CANDIDATOS = ["talentos", "candidatos"] as const;
export const CHAVE_PARECERES = ["talentos", "pareceres"] as const;

export interface FiltroDeCandidatos {
  vagaId?: string;
  etapa?: TalentosEtapaCandidato[];
  fonte?: string;
  busca?: string;
  apenasBanco?: boolean;
}

export function useCandidatos(filtro: FiltroDeCandidatos = {}) {
  return useQuery({
    queryKey: [...CHAVE_CANDIDATOS, filtro],
    queryFn: async (): Promise<TalentosCandidatoCalculado[]> => {
      let consulta = talentosClient
        .from("vw_candidatos")
        .select("*")
        .order("data_entrada", { ascending: false });

      if (filtro.vagaId) consulta = consulta.eq("vaga_id", filtro.vagaId);
      if (filtro.etapa && filtro.etapa.length > 0) consulta = consulta.in("etapa", filtro.etapa);
      if (filtro.fonte) consulta = consulta.eq("fonte", filtro.fonte);
      if (filtro.apenasBanco) consulta = consulta.eq("no_banco_de_talentos", true);

      const { data, error } = await consulta;
      if (error) throw error;

      const linhas = data ?? [];
      const termo = filtro.busca?.trim().toLowerCase();
      if (!termo) return linhas;
      return linhas.filter((c) =>
        [c.nome, c.email, c.vaga_cargo, c.cliente_nome, c.fonte]
          .filter(Boolean)
          .some((campo) => String(campo).toLowerCase().includes(termo)),
      );
    },
    retry: repetirConsulta,
    staleTime: 60 * 1000,
  });
}

export function useCandidato(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_CANDIDATOS, "um", id],
    enabled: Boolean(id),
    retry: repetirConsulta,
    queryFn: async (): Promise<TalentosCandidatoCalculado | null> => {
      const { data, error } = await talentosClient
        .from("vw_candidatos")
        .select("*")
        .eq("id", id as string)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });
}

export function useSalvarCandidato() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (candidato: Partial<TalentosCandidato>) => {
      if (candidato.id) {
        const { id, aprovado_tres_pilares: _calculado, ...resto } = candidato;
        const { error } = await talentosClient.from("candidatos").update(resto).eq("id", id);
        if (error) throw error;
        return id;
      }
      const { aprovado_tres_pilares: _ignorado, ...novo } = candidato;
      const { data, error } = await talentosClient
        .from("candidatos")
        .insert(novo as TalentosCandidato)
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_CANDIDATOS });
      queryClient.invalidateQueries({ queryKey: ["talentos", "vagas"] });
      queryClient.invalidateQueries({ queryKey: ["talentos", "painel"] });
      toast.success("Candidato salvo");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function useExcluirCandidato() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await talentosClient.from("candidatos").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_CANDIDATOS });
      toast.success("Candidato excluído");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function useParecer(candidatoId: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_PARECERES, candidatoId],
    enabled: Boolean(candidatoId),
    retry: repetirConsulta,
    queryFn: async (): Promise<TalentosParecer | null> => {
      const { data, error } = await talentosClient
        .from("pareceres")
        .select("*")
        .eq("candidato_id", candidatoId as string)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });
}

export function useSalvarParecer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (parecer: Partial<TalentosParecer> & { candidato_id: string }) => {
      const { data, error } = await talentosClient
        .from("pareceres")
        .upsert(parecer as TalentosParecer, { onConflict: "candidato_id" })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (_id, variaveis) => {
      queryClient.invalidateQueries({ queryKey: [...CHAVE_PARECERES, variaveis.candidato_id] });
      queryClient.invalidateQueries({ queryKey: CHAVE_CANDIDATOS });
      toast.success("Parecer salvo");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}
