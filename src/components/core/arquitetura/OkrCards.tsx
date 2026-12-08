/**
 * OKRs Estruturais — um card por pilar, KRs com barra de progresso.
 *
 * A barra só existe quando há medição (o view-model deixa `progressoPct`
 * nulo sem ela); no lugar aparece "Sem medição" — nunca uma barra chutada.
 */

import { Chip, Meter } from "@/components/core/ui/dense";
import { TEXT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { OkrVM } from "@/lib/core/arquitetura-view";

export function OkrCards({ okrs }: { okrs: OkrVM[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      {okrs.map((okr) => (
        <article
          key={okr.pilar}
          aria-label={okr.meta}
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3.5">
            <div className="min-w-0">
              <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {okr.meta}
                {okr.origem === "rascunho" ? " · rascunho" : ""}
              </p>
              <p className="text-[13px] font-semibold leading-snug">{okr.objetivo}</p>
            </div>
            <Chip tone={okr.progressoTone}>
              {okr.progressoPct === null ? "Sem medição" : `${okr.progressoPct}% concluído`}
            </Chip>
          </div>
          <ul className="flex flex-col gap-2.5 px-4 py-4">
            {okr.krs.map((kr) => (
              <li key={kr.numero} className="flex items-start gap-2.5">
                <span className="w-9 shrink-0 pt-0.5 font-mono text-[10px] font-bold text-primary">
                  KR {kr.numero}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="mb-1.5 text-[12px] leading-relaxed text-muted-foreground">
                    {kr.texto}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {kr.progressoPct === null ? (
                      <div
                        className="h-1 w-full max-w-[200px] rounded-full border border-dashed border-border"
                        aria-hidden
                      />
                    ) : (
                      <Meter
                        value={kr.progressoPct}
                        max={100}
                        tone={kr.tone}
                        label={`KR ${kr.numero}: ${kr.progressoPct}% da meta`}
                        className="h-1 w-full max-w-[200px]"
                      />
                    )}
                    <span className={cn("font-mono text-[10.5px] font-semibold", TEXT_TONE[kr.tone])}>
                      {kr.atualLabel}
                    </span>
                    <span className="text-[10.5px] text-muted-foreground/80">{kr.alvoLabel}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
