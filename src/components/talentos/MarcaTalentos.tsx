import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface MarcaTalentosProps {
  className?: string;
  comoLink?: boolean;
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
      <g
        stroke="var(--tal-warm)"
        strokeWidth={2.6}
        strokeLinecap="round"
        transform="translate(16 16)"
      >
        <line x1="0" y1="-11" x2="0" y2="11" />
        <line x1="0" y1="-11" x2="0" y2="11" transform="rotate(36)" />
        <line x1="0" y1="-11" x2="0" y2="11" transform="rotate(72)" />
        <line x1="0" y1="-11" x2="0" y2="11" transform="rotate(108)" />
        <line x1="0" y1="-11" x2="0" y2="11" transform="rotate(144)" />
      </g>
    </svg>
  );
}

export function MarcaTalentos({ className, comoLink = true }: MarcaTalentosProps) {
  const conteudo = (
    <>
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--tal-hairline)] bg-white">
        <Mark />
      </span>
      <span className="leading-tight">
        <span className="block text-[0.9375rem] font-semibold tracking-[-0.01em]">
          BRL Talentos
        </span>
        <span className="block text-[0.6875rem] text-[var(--tal-ink-2)]">
          Recrutamento e seleção
        </span>
      </span>
    </>
  );

  if (!comoLink) {
    return <div className={cn("flex items-center gap-2.5", className)}>{conteudo}</div>;
  }

  return (
    <Link
      to="/talentos"
      className={cn(
        "flex items-center gap-2.5 rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)] focus-visible:ring-offset-2",
        className,
      )}
      aria-label="BRL Talentos: visão geral"
    >
      {conteudo}
    </Link>
  );
}
