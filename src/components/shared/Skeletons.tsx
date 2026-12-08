// Composições de Skeleton para QUALQUER componente que mostre conteúdo vindo
// do banco. A regra do projeto (CLAUDE.md › Estados de carregamento): enquanto
// a query não resolve, renderize um skeleton com a MESMA forma do conteúdo
// real — nunca um "Carregando...", nunca um spinner solto no lugar da lista,
// nunca `return null` (que faz a tela saltar quando o dado chega).
//
// Spinner continua certo para PROGRESSO de uma ação do usuário (salvar, subir
// arquivo, gerar relatório, tocar áudio): ali não há forma a imitar, e o que
// importa é "estou trabalhando", não "o conteúdo vem aqui".
//
// Tudo aqui é casca: `role="status"` + `aria-label` fazem o leitor de tela
// anunciar uma vez, e as barras ficam `aria-hidden`.

import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

interface SkeletonBoxProps {
  className?: string;
  /** Sobrescreve o texto anunciado pelo leitor de tela. */
  label?: string;
}

function SkeletonBox({
  className,
  label = "Carregando",
  children,
}: SkeletonBoxProps & { children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={className}>
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </div>
  );
}

/** Linhas de texto, a última mais curta: parágrafo, descrição, legenda. */
export function SkeletonLines({
  lines = 3,
  className,
  label,
}: SkeletonBoxProps & { lines?: number }) {
  return (
    <SkeletonBox className={cn("space-y-2", className)} label={label}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={cn("h-4", i === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </SkeletonBox>
  );
}

/** Linhas de lista ou de tabela, uma por item esperado. */
export function SkeletonRows({
  rows = 3,
  rowClassName = "h-12",
  className,
  label,
}: SkeletonBoxProps & { rows?: number; rowClassName?: string }) {
  return (
    <SkeletonBox className={cn("space-y-2", className)} label={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className={cn("w-full rounded-md", rowClassName)} />
      ))}
    </SkeletonBox>
  );
}

// Classes estáticas: o Tailwind não vê `grid-cols-${n}` montado em runtime.
const CARD_COLUMNS: Record<1 | 2 | 3 | 4, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
};

/**
 * Grade de cards. Um `grid-cols-*` no `className` substitui o preset inteiro —
 * é como telas de grade fixa pedem o mesmo número de colunas em toda largura
 * (passar só `grid-cols-2` não bastaria: o `sm:grid-cols-2` do preset é outra
 * variante e o tailwind-merge não o remove).
 */
export function SkeletonCards({
  count = 4,
  columns = 2,
  cardClassName = "h-40",
  className,
  label,
}: SkeletonBoxProps & {
  count?: number;
  columns?: 1 | 2 | 3 | 4;
  cardClassName?: string;
}) {
  const preset = /(^|\s|:)grid-cols-/.test(className ?? "") ? "" : CARD_COLUMNS[columns];
  return (
    <SkeletonBox className={cn("grid gap-3", preset, className)} label={label}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={cn("w-full rounded-lg", cardClassName)} />
      ))}
    </SkeletonBox>
  );
}

/** Bolhas de conversa alternando os lados — histórico de chat/mensagens. */
export function SkeletonChat({
  bubbles = 4,
  className,
  label = "Carregando mensagens",
}: SkeletonBoxProps & { bubbles?: number }) {
  // Larguras fixas por índice: aleatório mudaria a cada render e piscaria.
  const widths = ["w-3/5", "w-2/5", "w-4/5", "w-1/2", "w-3/4", "w-2/5"];
  return (
    <SkeletonBox className={cn("space-y-3", className)} label={label}>
      {Array.from({ length: bubbles }).map((_, i) => (
        <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
          <Skeleton className={cn("h-12 rounded-2xl", widths[i % widths.length])} />
        </div>
      ))}
    </SkeletonBox>
  );
}

/** Pares rótulo + controle: formulários e selects de diálogo. */
export function SkeletonFields({
  fields = 3,
  className,
  label,
}: SkeletonBoxProps & { fields?: number }) {
  return (
    <SkeletonBox className={cn("space-y-4", className)} label={label}>
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
      ))}
    </SkeletonBox>
  );
}

/** Etiquetas curtas: chips, badges, contadores. */
export function SkeletonChips({
  count = 3,
  className,
  label,
}: SkeletonBoxProps & { count?: number }) {
  const widths = ["w-16", "w-20", "w-14", "w-24"];
  return (
    <SkeletonBox className={cn("flex flex-wrap items-center gap-2", className)} label={label}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={cn("h-5 rounded-full", widths[i % widths.length])} />
      ))}
    </SkeletonBox>
  );
}

/** Uma barra só, para um valor inline (número, legenda, subtítulo). */
export function SkeletonText({ className, label }: SkeletonBoxProps) {
  return (
    <SkeletonBox className={cn("inline-flex", className)} label={label}>
      <Skeleton className="h-4 w-24" />
    </SkeletonBox>
  );
}
