import { useId } from 'react';
import { Link } from 'react-router-dom';

// Rosca em SVG puro — nada de biblioteca de gráfico. O Dashboard é a aba
// default do Maestro, então tudo que aparece na carga tem de ser barato: o
// recharts (110 kB gzip) fica só no gráfico de linha, que é lazy.
//
// A paleta e as regras de cor vivem em `donut-palette.ts`.

import { DONUT_REST, DONUT_STYLE, type DonutSlice } from './donut-palette';

interface DonutProps {
  slices: DonutSlice[];
  /** Diâmetro externo em px. */
  size?: number;
  thickness?: number;
  /** Número grande no miolo — o que o leitor leva embora. */
  centerValue?: string;
  centerLabel?: string;
  /** Descrição para leitor de tela: a rosca é `img`, a tabela está na legenda. */
  ariaLabel: string;
}

/**
 * Setores desenhados com `stroke-dasharray` num círculo só por setor. O vão de
 * 2px entre eles é a cor da SUPERFÍCIE, não uma borda — borda ao redor da marca
 * é anti-padrão; o vão separa sem adicionar peso.
 */
export function Donut({
  slices,
  size = 112,
  thickness = 12,
  centerValue,
  centerLabel,
  ariaLabel,
}: DonutProps) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  // Vão em unidades de arco. Com um setor só não há o que separar.
  const gap = slices.length > 1 ? 2 : 0;

  let offset = 0;
  const arcs = slices.map((slice) => {
    const fraction = total > 0 ? slice.value / total : 0;
    const length = Math.max(0, fraction * circumference - gap);
    const arc = { slice, length, offset };
    offset += fraction * circumference;
    return arc;
  });

  return (
    <div className="maestro-donut relative shrink-0" style={{ width: size, height: size }}>
      <style>{DONUT_STYLE}</style>
      <svg width={size} height={size} role="img" aria-label={ariaLabel}>
        {/* Trilho: a rosca continua legível com um setor pequeno e sozinho. */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={DONUT_REST}
          strokeWidth={thickness}
        />
        {arcs.map(({ slice, length, offset: start }) => (
          <circle
            key={slice.id}
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={slice.color}
            strokeWidth={thickness}
            strokeDasharray={`${length} ${circumference - length}`}
            strokeDashoffset={-start}
            // Começa às 12h, cresce no sentido do relógio.
            transform={`rotate(-90 ${center} ${center})`}
          />
        ))}
      </svg>

      {(centerValue || centerLabel) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
          {centerValue && (
            <span className="text-lg font-bold leading-none tabular-nums">{centerValue}</span>
          )}
          {centerLabel && (
            <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground leading-tight">
              {centerLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Anel de progresso: um valor contra o seu máximo. É o cartão de número com
 * um aro — não uma pizza de duas fatias, que seria anti-padrão.
 */
export function DonutGauge({
  ratio,
  size = 72,
  thickness = 8,
  centerValue,
  label,
  ariaLabel,
}: {
  ratio: number;
  size?: number;
  thickness?: number;
  centerValue: string;
  label?: string;
  ariaLabel: string;
}) {
  const clamped = Math.min(1, Math.max(0, ratio));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  const filled = clamped * circumference;
  const gradientId = useId();

  return (
    <div className="maestro-donut relative shrink-0" style={{ width: size, height: size }}>
      <style>{DONUT_STYLE}</style>
      <svg width={size} height={size} role="img" aria-label={ariaLabel}>
        <title id={gradientId}>{ariaLabel}</title>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={DONUT_REST}
          strokeWidth={thickness}
        />
        {clamped > 0 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${circumference - filled}`}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {/* Anel pequeno não cabe texto de 14px — o número encolhe com o aro. */}
        <span
          className={`font-bold leading-none tabular-nums ${size <= 56 ? 'text-[10px]' : 'text-sm'}`}
        >
          {centerValue}
        </span>
        {label && (
          <span className="mt-0.5 text-[8px] font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Legenda com o VALOR ao lado de cada setor. Obrigatória, não decorativa: é o
 * rótulo visível que a regra de alívio exige (um dos matizes fica abaixo de
 * 3:1 no tema claro) e é também a leitura exata que a rosca não dá — pizza
 * mostra proporção, não quantidade.
 */
export function DonutLegend({
  slices,
  format,
  total,
  linkFor,
}: {
  slices: DonutSlice[];
  format: (value: number) => string;
  total: number;
  /**
   * Destino do rótulo: a âncora da atividade que produziu o número. Devolver
   * null deixa o rótulo como texto — melhor que um controle que não leva a
   * lugar nenhum.
   */
  linkFor?: (id: string) => string | null;
}) {
  return (
    <ul className="maestro-donut min-w-0 flex-1 space-y-1.5">
      <style>{DONUT_STYLE}</style>
      {slices.map((slice) => {
        const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
        const href = linkFor?.(slice.id) ?? null;
        return (
          <li key={slice.id} className="flex items-baseline gap-2 text-xs">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-sm shrink-0 translate-y-0.5"
              style={{ background: slice.color }}
            />
            <span className="min-w-0 flex-1 truncate">
              {href ? (
                <Link to={href} className="truncate hover:text-primary hover:underline">
                  {slice.label}
                </Link>
              ) : (
                slice.label
              )}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{format(slice.value)}</span>
            <span className="shrink-0 w-9 text-right text-muted-foreground tabular-nums">
              {pct}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}
