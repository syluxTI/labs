/**
 * "Por que Blueprint, OKR e RACI — e não outros instrumentos" — a
 * justificativa metodológica em três colunas, com um destaque por coluna
 * (o do OKR cita um KR real do ciclo quando existe).
 */

import { Scale } from "lucide-react";
import { MicroLabel } from "@/components/core/ui/dense";
import type { ArquiteturaViewModel } from "@/lib/core/arquitetura-view";

export function DecisaoInstrumentos({
  decisao,
}: {
  decisao: ArquiteturaViewModel["decisao"];
}) {
  return (
    <section
      aria-label={decisao.titulo}
      className="rounded-xl border border-primary/25 bg-primary/[0.04] px-5 py-5 md:px-6"
    >
      <h2 className="mb-3.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
        <Scale className="h-4 w-4" aria-hidden />
        {decisao.titulo}
      </h2>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {decisao.colunas.map((c) => (
          <div key={c.label}>
            <MicroLabel tone={c.tone} className="mb-1.5">
              {c.label}
            </MicroLabel>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              {c.texto}{" "}
              <strong className="font-semibold text-foreground">{c.destaque}</strong>
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
