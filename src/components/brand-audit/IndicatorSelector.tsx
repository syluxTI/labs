import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { X, Minus, Check } from "lucide-react";
import type { IndicatorScore } from "@/types/brand-audit";

interface IndicatorSelectorProps {
  value: IndicatorScore | undefined;
  onChange: (value: IndicatorScore) => void;
  label: string;
  index: number;
}

const options: {
  value: IndicatorScore;
  label: string;
  shortLabel: string;
  icon: typeof X;
  selected: string;
  hover: string;
}[] = [
  {
    value: 0,
    label: "Inexistente",
    shortLabel: "Não",
    icon: X,
    selected: "bg-[#93000E] border-[#93000E] text-white shadow-[#93000E]/25",
    hover: "hover:border-[#93000E]/30 hover:bg-[#93000E]/5",
  },
  {
    value: 1,
    label: "Parcial",
    shortLabel: "Parcial",
    icon: Minus,
    selected: "bg-[#686868] border-[#686868] text-white shadow-[#686868]/25",
    hover: "hover:border-[#686868]/30 hover:bg-[#686868]/5",
  },
  {
    value: 2,
    label: "Consistente",
    shortLabel: "Sim",
    icon: Check,
    selected: "bg-[#686868] border-[#686868] text-white shadow-[#686868]/25",
    hover: "hover:border-[#686868]/30 hover:bg-[#686868]/5",
  },
];

export function IndicatorSelector({ value, onChange, label, index }: IndicatorSelectorProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: index * 0.03 }}
      className="flex items-center gap-4 py-3 group"
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-muted flex items-center justify-center text-[10px] font-medium text-muted-foreground">
          {index + 1}
        </span>
        <p className="text-sm text-foreground/80 leading-relaxed">{label}</p>
      </div>
      <div className="flex gap-1.5 shrink-0">
        {options.map((opt) => {
          const isSelected = value === opt.value;
          const Icon = opt.icon;
          return (
            <motion.button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className={cn(
                "relative h-8 rounded-lg text-xs font-medium transition-all duration-200",
                "border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1",
                isSelected
                  ? cn(opt.selected, "shadow-md")
                  : cn("bg-card border-border text-muted-foreground", opt.hover),
                isSelected ? "w-[88px]" : "w-[72px]",
              )}
            >
              <AnimatePresence mode="wait">
                {isSelected ? (
                  <motion.div
                    key="check"
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.8, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="flex items-center justify-center gap-1"
                  >
                    <Icon className="w-3 h-3" />
                    <span>{opt.label}</span>
                  </motion.div>
                ) : (
                  <motion.span
                    key="label"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.1 }}
                  >
                    {opt.label}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}
