// Implementação recharts do Sparkline. Só é baixada quando o gráfico aparece
// de verdade — ver Sparkline.tsx (o wrapper lazy que mantém o chunk do
// recharts fora do bundle inicial).
import { LineChart, Line, ResponsiveContainer, YAxis } from "recharts";

export interface SparklineProps {
  /** Numeric series, oldest → newest. Empty/flat is acceptable. */
  data: number[];
  /** Stroke color — use the active product/accent color. */
  color: string;
  /** Height in pixels. Default 40. */
  height?: number;
}

export function SparklineChart({ data, color, height = 40 }: SparklineProps) {
  const series = data.length > 0 ? data : [0, 0];
  const chartData = series.map((value, index) => ({ index, value }));

  // When all points have the same value, Recharts collapses the line — pad the
  // domain so flat lines still render with a thin horizontal stroke.
  const min = Math.min(...series);
  const max = Math.max(...series);
  const yDomain: [number, number] =
    min === max ? [min - 1, max + 1] : [min, max];

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 2, left: 0 }}>
        <YAxis hide domain={yDomain} />
        <Line
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          dot={false}
          activeDot={false}
          isAnimationActive={false}
        />
        {/* Final-point marker: render only the last dot. */}
        <Line
          type="monotone"
          dataKey="value"
          stroke="transparent"
          dot={(props) => {
            const { cx, cy, index } = props as { cx: number; cy: number; index: number };
            if (index !== chartData.length - 1) {
              // Recharts dot expects an element; render nothing positioned offscreen.
              return <circle cx={-9999} cy={-9999} r={0} fill="transparent" />;
            }
            return <circle cx={cx} cy={cy} r={3} fill={color} stroke="none" />;
          }}
          activeDot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
