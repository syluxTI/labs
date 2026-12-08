import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import type { TrendingUp } from "lucide-react";
import type { StatusMaturidade } from "@/types/devolutiva";

// ── Constants ────────────────────────────────────────────────────

export const STATUS_COLORS: Record<StatusMaturidade, { bg: string; text: string }> = {
  critico: { bg: "#93000E", text: "#ffffff" },
  maior_gap: { bg: "#93000E", text: "#ffffff" },
  fragilidade_relevante: { bg: "#93000E", text: "#ffffff" },
  alerta: { bg: "#686868", text: "#ffffff" },
  em_desenvolvimento: { bg: "#686868", text: "#ffffff" },
  estruturado: { bg: "#686868", text: "#ffffff" },
};

export const STATUS_LABELS: Record<StatusMaturidade, string> = {
  critico: "Critico",
  maior_gap: "Maior GAP",
  fragilidade_relevante: "Fragilidade",
  alerta: "Alerta",
  em_desenvolvimento: "Em Desenv.",
  estruturado: "Estruturado",
};

export const RANKING_COLORS = ["#93000E", "#686868", "#93000E", "#686868", "#93000E"];
export const GANTT_COLORS = ["#93000E", "#686868", "#93000E", "#686868", "#93000E"];

// ── Reusable Components ──────────────────────────────────────────

export function SectionSlide({
  title,
  subtitle,
  icon: Icon,
  children,
  delay = 0,
}: {
  title: string;
  subtitle?: string;
  icon?: typeof TrendingUp;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay }}
      className="rounded-xl overflow-hidden border border-[var(--ba-border)] bg-white shadow-sm"
    >
      <div className="bg-[var(--ba-bordeaux)] px-6 py-4 flex items-center gap-3">
        {Icon && <Icon className="w-5 h-5 text-white/70 shrink-0" />}
        <div>
          <h2 className="text-white font-bold text-base leading-tight">{title}</h2>
          {subtitle && <p className="text-white/50 text-xs mt-0.5">{subtitle}</p>}
        </div>
      </div>
      <div className="border-l-[3px] border-[var(--ba-bordeaux)] p-6">{children}</div>
    </motion.section>
  );
}

