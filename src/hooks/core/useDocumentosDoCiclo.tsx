/**
 * Os seis relatórios da jornada, prontos para a tela: cada linha ou tem um
 * PDF para baixar (o `report` do artifact DESTE ciclo) ou ainda está em
 * desenvolvimento. A lista fixa e as regras de liberação moram em
 * `relatorios-do-cliente.ts`; aqui fica o "baixar".
 *
 * O chunk do @react-pdf entra por `import()` no clique: o Mapa do CORE é a
 * primeira tela do dono e não carrega um renderizador de PDF para quem não
 * vai baixar nada.
 */
import { useState, type ReactElement } from "react";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import {
  relatoriosDoCliente,
  type ArtifactDeRelatorio,
  type RelatorioDoCliente,
  type RelatorioTipo,
} from "@/lib/core/relatorios-do-cliente";
import type { Pilar } from "@/lib/core-methodology";
import type {
  DiagnosticoEstruturalReport,
  MapaDecisaoReport,
  OKRReport,
  Plano16SemanasReport,
  RelatorioEvolucaoReport,
  RelatorioFinalReport,
} from "@/types/core/ai-reports";

/** Começo do nome do arquivo baixado, por tipo. */
const FILENAME_BASE: Record<RelatorioTipo, string> = {
  diagnostico_estrutural_report: "diagnostico-estrutural",
  mapa_decisao_report: "mapa-decisao",
  okr_report: "okr",
  plano_16_semanas_report: "plano-16-semanas",
  relatorio_evolucao_report: "relatorio-evolucao",
  relatorio_final_report: "relatorio-final",
};

/** O componente de PDF do tipo, carregado só na hora de baixar. */
async function montarPdf(
  tipo: RelatorioTipo,
  report: unknown,
  empresa: string,
): Promise<ReactElement> {
  switch (tipo) {
    case "diagnostico_estrutural_report": {
      const { DiagnosticoEstruturalPdf } = await import(
        "@/components/core/pdf/DiagnosticoEstruturalPdf"
      );
      // `documento` é a memória de cálculo do consultor, que o cliente não
      // tem aqui — o deck se monta a partir do próprio report.
      return (
        <DiagnosticoEstruturalPdf
          report={report as DiagnosticoEstruturalReport}
          empresa={empresa}
          documento={null}
        />
      );
    }
    case "mapa_decisao_report": {
      const { MapaDecisaoPdf } = await import(
        "@/components/core/pdf/MapaDecisaoPdf"
      );
      return (
        <MapaDecisaoPdf report={report as MapaDecisaoReport} empresa={empresa} />
      );
    }
    case "okr_report": {
      const { OKRPdf } = await import("@/components/core/pdf/OKRPdf");
      return <OKRPdf report={report as OKRReport} empresa={empresa} />;
    }
    case "plano_16_semanas_report": {
      const { Plano16SemanasPdf } = await import(
        "@/components/core/pdf/Plano16SemanasPdf"
      );
      return (
        <Plano16SemanasPdf
          report={report as Plano16SemanasReport}
          empresa={empresa}
        />
      );
    }
    case "relatorio_evolucao_report": {
      const { RelatorioEvolucaoPdf } = await import(
        "@/components/core/pdf/RelatorioEvolucaoPdf"
      );
      return (
        <RelatorioEvolucaoPdf
          report={report as RelatorioEvolucaoReport}
          empresa={empresa}
        />
      );
    }
    case "relatorio_final_report": {
      const { RelatorioFinalPdf } = await import(
        "@/components/core/pdf/RelatorioFinalPdf"
      );
      return (
        <RelatorioFinalPdf
          report={report as RelatorioFinalReport}
          empresa={empresa}
        />
      );
    }
  }
}

export function useDocumentosDoCiclo({
  cycleId,
  companyName,
  pilares,
  priorizacaoPublicada,
  arquiteturaPublicada,
}: {
  cycleId: string | undefined;
  companyName: string;
  /** Pilares do ciclo (principal e secundário) — OKR e Plano saem por pilar. */
  pilares: readonly Pilar[];
  priorizacaoPublicada: boolean;
  arquiteturaPublicada: boolean;
}) {
  // Artifacts DESTE ciclo — mesma queryKey do resto do painel, então o
  // react-query devolve do cache. O recorte por cliente é das policies.
  const { data: artifacts, isLoading } = useArtifacts(cycleId);
  const [baixando, setBaixando] = useState<string | null>(null);

  const linhas = relatoriosDoCliente({
    artifacts: (artifacts ?? []) as unknown as ArtifactDeRelatorio[],
    pilares,
    priorizacaoPublicada,
    arquiteturaPublicada,
  });

  async function baixar(linha: RelatorioDoCliente) {
    if (!linha.disponivel) return;
    setBaixando(linha.key);
    try {
      const { downloadPdf } = await import("@/components/core/pdf/pdf-base");
      const elemento = await montarPdf(
        linha.tipo,
        linha.disponivel.report,
        companyName,
      );
      const slug = companyName.replace(/\s+/g, "-").toLowerCase();
      const pilarSufixo = linha.pilar ? `-${linha.pilar}` : "";
      await downloadPdf(
        elemento,
        `${FILENAME_BASE[linha.tipo]}${pilarSufixo}-${slug}`,
      );
    } finally {
      setBaixando(null);
    }
  }

  return { linhas, isLoading, baixando, baixar };
}
