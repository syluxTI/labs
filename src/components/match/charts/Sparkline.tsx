// Sparkline SVG inline — mesmo estilo do HTML de referência:
// linha navy grossa com stroke-linecap round e animação de draw.

import { useId, useMemo, useRef, useEffect, useState } from "react";

interface SparklineProps {
  values: number[];
  height?: number;
  strokeWidth?: number;
  color?: string;
  showDot?: boolean;
}

export function Sparkline({
  values,
  height = 54,
  strokeWidth = 5,
  color = "var(--match-navy, #183870)",
  showDot = true,
}: SparklineProps) {
  const id = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const [animated, setAnimated] = useState(false);

  const series = useMemo(() => {
    if (!values || values.length === 0) return [0, 0, 0, 0, 0, 0, 0];
    return values.length >= 2 ? values : [...values, values[values.length - 1]];
  }, [values]);

  // Geometria: 100x40 viewBox; pontos uniformemente distribuídos.
  const w = 100;
  const h = 40;
  const padX = 4;
  const padY = 4;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min || 1;

  const points = series.map((v, i) => {
    const x = padX + (i / (series.length - 1)) * innerW;
    const y = padY + (1 - (v - min) / range) * innerH;
    return [x, y] as const;
  });

  // Suaviza com curvas Catmull-Rom → cubic Bézier.
  const path = useMemo(() => {
    if (points.length < 2) return "";
    let d = `M ${points[0][0]} ${points[0][1]}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  }, [points]);

  // Calcula comprimento e dispara animação assim que monta.
  useEffect(() => {
    const el = pathRef.current;
    if (!el) return;
    const len = el.getTotalLength();
    el.style.strokeDasharray = `${len}`;
    el.style.strokeDashoffset = `${len}`;
    // força reflow
    void el.getBoundingClientRect();
    requestAnimationFrame(() => {
      el.style.transition = "stroke-dashoffset 2.1s cubic-bezier(.45,.05,.35,1)";
      el.style.strokeDashoffset = "0";
      setAnimated(true);
    });
  }, [path]);

  const lastPoint = points[points.length - 1];

  return (
    <div ref={containerRef} className="w-full" style={{ height }}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        width="100%"
        height="100%"
        aria-hidden
      >
        <path
          ref={pathRef}
          d={path}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {showDot && lastPoint && (
          <circle
            cx={lastPoint[0]}
            cy={lastPoint[1]}
            r={2}
            fill={color}
            style={{
              opacity: animated ? 1 : 0,
              transition: "opacity .3s ease",
            }}
          />
        )}
      </svg>
    </div>
  );
}
