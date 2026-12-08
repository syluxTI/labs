import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Cartao } from "./Cartao";

export interface ColunaDaTabela<T> {
  chave: string;
  titulo: string;
  numerica?: boolean;
  larguraMinima?: string;
  render: (linha: T) => ReactNode;
}

interface TabelaProps<T> {
  colunas: ColunaDaTabela<T>[];
  linhas: T[];
  chaveDaLinha: (linha: T) => string;
  onLinhaClick?: (linha: T) => void;
  className?: string;
  rotuloAcessivel: string;
}

export function Tabela<T>({
  colunas,
  linhas,
  chaveDaLinha,
  onLinhaClick,
  className,
  rotuloAcessivel,
}: TabelaProps<T>) {
  return (
    <Cartao semPadding className={cn("overflow-hidden", className)}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[0.8125rem]">
          <caption className="sr-only">{rotuloAcessivel}</caption>
          <thead>
            <tr className="border-b border-[var(--tal-hairline)]">
              {colunas.map((coluna) => (
                <th
                  key={coluna.chave}
                  scope="col"
                  style={coluna.larguraMinima ? { minWidth: coluna.larguraMinima } : undefined}
                  className={cn(
                    "px-4 py-3 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]",
                    coluna.numerica && "text-right",
                  )}
                >
                  {coluna.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr
                key={chaveDaLinha(linha)}
                onClick={onLinhaClick ? () => onLinhaClick(linha) : undefined}
                className={cn(
                  "border-b border-[var(--tal-hairline)] last:border-0",
                  onLinhaClick && "cursor-pointer transition-colors hover:bg-black/[0.03]",
                )}
              >
                {colunas.map((coluna) => (
                  <td
                    key={coluna.chave}
                    className={cn(
                      "px-4 py-3 align-middle",
                      coluna.numerica && "tal-tabular text-right",
                    )}
                  >
                    {coluna.render(linha)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Cartao>
  );
}

interface LinhaDeDadoProps {
  rotulo: string;
  children: ReactNode;
  className?: string;
}

export function LinhaDeDado({ rotulo, children, className }: LinhaDeDadoProps) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 border-b border-[var(--tal-hairline)] py-2 last:border-0",
        className,
      )}
    >
      <span className="text-[0.8125rem] text-[var(--tal-ink-2)]">{rotulo}</span>
      <span className="tal-tabular text-[0.8125rem] font-medium text-[var(--tal-ink)]">
        {children}
      </span>
    </div>
  );
}
