/**
 * A tela de Arquitetura (Fase 4), como função pura do view-model.
 *
 * Sem hooks, sem queries, sem router — tudo chega por props. A página do
 * cliente e o painel do console montam o mesmo componente; cada um decide
 * o que vai em `actions` (ex.: PDF) e `footer` (ex.: relatórios para baixar).
 *
 * Reproduz `docs/core/arquitetura-palomares(4).html`, seção a seção.
 */

import type { ReactNode } from "react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { FASE_LABELS } from "@/lib/core-methodology";
import { Chip, SectionTitle } from "@/components/core/ui/dense";
import { FILL_TONE, SOFT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { ArquiteturaViewModel } from "@/lib/core/arquitetura-view";
import { EntregaveisCards } from "./EntregaveisCards";
import { OkrCards } from "./OkrCards";
import { KpiTable } from "./KpiTable";
import { RaciMatrix } from "./RaciMatrix";
import { DecisaoInstrumentos } from "./DecisaoInstrumentos";

function Header({
  header,
  actions,
}: {
  header: ArquiteturaViewModel["header"];
  actions?: ReactNode;
}) {
  return (
    <CorePageHeader
      fase="arquitetura"
      title={FASE_LABELS.arquitetura}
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

function Hero({ hero }: { hero: ArquiteturaViewModel["hero"] }) {
  return (
    <section
      aria-label="Arquitetura do ciclo"
      className="rounded-xl border border-border bg-gradient-to-b from-primary/[0.06] to-card px-5 py-6 md:px-7"
    >
      <p className="mb-2.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
        <span className="h-px w-5 bg-primary" aria-hidden />
        {hero.eyebrow}
      </p>
      <h2 className="text-xl font-bold leading-tight md:text-2xl">{hero.titulo}</h2>
      <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
        {hero.texto}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {hero.pilares.map((p) => (
          <div
            key={p.pilar}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-[12px]",
              SOFT_TONE[p.tone],
            )}
          >
            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", FILL_TONE[p.tone])} aria-hidden />
            <span className="text-[10px] uppercase tracking-wide opacity-70">
              Pilar {p.role === "principal" ? "1" : "2"}
            </span>
            <span className="font-semibold">{p.label}</span>
            {p.impactoLabel ? (
              <Chip tone={p.tone}>{p.impactoLabel}</Chip>
            ) : null}
          </div>
        ))}
        {hero.nota ? (
          <span className="text-[11.5px] text-muted-foreground md:ml-2">{hero.nota}</span>
        ) : null}
      </div>
    </section>
  );
}

export function ArquiteturaView({
  vm,
  actions,
  footer,
}: {
  vm: ArquiteturaViewModel;
  /** Ao lado dos chips do header — ex.: download em PDF. */
  actions?: ReactNode;
  /** Abaixo de tudo — ex.: relatórios para baixar. */
  footer?: ReactNode;
}) {
  const pilarLabels = vm.hero.pilares.map((p) => p.label).join(" + ");
  const multiPilar = vm.hero.pilares.length > 1;
  return (
    <div className="space-y-6 md:space-y-8">
      <Header header={vm.header} actions={actions} />

      <Hero hero={vm.hero} />

      <section className="space-y-4">
        <SectionTitle>Os Entregáveis da Arquitetura</SectionTitle>
        <EntregaveisCards entregaveis={vm.entregaveis} />
      </section>

      {vm.okrs.length > 0 ? (
        <section className="space-y-4">
          <SectionTitle>OKRs Estruturais — {pilarLabels}</SectionTitle>
          <OkrCards okrs={vm.okrs} />
        </section>
      ) : null}

      <section className="space-y-4">
        <SectionTitle>KPIs Ativos — {pilarLabels}</SectionTitle>
        <KpiTable kpis={vm.kpis} />
      </section>

      {vm.raci ? (
        <section className="space-y-4">
          <SectionTitle>
            Matriz RACI — {vm.raci.linhas.length} Atividade
            {vm.raci.linhas.length === 1 ? "" : "s"} Crítica
            {vm.raci.linhas.length === 1 ? "" : "s"}
          </SectionTitle>
          <RaciMatrix raci={vm.raci} multiPilar={multiPilar} />
        </section>
      ) : null}

      <DecisaoInstrumentos decisao={vm.decisao} />

      {footer}
    </div>
  );
}
