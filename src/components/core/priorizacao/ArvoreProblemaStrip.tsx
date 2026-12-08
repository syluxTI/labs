/**
 * Árvore de Problema — sintoma → estrutura comprometida → causa raiz.
 *
 * Reads left-to-right on desktop and top-to-bottom on mobile; the accent edge
 * flips from left border to top border with it. One strip per documented
 * node, grouped by pilar.
 */

import { Fragment } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Chip, DenseCard, MicroLabel, SectionTitle } from "@/components/core/ui/dense";
import { cn } from "@/lib/utils";
import type { ArvoreNodeVM, PriorizacaoViewModel, Tone } from "@/lib/core/priorizacao-view";

const LEVELS: ReadonlyArray<{
  key: keyof Pick<ArvoreNodeVM, "sintoma" | "estrutura" | "causaRaiz">;
  label: string;
  tone: Tone;
}> = [
  { key: "sintoma", label: "Sintoma", tone: "red" },
  { key: "estrutura", label: "Estrutura comprometida", tone: "orange" },
  { key: "causaRaiz", label: "Causa raiz", tone: "green" },
];

function Arrow() {
  return (
    <>
      <ArrowRight
        className="mx-3 hidden h-5 w-5 shrink-0 text-primary/50 md:block"
        aria-hidden
      />
      <ArrowDown
        className="mx-auto h-5 w-5 shrink-0 text-primary/50 md:hidden"
        aria-hidden
      />
    </>
  );
}

function NodeStrip({ node, isMock }: { node: ArvoreNodeVM; isMock: boolean }) {
  return (
    <div className="space-y-2">
      {node.pilarLabel ? (
        <MicroLabel>{node.pilarLabel}</MicroLabel>
      ) : null}
      <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center md:gap-0">
        {LEVELS.map((level, i) => {
          const nivel = node[level.key];
          return (
            <Fragment key={level.key}>
              {i > 0 ? <Arrow /> : null}
              <DenseCard accent={level.tone} className="p-4">
                <MicroLabel tone={level.tone} className="mb-2">
                  {level.label}
                </MicroLabel>
                {/* Manchete e evidência: nós antigos só têm a evidência. */}
                {nivel.titulo ? (
                  <p
                    className={cn(
                      "mb-1.5 text-[13px] font-semibold leading-snug text-foreground",
                      isMock && "select-none",
                    )}
                  >
                    {nivel.titulo}
                  </p>
                ) : null}
                <p
                  className={cn(
                    "text-[13px] leading-relaxed text-muted-foreground",
                    isMock && "select-none",
                  )}
                >
                  {nivel.texto}
                </p>
              </DenseCard>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

export function ArvoreProblemaStrip({
  arvore,
}: {
  arvore: PriorizacaoViewModel["arvore"];
}) {
  if (arvore.nodes.length === 0) return null;
  const isMock = arvore.source === "mock";

  return (
    <section className="space-y-3">
      <SectionTitle trailing={isMock ? <Chip>Exemplo</Chip> : undefined}>
        Árvore de Problema — causa raiz documentada
      </SectionTitle>

      <div className="space-y-4">
        {arvore.nodes.map((n) => (
          <NodeStrip key={n.id} node={n} isMock={isMock} />
        ))}
      </div>

      {arvore.notas ? (
        <p className="text-[13px] italic text-muted-foreground/80">
          {arvore.notas}
        </p>
      ) : null}
    </section>
  );
}
