import { useState } from "react";
import { HelpCircle } from "lucide-react";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

interface GlossaryTermProps {
  /** Texto exibido (preserva caixa/acentos do original). */
  termo: string;
  /** Definição em linguagem simples. */
  definicao: string;
  className?: string;
}

/**
 * Termo do glossário: mostra a palavra com um pequeno "?" no canto
 * superior-esquerdo. No desktop abre por hover; no mobile, por toque.
 */
export function GlossaryTerm({ termo, definicao, className }: GlossaryTermProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  return (
    <HoverCard
      openDelay={150}
      closeDelay={100}
      {...(isMobile ? { open, onOpenChange: setOpen } : {})}
    >
      <HoverCardTrigger asChild>
        <button
          type="button"
          aria-label={`O que significa ${termo}`}
          onClick={isMobile ? () => setOpen((v) => !v) : undefined}
          className={cn(
            // 'relative inline' ancora o "?" no canto superior-esquerdo.
            "relative inline cursor-help rounded-sm font-medium underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary",
            className,
          )}
        >
          <HelpCircle
            aria-hidden="true"
            className="absolute -left-2 -top-1.5 h-2.5 w-2.5 text-primary"
          />
          {termo}
        </button>
      </HoverCardTrigger>
      <HoverCardContent className="w-72 text-xs" side="top">
        <p className="mb-1 font-semibold">{termo}</p>
        <p className="leading-relaxed text-muted-foreground">{definicao}</p>
      </HoverCardContent>
    </HoverCard>
  );
}
