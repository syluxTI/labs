import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
  LabelList,
} from "recharts";
import { CLASSIFICATION_COLORS, getClassification } from "@/lib/brand-audit-scoring";
import type { DimensionResult } from "@/types/brand-audit";

interface DimensionBarChartProps {
  dimensionResults: DimensionResult[];
}

function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.[0]) return null;
  const { name, score, classification } = payload[0].payload;
  return (
    <div className="bg-popover border border-border rounded-lg shadow-lg px-3 py-2">
      <p className="text-xs font-semibold">{name}</p>
      <p className="text-sm mt-0.5">
        Score: <span className="font-bold" style={{ color: CLASSIFICATION_COLORS[classification] }}>{score.toFixed(1)}</span>/10
      </p>
    </div>
  );
}

export function DimensionBarChart({ dimensionResults }: DimensionBarChartProps) {
  const data = dimensionResults.map((dr) => ({
    name: dr.dimensionName,
    score: dr.score,
    classification: dr.classification,
  }));

  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={data} margin={{ top: 20, right: 10, left: 0, bottom: 50 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.5} />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          angle={-20}
          textAnchor="end"
          height={60}
          axisLine={{ stroke: "hsl(var(--border))" }}
          tickLine={false}
        />
        <YAxis
          domain={[0, 10]}
          ticks={[0, 2, 4, 6, 8, 10]}
          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }} />
        <ReferenceLine y={3} stroke={CLASSIFICATION_COLORS.REBRANDING} strokeDasharray="6 4" strokeWidth={1} opacity={0.5} />
        <ReferenceLine y={7} stroke={CLASSIFICATION_COLORS.OK} strokeDasharray="6 4" strokeWidth={1} opacity={0.5} />
        <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={56}>
          <LabelList
            dataKey="score"
            position="top"
            formatter={(v: number) => v.toFixed(1)}
            style={{ fontSize: 11, fontWeight: 700, fill: "hsl(var(--foreground))" }}
          />
          {data.map((entry, i) => (
            <Cell key={i} fill={CLASSIFICATION_COLORS[getClassification(entry.score)]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
