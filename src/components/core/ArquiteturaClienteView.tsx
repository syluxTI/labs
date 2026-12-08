/**
 * Visão do cliente (dono) para a Fase 4 — Arquitetura.
 *
 * Mostra **apenas os relatórios entregáveis** (OKR, Plano de 16
 * Semanas) por pilar do ciclo, somente para download, e só depois que o
 * consultor publica. Não expõe os editores internos (OKR/KPIs/RACI/
 * Plano em construção) nem ferramentas de trabalho.
 *
 * O mesmo componente alimenta o toggle "Visão do cliente" da página do
 * consultor (fonte única de verdade do que o cliente enxerga).
 */

import { Clock } from "lucide-react";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { ReportActions } from "@/components/core/ReportActions";
import { OKRPdf } from "@/components/core/pdf/OKRPdf";
import { Plano16SemanasPdf } from "@/components/core/pdf/Plano16SemanasPdf";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import type {
  OKRReport,
  Plano16SemanasReport,
} from "@/types/core/ai-reports";

interface Props {
  cycleId: string;
  pilares: Pilar[];
  companyName?: string;
  /** Quando false, mostra o estado "em revisão" em vez dos relatórios. */
  published: boolean;
}

export function ArquiteturaClienteView({
  cycleId,
  pilares,
  companyName,
  published,
}: Props) {
  if (!published) {
    return (
      <CoreEmptyState
        icon={Clock}
        title="Arquitetura em construção pela equipe BRL"
      >
        A equipe está desenhando a arquitetura de cada pilar (OKR e Plano de
        16 Semanas). Assim que estiver pronta, os relatórios aparecem aqui
        para download.
      </CoreEmptyState>
    );
  }

  const slug = (companyName ?? "cliente").replace(/\s+/g, "-").toLowerCase();

  return (
    <div className="space-y-6">
      {pilares.map((pilar) => (
        <section key={pilar} className="space-y-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {PILAR_LABELS[pilar]}
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <ReportActions<OKRReport>
              title="OKR"
              description="Objetivo e KRs SMART do pilar."
              functionName="generate-core-okr"
              artifactType="okr_report"
              cycleId={cycleId}
              pilar={pilar}
              canGenerate={false}
              filenameBase={`okr-${pilar}-${slug}`}
              renderPdf={(report) => (
                <OKRPdf report={report} empresa={companyName ?? "Empresa"} />
              )}
            />
            <ReportActions<Plano16SemanasReport>
              title="Plano 16 Semanas"
              description="Plano em 4 fases × 4 semanas, ações com dono."
              functionName="generate-core-plano-16-semanas"
              artifactType="plano_16_semanas_report"
              cycleId={cycleId}
              pilar={pilar}
              canGenerate={false}
              filenameBase={`plano-16-semanas-${pilar}-${slug}`}
              renderPdf={(report) => (
                <Plano16SemanasPdf
                  report={report}
                  empresa={companyName ?? "Empresa"}
                />
              )}
            />
          </div>
        </section>
      ))}
    </div>
  );
}
