import { motion } from "framer-motion";
import type { FaseImplementacao } from "@/types/implementation-timeline";
import type { PhaseStatus } from "@/lib/planning-utils";

const STATUS_BAR_COLORS: Record<PhaseStatus, string> = {
  completa: "hsl(var(--status-completed))",
  em_andamento: "hsl(var(--status-active))",
  pendente: "hsl(var(--muted-foreground))",
};

function parseMonths(periodo: string): [number, number] {
  const nums = periodo.match(/\d+/g);
  if (nums && nums.length >= 2) return [parseInt(nums[0]), parseInt(nums[nums.length - 1])];
  if (nums && nums.length === 1) return [parseInt(nums[0]), parseInt(nums[0])];
  return [1, 1];
}

export function PlanningGanttChart({
  fases,
  phaseStatuses,
}: {
  fases: FaseImplementacao[];
  phaseStatuses: Record<number, PhaseStatus>;
}) {
  const maxEnd = Math.max(...fases.map((f) => parseMonths(f.periodo)[1]));
  const totalM = maxEnd + 1;

  return (
    <div className="space-y-4">
      <div className="relative">
        {/* Month markers */}
        <div className="flex mb-1">
          <div className="w-[140px] sm:w-[160px] shrink-0" />
          <div className="flex-1 flex">
            {Array.from({ length: totalM + 1 }, (_, m) => (
              <div
                key={m}
                className="text-[10px] text-muted-foreground text-center"
                style={{ width: `${100 / (totalM + 1)}%` }}
              >
                M{m}
              </div>
            ))}
          </div>
        </div>

        {/* Bars — rendered top to bottom (fase 1 first) */}
        {fases.map((fase, i) => {
          const [startM, endM] = parseMonths(fase.periodo);
          const leftPct = (startM / totalM) * 100;
          const widthPct = Math.max(((endM - startM + 1) / totalM) * 100, 5);
          const status = phaseStatuses[fase.fase] ?? "pendente";
          const color = STATUS_BAR_COLORS[status];
          return (
            <div key={fase.fase} className="flex items-center mb-2">
              <span className="text-[11px] text-foreground w-[140px] sm:w-[160px] shrink-0 truncate text-right pr-3">
                {fase.nome}
              </span>
              <div className="flex-1 relative h-6">
                <motion.div
                  className="absolute h-full rounded flex items-center justify-center"
                  style={{ backgroundColor: color, left: `${leftPct}%` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{ duration: 0.6, delay: 0.1 + i * 0.1, ease: "easeOut" }}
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
