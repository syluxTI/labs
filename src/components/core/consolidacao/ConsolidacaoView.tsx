/**
 * A tela de Consolidação (Fase 6), como função pura do view-model.
 *
 * Duas abas — Evolução · Parecer Executivo. A Análise PESTEL foi desativada
 * por decisão de produto (set/2026); o view-model continua aceitando o dado
 * (`vm.pestel`) para não invalidar ciclos antigos, só a UI deixou de exibir.
 * Sem hooks de dados: página do cliente e painel do console montam o mesmo
 * componente e decidem o que vai em `actions`, `footer` e no estado vazio do
 * Parecer.
 */

import { useState, type ReactNode } from "react";
import { FileText, FlaskConical, Hourglass, TrendingUp } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { FASE_LABELS } from "@/lib/core-methodology";
import { Chip } from "@/components/core/ui/dense";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import type { ConsolidacaoViewModel } from "@/lib/core/consolidacao-view";
import { EvolucaoTab } from "./EvolucaoTab";
import { ParecerTab } from "./ParecerTab";

export type ConsolidacaoTab = "evolucao" | "parecer";

function Header({
  header,
  actions,
}: {
  header: ConsolidacaoViewModel["header"];
  actions?: ReactNode;
}) {
  return (
    <CorePageHeader
      fase="consolidacao"
      title={FASE_LABELS.consolidacao}
      description={header.subtitulo}
      className="border-b border-border pb-6"
      actions={
        <>
          {header.chips
            // O nome da fase já está no título — o chip repetido sai.
            .filter((c) => c !== header.faseLabel)
            .map((c) => (
              <Chip key={c}>{c}</Chip>
            ))}
          <Chip tone={header.statusTone}>{header.statusLabel}</Chip>
          {actions}
        </>
      }
    />
  );
}

function DemoBanner() {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-amber-500/30 bg-amber-500/[0.06] px-4 py-3">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden />
      <div>
        <p className="text-sm font-semibold text-amber-300">Prévia com dados de exemplo</p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          O conteúdo abaixo é ilustrativo. Este ciclo ainda não tem medições,
          reaplicação do checklist nem relatórios de fechamento — assim que
          existirem, esta tela passa a mostrar os dados reais da empresa.
        </p>
      </div>
    </div>
  );
}

/** Estado "ainda não há o que consolidar" — antes de qualquer medição. */
export function ConsolidacaoEmAndamento() {
  return (
    <div className="space-y-5 md:space-y-6">
      <Header
        header={{
          faseLabel: "Fase 6 — Consolidação",
          subtitulo: "Aguardando o fechamento do ciclo",
          statusLabel: "Em andamento",
          statusTone: "amber",
          chips: [],
        }}
      />
      <CoreEmptyState
        icon={Hourglass}
        title="Consolidação em preparação pela equipe BRL"
      >
        Ao fim das 16 semanas você verá aqui a evolução do ciclo (antes e
        depois) e o parecer executivo com a recomendação para o próximo ciclo.
      </CoreEmptyState>
    </div>
  );
}

export function ConsolidacaoView({
  vm,
  actions,
  footer,
  defaultTab = "evolucao",
  parecerEmpty,
}: {
  vm: ConsolidacaoViewModel;
  /** Mantido na assinatura por compat com os callers; a única consumidora
      (aba PESTEL) foi desativada. */
  empresa?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  defaultTab?: ConsolidacaoTab;
  /** CTA no estado vazio do Parecer (ex.: "Gerar" no console). */
  parecerEmpty?: ReactNode;
}) {
  const isMock = vm.source === "mock";
  const [tab, setTab] = useState<ConsolidacaoTab>(defaultTab);

  return (
    <div className="space-y-5 md:space-y-6">
      <Header header={vm.header} actions={actions} />

      {isMock ? <DemoBanner /> : null}

      <Tabs value={tab} onValueChange={(v) => setTab(v as ConsolidacaoTab)} className="space-y-6">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="evolucao" className="gap-1.5">
            <TrendingUp className="h-3.5 w-3.5" aria-hidden />
            Evolução
          </TabsTrigger>
          <TabsTrigger value="parecer" className="gap-1.5">
            <FileText className="h-3.5 w-3.5" aria-hidden />
            Parecer Executivo
            {!vm.parecer ? (
              <span className="text-[10px] font-normal text-muted-foreground">· pendente</span>
            ) : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="evolucao" className="mt-0">
          <EvolucaoTab evolucao={vm.evolucao} isMock={isMock} />
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => setTab("parecer")}
              className="text-[12px] font-medium text-primary hover:underline"
            >
              Próximo: Parecer Executivo →
            </button>
          </div>
        </TabsContent>
        <TabsContent value="parecer" className="mt-0">
          <ParecerTab parecer={vm.parecer} isMock={isMock} empty={parecerEmpty} />
          <div className="mt-6 flex justify-start">
            <button type="button" onClick={() => setTab("evolucao")} className="text-[12px] text-muted-foreground hover:underline">
              ← Evolução
            </button>
          </div>
        </TabsContent>
      </Tabs>

      {footer}
    </div>
  );
}
