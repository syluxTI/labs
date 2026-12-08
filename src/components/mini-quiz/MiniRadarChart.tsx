const PRIMARY = "#333333";
const ACCENT = "#93000E";

interface RadarDataPoint {
  area: string;
  nota: number;
}

interface MiniRadarChartProps {
  data: RadarDataPoint[];
}

export function MiniRadarChart({ data }: MiniRadarChartProps) {
  const w = 340;
  const h = 360;
  const cx = w / 2;
  const cy = 160;
  const radius = 110;
  const n = data.length;
  if (n === 0) return null;

  const step = (2 * Math.PI) / n;
  const start = -Math.PI / 2;

  const pt = (i: number, value: number): [number, number] => {
    const a = start + i * step;
    const d = (value / 5) * radius;
    return [cx + d * Math.cos(a), cy + d * Math.sin(a)];
  };

  const toStr = (pts: [number, number][]) =>
    pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  const gridLevels = [1, 2, 3, 4, 5];
  const dataPoints = data.map((_, i) => pt(i, data[i].nota));

  return (
    <div className="flex flex-col items-center">
      <svg width="100%" viewBox={`0 0 ${w} ${h + 10}`} className="max-w-[340px]">
        {/* Grid */}
        {gridLevels.map((lvl) => (
          <polygon
            key={`g${lvl}`}
            points={toStr(Array.from({ length: n }, (_, i) => pt(i, lvl)))}
            stroke="currentColor"
            className="text-border"
            strokeWidth={0.5}
            fill="none"
          />
        ))}

        {/* Axes */}
        {Array.from({ length: n }, (_, i) => {
          const [ex, ey] = pt(i, 5);
          return (
            <line
              key={`a${i}`}
              x1={cx}
              y1={cy}
              x2={ex}
              y2={ey}
              stroke="currentColor"
              className="text-border"
              strokeWidth={0.5}
            />
          );
        })}

        {/* Grid labels */}
        {gridLevels.map((lvl) => {
          const [, y] = pt(0, lvl);
          return (
            <text
              key={`gl${lvl}`}
              x={cx + 4}
              y={y + 3}
              fill="currentColor"
              className="text-muted-foreground"
              fontSize={7}
            >
              {lvl}
            </text>
          );
        })}

        {/* Data polygon */}
        <polygon
          points={toStr(dataPoints)}
          fill={PRIMARY}
          fillOpacity={0.15}
          stroke={ACCENT}
          strokeWidth={1.5}
        />

        {/* Data points */}
        {dataPoints.map(([x, y], i) => (
          <circle key={`d${i}`} cx={x} cy={y} r={3.5} fill={ACCENT} />
        ))}

        {/* Labels */}
        {data.map((item, i) => {
          const a = start + i * step;
          const ld = radius + 28;
          const lx = cx + ld * Math.cos(a);
          const ly = cy + ld * Math.sin(a);
          const cos = Math.cos(a);
          const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
          return (
            <g key={`l${i}`}>
              <text
                x={lx}
                y={ly}
                textAnchor={anchor}
                fill="currentColor"
                className="text-foreground"
                fontSize={9}
                fontWeight={700}
              >
                {item.area}
              </text>
              <text
                x={lx}
                y={ly + 13}
                textAnchor={anchor}
                fill={ACCENT}
                fontSize={9}
                fontWeight={700}
              >
                {item.nota.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
