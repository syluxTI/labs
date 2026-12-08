import { useMemo, useState } from "react";
import { CalendarRange } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  useMatchAdminDashboard,
  useMatchBranding,
  type DashboardRange,
  type RankingRow,
  type TimeSeriesPoint,
} from "@/hooks/match";
import { MatchCard, MatchCardHeader, MatchCardContent, MatchCardTitle } from "@/components/match/ui/MatchCard";
import { MatchAvatarBox } from "@/components/match/ui/MatchAvatarBox";

// /match/admin (Visão Geral) — layout idêntico ao admin_dashboard.html:
// rankings + 3 charts + composição da plataforma. Date range dropdown
// (7/15/30/custom) afeta APENAS os rankings; os charts mantêm janelas
// fixas (3d, 30d, 30d) como no design original pra preservar a leitura
// "últimos 3 dias / 30 dias".

type RangePreset = "7d" | "15d" | "30d" | "custom";

const PRESET_LABEL: Record<RangePreset, string> = {
  "7d": "Últimos 7 dias",
  "15d": "Últimos 15 dias",
  "30d": "Últimos 30 dias",
  custom: "Personalizado",
};

function buildRange(preset: RangePreset, customStart?: string, customEnd?: string): DashboardRange {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  if (preset === "custom" && customStart && customEnd) {
    return { startISO: customStart, endISO: customEnd, label: `${customStart} → ${customEnd}` };
  }
  const start = new Date(end);
  const days = preset === "7d" ? 7 : preset === "15d" ? 15 : 30;
  start.setDate(start.getDate() - days);
  start.setHours(0, 0, 0, 0);
  return { startISO: start.toISOString(), endISO: end.toISOString(), label: PRESET_LABEL[preset] };
}

function formatBRL(cents: number): string {
  const reais = cents / 100;
  if (reais >= 1000) return `R$ ${(reais / 1000).toFixed(0)}k`;
  return `R$ ${reais.toFixed(0)}`;
}

export function DashboardOverview() {
  const { data: branding } = useMatchBranding();
  const tagline = branding?.tagline ?? "Conecta · Impulsiona · Fatura";

  const [preset, setPreset] = useState<RangePreset>("30d");
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );

  const range = useMemo(() => {
    if (preset === "custom") {
      const startISO = new Date(customStart + "T00:00:00").toISOString();
      const endISO = new Date(customEnd + "T23:59:59").toISOString();
      return { startISO, endISO, label: `${customStart} → ${customEnd}` };
    }
    return buildRange(preset);
  }, [preset, customStart, customEnd]);

  const { data, isLoading } = useMatchAdminDashboard(range);

  return (
    <div className="space-y-7">
      {/* Hero */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1
            className="font-sora font-extrabold tracking-tight"
            style={{ fontSize: "30px", letterSpacing: "-0.04em", color: "var(--match-grey-shadow)" }}
          >
            Visão geral
          </h1>
          <p
            className="font-sora text-sm mt-1"
            style={{ color: "var(--match-grey-medium)" }}
          >
            {tagline}
          </p>
        </div>

        <DateRangeControl
          preset={preset}
          customStart={customStart}
          customEnd={customEnd}
          onPresetChange={setPreset}
          onCustomStart={setCustomStart}
          onCustomEnd={setCustomEnd}
        />
      </div>

      {/* Rankings */}
      <div>
        <p
          className="font-sora text-xs uppercase tracking-wider mb-3 font-bold"
          style={{ color: "var(--match-grey-medium)", letterSpacing: "0.08em" }}
        >
          Ranking Match · {range.label}
        </p>
        <div className="grid md:grid-cols-3 gap-4">
          <RankingCard
            title="Mais deu Match"
            subtitle="Conexões realizadas"
            rows={data?.rankingMatches ?? []}
            loading={isLoading}
            valueFormat={(v) => String(v)}
            valueColor="var(--match-navy)"
          />
          <RankingCard
            title="Mais Indicou"
            subtitle="Indicações convertidas"
            rows={data?.rankingReferrals ?? []}
            loading={isLoading}
            valueFormat={(v) => String(v)}
            valueColor="var(--match-navy)"
          />
          <RankingCard
            title="Fez mais Vendas"
            subtitle="Valor confirmado na plataforma"
            rows={data?.rankingDeals ?? []}
            loading={isLoading}
            valueFormat={(v) => formatBRL(v)}
            valueColor="var(--match-success)"
            emptyMessage="Nenhuma venda registrada ainda."
          />
        </div>
      </div>

      {/* 3 Charts */}
      <div className="grid md:grid-cols-3 gap-4">
        <ChartCard
          title="Matches"
          period="Últimos 3 dias"
          bigValue={data?.matchesTotal3d ?? 0}
          bigValueColor="var(--match-navy)"
          trend={data ? `▲ ${data.matchesToday} hoje` : ""}
          chart={<LineChart series={data?.matchesSeries ?? []} color="var(--match-navy)" />}
          loading={isLoading}
        />
        <ChartCard
          title="Indicações"
          period="Últimos 30 dias"
          bigValue={data?.referralsTotal30d ?? 0}
          bigValueSuffix={data ? `· ${data.referralsConverted30d} conv.` : ""}
          trend={(() => {
            if (!data) return "";
            const prev = data.referralsPrevPeriodTotal;
            const cur = data.referralsTotal30d;
            if (prev === 0) return cur > 0 ? "▲ novo" : "—";
            const pct = Math.round(((cur - prev) / prev) * 100);
            return `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs. mês anterior`;
          })()}
          chart={<BarChart series={data?.referralsSeries ?? []} color="var(--match-navy-light)" />}
          loading={isLoading}
        />
        <ChartCard
          title="Valor fechado em vendas"
          period="Confirmado na plataforma"
          bigValue={data ? formatBRL(data.dealsTotalAllCents) : "R$ 0"}
          bigValueColor="var(--match-success)"
          trend={data ? `▲ ${formatBRL(data.dealsThisWeekCents)} esta semana` : ""}
          chart={
            <AreaChart series={data?.dealsSeries ?? []} color="var(--match-success)" />
          }
          loading={isLoading}
        />
      </div>

      {/* Composição da plataforma */}
      <CompositionPanel
        composition={data?.composition}
        externalGoal={data?.externalGoal ?? 80}
        loading={isLoading}
      />
    </div>
  );
}

