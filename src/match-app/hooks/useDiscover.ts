import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMatchProfiles, useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { useMyInterests } from "@/hooks/match/useMatchInterests";
import { useActiveFeaturedCompanies } from "@/hooks/match/useMatchHome";
import type { BrlMatchProfileWithCompany } from "@/components/match/types";
import { PASS_HIDE_DAYS } from "../config";
import { buildDeck, type DeckEntry } from "../lib/deck";
import { useNewForYou } from "./useSetores";

const SWIPES_KEY = ["match-pwa-swipes"] as const;

interface SwipeRow {
  target_company_id: string;
  created_at: string;
}

/** Pulos ainda válidos (últimos PASS_HIDE_DAYS dias) do usuário logado. */
export function useMySwipes(enabled = true) {
  const { user } = useAuthContext();
  return useQuery({
    enabled: enabled && !!user?.id,
    queryKey: [...SWIPES_KEY, user?.id],
    queryFn: async (): Promise<SwipeRow[]> => {
      const since = new Date(Date.now() - PASS_HIDE_DAYS * 86_400_000).toISOString();
      const { data, error } = await (matchClient as any)
        .from("swipes")
        .select("target_company_id, created_at")
        .gte("created_at", since);
      if (error) throw error;
      return (data ?? []) as SwipeRow[];
    },
  });
}

// Pular e desfazer na mesma fila: um "Voltar" logo depois do pulo não pode
// chegar ao banco antes do pulo (senão o upsert recria a linha apagada).
const SWIPE_SCOPE = { id: "match-pwa-swipes" };

/** Pular uma empresa (some do deck por PASS_HIDE_DAYS dias). */
export function usePassCompany() {
  const qc = useQueryClient();
  const { user, company } = useAuthContext();
  return useMutation({
    scope: SWIPE_SCOPE,
    mutationFn: async (targetCompanyId: string) => {
      if (!user?.id) throw new Error("Sessão expirada");
      const { error } = await (matchClient as any).from("swipes").upsert(
        {
          user_id: user.id,
          target_company_id: targetCompanyId,
          company_id: company?.id ?? null,
          action: "pass",
          created_at: new Date().toISOString(),
        },
        { onConflict: "user_id,target_company_id" },
      );
      if (error) throw error;
    },
    onMutate: (targetCompanyId) => {
      qc.setQueryData<SwipeRow[]>([...SWIPES_KEY, user?.id], (prev = []) => [
        ...prev.filter((s) => s.target_company_id !== targetCompanyId),
        { target_company_id: targetCompanyId, created_at: new Date().toISOString() },
      ]);
    },
    onError: () => qc.invalidateQueries({ queryKey: SWIPES_KEY }),
  });
}

/** "Voltar": desfaz o pulo de uma empresa (ela volta para o deck). */
export function useUndoPass() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    scope: SWIPE_SCOPE,
    mutationFn: async (targetCompanyId: string) => {
      if (!user?.id) throw new Error("Sessão expirada");
      const { error } = await (matchClient as any)
        .from("swipes")
        .delete()
        .eq("user_id", user.id)
        .eq("target_company_id", targetCompanyId);
      if (error) throw error;
    },
    onSuccess: (_, targetCompanyId) => {
      qc.setQueryData<SwipeRow[]>([...SWIPES_KEY, user?.id], (prev = []) =>
        prev.filter((s) => s.target_company_id !== targetCompanyId),
      );
    },
    onError: () => qc.invalidateQueries({ queryKey: SWIPES_KEY }),
  });
}

/** Traz de volta todas as empresas puladas. */
export function useResetPasses() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async () => {
      if (!user?.id) return;
      const { error } = await (matchClient as any)
        .from("swipes")
        .delete()
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: SWIPES_KEY }),
  });
}

export interface DiscoverData {
  deck: DeckEntry[];
  /** Perfis em destaque (para os "stories" do topo). */
  featured: BrlMatchProfileWithCompany[];
  /** Todos os perfis publicados (busca, detalhe). */
  profiles: BrlMatchProfileWithCompany[];
  isLoading: boolean;
  error: unknown;
}

/**
 * `ignorePasses`: o Match web não tem "pular" (é exclusivo do app), então lá o
 * Descobrir mostra também quem foi pulado no app.
 */
export function useDiscover({ ignorePasses = false }: { ignorePasses?: boolean } = {}): DiscoverData {
  const { company } = useAuthContext();
  const profiles = useMatchProfiles();
  const interests = useMyInterests();
  // Sem pular no web: nem consulta match.swipes.
  const swipes = useMySwipes(!ignorePasses);
  const featured = useActiveFeaturedCompanies();
  const myProfile = useMyMatchProfile();
  const newForYou = useNewForYou();

  return useMemo(() => {
    const list = profiles.data ?? [];
    const featuredIds = (featured.data ?? []).map((f) => f.company_id);
    const byCompany = new Map(list.map((p) => [p.company_id, p]));
    const deck = buildDeck(list, {
      myCompanyId: company?.id ?? null,
      sentTo: new Set((interests.data?.sent ?? []).map((i) => i.to_company_id)),
      receivedFrom: new Set(
        (interests.data?.received ?? [])
          .filter((i) => i.status !== "mutual")
          .map((i) => i.from_company_id),
      ),
      passes: ignorePasses ? new Map() : new Map((swipes.data ?? []).map((s) => [s.target_company_id, s.created_at])),
      featured: featuredIds,
      myRa: myProfile.data?.place_ra ?? null,
      newForYou: newForYou.data,
    });
    return {
      deck,
      featured: featuredIds
        .map((id) => byCompany.get(id))
        .filter((p): p is BrlMatchProfileWithCompany => !!p && p.company_id !== company?.id),
      profiles: list,
      isLoading: profiles.isLoading || interests.isLoading || (!ignorePasses && swipes.isLoading),
      error: profiles.error ?? interests.error ?? swipes.error,
    };
  }, [
    profiles.data,
    profiles.isLoading,
    profiles.error,
    interests.data,
    interests.isLoading,
    interests.error,
    swipes.data,
    swipes.isLoading,
    swipes.error,
    featured.data,
    myProfile.data?.place_ra,
    newForYou.data,
    company?.id,
    ignorePasses,
  ]);
}
