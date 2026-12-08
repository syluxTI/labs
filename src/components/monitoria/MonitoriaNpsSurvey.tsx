import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  ArrowRight,
  ArrowLeft,
  Loader2,
  MessageSquareHeart,
  Check,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useMonitoriaNps, type MonitoriaNpsData } from "@/hooks/useMonitoriaNps";
import { useToast } from "@/hooks/use-toast";

interface MonitoriaNpsSurveyProps {
  monitoriaId: string;
  onComplete: () => void;
}

// ─── Animation ──────────────────────────────────────────────────────────

const slideVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? 200 : -200, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction > 0 ? -200 : 200, opacity: 0 }),
};

const slideTransition = {
  type: "tween" as const,
  ease: [0.25, 0.46, 0.45, 0.94] as const,
  duration: 0.3,
};

// ─── Score Selector ─────────────────────────────────────────────────────

function ScoreSelector({
  value,
  onChange,
  lowLabel,
  highLabel,
}: {
  value: number | null;
  onChange: (v: number) => void;
  lowLabel: string;
  highLabel: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-center gap-2">
        {Array.from({ length: 11 }, (_, i) => (
          <button
            key={i}
            onClick={() => onChange(i)}
            className={cn(
              "w-11 h-11 rounded-xl border-2 text-sm font-semibold transition-all",
              "hover:border-primary hover:bg-primary/5 active:scale-95",
              value === i
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground"
            )}
          >
            {i}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground px-1">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────

export function MonitoriaNpsSurvey({
  monitoriaId,
  onComplete,
}: MonitoriaNpsSurveyProps) {
  const { submit, isSubmitting } = useMonitoriaNps(monitoriaId);
  const { toast } = useToast();

  // step: -1 = intro, 0 = NPS score, 1 = helpful feedback, 2 = doubts, 3 = done
  const [step, setStep] = useState(-1);
  const [direction, setDirection] = useState(1);
  const [npsScore, setNpsScore] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [feedbackExtra, setFeedbackExtra] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const textareaExtraRef = useRef<HTMLTextAreaElement>(null);

  const totalSteps = 3;
  const progress =
    step < 0 ? 0 : step >= totalSteps ? 100 : ((step + 1) / totalSteps) * 100;

  const canAdvance = useCallback((): boolean => {
    if (step === 0) return npsScore !== null;
    return true; // Q2 and Q3 are optional
  }, [step, npsScore]);

  const handleSubmit = useCallback(async () => {
    if (npsScore === null) return;

    try {
      await submit({
        program_indication: npsScore,
        feedback: feedback.trim() || undefined,
        feedback_extra: feedbackExtra.trim() || undefined,
      });
      setDirection(1);
      setStep(3);
    } catch (err) {
      toast({
        title: "Erro ao enviar",
        description: "Tente novamente em instantes.",
        variant: "destructive",
      });
    }
  }, [npsScore, feedback, feedbackExtra, submit, toast]);

  const goNext = useCallback(() => {
    if (step === -1) {
      setDirection(1);
      setStep(0);
      return;
    }
    if (!canAdvance()) return;
    if (step === 2) {
      handleSubmit();
    } else {
      setDirection(1);
      setStep((prev) => prev + 1);
    }
  }, [step, canAdvance, handleSubmit]);

  const goBack = useCallback(() => {
    if (step > 0) {
      setDirection(-1);
      setStep((prev) => prev - 1);
    } else if (step === 0) {
      setDirection(-1);
      setStep(-1);
    }
  }, [step]);

  // Focus textareas
  useEffect(() => {
    if (step === 1) setTimeout(() => textareaRef.current?.focus(), 350);
    if (step === 2) setTimeout(() => textareaExtraRef.current?.focus(), 350);
  }, [step]);

  // Enter key to advance (except textareas)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey && step !== 1 && step !== 2) {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [step, goNext]);

  return (
    <div className="flex flex-col min-h-[60vh]">
      {/* Progress bar */}
      {step >= 0 && step < totalSteps && (
        <div className="p-4 pb-0">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <button
              onClick={goBack}
              className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <Progress value={progress} className="flex-1 h-1.5" />
            <span className="text-xs text-muted-foreground tabular-nums">
              {step + 1}/{totalSteps}
            </span>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <AnimatePresence mode="wait" custom={direction}>
          {/* ─── Intro ─────────────────────────────────── */}
          {step === -1 && (
            <motion.div
              key="intro"
              variants={slideVariants}
              custom={direction}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
              className="text-center max-w-lg mx-auto space-y-8"
            >
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
                <MessageSquareHeart className="w-8 h-8 text-primary" />
              </div>
              <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  Sua opinião sobre a monitoria!
                </h1>
                <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">
                  Responda 3 perguntas rápidas sobre a monitoria para liberar
                  o material de apoio.
                </p>
              </div>
              <Button
                size="lg"
                onClick={goNext}
                className="bg-gradient-to-r from-primary to-amber-500 hover:from-primary/90 hover:to-amber-500/90 text-base px-8"
              >
                Responder agora
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </motion.div>
          )}

          {/* ─── Q1: NPS Score (required) ─────────────── */}
          {step === 0 && (
            <motion.div
              key="nps"
              variants={slideVariants}
              custom={direction}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
              className="w-full max-w-2xl mx-auto space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  Em uma escala de 0 a 10, qual a probabilidade de você indicar
                  esta monitoria para um amigo?
                </h2>
              </div>
              <ScoreSelector
                value={npsScore}
                onChange={(v) => {
                  setNpsScore(v);
                  setTimeout(() => {
                    setDirection(1);
                    setStep(1);
                  }, 350);
                }}
                lowLabel="Nada provável"
                highLabel="Muito provável"
              />
            </motion.div>
          )}

          {/* ─── Q2: What helped (optional) ───────────── */}
          {step === 1 && (
            <motion.div
              key="helpful"
              variants={slideVariants}
              custom={direction}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
              className="w-full max-w-2xl mx-auto space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  O que mais te ajudou ou fez sentido para você nessa aula?
                </h2>
                <p className="text-muted-foreground text-sm">Opcional</p>
              </div>
              <Textarea
                ref={textareaRef}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Escreva aqui..."
                rows={4}
                className="text-base resize-none"
              />
              <div className="flex justify-end">
                <Button onClick={goNext}>
                  Próxima
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </motion.div>
          )}

          {/* ─── Q3: Doubts (optional) ────────────────── */}
          {step === 2 && (
            <motion.div
              key="doubts"
              variants={slideVariants}
              custom={direction}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
              className="w-full max-w-2xl mx-auto space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  Você ficou ou continuou com alguma dúvida após a aula? Se sim,
                  fique à vontade para perguntar.
                </h2>
                <p className="text-muted-foreground text-sm">Opcional</p>
              </div>
              <Textarea
                ref={textareaExtraRef}
                value={feedbackExtra}
                onChange={(e) => setFeedbackExtra(e.target.value)}
                placeholder="Escreva aqui suas dúvidas..."
                rows={4}
                className="text-base resize-none"
              />
              <div className="flex justify-end">
                <Button onClick={goNext} disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      Enviar
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          )}

          {/* ─── Done ──────────────────────────────────── */}
          {step === 3 && (
            <motion.div
              key="done"
              variants={slideVariants}
              custom={direction}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
              className="text-center max-w-lg mx-auto space-y-8"
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center mx-auto">
                <Check className="w-8 h-8 text-emerald-500" />
              </div>
              <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  Obrigado pelo feedback!
                </h1>
                <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">
                  O material da monitoria já está disponível para download.
                </p>
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
                  <strong>Atenção:</strong> o material ficará disponível por apenas{" "}
                  <strong>2 dias</strong> após a realização da monitoria. Após esse prazo,
                  o acesso será desabilitado.
                </div>
              </div>
              <Button
                size="lg"
                onClick={onComplete}
                className="bg-gradient-to-r from-primary to-amber-500 hover:from-primary/90 hover:to-amber-500/90 text-base px-8"
              >
                <Download className="w-4 h-4 mr-2" />
                Ver Material
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
