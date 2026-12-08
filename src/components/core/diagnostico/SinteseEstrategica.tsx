/**
 * Síntese Estratégica do Diagnóstico — os três blocos que fecham a leitura:
 * o que os dados revelam · o que o CORE vai atacar · o que muda como
 * consequência.
 *
 * Usado nas duas pontas: no painel do Diagnóstico (staff + dono, via
 * `MatrizDiagnosticoPanel`) e na Priorização do cliente. Bloco em primary
 * tint com ícone `Scale`, pra ler como fecho da decisão, não como um card
 * avulso.
 */
import { Scale } from "lucide-react";

import { MicroLabel } from "@/components/core/ui/dense";
import type { SinteseEstrategicaVM } from "@/lib/core/matriz-justificativa";
import { cn } from "@/lib/utils";

const COLUNAS = [
  {
    key: "dadosRevelam",
    label: "O que os dados revelam",
    tone: "red",
  },
  {
    key: "coreVaiAtacar",
    label: "O que o CORE vai atacar",
    tone: "yellow",
  },
  {
    key: "mudaComoConsequencia",
    label: "O que muda como consequência",
    tone: "green",
  },
] as const;

export function SinteseEstrategica({
  sintese,
  className,
}: {
  sintese: SinteseEstrategicaVM | null;
  className?: string;
}) {
  if (!sintese) return null;

  return (
    <section
      aria-label="Síntese Estratégica do Diagnóstico"
      className={cn(
        "rounded-xl border border-primary/25 bg-primary/[0.05] px-5 py-5 md:px-6 md:py-6",
        className,
      )}
    >
      <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-[0.1em] text-primary">
        <Scale className="h-4 w-4" aria-hidden />
        Síntese Estratégica do Diagnóstico
      </h2>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {COLUNAS.map((col) => (
          <div key={col.key}>
            <MicroLabel tone={col.tone} className="mb-2">
              {col.label}
            </MicroLabel>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              {sintese[col.key]}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
