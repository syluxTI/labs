import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Check } from "lucide-react";

const steps = [
  { label: "Pessoas" },
  { label: "Financeiro" },
  { label: "Vendas" },
  { label: "Processos" },
  { label: "Marketing" },
];

interface MiniQuizProgressProps {
  currentStep: number; // 1-5 (pillar index + 1), 6 = results
}

export function MiniQuizProgress({ currentStep }: MiniQuizProgressProps) {
  // currentStep 1-5 maps to pillar index 0-4
  const activeIndex = currentStep - 1;

  return (
    <div className="w-full max-w-xl mx-auto">
      {/* Segmented bars (like BlockProgress) */}
      <div className="flex items-center justify-center gap-1.5">
        {steps.map((step, index) => {
          const isCompleto = index < activeIndex;
          const isAtual = index === activeIndex;

          return (
            <motion.div
              key={index}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: index * 0.03 }}
              className="relative group"
            >
              <div
                className={cn(
                  "w-8 h-2 rounded-full transition-all duration-300",
                  isCompleto && "bg-[#93000E]",
                  isAtual && "bg-[#93000E] animate-pulse",
                  !isCompleto && !isAtual && "bg-muted"
                )}
              />
              {/* Tooltip */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                <div className="bg-popover border border-border rounded-lg px-3 py-2 shadow-lg whitespace-nowrap">
                  <p className="text-xs font-medium">{step.label}</p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Counts */}
      <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground mt-2">
        <span>Pilar {Math.min(activeIndex + 1, 5)} de 5</span>
        <span className="text-muted-foreground/50">&middot;</span>
        <span className="flex items-center gap-1">
          <Check className="w-3 h-3 text-[#93000E]" />
          {Math.min(activeIndex, 5)} concluídos
        </span>
      </div>
    </div>
  );
}
