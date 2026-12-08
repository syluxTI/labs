/**
 * Blueprint da Área — o fluxo estrutural em camadas.
 *
 * Camadas (Entrada → Execução e controle → Saída e feedback), cada uma com
 * seus nós (título, R/A e critérios), a régua de etapas sequenciais e o trio
 * gargalo → intervenção → meta. Quando o relatório não trouxe o fluxo, o
 * view-model já reduziu isso a uma camada de processos críticos — o layout
 * não precisa saber.
 */

import { Chip } from "@/components/core/ui/dense";
import {
  BORDER_TOP_TONE,
  SOFT_TONE,
  TEXT_TONE,
} from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { BlueprintVM } from "@/lib/core/arquitetura-view";

function Conector() {
  return (
    <div className="flex items-center justify-center gap-1 py-1.5" aria-hidden>
      <span className="h-1.5 w-1.5 rounded-full bg-border" />
      <span className="h-px flex-1 bg-border" />
      <span className="h-1.5 w-1.5 rounded-full bg-border" />
    </div>
  );
}

export function BlueprintFluxo({
  blueprint,
  empresa,
}: {
  blueprint: BlueprintVM;
  empresa: string;
}) {
  const { camadas, etapas, gim } = blueprint;

  return (
    <article
      aria-label={`Blueprint — ${blueprint.label}`}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold">
            {blueprint.label} · {empresa}
          </span>
          <Chip>{blueprint.role === "principal" ? "Pilar principal" : "Pilar secundário"}</Chip>
          <Chip tone={blueprint.statusTone}>{blueprint.statusLabel}</Chip>
          {blueprint.origem === "rascunho" ? <Chip tone="amber">Rascunho do consultor</Chip> : null}
        </div>
        <span className="text-[11px] text-muted-foreground/80">{blueprint.resumo}</span>
      </div>

      <div className="space-y-0 p-5">
        {camadas.map((camada, i) => (
          <div key={camada.nome}>
            {i > 0 ? <Conector /> : null}
            <p
              className={cn(
                "pb-3 text-center text-[10px] font-semibold uppercase tracking-[0.12em]",
                TEXT_TONE[camada.tone],
              )}
            >
              ── {camada.nome} ──
            </p>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              {camada.nos.map((no) => (
                <div
                  key={no.titulo}
                  className={cn(
                    "rounded-lg border border-border border-t-2 bg-background px-4 py-3.5",
                    BORDER_TOP_TONE[camada.tone],
                  )}
                >
                  <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[12px] font-semibold">{no.titulo}</p>
                    {no.quem ? (
                      <span className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {no.quem}
                      </span>
                    ) : null}
                  </div>
                  {no.itens.length > 0 ? (
                    <ul className="space-y-0.5">
                      {no.itens.map((item, k) => (
                        <li
                          key={k}
                          className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground"
                        >
                          <span className="text-primary" aria-hidden>
                            ·
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ))}

        {etapas.length > 0 ? (
          <ol
            aria-label="Fluxo resumido"
            className="mt-5 flex items-center overflow-x-auto rounded-lg border border-border bg-muted/40"
          >
            {etapas.map((etapa, i) => (
              <li key={`${i}-${etapa}`} className="flex min-w-0 flex-1 items-center">
                <div className="flex-1 px-2 py-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {i + 1}
                  </p>
                  <p className="truncate text-[11.5px] font-semibold" title={etapa}>
                    {etapa}
                  </p>
                </div>
                {i < etapas.length - 1 ? (
                  <span className="px-1 text-[11px] text-border" aria-hidden>
                    →
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}

        {gim.length > 0 ? (
          <div className={cn("mt-3.5 grid grid-cols-1 gap-2.5", gim.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2")}>
            {gim.map((g) => (
              <div key={g.key} className={cn("rounded-lg border px-4 py-3.5", SOFT_TONE[g.tone])}>
                <p className={cn("mb-1 text-[10px] font-semibold uppercase tracking-[0.1em]", TEXT_TONE[g.tone])}>
                  {g.label}
                </p>
                <p className="mb-1 text-[12.5px] font-semibold">{g.titulo}</p>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">{g.texto}</p>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
