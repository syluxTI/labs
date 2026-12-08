import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { PartesDoValor } from "@/lib/talentos/formato";

interface ValorProps {
  partes: PartesDoValor;
  className?: string;
  tamanho?: "kpi" | "score";
  invertido?: boolean;
}

export function Valor({ partes, className, tamanho = "kpi", invertido = false }: ValorProps) {
  const corSecundaria = invertido ? "text-white/70" : "text-[var(--tal-ink-2)]";
  return (
    <span
      className={cn(
        "tal-tabular inline-flex items-baseline",
        tamanho === "score" ? "tal-score" : "tal-kpi",
        className,
      )}
    >
      {partes.prefixo && (
        <span className={cn("tal-kpi-fracao mr-0.5", corSecundaria)}>{partes.prefixo}</span>
      )}
      <span>{partes.inteiro}</span>
      {partes.fracao && (
        <span className={cn("tal-kpi-fracao", corSecundaria)}>{partes.fracao}</span>
      )}
      {partes.sufixo && (
        <span className={cn("tal-kpi-fracao ml-0.5", corSecundaria)}>{partes.sufixo}</span>
      )}
    </span>
  );
}

interface TextoProps {
  children: ReactNode;
  className?: string;
}

export function TituloDaPagina({ children, className }: TextoProps) {
  return <h1 className={cn("tal-page-title", className)}>{children}</h1>;
}

export function RotuloDoCartao({ children, className }: TextoProps) {
  return <p className={cn("tal-card-label", className)}>{children}</p>;
}

export function MicroMeta({ children, className }: TextoProps) {
  return (
    <p className={cn("tal-micro text-[var(--tal-ink-2)]", className)}>{children}</p>
  );
}

export function Sobrancelha({ children, className }: TextoProps) {
  return (
    <p
      className={cn(
        "text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[var(--tal-ink-2)]",
        className,
      )}
    >
      {children}
    </p>
  );
}
