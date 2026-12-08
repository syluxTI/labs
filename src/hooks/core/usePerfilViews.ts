/**
 * Acompanha quais cards do Perfil Ideal o CLIENTE (dono do engagement) já abriu
 * e viu, por ciclo. Persistido server-side em `core.perfil_ideal_area_views`:
 *
 * - Só o dono escreve (RLS) — abrir um card como staff/consultor NÃO marca nada.
 * - Staff e dono leem o progresso do cliente — então o check verde da aba
 *   "Perfil" reflete o que o CLIENTE viu, não quem está logado. O consultor vê
 *   a aba ficar verde quando o cliente terminou de ver as 4 áreas.
 *
 * "Visto" = o cliente abriu a área e o conteúdo gerado pela IA estava pronto
 * (aprovado + preenchido). Quando as 4 áreas estão vistas, `allViewed` vira
 * true e a aba Perfil ganha o checkmark verde de fase concluída.
 */
import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { coreClient } from "@/integrations/supabase/core-client";
import {
  PERFIL_AREAS,
  isPerfilAreaId,
  type PerfilAreaId,
} from "@/lib/core-perfil";

const viewsKey = (cycleId: string | undefined) =>
  ["core", "perfil_views", cycleId ?? "none"] as const;

export function usePerfilViews(engagementId: string | undefined) {
  const { user } = useAuthContext();
  const { data: cycle } = useActiveCycle(engagementId);
  const cycleId = cycle?.id;
  const qc = useQueryClient();

  const { data: viewedAreaIds = [] } = useQuery({
    queryKey: viewsKey(cycleId),
    queryFn: async (): Promise<PerfilAreaId[]> => {
      if (!cycleId) return [];
      const { data, error } = await coreClient
        .from("perfil_ideal_area_views")
        .select("area_id")
        .eq("cycle_id", cycleId);
      if (error) throw error;
      return (data ?? []).map((r) => r.area_id).filter(isPerfilAreaId);
    },
    enabled: !!cycleId,
    staleTime: 30_000,
  });

  const markViewed = useCallback(
    async (areaId: PerfilAreaId) => {
      if (!cycleId || !user?.id) return;
      if (viewedAreaIds.includes(areaId)) return;
      const { error } = await coreClient
        .from("perfil_ideal_area_views")
        .upsert(
          { cycle_id: cycleId, area_id: areaId, viewer_user_id: user.id },
          { onConflict: "cycle_id,area_id", ignoreDuplicates: true },
        );
      // RLS só deixa o dono inserir — staff/visitante recebe erro e nada muda.
      if (error) return;
      qc.invalidateQueries({ queryKey: viewsKey(cycleId) });
    },
    [cycleId, user?.id, viewedAreaIds, qc],
  );

  const allViewed = useMemo(
    () => PERFIL_AREAS.every((a) => viewedAreaIds.includes(a.id)),
    [viewedAreaIds],
  );

  return { viewedAreaIds, markViewed, allViewed };
}
