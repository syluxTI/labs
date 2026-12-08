import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Sobrancelha } from "./Tipografia";

interface PainelEscuroProps {
  children: ReactNode;
  className?: string;
}

export function PainelEscuro({ children, className }: PainelEscuroProps) {
  return (
    <section className={cn("tal-painel-escuro text-white", className)}>
      <div className="px-5 py-8 md:px-8 md:py-10">{children}</div>
    </section>
  );
}

export interface PontoDoHistorico {
  rotulo: string;
  primeira: number;
  segunda: number;
}

interface GraficoHistoricoProps {
  pontos: PontoDoHistorico[];
  nomePrimeira: string;
  nomeSegunda: string;
  titulo: string;
  descricao?: string;
  className?: string;
}

export function GraficoHistorico({
  pontos,
  nomePrimeira,
  nomeSegunda,
  titulo,
  descricao,
  className,
}: GraficoHistoricoProps) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const maximo = Math.max(1, ...pontos.flatMap((p) => [p.primeira, p.segunda]));

  return (
    <div className={cn("min-w-0", className)}>
      <Sobrancelha className="text-white/55">{titulo}</Sobrancelha>
      {descricao && <p className="mt-1 text-[0.8125rem] text-white/60">{descricao}</p>}

      <div className="mt-5 flex items-center gap-4 text-[0.6875rem] text-white/65">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: "var(--tal-warm)" }}
            aria-hidden="true"
          />
          {nomePrimeira}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: "var(--tal-slate)" }}
            aria-hidden="true"
          />
          {nomeSegunda}
        </span>
      </div>

      <div className="relative mt-4">
        <div className="flex h-[168px] items-end gap-2">
          {pontos.map((ponto, i) => (
            <button
              key={`${ponto.rotulo}-${i}`}
              type="button"
              onMouseEnter={() => setAtivo(i)}
              onMouseLeave={() => setAtivo(null)}
              onFocus={() => setAtivo(i)}
              onBlur={() => setAtivo(null)}
              aria-label={`${ponto.rotulo}: ${ponto.primeira} ${nomePrimeira}, ${ponto.segunda} ${nomeSegunda}`}
              className="group relative flex h-full min-w-0 flex-1 items-end justify-center gap-1 rounded-md px-0.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
            >
              <span
                className="w-full max-w-[28px] rounded-t-[4px] transition-opacity"
                style={{
                  height: `${Math.max(2, (ponto.primeira / maximo) * 100)}%`,
                  background: "var(--tal-warm)",
                  opacity: ativo === null || ativo === i ? 1 : 0.4,
                }}
              />
              <span
                className="w-full max-w-[28px] rounded-t-[4px] transition-opacity"
                style={{
                  height: `${Math.max(2, (ponto.segunda / maximo) * 100)}%`,
                  background: "var(--tal-slate)",
                  opacity: ativo === null || ativo === i ? 1 : 0.4,
                }}
              />
              {ativo === i && (
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-white/12 bg-[#171717] px-3 py-2 text-left shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                  <span className="block text-[0.6875rem] uppercase tracking-[0.06em] text-white/55">
                    {ponto.rotulo}
                  </span>
                  <span className="tal-tabular mt-0.5 block text-[0.8125rem] text-white">
                    {ponto.primeira} {nomePrimeira}
                  </span>
                  <span className="tal-tabular block text-[0.8125rem] text-white/70">
                    {ponto.segunda} {nomeSegunda}
                  </span>
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2 text-[0.625rem] uppercase tracking-[0.06em] text-white/45">
          {pontos.map((ponto, i) => (
            <span key={`${ponto.rotulo}-rotulo-${i}`} className="flex-1 text-center">
              {ponto.rotulo}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

interface CarrosselProps {
  children: ReactNode;
  titulo: string;
  descricao?: string;
  className?: string;
}

export function Carrossel({ children, titulo, descricao, className }: CarrosselProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <Sobrancelha className="text-white/55">{titulo}</Sobrancelha>
      {descricao && <p className="mt-1 text-[0.8125rem] text-white/60">{descricao}</p>}
      <div className="tal-rolagem-horizontal mt-5 flex gap-3 overflow-x-auto pb-1">
        {children}
      </div>
    </div>
  );
}

interface CartaoDoCarrosselProps {
  cabecalho: string;
  titulo: string;
  children?: ReactNode;
  gradiente?: "quente" | "frio";
  className?: string;
}

export function CartaoDoCarrossel({
  cabecalho,
  titulo,
  children,
  gradiente = "quente",
  className,
}: CartaoDoCarrosselProps) {
  return (
    <article
      className={cn(
        "flex w-[232px] shrink-0 flex-col overflow-hidden rounded-[var(--tal-radius-card)] border border-white/12 bg-white/[0.04]",
        className,
      )}
    >
      <div
        className={cn(
          "px-4 py-3",
          gradiente === "quente" ? "tal-gradiente-destaque" : "tal-gradiente-frio",
        )}
      >
        <p className="text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-white/80">
          {cabecalho}
        </p>
        <p className="mt-0.5 text-[0.875rem] font-semibold leading-tight text-white">
          {titulo}
        </p>
      </div>
      {children && <div className="flex-1 px-4 py-3 text-[0.75rem] text-white/70">{children}</div>}
    </article>
  );
}
