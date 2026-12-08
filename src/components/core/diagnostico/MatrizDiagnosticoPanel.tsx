/**
 * Renders the CORE diagnostic pipeline output (`core.matriz_decisao` +
 * `core.subcriterio_scores`) — Índice CORE chip, per-pilar averages,
 * subcritério breakdown grouped by respondent, warnings.
 *
 * Call sites: `ScoreMaturidadePage` e a Priorização do cliente (via
 * `MatrizDiagnosticoSection`). O estado vazio fala em "Checklist de
 * Maturidade abaixo" — só existe na primeira, então a Priorização só monta
 * este painel quando já há matriz.
 */

import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  PILAR_LABELS,
  SUBCRITERIO_LABELS,
  SUBCRITERIOS_BY_PILAR,
  type Pilar,
  type SubcriterioPilar,
} from "@/lib/core-methodology";
import type {
  MatrizDecisaoRow,
  SubcriterioScoreRow,
} from "@/hooks/core/useMatrizDecisao";
import { AlertTriangle, Compass } from "lucide-react";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { cn } from "@/lib/utils";
import {
  LeituraCombinadaBanner,
  ImpactoBreakdown,
  ViabilidadeBreakdown,
  SustentacaoBreakdown,
} from "./MatrizSecoesExtras";
import { SinteseEstrategica } from "./SinteseEstrategica";
import {
  isJustificativaDesatualizada,
  type MatrizJustificativa,
} from "@/lib/core/matriz-justificativa";
import { INDICE_CHIP } from "@/lib/core/priorizacao-view";

interface Props {
  matriz: MatrizDecisaoRow | null;
  scores: SubcriterioScoreRow[];
  isLoading: boolean;
  /** Texto da IA que explica a decisão — `matriz_justificativa`. */
  justificativa?: MatrizJustificativa | null;
  /** Número do ciclo atual, pro "Candidato ao Ciclo N". */
  cycleNumber?: number | null;
}

const PILAR_ORDER: SubcriterioPilar[] = ["receita", "operacao", "pessoas", "gestao", "financeiro"];

const CLASSIFICATION_TONE: Record<NonNullable<MatrizDecisaoRow["indice_classificacao"]>, string> = {
  travado: "bg-destructive/15 text-destructive ring-1 ring-destructive/40",
  instavel: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
  estruturando: "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30",
  escalavel: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
};

// Rótulo compartilhado com o PDF (`INDICE_CHIP` em priorizacao-view). Antes
// havia um mapa local aqui e o documento imprimia o enum cru — tela dizia
// "Instável", PDF dizia "INSTAVEL".

