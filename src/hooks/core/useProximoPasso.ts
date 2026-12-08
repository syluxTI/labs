/**
 * Próximo passo do consultor para o ciclo ativo de um engagement — compõe as
 * queries que o console já usa (React Query deduplica) e delega a decisão ao
 * módulo puro `lib/core/proximo-passo.ts`.
 */
import { useMemo } from "react";

import { useActiveCycle } from "@/hooks/core/useCycles";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import { usePhaseQuests } from "@/hooks/core/usePhaseQuests";
import { empresaEngagementBase } from "@/lib/core/toolRoutes";
import {
  computeProximoPasso,
  type ProximoPasso,
} from "@/lib/core/proximo-passo";
import type { Fase } from "@/lib/core-methodology";

export function useProximoPasso(
  engagementId: string | undefined,
  companyId: string | undefined,
): { passo: ProximoPasso | null; fase: Fase | null; isLoading: boolean } {
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: artifacts, isLoading: artifactsLoading } = useArtifacts(
    cycle?.id,
  );
  const { quests, isLoading: questsLoading } = usePhaseQuests(engagementId);

  const fase = (cycle?.current_fase ?? null) as Fase | null;
  const isLoading = cycleLoading || artifactsLoading || questsLoading;

  const passo = useMemo(() => {
    if (!cycle || !fase || !engagementId || !companyId || isLoading)
      return null;
    return computeProximoPasso({
      fase,
      cycle: {
        ciclo_maturidade: cycle.ciclo_maturidade,
        pilar_principal: cycle.pilar_principal,
        pilar_secundario: cycle.pilar_secundario,
        priorizacao_published_at: cycle.priorizacao_published_at,
        arquitetura_published_at: cycle.arquitetura_published_at,
        execucao_concluida_at: cycle.execucao_concluida_at,
      },
      // Linhas do core chegam destipadas (genérico do coreClient) — mesmo
      // cast dos painéis do console.
      artifacts: (artifacts ?? []).map((raw) => {
        const a = raw as unknown as {
          id?: string;
          artifact_type: string;
          pilar?: string | null;
          status: string;
        };
        return {
          id: a.id,
          artifact_type: a.artifact_type,
          pilar: a.pilar ?? null,
          status: a.status,
        };
      }),
      quests,
      toolsBase: empresaEngagementBase(companyId, engagementId),
      portalBase: `/core/engagements/${engagementId}`,
    });
  }, [cycle, fase, engagementId, companyId, isLoading, artifacts, quests]);

  return { passo, fase, isLoading };
}