// ============================================================================
// DateRangeControl
// ============================================================================

function DateRangeControl({
  preset,
  customStart,
  customEnd,
  onPresetChange,
  onCustomStart,
  onCustomEnd,
}: {
  preset: RangePreset;
  customStart: string;
  customEnd: string;
  onPresetChange: (p: RangePreset) => void;
  onCustomStart: (v: string) => void;
  onCustomEnd: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <Select value={preset} onValueChange={(v) => onPresetChange(v as RangePreset)}>
        <SelectTrigger className="w-48 h-9 font-sora text-sm" style={{ borderColor: "var(--match-border)" }}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(["7d", "15d", "30d", "custom"] as RangePreset[]).map((p) => (
            <SelectItem key={p} value={p}>
              {PRESET_LABEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {preset === "custom" && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 h-9 font-sora" style={{ borderColor: "var(--match-border)" }}>
              <CalendarRange className="w-3.5 h-3.5" />
              {customStart} → {customEnd}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-3 space-y-2" align="end">
            <div>
              <label className="text-xs font-sora" style={{ color: "var(--match-grey-medium)" }}>
                De
              </label>
              <input
                type="date"
                value={customStart}
                max={customEnd}
                onChange={(e) => onCustomStart(e.target.value)}
                className="block w-full mt-1 h-9 px-2 rounded border text-sm font-sora"
                style={{ borderColor: "var(--match-border)" }}
              />
            </div>
            <div>
              <label className="text-xs font-sora" style={{ color: "var(--match-grey-medium)" }}>
                Até
              </label>
              <input
                type="date"
                value={customEnd}
                min={customStart}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => onCustomEnd(e.target.value)}
                className="block w-full mt-1 h-9 px-2 rounded border text-sm font-sora"
                style={{ borderColor: "var(--match-border)" }}
              />
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

// ============================================================================
// RankingCard
// ============================================================================

function RankingCard({
  title,
  subtitle,
  rows,
  loading,
  valueFormat,
  valueColor,
  emptyMessage = "Sem dados no período.",
}: {
  title: string;
  subtitle: string;
  rows: RankingRow[];
  loading: boolean;
  valueFormat: (v: number) => string;
  valueColor: string;
  emptyMessage?: string;
}) {
  return (
    <MatchCard className="px-5 py-5">
      <p className="font-sora text-sm font-bold" style={{ color: "var(--match-grey-shadow)" }}>
        {title}
      </p>
      <p
        className="font-sora text-[11px] uppercase tracking-wider mt-0.5 mb-3"
        style={{ color: "var(--match-grey-medium)", letterSpacing: "0.06em" }}
      >
        {subtitle}
      </p>
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-xs font-sora py-4 text-center" style={{ color: "var(--match-grey-medium)" }}>
          {emptyMessage}
        </p>
      ) : (
        <div>
          {rows.map((r, i) => (
            <div
              key={r.company_id}
              className={cn(
                "flex items-center gap-3 py-2.5",
                i > 0 && "border-t",
              )}
              style={{ borderColor: "var(--match-border)" }}
            >
              <span
                className="w-5 font-sora text-sm font-extrabold text-center"
                style={{ color: i === 0 ? "#c79a2e" : "var(--match-grey-medium)" }}
              >
                {i + 1}
              </span>
              {i === 0 ? (
                <div
                  className="flex items-center justify-center rounded-[10px] shrink-0"
                  style={{
                    width: 34,
                    height: 34,
                    background: "linear-gradient(135deg, var(--match-navy), var(--match-navy-light))",
                    color: "var(--match-white)",
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                  }}
                >
                  {r.initials}
                </div>
              ) : (
                <MatchAvatarBox label={r.company_name} size={34} />
              )}
              <p
                className="flex-1 min-w-0 truncate font-sora text-sm font-bold"
                style={{ color: "var(--match-grey-shadow)" }}
                title={r.company_name}
              >
                {r.company_name}
              </p>
              <span
                className="font-sora text-sm font-extrabold shrink-0"
                style={{ color: valueColor }}
              >
                {valueFormat(r.metric)}
              </span>
            </div>
          ))}
        </div>
      )}
    </MatchCard>
  );
}

// ============================================================================
// ChartCard (com SVG inline)
// ============================================================================

function ChartCard({
  title,
  period,
  bigValue,
  bigValueColor,
  bigValueSuffix,
  trend,
  chart,
  loading,
}: {
  title: string;
  period: string;
  bigValue: number | string;
  bigValueColor?: string;
  bigValueSuffix?: string;
  trend: string;
  chart: React.ReactNode;
  loading: boolean;
}) {
  return (
    <MatchCard className="p-5">
      <p className="font-sora text-sm font-bold" style={{ color: "var(--match-grey-shadow)" }}>
        {title}
      </p>
      <p
        className="font-sora text-[11px] uppercase tracking-wider mt-0.5"
        style={{ color: "var(--match-grey-medium)", letterSpacing: "0.06em" }}
      >
        {period}
      </p>
      {loading ? (
        <Skeleton className="h-8 w-24 my-3" />
      ) : (
        <p
          className="font-sora font-extrabold mt-3 mb-0.5"
          style={{ fontSize: 30, letterSpacing: "-0.04em", color: bigValueColor ?? "var(--match-grey-shadow)" }}
        >
          {bigValue}
          {bigValueSuffix && (
            <span
              className="font-sora ml-1"
              style={{ fontSize: 14, color: "var(--match-success)", fontWeight: 700 }}
            >
              {bigValueSuffix}
            </span>
          )}
        </p>
      )}
      {!loading && (
        <p
          className="font-sora text-xs font-bold mb-3"
          style={{ color: trend.startsWith("▼") ? "var(--match-grey-medium)" : "var(--match-success)" }}
        >
          {trend || " "}
        </p>
      )}
      <div className="h-[90px]">{chart}</div>
    </MatchCard>
  );
}

function maxOf(series: TimeSeriesPoint[]): number {
  return Math.max(1, ...series.map((p) => p.value));
}

function LineChart({ series, color }: { series: TimeSeriesPoint[]; color: string }) {
  if (series.length === 0) return null;
  const max = maxOf(series);
  const w = 280;
  const h = 90;
  const padY = 8;
  const stepX = series.length > 1 ? (w - 20) / (series.length - 1) : 0;
  const pts = series.map((p, i) => {
    const x = 10 + i * stepX;
    const y = h - 8 - ((p.value / max) * (h - padY * 2));
    return { x, y };
  });
  const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      <circle cx={last.x} cy={last.y} r={4} fill={color} />
      <line x1={10} y1={h - 8} x2={w - 10} y2={h - 8} stroke="var(--match-border)" strokeWidth={1} />
    </svg>
  );
}

function BarChart({ series, color }: { series: TimeSeriesPoint[]; color: string }) {
  if (series.length === 0) return null;
  const max = maxOf(series);
  const w = 280;
  const h = 90;
  const padBottom = 8;
  const barW = (w - 16) / series.length - 2;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
      <g fill={color}>
        {series.map((p, i) => {
          const barH = (p.value / max) * (h - padBottom * 2);
          const x = 8 + i * (barW + 2);
          const y = h - padBottom - barH;
          return <rect key={i} x={x} y={y} width={barW} height={Math.max(2, barH)} rx={3} />;
        })}
      </g>
    </svg>
  );
}

function AreaChart({ series, color }: { series: TimeSeriesPoint[]; color: string }) {
  if (series.length === 0) return null;
  const max = maxOf(series);
  const w = 280;
  const h = 90;
  const padY = 8;
  const stepX = series.length > 1 ? (w - 20) / (series.length - 1) : 0;
  const pts = series.map((p, i) => {
    const x = 10 + i * stepX;
    const y = h - 8 - ((p.value / max) * (h - padY * 2));
    return { x, y };
  });
  const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPath =
    `M${pts[0].x},${pts[0].y} ` +
    pts.slice(1).map((p) => `L${p.x},${p.y}`).join(" ") +
    ` L${pts[pts.length - 1].x},${h - 8} L${pts[0].x},${h - 8} Z`;
  const gid = `area-grad-${Math.random().toString(36).slice(2, 8)}`;
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full overflow-visible">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gid})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      <circle cx={last.x} cy={last.y} r={4} fill={color} />
    </svg>
  );
}

