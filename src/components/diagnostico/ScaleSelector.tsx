import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { Check } from "lucide-react";

/**
 * A cor de destaque sai do token `--brl-primary`, não de hex fixo.
 *
 * Havia aqui uma prop `accentColor` com o bordô do Vanguard embutido, aplicada
 * por `style` inline. Ninguém nunca passou a prop, então o hex valia para todo
 * produto que reusasse o componente — e a Academia, de marca verde, mostrava a
 * opção selecionada em vermelho. `style` inline também é imune a tema: nenhuma
 * variável de `.academia-theme` alcança ele.
 *
 * O Vanguard não muda de aparência: o `--brl-primary` dele É `#93000E`.
 */
interface ScaleSelectorProps {
  value?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

const scaleLabels = [
  { value: 1, label: "Não executo", short: "1" },
  { value: 2, label: "Executo, mas é falho", short: "2" },
  { value: 3, label: "Funciona parcialmente", short: "3" },
  { value: 4, label: "Funciona bem", short: "4" },
  { value: 5, label: "Executo em alta performance", short: "5" },
];

export function ScaleSelector({ value, onChange, disabled }: ScaleSelectorProps) {
  return (
    <div className="space-y-3">
      {/* Scale buttons */}
      <div className="flex gap-2 justify-center">
        {scaleLabels.map((item) => {
          const isSelected = value === item.value;

          return (
            <motion.button
              key={item.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange(item.value)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={cn(
                "relative w-14 h-14 rounded-xl font-semibold text-lg transition-all duration-200",
                "border-2 focus:outline-none focus:ring-2 focus:ring-brl-primary/50 focus:ring-offset-2",
                isSelected
                  ? "bg-brl-primary border-brl-primary text-white shadow-lg shadow-brl-primary/25"
                  : "bg-secondary/50 border-border text-muted-foreground hover:bg-secondary",
                disabled && "opacity-50 cursor-not-allowed"
              )}
            >
              <AnimatePresence mode="wait">
                {isSelected ? (
                  <motion.div
                    key="check"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <Check className="w-6 h-6" />
                  </motion.div>
                ) : (
                  <motion.span
                    key="number"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    {item.short}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>

      {/* Labels */}
      <div className="flex justify-between px-1 text-xs text-muted-foreground">
        <span>Não executo</span>
        <span>Alta performance</span>
      </div>

      {/* Selected label */}
      <AnimatePresence mode="wait">
        {value && (
          <motion.div
            key={value}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="text-center"
          >
            <span className="text-sm font-medium text-brl-primary">
              {scaleLabels.find(s => s.value === value)?.label}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
