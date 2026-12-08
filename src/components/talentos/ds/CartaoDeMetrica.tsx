import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PartesDoValor } from "@/lib/talentos/formato";
import { Cartao, type SuperficieDoCartao } from "./Cartao";
import { RotuloDoCartao, MicroMeta, Valor } from "./Tipografia";

interface CartaoDeMetricaProps {
  icone: LucideIcon;
  rotulo: string;
  valor: PartesDoValor;
  meta?: string;
  alerta?: boolean;
  destaque?: boolean;
  superficie?: SuperficieDoCartao;
  microGrafico?: ReactNode;
  to?: string;
  onClick?: () => void;
  rotuloDaAcao?: string;
  className?: string;
}

function TrianguloDeAlerta() {
  return (
    <span
      className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center"
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4">
        <path
          d="M8 1.6 15 14H1L8 1.6Z"
          fill="var(--tal-alert)"
          stroke="#ffffff"
          strokeWidth={1.2}
        />
        <rect x="7.3" y="6" width="1.4" height="4" rx="0.7" fill="#ffffff" />
        <rect x="7.3" y="10.8" width="1.4" height="1.4" rx="0.7" fill="#ffffff" />
      </svg>
    </span>
  );
}

export function CartaoDeMetrica({
  icone: Icone,
  rotulo,
  valor,
  meta,
  alerta = false,
  destaque = false,
  superficie,
  microGrafico,
  to,
  onClick,
  rotuloDaAcao,
  className,
}: CartaoDeMetricaProps) {
  const invertido = destaque || superficie === "escuro" || superficie === "frio";
  const acaoClasses = cn(
    "flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)] focus-visible:ring-offset-2",
    invertido ? "bg-white text-[var(--tal-dark)]" : "bg-[var(--tal-dark)] text-white",
  );
  const rotuloAcao = rotuloDaAcao ?? `Abrir ${rotulo}`;

  return (
    <Cartao
      superficie={superficie ?? (destaque ? "destacado" : "padrao")}
      className={cn("flex min-h-[168px] flex-col justify-between", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "relative flex h-9 w-9 items-center justify-center rounded-full",
            invertido ? "border border-white/35" : "border border-[var(--tal-hairline)]",
          )}
        >
          <Icone className="h-4 w-4" strokeWidth={1.5} />
          {alerta && <TrianguloDeAlerta />}
        </span>

        {to ? (
          <Link to={to} aria-label={rotuloAcao} className={acaoClasses}>
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        ) : onClick ? (
          <button type="button" onClick={onClick} aria-label={rotuloAcao} className={acaoClasses}>
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
          </button>
        ) : null}
      </div>

      <div className="mt-6">
        <RotuloDoCartao className={invertido ? "text-white/85" : "text-[var(--tal-ink-2)]"}>
          {rotulo}
        </RotuloDoCartao>
        <div className="mt-1.5 flex items-end justify-between gap-3">
          <Valor partes={valor} invertido={invertido} />
          {microGrafico && <span className="shrink-0 pb-0.5">{microGrafico}</span>}
        </div>
        {meta && (
          <MicroMeta className={cn("mt-1.5", invertido && "text-white/70")}>{meta}</MicroMeta>
        )}
      </div>
    </Cartao>
  );
}
