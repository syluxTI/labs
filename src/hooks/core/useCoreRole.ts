import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { useActiveCompany } from "@/hooks/useActiveCompany";
import { coreClient } from "@/integrations/supabase/core-client";
import type { Pilar } from "@/lib/core-methodology";

/**
 * The role a user plays inside the CORE product context.
 *
 * - `staff`   — internal team (admin, director, consultant, cs). Full access.
 * - `owner`   — cliente/dono of a CORE engagement.
 * - `leader`  — líder assigned to a pilar in a CORE engagement.
 * - `none`    — authenticated but not participating in any CORE engagement.
 */
export type CoreUserRole = "staff" | "owner" | "leader" | "none";

export interface CoreRoleContext {
  /** Best-match CORE role for the user. Staff overrides client roles. */
  role: CoreUserRole;
  /** Engagement ID where the user is owner (if any). */
  ownedEngagementId: string | null;
  /** Engagement IDs where the user is an active leader. */
  leaderEngagementIds: string[];
  /** Pilares the user is responsible for (leader only; empty otherwise). */
  pilaresResponsaveis: Pilar[];
  /**
   * Primary pilar — the first one in `pilaresResponsaveis`. Kept for legacy
   * callers that need a single pilar; new code should use the array.
   */
  pilarResponsavel: Pilar | null;
  isStaff: boolean;
  isOwner: boolean;
  isLeader: boolean;
  isLoading: boolean;
}

/**
 * Resolves the user's CORE-specific role based on staff status (from AuthContext)
 * and their rows in `core.engagements` / `core.engagement_participants`,
 * SCOPED À EMPRESA ATIVA (o switcher de /produtos).
 *
 * Regra de dono: todo usuário VINCULADO à empresa ativa — dono primário
 * (shared.profiles.company_id) ou membro (shared.company_products) — tem visão de
 * DONO do engajamento dessa empresa. Isso casa com a policy dinâmica
 * core.is_engagement_owner (migração 20260626160000): vínculo à empresa do
 * engajamento = co-dono, sem depender de uma linha materializada por-produto.
 * Assim, ao trocar de empresa no switcher, o Core abre o engajamento da empresa
 * selecionada — não sempre o da primária.
 *
 * Exceção: o líder promovido (core-promote-leader-to-platform) também ganha
 * vínculo à empresa — é por ele que herda o CORE (get_my_products). Quem é líder
 * ativo do engajamento da empresa ativa sem ser o dono primário
 * (engagements.owner_user_id) fica com visão de LÍDER, não de dono. Quem é
 * apenas líder de pilar (sem vínculo de empresa) também. Staff sempre vence.
 */
export function useCoreRole(): CoreRoleContext {
  const { user, isStaff, isLoading: authLoading } = useAuthContext();
  // Empresa ativa já resolvida (pick salvo, senão a primária — primeira da lista).
  const { activeCompanyId, isLoading: companiesLoading } = useActiveCompany();

  const { data, isLoading: lookupLoading } = useQuery({
    queryKey: ["core", "role-lookup", user?.id, activeCompanyId],
    queryFn: async () => {
      if (!user) {
        return { activeEngagementId: null, activeEngagementOwnerId: null, leaderParticipations: [] };
      }

      // Engajamento da empresa ATIVA. Com a RLS estendida, um usuário vinculado
      // (dono/membro) consegue lê-lo; é o engajamento que ele opera como dono.
      const activeEngagementPromise = activeCompanyId
        ? coreClient
            .from("engagements")
            .select("id, owner_user_id")
            .eq("company_id", activeCompanyId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null });

      const [activeRes, leaderRes] = await Promise.all([
        activeEngagementPromise,
        coreClient
          .from("engagement_participants")
          .select("engagement_id, pilar_responsavel")
          .eq("user_id", user.id)
          .eq("active", true),
      ]);

      if (activeRes.error) throw activeRes.error;
      if (leaderRes.error) throw leaderRes.error;

      return {
        activeEngagementId: activeRes.data?.id ?? null,
        activeEngagementOwnerId: activeRes.data?.owner_user_id ?? null,
        leaderParticipations: leaderRes.data ?? [],
      };
    },
    enabled: !!user,
    staleTime: 30_000,
  });

  return useMemo<CoreRoleContext>(() => {
    const activeEngagementId = data?.activeEngagementId ?? null;
    const leaderParticipations = data?.leaderParticipations ?? [];
    // O engajamento ativo vai na frente: é o que o líder abre (sidebar e
    // redirect do dashboard usam leaderEngagementIds[0]).
    const leaderEngagementIds = leaderParticipations
      .map((r) => r.engagement_id)
      .sort((a, b) => Number(b === activeEngagementId) - Number(a === activeEngagementId));

    // Pilares: do engajamento ativo se o usuário liderar nele; senão da primeira
    // participação (legacy). Só é relevante quando a visão é de líder.
    const activeLeaderPart =
      leaderParticipations.find((r) => r.engagement_id === activeEngagementId) ??
      leaderParticipations[0];
    const rawPilares =
      (activeLeaderPart?.pilar_responsavel as
        | Pilar[]
        | Pilar
        | null
        | undefined) ?? null;
    const pilaresResponsaveis: Pilar[] = Array.isArray(rawPilares)
      ? rawPilares
      : rawPilares
        ? [rawPilares]
        : [];
    const pilarResponsavel: Pilar | null = pilaresResponsaveis[0] ?? null;

    // Vínculo à empresa ativa => visão de dono do engajamento dela. (activeCompanyId
    // vem de useActiveCompany, que só resolve empresas das quais o usuário é
    // dono/membro, então a presença de um engajamento ativo já implica vínculo.)
    const isLinkedOwner = !!activeCompanyId && !!activeEngagementId;
    // Líder promovido: vinculado à empresa, mas participante ativo do
    // engajamento dela sem ser o dono primário.
    const leadsActiveEngagement =
      !!activeEngagementId &&
      leaderEngagementIds.includes(activeEngagementId) &&
      data?.activeEngagementOwnerId !== user?.id;

    let role: CoreUserRole;
    let ownedEngagementId: string | null = null;
    if (isStaff) {
      role = "staff";
    } else if (isLinkedOwner && !leadsActiveEngagement) {
      role = "owner";
      ownedEngagementId = activeEngagementId;
    } else if (leaderEngagementIds.length > 0) {
      role = "leader";
    } else {
      role = "none";
    }

    return {
      role,
      ownedEngagementId,
      leaderEngagementIds,
      pilaresResponsaveis,
      pilarResponsavel,
      isStaff: role === "staff",
      isOwner: role === "owner",
      isLeader: role === "leader",
      isLoading: authLoading || companiesLoading || lookupLoading,
    };
  }, [data, user?.id, isStaff, activeCompanyId, authLoading, companiesLoading, lookupLoading]);
}
