import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { MatchTag, MatchIndustry } from "@/components/match/types";
import {
  TAGS_CATALOG_KEY,
  INDUSTRIES_CATALOG_KEY,
  PROFILES_KEY,
  PROFILE_BY_COMPANY_KEY,
  MY_PROFILE_KEY,
} from "./match-helpers";

// =========================================================================
// Catálogo de tags (admin/cs/consultor)
// =========================================================================

export function useMatchTagsCatalog() {
  return useQuery({
    queryKey: TAGS_CATALOG_KEY,
    queryFn: async (): Promise<MatchTag[]> => {
      const { data, error } = await (matchClient as any)
        .from("tags")
        .select("id, name, name_normalized")
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as MatchTag[];
    },
  });
}

/**
 * Cria uma tag nova no catálogo. Se já existir (UNIQUE em name_normalized),
 * retorna a existente em vez de propagar o erro.
 */
export function useCreateMatchTag() {
  const qc = useQueryClient();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (rawName: string): Promise<MatchTag> => {
      const name = rawName.trim();
      const name_normalized = name.toLowerCase();
      if (!name_normalized) throw new Error("Tag vazia");

      const { data, error } = await (matchClient as any)
        .from("tags")
        .insert({ name, name_normalized, created_by: user?.id ?? null })
        .select("id, name, name_normalized")
        .single();

      // 23505 = unique_violation → tag já existe, busca e retorna.
      if (error && (error.code === "23505" || /duplicate key/i.test(error.message))) {
        const { data: existing, error: fetchErr } = await (matchClient as any)
          .from("tags")
          .select("id, name, name_normalized")
          .eq("name_normalized", name_normalized)
          .single();
        if (fetchErr) throw fetchErr;
        return existing as MatchTag;
      }
      if (error) throw error;
      return data as MatchTag;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TAGS_CATALOG_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao criar tag"),
  });
}

// =========================================================================
// Catálogo de indústrias (admin/cs/consultor)
// =========================================================================

export function useMatchIndustriesCatalog() {
  return useQuery({
    queryKey: INDUSTRIES_CATALOG_KEY,
    queryFn: async (): Promise<MatchIndustry[]> => {
      const { data, error } = await (matchClient as any)
        .from("industries")
        .select("id, name, name_normalized")
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as MatchIndustry[];
    },
  });
}

/**
 * Cria uma indústria nova no catálogo. Se já existir (UNIQUE em name_normalized),
 * retorna a existente em vez de propagar o erro.
 */
export function useCreateMatchIndustry() {
  const qc = useQueryClient();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (rawName: string): Promise<MatchIndustry> => {
      const name = rawName.trim();
      const name_normalized = name.toLowerCase();
      if (!name_normalized) throw new Error("Indústria vazia");

      const { data, error } = await (matchClient as any)
        .from("industries")
        .insert({ name, name_normalized, created_by: user?.id ?? null })
        .select("id, name, name_normalized")
        .single();

      // 23505 = unique_violation → indústria já existe, busca e retorna.
      if (error && (error.code === "23505" || /duplicate key/i.test(error.message))) {
        const { data: existing, error: fetchErr } = await (matchClient as any)
          .from("industries")
          .select("id, name, name_normalized")
          .eq("name_normalized", name_normalized)
          .single();
        if (fetchErr) throw fetchErr;
        return existing as MatchIndustry;
      }
      if (error) throw error;
      return data as MatchIndustry;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: INDUSTRIES_CATALOG_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao criar indústria"),
  });
}

/**
 * Remove uma indústria do catálogo. RLS garante que só admin/cs/consultor
 * conseguem. Perfis que apontavam pra ela viram industry_id=null automaticamente
 * (ON DELETE SET NULL).
 */
export function useDeleteMatchIndustry() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (industryId: string) => {
      const { error } = await (matchClient as any)
        .from("industries")
        .delete()
        .eq("id", industryId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Indústria removida do catálogo");
      qc.invalidateQueries({ queryKey: INDUSTRIES_CATALOG_KEY });
      // Perfis que usavam essa indústria viram industry_id=null — invalida
      // listas e o perfil por empresa pra refletir o novo estado.
      qc.invalidateQueries({ queryKey: PROFILES_KEY });
      qc.invalidateQueries({ queryKey: PROFILE_BY_COMPANY_KEY });
      qc.invalidateQueries({ queryKey: MY_PROFILE_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao remover indústria"),
  });
}
