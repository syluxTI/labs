/**
 * Ícone "?" ao lado do título de um card de trabalho do consultor — clicável,
 * abre um popup com: o que é · para que serve · se bloqueia ou não o avanço
 * de fase (explícito nos dois casos).
 *
 * Popover, não HoverCard: clique/toque nativo nos dois mundos (o
 * `GlossaryTerm` precisou de um workaround mobile com HoverCard que aqui não
 * existe) — e não Dialog, porque ajuda inline não é decisão.
 *
 * Mesma restrição do GlossaryTerm: o trigger é um <button>, então NUNCA
 * renderizar dentro de outro botão/trigger. Dentro de <CardTitle> é seguro.
 *
 * Os textos vivem em `src/lib/core/ajuda-cards.ts` (catálogo central).
 */
import { HelpCircle } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { AJUDA_CARDS, type AjudaCardId } from "@/lib/core/ajuda-cards";

/** Selo de responsável: de quem é a ação que o card descreve. */
const DEPENDE_LABELS = {
  consultor: "Depende do consultor",
  cliente: "Depende do cliente",
  consultor_e_cliente: "Depende do consultor e do cliente",
} as const;

export function CardAjuda({
  id,
  className,
}: {
  id: AjudaCardId;
  className?: string;
}) {
  const ajuda = AJUDA_CARDS[id];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`O que é ${ajuda.titulo}`}
          className={cn(
            "inline-flex items-center align-middle text-muted-foreground transition-colors hover:text-primary",
            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-full",
            className,
          )}
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-3 text-sm" side="bottom" align="start">
        <p className="font-semibold leading-snug">{ajuda.titulo}</p>
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            O que é
          </p>
          <p className="text-muted-foreground leading-relaxed">{ajuda.oQueE}</p>
        </div>
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Para que serve
          </p>
          <p className="text-muted-foreground leading-relaxed">
            {ajuda.paraQueServe}
          </p>
        </div>
        <div className="space-y-1.5 border-t border-border pt-3">
          <div className="flex flex-wrap gap-1.5">
            {ajuda.avanco.tipo === "gate" ? (
              <Badge className="border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/10">
                Precisa ser concluído para o cliente avançar de fase
              </Badge>
            ) : ajuda.avanco.tipo === "pre_requisito" ? (
              <Badge
                variant="outline"
                className="border-amber-500/30 text-amber-300"
              >
                Precisa ser concluído para o cliente avançar (pré-requisito)
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-emerald-500/25 text-emerald-400"
              >
                Não bloqueia o avanço de fase
              </Badge>
            )}
            <Badge variant="outline" className="text-muted-foreground">
              {DEPENDE_LABELS[ajuda.avanco.dependeDe]}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {ajuda.avanco.detalhe}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