// ============================================================================
// CompositionPanel
// ============================================================================

function CompositionPanel({
  composition,
  externalGoal,
  loading,
}: {
  composition?: { vanguard: number; iron: number; external: number; total: number };
  externalGoal: number;
  loading: boolean;
}) {
  const c = composition ?? { vanguard: 0, iron: 0, external: 0, total: 0 };
  const pct = (v: number) => (c.total === 0 ? 0 : Math.round((v / c.total) * 100));
  const vPct = pct(c.vanguard);
  const iPct = pct(c.iron);
  const ePct = pct(c.external);

  return (
    <MatchCard className="p-6">
      <p
        className="font-sora text-xs uppercase tracking-wider mb-4 font-bold"
        style={{ color: "var(--match-grey-medium)", letterSpacing: "0.08em" }}
      >
        Composição da plataforma
      </p>
      {loading ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <>
          {/* Stacked bar */}
          {c.total > 0 && (
            <div
              className="h-3.5 rounded-full overflow-hidden flex mb-3"
              style={{ background: "var(--match-page-bg)" }}
            >
              <div style={{ width: `${vPct}%`, background: "var(--match-navy)" }} />
              <div style={{ width: `${iPct}%`, background: "var(--match-grey-medium)" }} />
              <div style={{ width: `${ePct}%`, background: "var(--match-navy-light)" }} />
            </div>
          )}
          <div
            className="flex gap-5 text-xs font-sora mb-6"
            style={{ color: "var(--match-grey-medium)" }}
          >
            <LegendDot color="var(--match-navy)" label="Vanguard" />
            <LegendDot color="var(--match-grey-medium)" label="Iron Business" />
            <LegendDot color="var(--match-navy-light)" label="Clientes Produtos" />
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <SegBox
              dotColor="var(--match-navy)"
              label="Vanguard"
              value={c.vanguard}
              caption={`${vPct}% da base`}
            />
            <SegBox
              dotColor="var(--match-grey-medium)"
              label="Iron Business"
              value={c.iron}
              caption={`${iPct}% da base`}
            />
            <SegBox
              dotColor="var(--match-navy-light)"
              label="Clientes Produtos"
              value={c.external}
              caption={`${ePct}% · meta ${externalGoal}`}
            />
          </div>
        </>
      )}
    </MatchCard>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center">
      <span
        className="inline-block w-2.5 h-2.5 rounded-full mr-2"
        style={{ background: color }}
      />
      {label}
    </span>
  );
}

function SegBox({
  dotColor,
  label,
  value,
  caption,
}: {
  dotColor: string;
  label: string;
  value: number;
  caption: string;
}) {
  return (
    <div
      className="rounded-xl p-4 relative overflow-hidden"
      style={{ border: "1px solid var(--match-border)" }}
    >
      <span className="font-sora text-sm font-semibold flex items-center" style={{ color: "var(--match-grey-medium)" }}>
        <span
          className="inline-block w-2.5 h-2.5 rounded-full mr-2"
          style={{ background: dotColor }}
        />
        {label}
      </span>
      <p
        className="font-sora font-extrabold mt-2"
        style={{ fontSize: 32, letterSpacing: "-0.04em", color: "var(--match-grey-shadow)" }}
      >
        {value}
      </p>
      <p className="font-sora text-xs mt-0.5" style={{ color: "var(--match-grey-medium)" }}>
        {caption}
      </p>
    </div>
  );
}
