/**
 * "Os 3 Entregáveis da Arquitetura" — Blueprint · OKRs + KPIs · RACI.
 *
 * Cada card resume o que existe (fatos derivados dos artefatos) e o estado
 * agregado por pilar. Os fatos vêm prontos do view-model; aqui é só layout.
 */

import { Boxes, Grid3x3, Target } from "lucide-react";
import { Chip } from "@/components/core/ui/dense";
import type { EntregavelVM } from "@/lib/core/arquitetura-view";

const ICONE: Record<EntregavelVM["key"], typeof Boxes> = {
  blueprint: Boxes,
  okr: Target,
  raci: Grid3x3,
};

export function EntregaveisCards({ entregaveis }: { entregaveis: EntregavelVM[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {entregaveis.map((e) => {
        const Icon = ICONE[e.key];
        return (
          <article
            key={e.key}
            aria-label={`Entregável — ${e.titulo}`}
            className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="border-b border-border px-5 pb-4 pt-5">
              <Icon className="mb-3 h-5 w-5 text-primary" aria-hidden />
              <h3 className="text-[15px] font-bold">{e.titulo}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                {e.descricao}
              </p>
            </div>
            <ul className="flex flex-1 flex-col gap-2 px-5 py-4">
              {e.fatos.length === 0 ? (
                <li className="text-[12px] italic text-muted-foreground/80">
                  Ainda não iniciado neste ciclo.
                </li>
              ) : (
                e.fatos.map((f, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-[12px] leading-relaxed text-muted-foreground"
                  >
                    <span className="mt-0.5 text-primary" aria-hidden>
                      ·
                    </span>
                    <span>{f}</span>
                  </li>
                ))
              )}
            </ul>
            <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
              <Chip tone={e.statusTone}>{e.statusLabel}</Chip>
              {e.meta ? (
                <span className="text-[11px] text-muted-foreground/80">{e.meta}</span>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
