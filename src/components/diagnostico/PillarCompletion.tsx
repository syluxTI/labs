import { motion } from "framer-motion";
import { Trophy, Star, ArrowRight, Sparkles, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";

interface PillarCompletionProps {
  pillarName: string;
  pillarNumber: number;
  totalPillars: number;
  totalQuestions: number;
  onContinue: () => void;
  isLastPillar?: boolean;
}

export function PillarCompletion({
  pillarName,
  pillarNumber,
  totalPillars,
  totalQuestions,
  onContinue,
  isLastPillar,
}: PillarCompletionProps) {
  useVanguardConfetti(true);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4 py-8"
    >
      {/* Badge de conquista */}
      <motion.div
        initial={{ scale: 0, rotate: -180 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 150, delay: 0.2, damping: 15 }}
        className="relative mb-8"
      >
        {/* Glow effect */}
        <div className="absolute inset-0 rounded-full bg-[#93000E]/30 blur-2xl scale-150" />

        {/* Main badge */}
        <div
          className="relative w-32 h-32 rounded-full flex items-center justify-center shadow-2xl bg-gradient-to-br from-[#93000E] to-[#b8001a]"
        >
          {isLastPillar ? (
            <Trophy className="w-16 h-16 text-white drop-shadow-lg" />
          ) : (
            <Star className="w-16 h-16 text-white drop-shadow-lg" />
          )}
        </div>

        {/* Floating stars */}
        <motion.div
          animate={{ y: [-5, 5, -5], rotate: [0, 10, 0] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="absolute -top-2 -right-2"
        >
          <Sparkles className="w-8 h-8 text-[#b8001a]" />
        </motion.div>
        <motion.div
          animate={{ y: [5, -5, 5], rotate: [0, -10, 0] }}
          transition={{ repeat: Infinity, duration: 2.5 }}
          className="absolute -bottom-2 -left-2"
        >
          <Sparkles className="w-6 h-6 text-[#93000E]" />
        </motion.div>
      </motion.div>

      {/* Title */}
      <motion.h1
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="text-3xl md:text-4xl font-bold mb-3 text-[#93000E]"
      >
        {isLastPillar ? "Insight 360º Completo!" : "Pilar Concluído!"}
      </motion.h1>

      {/* Pillar name */}
      <motion.h2
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="text-xl md:text-2xl font-semibold text-foreground mb-2"
      >
        {pillarName}
      </motion.h2>

      {/* Stats */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="flex items-center gap-6 mb-6"
      >
        <div className="flex items-center gap-2 text-muted-foreground">
          <CheckCircle2 className="w-5 h-5 text-[#93000E]" />
          <span>{totalQuestions} perguntas respondidas</span>
        </div>
      </motion.div>

      {/* Progress indicator */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.7 }}
        className="flex items-center gap-2 mb-8"
      >
        {Array.from({ length: totalPillars }).map((_, i) => (
          <div
            key={i}
            className={`w-3 h-3 rounded-full transition-colors ${
              i < pillarNumber
                ? "bg-[#93000E]"
                : "bg-muted"
            }`}
          />
        ))}
      </motion.div>

      {/* Message */}
      <motion.p
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8 }}
        className="text-muted-foreground max-w-md mb-10"
      >
        {isLastPillar
          ? "Parabéns! Você completou todos os pilares do insight 360°. Agora é hora de agendar sua sessão de devolutiva com um consultor."
          : `Excelente progresso! Você completou ${pillarNumber} de ${totalPillars} pilares do insight 360°.`}
      </motion.p>

      {/* Action button */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.9 }}
      >
        <Button
          size="lg"
          onClick={onContinue}
          className="gap-2 px-8 py-6 text-lg shadow-lg bg-[#93000E] hover:bg-[#7a000b] text-white"
        >
          {isLastPillar ? "Agendar Devolutiva" : "Próximo Pilar"}
          <ArrowRight className="w-5 h-5" />
        </Button>
      </motion.div>
    </motion.div>
  );
}
