import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import confetti from "canvas-confetti";

interface ThematicBlockMilestoneProps {
  blockName: string;
  blockNumber: number;
  totalBlocks: number;
  onComplete: () => void;
}

export function ThematicBlockMilestone({
  blockName,
  blockNumber,
  totalBlocks,
  onComplete,
}: ThematicBlockMilestoneProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    // Mini confetti burst
    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.6 },
      colors: ["#93000E", "#b8001a", "#686868", "#888888"],
      scalar: 0.8,
    });

    // Auto-dismiss after 2 seconds
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onComplete, 300); // Wait for exit animation
    }, 2000);

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: -10 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
          onClick={() => {
            setIsVisible(false);
            setTimeout(onComplete, 100);
          }}
        >
          <motion.div
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            className="bg-card border border-border rounded-2xl p-8 shadow-2xl max-w-sm mx-4 text-center"
          >
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 200, delay: 0.1 }}
              className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-[#93000E] to-[#b8001a] flex items-center justify-center"
            >
              <CheckCircle className="w-8 h-8 text-white" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              <div className="flex items-center justify-center gap-1.5 mb-2">
                <Sparkles className="w-4 h-4 text-[#93000E]" />
                <span className="text-sm font-medium text-[#93000E]">
                  Bloco Concluído!
                </span>
                <Sparkles className="w-4 h-4 text-[#93000E]" />
              </div>

              <h3 className="text-lg font-semibold mb-1">{blockName}</h3>

              <p className="text-sm text-muted-foreground">
                {blockNumber} de {totalBlocks} blocos
              </p>
            </motion.div>

            {/* Progress dots */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="flex items-center justify-center gap-1.5 mt-4"
            >
              {Array.from({ length: totalBlocks }).map((_, i) => (
                <div
                  key={i}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    i < blockNumber
                      ? "bg-[#93000E]"
                      : "bg-muted"
                  }`}
                />
              ))}
            </motion.div>

            <p className="text-xs text-muted-foreground mt-4">
              Toque para continuar
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
