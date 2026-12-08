import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyPoint, MetricProvider } from '@/lib/maestro/metricas';

/**
 * Série diária do snapshot. Carregado sob demanda (recharts fica fora do
 * bundle principal, como o ProjecaoChart do Dashboard).
 */
export function MetricasChart({ daily, provider }: { daily: DailyPoint[]; provider: MetricProvider }) {
  const isGa4 = provider === 'ga4';
  const primaryKey = isGa4 ? 'sessions' : 'spend';
  const primaryLabel = isGa4 ? 'Sessões' : 'Investimento';
  const secondaryKey = 'leads';
  const secondaryLabel = isGa4 ? 'Eventos-chave' : 'Leads';

  const data = daily.map((d) => ({
    date: d.date,
    label: d.date.slice(8, 10) + '/' + d.date.slice(5, 7),
    [primaryKey]: d[primaryKey as keyof DailyPoint] ?? 0,
    leads: d.leads ?? 0,
  }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="metricas-primary" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.45} />
              <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="metricas-secondary" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--status-completed))" stopOpacity={0.4} />
              <stop offset="100%" stopColor="hsl(var(--status-completed))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis yAxisId="left" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} width={48} />
          <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} width={36} />
          <Tooltip
            contentStyle={{
              background: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: 12,
              fontSize: 12,
            }}
            labelStyle={{ color: 'hsl(var(--muted-foreground))' }}
            formatter={(value: number, name: string) => [
              name === primaryLabel && !isGa4
                ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
                : Math.round(value).toLocaleString('pt-BR'),
              name,
            ]}
          />
          <Area yAxisId="left" type="monotone" dataKey={primaryKey} name={primaryLabel} stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#metricas-primary)" />
          <Area yAxisId="right" type="monotone" dataKey={secondaryKey} name={secondaryLabel} stroke="hsl(var(--status-completed))" strokeWidth={2} fill="url(#metricas-secondary)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
