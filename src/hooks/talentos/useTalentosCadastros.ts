import { repetirConsulta } from "@/lib/talentos/consulta";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { talentosClient } from "@/integrations/supabase/talentos-client";
import { toast } from "sonner";
import type {
  TalentosConsultora,
  TalentosFamiliaCargo,
  TalentosLista,
  TalentosParametro,
  TalentosTipoLista,
} from "@/integrations/supabase/talentos-types";

export const CHAVE_FAMILIAS = ["talentos", "familias"] as const;
export const CHAVE_CONSULTORAS = ["talentos", "consultoras"] as const;
export const CHAVE_LISTAS = ["talentos", "listas"] as const;
export const CHAVE_PARAMETROS = ["talentos", "parametros"] as const;

export function useFamiliasCargo(apenasAtivas = true) {
  return useQuery({
    queryKey: [...CHAVE_FAMILIAS, { apenasAtivas }],
    queryFn: async (): Promise<TalentosFamiliaCargo[]> => {
      let consulta = talentosClient.from("familias_cargo").select("*").order("ordem");
      if (apenasAtivas) consulta = consulta.eq("ativa", true);
      const { data, error } = await consulta;
      if (error) throw error;
      return data ?? [];
    },
    retry: repetirConsulta,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSalvarFamilia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (familia: Partial<TalentosFamiliaCargo>) => {
      const soma =
        (familia.peso_comportamental ?? 0) +
        (familia.peso_fit_cultural ?? 0) +
        (familia.peso_tecnica ?? 0);
      if (soma !== 100) {
        throw new Error("Os três pesos precisam somar 100.");
      }
      if (familia.id) {
        const { error } = await talentosClient
          .from("familias_cargo")
          .update(familia)
          .eq("id", familia.id);
        if (error) throw error;
        return familia.id;
      }
      const { data, error } = await talentosClient
        .from("familias_cargo")
        .insert(familia as TalentosFamiliaCargo)
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_FAMILIAS });
      toast.success("Família de cargo salva");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function useConsultoras(apenasAtivas = true) {
  return useQuery({
    queryKey: [...CHAVE_CONSULTORAS, { apenasAtivas }],
    queryFn: async (): Promise<TalentosConsultora[]> => {
      let consulta = talentosClient.from("consultoras").select("*").order("nome");
      if (apenasAtivas) consulta = consulta.eq("ativa", true);
      const { data, error } = await consulta;
      if (error) throw error;
      return data ?? [];
    },
    retry: repetirConsulta,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSalvarConsultora() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (consultora: Partial<TalentosConsultora>) => {
      if (consultora.id) {
        const { error } = await talentosClient
          .from("consultoras")
          .update(consultora)
          .eq("id", consultora.id);
        if (error) throw error;
        return consultora.id;
      }
      const { data, error } = await talentosClient
        .from("consultoras")
        .insert(consultora as TalentosConsultora)
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_CONSULTORAS });
      toast.success("Consultora salva");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function useListas(tipo?: TalentosTipoLista) {
  return useQuery({
    queryKey: [...CHAVE_LISTAS, tipo ?? "todas"],
    queryFn: async (): Promise<TalentosLista[]> => {
      let consulta = talentosClient
        .from("listas")
        .select("*")
        .eq("ativa", true)
        .order("tipo")
        .order("ordem");
      if (tipo) consulta = consulta.eq("tipo", tipo);
      const { data, error } = await consulta;
      if (error) throw error;
      return data ?? [];
    },
    retry: repetirConsulta,
    staleTime: 5 * 60 * 1000,
  });
}

export function useValoresDaLista(tipo: TalentosTipoLista): string[] {
  const { data } = useListas(tipo);
  return (data ?? []).map((l) => l.valor);
}

export function useSalvarItemDeLista() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (item: Partial<TalentosLista>) => {
      if (item.id) {
        const { error } = await talentosClient.from("listas").update(item).eq("id", item.id);
        if (error) throw error;
        return item.id;
      }
      const { data, error } = await talentosClient
        .from("listas")
        .insert(item as TalentosLista)
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_LISTAS });
      toast.success("Lista atualizada");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function useParametros() {
  return useQuery({
    queryKey: CHAVE_PARAMETROS,
    queryFn: async (): Promise<Record<string, TalentosParametro>> => {
      const { data, error } = await talentosClient.from("parametros").select("*").order("chave");
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((p) => [p.chave, p]));
    },
    retry: repetirConsulta,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSalvarParametro() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ chave, valor }: { chave: string; valor: unknown }) => {
      const { error } = await talentosClient
        .from("parametros")
        .update({ valor })
        .eq("chave", chave);
      if (error) throw error;
      return chave;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_PARAMETROS });
      toast.success("Parâmetro salvo");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}
