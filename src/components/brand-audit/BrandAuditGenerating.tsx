import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, BarChart3, Target, FileText, Sparkles } from "lucide-react";

const STAGES = [
  { icon: Brain, text: "Analisando indicadores e pontuações..." },
  { icon: BarChart3, text: "Processando dados das dimensões..." },
  { icon: Target, text: "Identificando padrões entre dimensões..." },
  { icon: Sparkles, text: "Gerando insights estratégicos..." },
  { icon: FileText, text: "Finalizando recomendações e plano de ação..." },
];

export function BrandAuditGenerating() {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setStageIndex((prev) => (prev + 1) % STAGES.length);
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const currentStage = STAGES[stageIndex];
  const Icon = currentStage.icon;

  return (
    <div className="max-w-lg mx-auto space-y-8 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-4"
      >
        <h2 className="text-2xl font-bold">Gerando Relatório</h2>
        <p className="text-sm text-muted-foreground">
          Nossa IA está analisando os 125 indicadores e gerando um relatório estratégico personalizado.
        </p>
      </motion.div>

      {/* Animated orb */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex justify-center"
      >
        <div className="relative w-32 h-32">
          <motion.div
            className="absolute inset-0 rounded-full bg-primary/10"
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="absolute inset-3 rounded-full bg-primary/15"
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
          />
          <motion.div
            className="absolute inset-6 rounded-full bg-primary/20"
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
            >
              <Brain className="w-10 h-10 text-primary" />
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* Rotating status */}
      <Card>
        <CardContent className="py-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={stageIndex}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="flex items-center justify-center gap-3"
            >
              <Icon className="w-5 h-5 text-primary shrink-0" />
              <p className="text-sm font-medium">{currentStage.text}</p>
            </motion.div>
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Progress dots */}
      <div className="flex items-center justify-center gap-2">
        {STAGES.map((_, i) => {
          return (
            <motion.div
              key={i}
              className="w-2 h-2 rounded-full"
              animate={{
                backgroundColor: i === stageIndex ? "hsl(var(--primary))" : "hsl(var(--muted))",
                scale: i === stageIndex ? 1.3 : 1,
              }}
              transition={{ duration: 0.3 }}
            />
          );
        })}
      </div>

      <p className="text-xs text-center text-muted-foreground">
        Isso pode levar de 15 a 30 segundos...
      </p>
    </div>
  );
}
