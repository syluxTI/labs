/**
 * Decision-focused view of `core.matriz_decisao` for the Priorização
 * page. Surfaces pilar_principal/secundário, filtro financeiro, impacto
 * totals per pilar, viabilidade + sustentação, plus a "Recalcular"
 * button that fires `core-compute-matriz`. The sibling
 * `MatrizDiagnosticoPanel` covers the score-focused view in Fase 2.
 */

import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  CheckCircle2,
  Grid3x3,
  RefreshCw,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Chip } from "@/components/core/ui/dense";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { cn } from "@/lib/utils";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import { useComputeMatriz, type MatrizDecisaoRow } from "@/hooks/core/useMatrizDecisao";
// Rótulos e tons vivem em um lugar só — ver `priorizacao-view`.
import { CORTE_LABEL, SUSTENTACAO_CHIP } from "@/lib/core/priorizacao-view";
import { TEXT_TONE } from "@/lib/core/dense-tones";

interface Props {
  matriz: MatrizDecisaoRow | null;
  cycleId: string;
  /** Only staff can trigger recompute. */
  canRecompute: boolean;
}

const SUSTENTACAO_TONE: Record<string, string> = Object.fromEntries(
  Object.entries(SUSTENTACAO_CHIP).map(([k, v]) => [k, TEXT_TONE[v.tone]]),
);

const PILARES_ORDER: Pilar[] = ["receita", "operacao", "pessoas", "gestao"];

export function MatrizDecisaoCard({ matriz, cycleId, canRecompute }: Props) {
  const compute = useComputeMatriz();

  return (
    <CorePanel
      icon={Grid3x3}
      title="Matriz de Decisão CORE"
      description={
        <>
          Computada a partir de `core.subcriterio_scores`. §A4-A9 do
          CORE_Ref_Calculo.
          {matriz?.computed_at && (
            <span className="mt-1 block text-[11px] tabular-nums">
              Atualizada em {new Date(matriz.computed_at).toLocaleString("pt-BR")}
            </span>
          )}
        </>
      }
      action={
        canRecompute ? (
          <Button
            size="sm"
            variant="outline"
            className="shrink-0"
            disabled={compute.isPending}
            onClick={() => compute.mutate({ cycle_id: cycleId })}
          >
            <RefreshCw
              className={cn("h-4 w-4 mr-1.5", compute.isPending && "animate-spin")}
            />
            Recalcular
          </Button>
        ) : undefined
      }
      bodyClassName="space-y-4"
    >
      {!matriz ? (
        <CoreEmptyState className="py-6">
          A matriz ainda não foi computada. Pontue os pilares ou clique em
          "Recalcular" depois que as entrevistas estiverem extraídas.
        </CoreEmptyState>
      ) : (
        <>
          {/* Decision row */}
          <div
            className={cn(
              "rounded-lg border px-4 py-3",
              matriz.travado
                ? "border-destructive/30 bg-destructive/10"
                : "border-primary/25 bg-primary/[0.06]",
            )}
          >
            {matriz.travado ? (
              <div className="flex items-start gap-2 text-sm">
                <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-destructive">
                    Sustentação trava o crescimento
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    §A7: com sustentação ≤ 25, o CORE não recomenda pilar de
                    crescimento. Concentrar em estabilização antes do próximo ciclo.
                  </p>
                </div>
              </div>
            ) : matriz.pilar_principal ? (
              <div className="flex flex-wrap items-center gap-3">
                <TrendingUp className="h-4 w-4 text-primary shrink-0" />
                <div className="text-sm">
                  <span className="text-muted-foreground">Pilar principal: </span>
                  <span className="font-semibold">
                    {PILAR_LABELS[matriz.pilar_principal]}
                  </span>
                  {matriz.pilar_secundario && (
                    <>
                      <span className="text-muted-foreground"> · Secundário: </span>
                      <span className="font-semibold">
                        {PILAR_LABELS[matriz.pilar_secundario]}
                      </span>
                    </>
                  )}
                  {matriz.corte && (
                    <Chip tone="neutral" className="ml-2">
                      {CORTE_LABEL[matriz.corte]}
                    </Chip>
                  )}
                  {matriz.desempate_por_efeito_dominio && (
                    <span className="ml-2 text-[11px] text-muted-foreground italic">
                      (desempate por efeito dominó)
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nenhum pilar qualificado ainda — capture filtro financeiro e
                impacto para cada pilar e recalcule.
              </p>
            )}
          </div>

          {/* Per-pilar impact + filtro financeiro grid */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PILARES_ORDER.map((p) => {
              const impacto = matriz.impacto_by_pilar?.[p];
              const filtro = matriz.filtro_financeiro_by_pilar?.[p];
              return (
                <div
                  key={p}
                  className="space-y-2 rounded-lg border border-border bg-muted/20 p-3"
                >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        {PILAR_LABELS[p]}
                      </p>
                      {filtro === undefined ? (
                        <span className="text-[10px] text-muted-foreground">—</span>
                      ) : filtro ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-label="Qualificado pelo filtro financeiro" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-muted-foreground" aria-label="Fora do filtro financeiro" />
                      )}
                    </div>
                    <p className="text-2xl font-semibold tabular-nums">
                      {impacto?.total ?? "—"}
                      <span className="text-xs text-muted-foreground font-normal ml-1">
                        /20
                      </span>
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      impacto (R+E+D+Dom)
                    </p>
                    {(() => {
                      // §A4 em prosa: a validação de receita do pilar — o
                      // que a falha dele custa hoje. Matrizes antigas não
                      // têm o campo; some em vez de ocupar espaço.
                      const frase = (impacto?.components as
                        | { filtro_financeiro?: { impacto_financeiro?: string } }
                        | undefined)?.filtro_financeiro?.impacto_financeiro;
                      return frase ? (
                        <p className="text-[11px] leading-snug text-muted-foreground border-t border-border/40 pt-1.5">
                          {frase}
                        </p>
                      ) : null;
                    })()}
                </div>
              );
            })}
          </section>

          {/* Viabilidade + Sustentação */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Viabilidade
              </p>
              {matriz.viabilidade ? (
                <p className="text-2xl font-semibold tabular-nums mt-1">
                  {matriz.viabilidade.total}
                  <span className="text-xs text-muted-foreground font-normal ml-1">
                    /25 · {matriz.viabilidade.classification}
                  </span>
                </p>
              ) : (
                <p className="text-sm text-muted-foreground mt-1">não pontuada</p>
              )}
            </div>
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Sustentação
              </p>
              {matriz.sustentacao ? (
                <>
                  <p
                    className={cn(
                      "text-2xl font-semibold tabular-nums mt-1",
                      SUSTENTACAO_TONE[matriz.sustentacao.classification],
                    )}
                  >
                    {matriz.sustentacao.total}
                    <span className="text-xs text-muted-foreground font-normal ml-1">
                      /75 · {matriz.sustentacao.classification}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Centralização {matriz.sustentacao.centralizacao} ·
                    Responsabilidade {matriz.sustentacao.responsabilidade} ·
                    Crescimento {matriz.sustentacao.capacidade_crescimento}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground mt-1">não pontuada</p>
              )}
            </div>
          </section>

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
        </>
      )}
    </CorePanel>
  );
}
