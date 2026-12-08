import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

export interface AbaEmPilula {
  id: string;
  rotulo: string;
  to: string;
  fim?: boolean;
}

interface NavegacaoEmPilulasProps {
  abas: AbaEmPilula[];
  className?: string;
  rotuloDaNavegacao?: string;
}

const BASE_PILULA =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)] focus-visible:ring-offset-2";

export function NavegacaoEmPilulas({
  abas,
  className,
  rotuloDaNavegacao = "Seções do Talentos",
}: NavegacaoEmPilulasProps) {
  return (
    <nav
      aria-label={rotuloDaNavegacao}
      className={cn("tal-rolagem-horizontal flex items-center gap-1.5 overflow-x-auto", className)}
    >
      {abas.map((aba) => (
        <NavLink
          key={aba.id}
          to={aba.to}
          end={aba.fim}
          className={({ isActive }) =>
            cn(
              BASE_PILULA,
              "h-9 px-3.5 text-[0.8125rem] font-medium",
              isActive
                ? "bg-[var(--tal-dark)] text-white"
                : "border border-[var(--tal-pill-line)] bg-transparent text-[var(--tal-ink)] hover:bg-black/[0.04]",
            )
          }
        >
          {aba.rotulo}
        </NavLink>
      ))}
    </nav>
  );
}

export interface OpcaoDeFiltro<T extends string> {
  id: T;
  rotulo: string;
}

interface FiltroEmPilulasProps<T extends string> {
  opcoes: OpcaoDeFiltro<T>[];
  valor: T;
  onChange: (valor: T) => void;
  rotulo: string;
  className?: string;
  invertido?: boolean;
}

export function FiltroEmPilulas<T extends string>({
  opcoes,
  valor,
  onChange,
  rotulo,
  className,
  invertido = false,
}: FiltroEmPilulasProps<T>) {
  return (
    <div
      role="group"
      aria-label={rotulo}
      className={cn("tal-rolagem-horizontal flex items-center gap-1.5 overflow-x-auto", className)}
    >
      {opcoes.map((opcao) => {
        const ativo = opcao.id === valor;
        return (
          <button
            key={opcao.id}
            type="button"
            aria-pressed={ativo}
            onClick={() => onChange(opcao.id)}
            className={cn(
              BASE_PILULA,
              "h-8 px-3 text-[0.75rem] font-medium",
              ativo
                ? invertido
                  ? "bg-white text-[var(--tal-dark)]"
                  : "bg-[var(--tal-dark)] text-white"
                : invertido
                  ? "border border-white/25 text-white/80 hover:bg-white/10"
                  : "border border-[var(--tal-pill-line)] text-[var(--tal-ink)] hover:bg-black/[0.04]",
            )}
          >
            {opcao.rotulo}
          </button>
        );
      })}
    </div>
  );
}

interface PilulaProps {
  children: ReactNode;
  tom?: "neutro" | "escuro" | "quente" | "frio" | "alerta" | "bom";
  className?: string;
}

const TONS: Record<NonNullable<PilulaProps["tom"]>, string> = {
  neutro: "border border-[var(--tal-pill-line)] text-[var(--tal-ink-2)]",
  escuro: "bg-[var(--tal-dark)] text-white",
  quente: "border border-[var(--tal-warm)]/45 bg-[var(--tal-warm)]/20 text-[#7a5411]",
  frio: "border border-[var(--tal-slate)]/40 bg-[var(--tal-slate)]/18 text-[#2f4a59]",
  alerta: "border border-[var(--tal-alert)]/35 bg-[var(--tal-alert)]/14 text-[#a93612]",
  bom: "border border-[#1e7a4b]/35 bg-[#1e7a4b]/12 text-[#14603a]",
};

export function Pilula({ children, tom = "neutro", className }: PilulaProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-medium",
        TONS[tom],
        className,
      )}
    >
      {children}
    </span>
  );
}
