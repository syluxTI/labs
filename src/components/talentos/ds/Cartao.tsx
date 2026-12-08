import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SuperficieDoCartao = "padrao" | "destacado" | "frio" | "escuro" | "vazia";

interface CartaoProps {
  children: ReactNode;
  superficie?: SuperficieDoCartao;
  className?: string;
  semPadding?: boolean;
  as?: "div" | "section" | "article" | "li";
}

const SUPERFICIES: Record<SuperficieDoCartao, string> = {
  padrao: "bg-white text-[var(--tal-ink)] border border-[var(--tal-hairline)]",
  destacado: "tal-gradiente-destaque text-white border border-white/10",
  frio: "tal-gradiente-frio text-white border border-white/10",
  escuro: "bg-[var(--tal-dark)] text-white border border-[var(--tal-hairline-dark)]",
  vazia:
    "bg-white/60 text-[var(--tal-ink-2)] border border-dashed border-[var(--tal-hairline)]",
};

export function Cartao({
  children,
  superficie = "padrao",
  className,
  semPadding = false,
  as: Tag = "div",
}: CartaoProps) {
  return (
    <Tag
      className={cn(
        "rounded-[var(--tal-radius-card)]",
        SUPERFICIES[superficie],
        !semPadding && "p-[var(--tal-pad-card)]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

interface GradeProps {
  children: ReactNode;
  colunas?: 1 | 2 | 3 | 4;
  className?: string;
}

const COLUNAS: Record<1 | 2 | 3 | 4, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
};

export function Grade({ children, colunas = 3, className }: GradeProps) {
  return (
    <div className={cn("grid gap-3", COLUNAS[colunas], className)}>{children}</div>
  );
}

interface SecaoProps {
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Secao({ titulo, descricao, acoes, children, className }: SecaoProps) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">{titulo}</h2>
          {descricao && (
            <p className="mt-0.5 max-w-[72ch] text-[0.8125rem] text-[var(--tal-ink-2)]">
              {descricao}
            </p>
          )}
        </div>
        {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </div>
      {children}
    </section>
  );
}

interface EstadoVazioProps {
  titulo: string;
  descricao?: string;
  acao?: ReactNode;
  className?: string;
}

export function EstadoVazio({ titulo, descricao, acao, className }: EstadoVazioProps) {
  return (
    <Cartao superficie="vazia" className={cn("text-center", className)}>
      <p className="text-[0.875rem] font-medium text-[var(--tal-ink)]">{titulo}</p>
      {descricao && (
        <p className="mx-auto mt-1 max-w-[52ch] text-[0.8125rem] text-[var(--tal-ink-2)]">
          {descricao}
        </p>
      )}
      {acao && <div className="mt-3 flex justify-center">{acao}</div>}
    </Cartao>
  );
}
