import { motion } from "framer-motion";
import { ScaleSelector } from "@/components/diagnostico/ScaleSelector";
import type { MiniQuizPilar } from "@/data/mini-quiz-perguntas";

interface MiniQuizQuestionProps {
  pilar: MiniQuizPilar;
  questionIndex: number;
  value: number | undefined;
  onAnswer: (value: number) => void;
}

export function MiniQuizQuestion({
  pilar,
  questionIndex,
  value,
  onAnswer,
}: MiniQuizQuestionProps) {
  const pergunta = pilar.perguntas[questionIndex];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="w-full max-w-xl mx-auto"
    >
      {/* Question text */}
      <motion.h2
        className="text-xl md:text-2xl font-medium text-center mb-6 leading-relaxed"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
      >
        {pergunta.texto}
      </motion.h2>

      {/* Scale selector */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2 }}
      >
        <ScaleSelector value={value} onChange={onAnswer} />
      </motion.div>
    </motion.div>
  );
}
