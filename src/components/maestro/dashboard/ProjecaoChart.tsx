import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Table2, TrendingDown, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatMoneyShort, type Projection } from '@/lib/maestro/dashboard';

// Paleta: par azul ↔ vermelho (categóricos 1 e 8 do sistema de dataviz), o par
// divergente documentado — validado nos dois temas contra as superfícies reais
// deste projeto (#ffffff / #1a1a1a): CVD ΔE 21,6 claro / 19,2 escuro, ambos
// acima do piso de 8, e contraste ≥ 3:1.
//
// Verde↔vermelho (o par "óbvio" para ganho/perda) foi testado e REPROVA: ΔE
// 4,1 em deuteranopia — para ~8% dos homens as duas linhas são a mesma cor.
// A semântica ganho/perda é carregada pelo ícone + rótulo da legenda e pelos
// rótulos de ponta, nunca pela cor sozinha.
const VIZ_STYLE = `
.maestro-viz {
  --seguindo: #2a78d6;
  --sem-seguir: #e34948;
  --viz-grid: #e1e0d9;
  --viz-axis: #898781;
  --viz-surface: #ffffff;
}
.dark .maestro-viz {
  --seguindo: #3987e5;
  --sem-seguir: #e66767;
  --viz-grid: #2c2c2a;
  --viz-axis: #898781;
  --viz-surface: #1a1a1a;
}
`;

