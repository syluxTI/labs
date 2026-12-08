/**
 * Junta tudo que a tela de Arquitetura precisa (ciclo, matriz, artefatos da
 * Fase 4, medições de KPI, participantes) e resolve o view-model puro.
 *
 * Usado nas duas pontas — página do cliente e painel do console — pra que a
 * montagem dos dados exista uma vez só. Prévia com dados de exemplo foi
 * removida do produto (set/2026): a tela é sempre real, e o vazio tem
 * empty-state próprio em cada ponta.
 */

import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useArtifacts, type Artifact } from "@/hooks/core/useArtifacts";
import {
  useKpiMeasurements,
  type KpiMeasurement,
} from "@/hooks/core/useKpiMeasurements";
import { useMatrizDecisao } from "@/hooks/core/useMatrizDecisao";
import { useParticipants } from "@/hooks/core/useParticipants";
import { PILAR_LABELS, PILARES, type Pilar } from "@/lib/core-methodology";
import {
  resolveArquiteturaView,
  type ArquiteturaPilarInput,
  type ArquiteturaViewModel,
  type ArtifactMetaInput,
} from "@/lib/core/arquitetura-view";
import type {
  BlueprintReport,
  OKRReport,
  ReportWrapper,
} from "@/types/core/ai-reports";

/** Artifact `content` é `Json`; estreita antes de entregar ao selector. */
export function asObject<T>(content: unknown): T | null {
  return content && typeof content === "object" && !Array.isArray(content)
    ? (content as T)
    : null;
}

function metaOf(a: Artifact): ArtifactMetaInput {
  return { status: a.status, signed_at: a.signed_at, updated_at: a.updated_at };
}

function reportOf<T>(a: Artifact | undefined): T | null {
  const w = asObject<ReportWrapper<T>>(a?.content);
  return w?.report ?? null;
}

export function useArquiteturaView(engagementId: string | undefined) {
  const { data: engagement, isLoading: engLoading } = useEngagement(engagementId);
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const cycleId = cycle?.id;
  const { data: matriz } = useMatrizDecisao(cycleId);
  const { data: artifacts, isLoading: artLoading } = useArtifacts(cycleId, {
    fase: "arquitetura",
  });
  const { data: measurements } = useKpiMeasurements(cycleId);
  const { data: participants } = useParticipants(engagementId);

  const vm = useMemo<ArquiteturaViewModel | null>(() => {
    if (!cycle) return null;

    // `coreClient` nasce com um genérico inexistente, então as linhas do core
    // chegam destipadas (mesmo caso do `engagement.status` no console) — o
    // cast devolve o shape real das tabelas.
    const list = (artifacts ?? []) as unknown as Artifact[];
    const medicoes = (measurements ?? []) as unknown as KpiMeasurement[];
    const eng = engagement as
      | { company_name?: string | null; owner_name?: string | null; owner_user_id?: string | null }
      | undefined;
    const find = (type: string, pilar: Pilar) =>
      list
        .filter((a) => a.artifact_type === type && a.pilar === pilar)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];

    const pilares: ArquiteturaPilarInput[] = PILARES.map((pilar) => {
      const blueprint = find("blueprint", pilar);
      const okr = find("okr", pilar);
      const kpis = find("kpis", pilar);
      const raci = find("matriz_raci", pilar);
      const plano = find("plano_16_semanas", pilar);
      return {
        pilar,
        blueprint: blueprint
          ? { meta: metaOf(blueprint), content: asObject(blueprint.content) ?? {} }
          : null,
        blueprintReport: reportOf<BlueprintReport>(find("blueprint_report", pilar)),
        okr: okr ? { meta: metaOf(okr), content: asObject(okr.content) ?? {} } : null,
        okrReport: reportOf<OKRReport>(find("okr_report", pilar)),
        kpis: kpis ? { meta: metaOf(kpis), content: asObject(kpis.content) ?? {} } : null,
        raci: raci ? { meta: metaOf(raci), content: asObject(raci.content) ?? {} } : null,
        plano: plano ? { meta: metaOf(plano) } : null,
      };
    });

    return resolveArquiteturaView({
      cycle: {
        cycle_number: cycle.cycle_number,
        pilar_principal: cycle.pilar_principal,
        pilar_secundario: cycle.pilar_secundario,
        started_at: cycle.started_at,
        arquitetura_published_at: cycle.arquitetura_published_at,
      },
      empresa: eng?.company_name ?? "Empresa",
      donoNome: eng?.owner_name ?? null,
      donoUserId: eng?.owner_user_id ?? null,
      matriz: matriz ?? null,
      pilares,
      measurements: medicoes.map((m) => ({
        pilar: m.pilar,
        kpi_name: m.kpi_name,
        value: Number(m.value),
        target_value: m.target_value === null ? null : Number(m.target_value),
        unit: m.unit,
        measured_at: m.measured_at,
      })),
      participants: (participants ?? [])
        .filter((p) => p.active)
        .map((p) => ({
          id: p.id,
          user_id: p.user_id,
          nome: p.full_name ?? p.email ?? "—",
          cargo:
            (p.pilar_responsavel ?? []).map((pp) => PILAR_LABELS[pp]).join(" / ") || null,
        })),
    });
  }, [
    cycle,
    engagement,
    matriz,
    artifacts,
    measurements,
    participants,
  ]);

  return {
    engagement,
    cycle,
    vm,
    isLoading: engLoading || cycleLoading || (!!cycleId && artLoading),
  };
}
