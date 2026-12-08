import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Check, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface YesNoExplainValue {
  answer: boolean | undefined;
  explanation?: string;
}

interface YesNoExplainInputProps {
  value: YesNoExplainValue | undefined;
  onChange: (value: YesNoExplainValue) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  showExplainOn?: "yes" | "no" | "both";
}

export function YesNoExplainInput({
  value = { answer: undefined, explanation: "" },
  onChange,
  placeholder = "Se sim, explique...",
  className,
  disabled = false,
  showExplainOn = "yes",
}: YesNoExplainInputProps) {
  const handleAnswerChange = (answer: boolean) => {
    onChange({ 
      answer, 
      explanation: value.explanation || "" 
    });
  };

  const handleExplanationChange = (explanation: string) => {
    onChange({ 
      answer: value.answer, 
      explanation 
    });
  };

  const shouldShowExplain = 
    value.answer !== undefined && (
      showExplainOn === "both" ||
      (showExplainOn === "yes" && value.answer === true) ||
      (showExplainOn === "no" && value.answer === false)
    );

  return (
    <div className={cn("space-y-4", className)}>
      {/* Buttons */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => handleAnswerChange(false)}
          disabled={disabled}
          className={cn(
            "flex-1 max-w-[140px] flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-medium text-base transition-all border-2",
            value.answer === false
              ? "bg-destructive/10 border-destructive text-destructive shadow-lg shadow-destructive/20"
              : "bg-secondary/50 border-border text-muted-foreground hover:border-destructive/50 hover:bg-destructive/5"
          )}
        >
          <X className="w-5 h-5" />
          Não
        </button>
        
        <button
          type="button"
          onClick={() => handleAnswerChange(true)}
          disabled={disabled}
          className={cn(
            "flex-1 max-w-[140px] flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-medium text-base transition-all border-2",
            value.answer === true
              ? "bg-brl-primary/10 border-brl-primary text-brl-primary shadow-lg shadow-brl-primary/20"
              : "bg-secondary/50 border-border text-muted-foreground hover:border-brl-primary/50 hover:bg-brl-primary/5"
          )}
        >
          <Check className="w-5 h-5" />
          Sim
        </button>
      </div>

      {/* Explanation field */}
      <AnimatePresence>
        {shouldShowExplain && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <Input
              value={value.explanation || ""}
              onChange={(e) => handleExplanationChange(e.target.value)}
              placeholder={placeholder}
              disabled={disabled}
              className="h-11"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