export function MatrizDiagnosticoPanel({
  matriz,
  scores,
  isLoading,
  justificativa = null,
  cycleNumber = null,
}: Props) {
  if (isLoading) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (!matriz) {
    return (
      <CoreEmptyState icon={Compass}>
        A matriz de diagnóstico CORE será calculada após as entrevistas serem
        extraídas e pontuadas. Enquanto isso, use o Checklist de Maturidade
        abaixo como referência.
      </CoreEmptyState>
    );
  }

  const indice = matriz.indice_core;
  const classification = matriz.indice_classificacao;
  // O staff pode ter sobrescrito a decisão à mão depois da análise — nesse caso
  // o texto continua visível, mas marcado.
  const desatualizada = isJustificativaDesatualizada(
    justificativa,
    matriz.computed_at,
  );

  return (
    <TooltipProvider delayDuration={200}>
      <CorePanel
        icon={Compass}
        title="Priorização CORE"
        action={
          indice !== null || classification ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {indice !== null && (
                <span className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-1 font-mono text-sm font-semibold tabular-nums text-primary">
                  Índice CORE {indice.toFixed(2)}
                </span>
              )}
              {classification && (
                <span
                  className={cn(
                    "rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-[0.07em]",
                    CLASSIFICATION_TONE[classification],
                  )}
                >
                  {INDICE_CHIP[classification]?.label ?? classification}
                </span>
              )}
            </div>
          ) : undefined
        }
        bodyClassName="space-y-5"
      >
        {matriz.warnings.length > 0 && (
          <ul className="space-y-1">
            {matriz.warnings.map((w, i) => (
              <li
                key={i}
                className="text-xs text-amber-300 flex items-start gap-1.5"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{w}</span>
              </li>
            ))}
          </ul>
        )}

        {/* §A4 — Leitura combinada Índice × Financeiro */}
        <LeituraCombinadaBanner
          indiceCore={matriz.indice_core}
          financeiroScore={matriz.financeiro_score}
        />

        {/* Per-pilar cards */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PILAR_ORDER.map((pilar) => {
            // Um pilar sem evidência não recebe chave em `pilar_scores`
            // (ex.: Financeiro sem documento pontuado). Trata a chave
            // ausente como null pra renderizar "—" em vez de quebrar em
            // `undefined.toFixed`.
            const score = matriz.pilar_scores[pilar] ?? null;
            const isFinanceiro = pilar === "financeiro";
            // Os pilares do ciclo saltam do grid — é a informação que o
            // consultor procura primeiro: principal em primary, secundário
            // em laranja.
            const isPrincipal = matriz.pilar_principal === pilar;
            const isSecundario = matriz.pilar_secundario === pilar;
            const subs = SUBCRITERIOS_BY_PILAR[pilar];
            const scoreLookup = new Map<string, SubcriterioScoreRow[]>();
            for (const r of scores) {
              if (r.pilar !== pilar) continue;
              const arr = scoreLookup.get(r.subcriterio) ?? [];
              arr.push(r);
              scoreLookup.set(r.subcriterio, arr);
            }
            return (
              <div
                key={pilar}
                className={cn(
                  "min-w-0 space-y-2.5 rounded-lg border border-border bg-muted/20 p-3",
                  isPrincipal &&
                    "border-primary/50 bg-primary/[0.06] ring-1 ring-primary/25",
                  isSecundario &&
                    "border-orange-500/40 bg-orange-500/[0.05] ring-1 ring-orange-500/20",
                )}
              >
                  <div className="flex items-baseline justify-between gap-1">
                    <p
                      className={cn(
                        "text-[11px] font-semibold uppercase tracking-[0.12em]",
                        isPrincipal
                          ? "text-primary"
                          : isSecundario
                            ? "text-orange-400"
                            : "text-muted-foreground",
                      )}
                    >
                      {isFinanceiro
                        ? "Financeiro"
                        : PILAR_LABELS[pilar as Pilar]}
                    </p>
                    {isFinanceiro && (
                      <span className="text-[10px] text-muted-foreground">
                        validador
                      </span>
                    )}
                  </div>
                  {isPrincipal || isSecundario ? (
                    <p
                      className={cn(
                        "text-[10px] font-semibold uppercase tracking-wider",
                        isPrincipal ? "text-primary" : "text-orange-400",
                      )}
                    >
                      {isPrincipal ? "Pilar principal" : "Pilar secundário"}
                      {isPrincipal && matriz.desempate_por_efeito_dominio ? (
                        <span className="ml-1 font-normal normal-case italic text-muted-foreground">
                          (desempate por efeito dominó)
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  <p className={cn("text-2xl font-semibold tabular-nums", score === null && "text-muted-foreground")}>
                    {score === null ? "—" : score.toFixed(1)}
                  </p>
                  <ul className="space-y-1">
                    {subs.map((s) => {
                      const rows = scoreLookup.get(s) ?? [];
                      const avg = rows.length === 0
                        ? null
                        : rows.reduce((a, r) => a + r.nota, 0) / rows.length;
                      const minConfidence = rows.length === 0
                        ? null
                        : rows.some((r) => r.confidence === "low")
                          ? "low"
                          : rows.some((r) => r.confidence === "medium")
                            ? "medium"
                            : "high";
                      return (
                        <li
                          key={s}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="min-w-0 truncate text-muted-foreground">
                            {SUBCRITERIO_LABELS[s as keyof typeof SUBCRITERIO_LABELS]}
                          </span>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span
                                className={cn(
                                  "tabular-nums font-medium",
                                  minConfidence === "low" && "text-amber-300",
                                  minConfidence === null && "text-muted-foreground",
                                )}
                              >
                                {avg === null ? "—" : avg.toFixed(1)}
                              </span>
                            </TooltipTrigger>
                            {rows.length > 0 && (
                              <TooltipContent side="left" className="max-w-xs">
                                <div className="space-y-1">
                                  <p className="text-xs font-semibold">
                                    {SUBCRITERIO_LABELS[s as keyof typeof SUBCRITERIO_LABELS]} — {rows.length} respondente{rows.length === 1 ? "" : "s"}
                                  </p>
                                  {rows.map((r) => (
                                    <p key={r.id} className="text-[11px]">
                                      {r.respondent_kind === "dono" ? "Dono" : "Líder"} ·{" "}
                                      <span className="font-mono">{r.nota}</span> ·{" "}
                                      <span className="opacity-70">conf={r.confidence}</span>
                                    </p>
                                  ))}
                                </div>
                              </TooltipContent>
                            )}
                          </Tooltip>
                        </li>
                      );
                    })}
                  </ul>
              </div>
            );
          })}
        </section>

        {/* §A5 — Score de Impacto por pilar */}
        <ImpactoBreakdown
          impacto={matriz.impacto_by_pilar}
          justificativas={justificativa?.porPilar}
          proximoCiclo={(cycleNumber ?? 1) + 1}
          desatualizada={desatualizada}
        />

        {/* §A6 — Viabilidade */}
        <ViabilidadeBreakdown viabilidade={matriz.viabilidade} />

        {/* §A7 — Sustentação */}
        <SustentacaoBreakdown sustentacao={matriz.sustentacao} />

        {/* Sem linha "Pilar principal: X" — os cards do grid acima já saem
            destacados. `travado` continua visível como a TRAVA no §A7, e o
            desempate por efeito dominó vai no próprio card do principal. */}

        {/* Fecha a leitura: o retrato, a aposta do ciclo e o efeito colateral. */}
        <SinteseEstrategica sintese={justificativa?.sintese ?? null} />
      </CorePanel>
    </TooltipProvider>
  );
}