interface TooltipPayloadEntry {
  dataKey?: string | number;
  value?: number;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: number;
}) {
  if (!active || !payload?.length) return null;
  const seguindo = payload.find((p) => p.dataKey === 'seguindo')?.value ?? 0;
  const semSeguir = payload.find((p) => p.dataKey === 'semSeguir')?.value ?? 0;
  const month = typeof label === 'number' ? label : 0;

  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-lg">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
        {month === 0 ? 'Hoje' : `Mês ${month}`}
      </p>
      <dl className="space-y-1 text-sm">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full"
            style={{ background: 'var(--seguindo)' }}
          />
          <dt className="text-muted-foreground">Seguindo</dt>
          <dd className="ml-auto font-semibold tabular-nums">{formatMoneyShort(seguindo)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full"
            style={{ background: 'var(--sem-seguir)' }}
          />
          <dt className="text-muted-foreground">Sem seguir</dt>
          <dd className="ml-auto font-semibold tabular-nums">{formatMoneyShort(semSeguir)}</dd>
        </div>
        {month > 0 && (
          <div className="flex items-center gap-2 pt-1 border-t border-border/60">
            <dt className="text-muted-foreground">Diferença</dt>
            <dd className="ml-auto font-bold tabular-nums">
              {formatMoneyShort(seguindo - semSeguir)}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function ProjecaoChart({ projection }: { projection: Projection }) {
  const [showTable, setShowTable] = useState(false);

  const data = useMemo(
    () =>
      projection.points.map((p) => ({
        month: p.month,
        seguindo: Math.round(p.seguindo),
        semSeguir: Math.round(p.semSeguir),
      })),
    [projection.points],
  );

  const last = data[data.length - 1];
  const first = data[0];

  return (
    <div className="maestro-viz">
      <style>{VIZ_STYLE}</style>

      {/* Legenda — sempre presente com 2 séries, e é ela (ícone + rótulo) que
          carrega o significado ganho/perda, não a cor. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-2 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden="true" className="shrink-0">
            <line x1="0" y1="4" x2="18" y2="4" stroke="var(--seguindo)" strokeWidth="2" strokeDasharray="6 3" />
          </svg>
          <TrendingUp className="w-3 h-3" style={{ color: 'var(--seguindo)' }} />
          <span className="font-medium">Seguindo</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden="true" className="shrink-0">
            <line x1="0" y1="4" x2="18" y2="4" stroke="var(--sem-seguir)" strokeWidth="2" strokeDasharray="2 3" />
          </svg>
          <TrendingDown className="w-3 h-3" style={{ color: 'var(--sem-seguir)' }} />
          <span className="font-medium">Sem seguir</span>
        </span>
        <span className="text-[11px] text-muted-foreground">tracejado = projeção</span>
      </div>

      {/* Altura inclui a faixa do eixo X — container fixo que corta os rótulos
          gera um scroll vertical minúsculo dentro do card. */}
      <div className="h-[200px] -ml-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid
              stroke="var(--viz-grid)"
              strokeWidth={1}
              vertical={false}
            />
            <XAxis
              dataKey="month"
              tickFormatter={(m: number) => (m === 0 ? 'hoje' : `${m}m`)}
              ticks={[0, 6, 12].filter((t) => t <= projection.horizonMonths)}
              tick={{ fill: 'var(--viz-axis)', fontSize: 11 }}
              stroke="var(--viz-grid)"
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v: number) => formatMoneyShort(v)}
              tick={{ fill: 'var(--viz-axis)', fontSize: 11 }}
              stroke="var(--viz-grid)"
              tickLine={false}
              width={58}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ stroke: 'var(--viz-axis)', strokeWidth: 1 }}
            />
            <Line
              type="monotone"
              dataKey="semSeguir"
              stroke="var(--sem-seguir)"
              strokeWidth={2}
              strokeDasharray="2 3"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--viz-surface)' }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="seguindo"
              stroke="var(--seguindo)"
              strokeWidth={2}
              strokeDasharray="6 3"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--viz-surface)' }}
              isAnimationActive={false}
            />
            {/* "Hoje": as duas linhas nascem do mesmo ponto medido. Anel da cor
                da superfície porque os dois marcadores se sobrepõem aqui. */}
            <ReferenceDot
              x={0}
              y={first.seguindo}
              r={4}
              fill="var(--viz-axis)"
              stroke="var(--viz-surface)"
              strokeWidth={2}
              isFront
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Rótulos de ponta — identidade sem depender de cor, e o número que
          interessa fica legível sem hover. */}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mt-1 text-[11px]">
        <span className="inline-flex items-baseline gap-1">
          <span className="text-muted-foreground">mês {projection.horizonMonths}:</span>
          <strong className="tabular-nums" style={{ color: 'var(--seguindo)' }}>
            {formatMoneyShort(last.seguindo)}
          </strong>
        </span>
        <span className="inline-flex items-baseline gap-1">
          <span className="text-muted-foreground">vs.</span>
          <strong className="tabular-nums" style={{ color: 'var(--sem-seguir)' }}>
            {formatMoneyShort(last.semSeguir)}
          </strong>
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto gap-1 h-6 px-1.5 text-[11px] text-muted-foreground"
          onClick={() => setShowTable((v) => !v)}
          aria-expanded={showTable}
        >
          <Table2 className="w-3 h-3" />
          {showTable ? 'Ocultar' : 'Tabela'}
        </Button>
      </div>

      {showTable && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">
              Resultado mensal projetado nos dois cenários, mês a mês
            </caption>
            <thead>
              <tr className="text-left">
                <th scope="col" className="py-2 pr-4 font-semibold text-xs uppercase tracking-widest text-muted-foreground">
                  Mês
                </th>
                <th scope="col" className="py-2 pr-4 font-semibold text-xs uppercase tracking-widest text-muted-foreground text-right">
                  Seguindo
                </th>
                <th scope="col" className="py-2 pr-4 font-semibold text-xs uppercase tracking-widest text-muted-foreground text-right">
                  Sem seguir
                </th>
                <th scope="col" className="py-2 font-semibold text-xs uppercase tracking-widest text-muted-foreground text-right">
                  Diferença
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.month} className="border-t border-border/60">
                  <td className="py-1.5 pr-4 whitespace-nowrap">
                    {row.month === 0 ? 'Hoje' : `Mês ${row.month}`}
                  </td>
                  <td className="py-1.5 pr-4 text-right tabular-nums">
                    {formatMoneyShort(row.seguindo)}
                  </td>
                  <td className="py-1.5 pr-4 text-right tabular-nums">
                    {formatMoneyShort(row.semSeguir)}
                  </td>
                  <td className="py-1.5 text-right tabular-nums font-medium">
                    {row.month === 0 ? '—' : formatMoneyShort(row.seguindo - row.semSeguir)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
