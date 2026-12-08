import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { MY_PROFILE_KEY, PROFILES_KEY } from "@/hooks/match/match-helpers";
import { NEW_FOR_YOU_DAYS } from "../config";
import { useSaveMyProfile } from "./useProfileEditing";

// Setor da empresa + setores com que ela quer fazer negócio. Quando uma
// empresa de um desses setores publica o perfil pela primeira vez, a empresa
// é avisada (push e WhatsApp) e a nova aparece no topo do Descobrir.
// O catálogo de setores é match.industries (a equipe mantém).

export const MAX_INTEREST_SECTORS = 10;

const MY_SECTORS_KEY = ["match-my-interest-sectors"] as const;
const NEW_FOR_YOU_KEY = ["match-new-for-you"] as const;

/** Setores de interesse da empresa (ids de match.industries). */
export function useMyInterestSectors() {
  const { data: profile, isLoading } = useMyMatchProfile();
  const query = useQuery({
    enabled: !!profile?.id,
    queryKey: [...MY_SECTORS_KEY, profile?.id],
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await (matchClient as any)
        .from("profile_interest_sectors")
        .select("industry_id")
        .eq("profile_id", profile!.id);
      if (error) throw error;
      return ((data ?? []) as { industry_id: string }[]).map((r) => r.industry_id);
    },
  });
  // Sem perfil ainda (primeiro acesso), não há o que carregar.
  return { ...query, isLoading: isLoading || (!!profile?.id && query.isLoading) };
}

/** Grava o setor da empresa e troca os setores de interesse pela nova lista. */
export function useSaveSetores() {
  const qc = useQueryClient();
  const saveProfile = useSaveMyProfile({ silent: true });
  return useMutation({
    mutationFn: async ({ industryId, interests }: { industryId: string; interests: string[] }) => {
      // Também cria o perfil (rascunho) se for o primeiro passo salvo.
      const profileId = await saveProfile.mutateAsync({ industry_id: industryId });
      const { data: current, error: readErr } = await (matchClient as any)
        .from("profile_interest_sectors")
        .select("industry_id")
        .eq("profile_id", profileId);
      if (readErr) throw readErr;
      const had = new Set(((current ?? []) as { industry_id: string }[]).map((r) => r.industry_id));
      const wanted = new Set(interests.slice(0, MAX_INTEREST_SECTORS));
      const remove = [...had].filter((id) => !wanted.has(id));
      const add = [...wanted].filter((id) => !had.has(id));
      if (remove.length > 0) {
        const { error } = await (matchClient as any)
          .from("profile_interest_sectors")
          .delete()
          .eq("profile_id", profileId)
          .in("industry_id", remove);
        if (error) throw error;
      }
      if (add.length > 0) {
        const { error } = await (matchClient as any)
          .from("profile_interest_sectors")
          .insert(add.map((industry_id) => ({ profile_id: profileId, industry_id })));
        if (error) throw error;
      }
      // O perfil pode ter nascido agora: quem salva os produtos de interesse
      // logo em seguida precisa do id.
      return profileId as string;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: MY_SECTORS_KEY });
      qc.invalidateQueries({ queryKey: MY_PROFILE_KEY });
      qc.invalidateQueries({ queryKey: PROFILES_KEY });
    },
  });
}

/**
 * Empresas novas de um setor do nosso interesse (avisos dos últimos
 * NEW_FOR_YOU_DAYS dias que não respondemos com Match nem Ignorar pelo
 * WhatsApp). Sobem para o topo do Descobrir.
 */
export function useNewForYou() {
  const { company } = useAuthContext();
  return useQuery({
    enabled: !!company?.id,
    queryKey: [...NEW_FOR_YOU_KEY, company?.id],
    queryFn: async (): Promise<Set<string>> => {
      const since = new Date(Date.now() - NEW_FOR_YOU_DAYS * 86_400_000).toISOString();
      const { data, error } = await (matchClient as any)
        .from("new_company_alerts")
        .select("new_company_id")
        .eq("to_company_id", company!.id)
        .is("matched_at", null)
        .is("ignored_at", null)
        .gte("created_at", since);
      if (error) throw error;
      return new Set(((data ?? []) as { new_company_id: string }[]).map((r) => r.new_company_id));
    },
  });
}