export function Callout({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn(
        "border-l-[3px] border-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux-tint)] rounded-sm p-4",
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

/** Ranking bars with values INSIDE (matches PDF RankingBars) */
export function RankingBarsWeb({
  items,
}: {
  items: Array<{ area: string; indice: number }>;
}) {
  const maxVal = Math.max(...items.map((p) => p.indice), 1);
  return (
    <div className="space-y-3">
      {items.map((item, i) => {
        const pct = Math.max(8, (item.indice / maxVal) * 100);
        const color = RANKING_COLORS[i % RANKING_COLORS.length];
        return (
          <div key={i} className="flex items-center gap-3">
            <span className="text-xs text-[var(--ba-text-dark)] w-[140px] sm:w-[180px] shrink-0 text-right font-medium leading-tight">
              {item.area}
            </span>
            <div className="flex-1 h-8 bg-[#e8e8e8] rounded relative overflow-hidden">
              <motion.div
                className="h-full rounded flex items-center justify-end pr-2"
                style={{ backgroundColor: color }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.7, delay: 0.1 + i * 0.08, ease: "easeOut" }}
              >
                <span className="text-white text-xs font-bold tabular-nums">
                  {typeof item.indice === "number" ? item.indice.toFixed(2) : item.indice}
                </span>
              </motion.div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** CSS Gantt chart for implementation timeline */
export function GanttTimelineWeb({
  phases,
}: {
  phases: Array<{ fase: number; nome: string; periodo: string; foco: string }>;
}) {
  const parseMonths = (periodo: string): [number, number] => {
    const nums = periodo.match(/\d+/g);
    if (nums && nums.length >= 2) return [parseInt(nums[0]), parseInt(nums[nums.length - 1])];
    if (nums && nums.length === 1) return [parseInt(nums[0]), parseInt(nums[0])];
    return [1, 1];
  };

  const maxEnd = Math.max(...phases.map((f) => parseMonths(f.periodo)[1]));
  const totalM = maxEnd + 1;

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold text-[var(--ba-text-dark)] text-center">
        Cronograma de Implementacao
      </p>

      <div className="relative">
        {/* Month markers */}
        <div className="flex mb-1">
          <div className="w-[140px] sm:w-[160px] shrink-0" />
          <div className="flex-1 flex">
            {Array.from({ length: totalM + 1 }, (_, m) => (
              <div
                key={m}
                className="text-[10px] text-[var(--ba-text-light)] text-center"
                style={{ width: `${100 / (totalM + 1)}%` }}
              >
                M{m}
              </div>
            ))}
          </div>
        </div>

        {/* Bars */}
        {[...phases].reverse().map((fase, ri) => {
          const [startM, endM] = parseMonths(fase.periodo);
          const leftPct = (startM / totalM) * 100;
          const widthPct = Math.max(((endM - startM + 1) / totalM) * 100, 5);
          const color = GANTT_COLORS[(phases.length - 1 - ri) % GANTT_COLORS.length];
          return (
            <div key={fase.fase} className="flex items-center mb-2">
              <span className="text-[11px] text-[var(--ba-text-dark)] w-[140px] sm:w-[200px] shrink-0 text-right pr-3 leading-tight">
                {fase.nome}
              </span>
              <div className="flex-1 relative h-5">
                <motion.div
                  className="absolute h-full rounded flex items-center justify-center"
                  style={{
                    backgroundColor: color,
                    left: `${leftPct}%`,
                  }}
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{ duration: 0.6, delay: 0.1 + ri * 0.1, ease: "easeOut" }}
                >
                  <span className="text-white text-[10px] font-bold whitespace-nowrap">
                    {fase.periodo}
                  </span>
                </motion.div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Horizontal bars with threshold line (approximation of radar for web) */
export function RadarBarsWeb({
  items,
  threshold,
}: {
  items: Array<{ area: string; nota: number }>;
  threshold: number;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => {
        const pct = (item.nota / 5) * 100;
        const isAbove = item.nota >= threshold;
        const color = isAbove ? "var(--ba-text-light)" : "var(--ba-bordeaux)";
        return (
          <div key={item.area} className="flex items-center gap-3">
            <span className="text-xs text-[var(--ba-text-dark)] w-[140px] sm:w-[180px] shrink-0 text-right leading-tight">
              {item.area}
            </span>
            <div className="flex-1 h-5 bg-[#e8e8e8] rounded relative overflow-hidden">
              <div
                className="absolute top-0 bottom-0 w-px bg-[var(--ba-bordeaux)] z-10"
                style={{ left: `${(threshold / 5) * 100}%` }}
              />
              <motion.div
                className="h-full rounded"
                style={{ backgroundColor: color }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, delay: 0.1 + i * 0.06, ease: "easeOut" }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums w-10 text-right" style={{ color }}>
              {typeof item.nota === "number" ? item.nota.toFixed(2) : item.nota}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Paired horizontal bars for maturidade vs gap */
export function GroupedBarsWeb({
  items,
}: {
  items: Array<{ area: string; maturidade: number; gap: number }>;
}) {
  return (
    <div className="space-y-3">
      {items.map((item, i) => {
        const matPct = Math.max(5, (item.maturidade / 5) * 100);
        const gapPct = Math.max(5, (item.gap / 5) * 100);
        return (
          <div key={item.area} className="space-y-1">
            <span className="text-xs font-medium text-[var(--ba-text-dark)]">{item.area}</span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[var(--ba-text-light)] w-20 text-right shrink-0">Maturidade</span>
              <div className="flex-1 h-4 bg-[#e8e8e8] rounded overflow-hidden">
                <motion.div
                  className="h-full rounded bg-[var(--ba-text-light)]"
                  initial={{ width: 0 }}
                  animate={{ width: `${matPct}%` }}
                  transition={{ duration: 0.6, delay: 0.1 + i * 0.06 }}
                />
              </div>
              <span className="text-xs font-bold tabular-nums w-10 text-right text-[var(--ba-text-light)]">
                {typeof item.maturidade === "number" ? item.maturidade.toFixed(2) : item.maturidade}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[var(--ba-bordeaux)] w-20 text-right shrink-0">GAP</span>
              <div className="flex-1 h-4 bg-[#e8e8e8] rounded overflow-hidden">
                <motion.div
                  className="h-full rounded bg-[var(--ba-bordeaux)]"
                  initial={{ width: 0 }}
                  animate={{ width: `${gapPct}%` }}
                  transition={{ duration: 0.6, delay: 0.15 + i * 0.06 }}
                />
              </div>
              <span className="text-xs font-bold tabular-nums w-10 text-right text-[var(--ba-bordeaux)]">
                {typeof item.gap === "number" ? item.gap.toFixed(2) : item.gap}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Horizontal 0-10 bars with threshold indicator */
export function RiskBarsWeb({
  items,
}: {
  items: Array<{ titulo: string; risco: number; nivel: string }>;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => {
        const pct = (item.risco / 10) * 100;
        const color = item.risco >= 8 ? "var(--ba-bordeaux)" : "var(--ba-text-light)";
        return (
          <div key={i} className="flex items-center gap-3">
            <span className="text-xs text-[var(--ba-text-dark)] w-[160px] sm:w-[220px] shrink-0 text-right leading-tight">
              {item.titulo}
            </span>
            <div className="flex-1 h-4 bg-[#e8e8e8] rounded overflow-hidden">
              <motion.div
                className="h-full rounded"
                style={{ backgroundColor: color }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, delay: 0.1 + i * 0.06 }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums w-10 text-right" style={{ color }}>
              {item.risco}/10
            </span>
          </div>
        );
      })}
    </div>
  );
}
