import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
} from "recharts";
import { CLASSIFICATION_COLORS, getClassification } from "@/lib/brand-audit-scoring";
import type { CriterionResult } from "@/types/brand-audit";
import type { BrandCriterion } from "@/types/brand-audit";

interface CriteriaBarChartProps {
  criteria: BrandCriterion[];
  criteriaResults: CriterionResult[];
}

function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.[0]) return null;
  const { name, score } = payload[0].payload;
  return (
    <div className="bg-popover border border-border rounded-lg shadow-lg px-3 py-2">
      <p className="text-xs font-semibold">{name}</p>
      <p className="text-sm mt-0.5">
        Score: <span className="font-bold">{score.toFixed(1)}</span>/10
      </p>
    </div>
  );
}

export function CriteriaBarChart({ criteria, criteriaResults }: CriteriaBarChartProps) {
  const data = criteriaResults.map((cr, i) => ({
    name: criteria[i].name,
    score: cr.score,
    classification: cr.classification,
  }));

  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 48)}>
      <BarChart data={data} layout="vertical" margin={{ top: 5, right: 40, left: 10, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" opacity={0.5} />
        <XAxis
          type="number"
          domain={[0, 10]}
          ticks={[0, 2, 4, 6, 8, 10]}
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
          axisLine={{ stroke: "hsl(var(--border))" }}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={160}
          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }} />
        <Bar dataKey="score" radius={[0, 6, 6, 0]} maxBarSize={28}>
          <LabelList
            dataKey="score"
            position="right"
            formatter={(v: number) => v.toFixed(0)}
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
