/**
 * The Priorização screen, as a pure function of its view-model.
 *
 * No hooks, no queries, no router — everything arrives via props. That keeps
 * the layout testable with a bare `render()` and makes the page above it a
 * thin wiring shell.
 *
 * A única exceção é opt-in: passando `cycleId`, a view monta
 * `MatrizDiagnosticoSection` (o card "Diagnóstico CORE"), que é quem faz as
 * queries. Sem `cycleId` — o default — nada disso é montado e a pureza vale.
 */

import type { ReactNode } from "react";
import { FlaskConical, Hourglass } from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { FASE_LABELS } from "@/lib/core-methodology";
import { Chip } from "@/components/core/ui/dense";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { ViabilidadeCard, SustentacaoCard } from "./ScoreCards";
import { ArvoreProblemaStrip } from "./ArvoreProblemaStrip";
import { SinteseEstrategica } from "@/components/core/diagnostico/SinteseEstrategica";
import type { PriorizacaoViewModel } from "@/lib/core/priorizacao-view";
import { MatrizDiagnosticoSection } from "./MatrizDiagnosticoSection";

function Header({
  header,
  actions,
}: {
  header: PriorizacaoViewModel["header"];
  actions?: ReactNode;
}) {
  return (
    <CorePageHeader
      fase="priorizacao"
      title={FASE_LABELS.priorizacao}
      description={header.subtitulo}
      className="border-b border-border pb-6"
      actions={
        <>
          <Chip tone={header.statusTone}>{header.statusLabel}</Chip>
          {actions}
        </>
      }
    />
  );
}

/**
 * Sample-data disclosure. Deliberately loud and above the fold: everything
 * below it is illustrative, and a client must never mistake it for their own
 * diagnosis.
 */
function DemoBanner() {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-amber-500/30 bg-amber-500/[0.06] px-4 py-3">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden />
      <div>
        <p className="text-sm font-semibold text-amber-300">
          Prévia com dados de exemplo
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          Os números abaixo são ilustrativos. A matriz deste ciclo ainda não foi
          calculada — assim que a equipe processar as entrevistas, esta tela
          passa a mostrar os dados reais da empresa.
        </p>
      </div>
    </div>
  );
}

/** Shown before the consultant publishes the phase to the client. */
export function PriorizacaoEmRevisao() {
  return (
    <div className="space-y-5 md:space-y-6">
      <Header
        header={{
          faseLabel: "Fase 3 — Priorização",
          subtitulo: "Em revisão pela equipe BRL",
          statusLabel: "Em revisão",
          statusTone: "amber",
        }}
      />
      <CoreEmptyState
        icon={Hourglass}
        title="Priorização em revisão pela equipe BRL"
      >
        A equipe está finalizando o Mapa de Decisão do seu ciclo. Assim que
        estiver pronto, você verá aqui a matriz de priorização, a leitura de
        viabilidade e sustentação e a síntese da decisão.
      </CoreEmptyState>
    </div>
  );
}

export function PriorizacaoView({
  vm,
  actions,
  footer,
  cycleId = null,
  cycleNumber = null,
}: {
  vm: PriorizacaoViewModel;
  /** Rendered next to the status chip — e.g. the PDF download. */
  actions?: ReactNode;
  /** Rendered below everything — e.g. the report card. */
  footer?: ReactNode;
  /**
   * Ciclo do qual ler o card "Diagnóstico CORE". `null` (o default) é o modo
   * puro: nenhuma query é montada, e a view segue renderizável com um
   * `render()` cru, sem QueryClientProvider — é assim que os testes rodam.
   */
  cycleId?: string | null;
  /** Repassado ao card do diagnóstico; só rotula o "próximo ciclo". */
  cycleNumber?: number | null;
}) {
  const isMock = vm.source === "mock";

  /**
   * O card "Diagnóstico CORE" não é aditivo: ele já imprime §A6 Viabilidade,
   * §A7 Sustentação e a Síntese Estratégica por dentro. Somado aos blocos
   * soltos abaixo, a tela repetiria os mesmos números duas vezes — por isso
   * ele SUBSTITUI esses três (as versões dele são mais detalhadas: mostram as
   * notas componentes, não só o total).
   *
   * Fora do modo demo: com `?demo=1` os números da view são inventados e a
   * matriz do banco é real — misturar os dois é exatamente o que o resto
   * desta tela existe para evitar.
   */
  const showMatriz = !!cycleId && !isMock;

  return (
    <div className="space-y-5 md:space-y-6">
      <Header header={vm.header} actions={actions} />

      {isMock ? <DemoBanner /> : null}

      {!showMatriz && (vm.viabilidade || vm.sustentacao) ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {vm.viabilidade ? <ViabilidadeCard data={vm.viabilidade} /> : null}
          {vm.sustentacao ? <SustentacaoCard data={vm.sustentacao} /> : null}
        </div>
      ) : null}

      <ArvoreProblemaStrip arvore={vm.arvore} />

      {showMatriz ? (
        <MatrizDiagnosticoSection cycleId={cycleId} cycleNumber={cycleNumber} />
      ) : (
        <SinteseEstrategica sintese={vm.sintese} />
      )}

      {footer}
    </div>
  );
}
