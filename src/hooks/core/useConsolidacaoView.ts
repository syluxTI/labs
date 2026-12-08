/**
 * Junta tudo que a tela de Consolidação precisa e resolve o view-model puro.
 *
 * Uma consulta de artefatos do ciclo inteiro (os dois checklists, as fichas
 * de KPI, as atas, o direcionamento e os dois relatórios da IA), mais matriz,
 * medições, progresso do plano e reuniões. Usado pela página do cliente e
 * pelo painel do console.
 */

import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useArtifacts, type Artifact } from "@/hooks/core/useArtifacts";
import { useKpiMeasurements, type KpiMeasurement } from "@/hooks/core/useKpiMeasurements";
import { useMatrizDecisao } from "@/hooks/core/useMatrizDecisao";
import { usePlanProgress, type PlanActionProgress } from "@/hooks/core/usePlanProgress";
import { useCoreMeetings } from "@/hooks/core/useCoreMeetings";
import { PILARES, type Pilar } from "@/lib/core-methodology";
import {
  resolveConsolidacaoView,
  type ChecklistContentInput,
  type ConsolidacaoViewModel,
  type DirecionamentoContentInput,
  type KpiDefInput,
} from "@/lib/core/consolidacao-view";
import type { KpiDraftContent } from "@/lib/core/arquitetura-view";
import { asObject } from "@/hooks/core/useArquiteturaView";
import { CONSOLIDACAO_MOCK } from "@/data/core/consolidacao-mock";
import type {
  PestelCompletoReport,
  RelatorioFinalReport,
  ReportWrapper,
} from "@/types/core/ai-reports";

export function useConsolidacaoView(
  engagementId: string | undefined,
  opts: {
    allowMock: boolean;
    forceDemo?: boolean;
    /**
     * Só o console (staff) passa true: o Parecer Executivo entra no VM mesmo
     * em rascunho, para revisão. Para o CLIENTE o Relatório Final só conta
     * quando assinado, a aprovação do consultor é o que o libera (regra da
     * casa: IA para cliente passa pelo consultor).
     */
    incluirRelatorioNaoAssinado?: boolean;
  },
) {
  const { data: engagement, isLoading: engLoading } = useEngagement(engagementId);
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const cycleId = cycle?.id;
  const { data: matriz } = useMatrizDecisao(cycleId);
  const { data: artifacts, isLoading: artLoading } = useArtifacts(cycleId);
  const { data: measurements } = useKpiMeasurements(cycleId);
  const { data: planRows } = usePlanProgress(cycleId);
  const { data: meetings } = useCoreMeetings(cycleId);

  const vm = useMemo<ConsolidacaoViewModel | null>(() => {
    if (!cycle) return null;
    if (opts.forceDemo) return CONSOLIDACAO_MOCK;

    // Linhas do core chegam destipadas (genérico do coreClient) — o cast
    // devolve o shape real das tabelas.
    const list = (artifacts ?? []) as unknown as Artifact[];
    const medicoes = (measurements ?? []) as unknown as KpiMeasurement[];
    const plano = (planRows ?? []) as unknown as PlanActionProgress[];
    const eng = engagement as
      | { company_name?: string | null; owner_name?: string | null; status?: string; completed_at?: string | null }
      | undefined;

    const latest = (type: string) =>
      list
        .filter((a) => a.artifact_type === type)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
    const wrapper = <T,>(a: Artifact | undefined) => asObject<ReportWrapper<T>>(a?.content);

    const kpis: KpiDefInput[] = [];
    for (const pilar of PILARES) {
      const ficha = list
        .filter((a) => a.artifact_type === "kpis" && a.pilar === pilar)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
      const content = asObject<KpiDraftContent>(ficha?.content);
      for (const k of content?.kpis ?? []) {
        if (!k.name?.trim()) continue;
        kpis.push({ pilar: pilar as Pilar, name: k.name, baseline: k.baseline, target: k.target, unit: k.unit });
      }
    }

    const atasAssinadas = list.filter(
      (a) => a.artifact_type === "ata_quinzenal" && a.status === "signed",
    ).length;
    const quinzenais = (meetings ?? []).filter(
      (m) => m.kind === "reuniao_quinzenal" && m.status !== "cancelled",
    ).length;

    const relatorioArtifact = latest("relatorio_final_report");
    const relatorioLiberado =
      opts.incluirRelatorioNaoAssinado || relatorioArtifact?.status === "signed";
    const relatorio = relatorioLiberado
      ? wrapper<RelatorioFinalReport>(relatorioArtifact)
      : null;
    const pestel = wrapper<PestelCompletoReport>(latest("pestel_completo_report"));

    return resolveConsolidacaoView({
      cycle: {
        cycle_number: cycle.cycle_number,
        pilar_principal: cycle.pilar_principal,
        pilar_secundario: cycle.pilar_secundario,
        started_at: cycle.started_at,
        expected_end_at: cycle.expected_end_at,
        completed_at: eng?.completed_at ?? cycle.completed_at ?? null,
        status: eng?.status ?? cycle.status,
      },
      empresa: eng?.company_name ?? "Empresa",
      donoNome: eng?.owner_name ?? null,
      consultorNome: null,
      matriz: matriz ?? null,
      checklistInicial: asObject<ChecklistContentInput>(latest("checklist_maturidade")?.content),
      checklistFinal: asObject<ChecklistContentInput>(latest("checklist_maturidade_final")?.content),
      kpis,
      measurements: medicoes.map((m) => ({
        pilar: m.pilar,
        kpi_name: m.kpi_name,
        value: Number(m.value),
        target_value: m.target_value === null ? null : Number(m.target_value),
        unit: m.unit,
        measured_at: m.measured_at,
      })),
      planStatuses: plano.map((r) => r.status),
      atas: { assinadas: atasAssinadas, previstas: Math.max(quinzenais, atasAssinadas) },
      relatorioFinal: relatorio?.report ?? null,
      relatorioFinalMeta: relatorio ? { generated_at: relatorio.generated_at } : null,
      pestel: pestel?.report ?? null,
      pestelMeta: pestel ? { generated_at: pestel.generated_at } : null,
      direcionamento: asObject<DirecionamentoContentInput>(latest("direcionamento")?.content),
      allowMock: opts.allowMock,
      mock: CONSOLIDACAO_MOCK,
    });
  }, [cycle, engagement, matriz, artifacts, measurements, planRows, meetings, opts.allowMock, opts.forceDemo, opts.incluirRelatorioNaoAssinado]);

  return {
    engagement,
    cycle,
    vm,
    isLoading: engLoading || cycleLoading || (!!cycleId && artLoading),
  };
}
