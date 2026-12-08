// Paginação em pílula + bolas: a página atual é uma pílula (mais larga, cheia)
// e as outras são bolas do mesmo tamanho. A janela mostra a página atual e as
// seguintes (5 por padrão) — "…" de cada lado quando sobra lista fora dela, e
// setas para andar de uma em uma (sem elas, voltar uma página custaria dois
// cliques, porque a janela começa na página atual).

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Números visíveis: a página atual + as seguintes. */
const JANELA = 5;

interface PaginacaoProps {
  /** Página atual, 1-based. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  className?: string;
  /** Quantos números mostrar de uma vez (default 5). */
  janela?: number;
}

const BOLA =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40";

const PILULA =
  "inline-flex h-8 min-w-[3.25rem] shrink-0 items-center justify-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground";

export function Paginacao({
  page,
  pageCount,
  onPageChange,
  className,
  janela = JANELA,
}: PaginacaoProps) {
  if (pageCount <= 1) return null;

  // A janela começa na página atual, mas recua no fim da lista para continuar
  // mostrando `janela` números em vez de esvaziar à direita.
  const inicio = Math.max(1, Math.min(page, pageCount - janela + 1));
  const fim = Math.min(pageCount, inicio + janela - 1);
  const numeros = [];
  for (let p = inicio; p <= fim; p++) numeros.push(p);

  return (
    <nav
      aria-label="Paginação"
      className={cn("flex flex-wrap items-center justify-center gap-1.5", className)}
    >
      <button
        type="button"
        className={BOLA}
        disabled={page <= 1}
        aria-label="Página anterior"
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>

      {inicio > 1 && (
        <button
          type="button"
          className={BOLA}
          aria-label="Páginas anteriores"
          onClick={() => onPageChange(Math.max(1, inicio - janela))}
        >
          …
        </button>
      )}

      {numeros.map((p) =>
        p === page ? (
          <span key={p} className={PILULA} aria-current="page">
            {p}
          </span>
        ) : (
          <button
            key={p}
            type="button"
            className={BOLA}
            aria-label={`Página ${p}`}
            onClick={() => onPageChange(p)}
          >
            {p}
          </button>
        ),
      )}

      {fim < pageCount && (
        <button
          type="button"
          className={BOLA}
          aria-label="Próximas páginas"
          onClick={() => onPageChange(Math.min(pageCount, fim + 1))}
        >
          …
        </button>
      )}

      <button
        type="button"
        className={BOLA}
        disabled={page >= pageCount}
        aria-label="Próxima página"
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </nav>
  );
}
