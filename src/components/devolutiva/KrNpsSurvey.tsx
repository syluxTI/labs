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
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useKrNps, type KrNpsSurveyType } from "@/hooks/useKrNps";
import { useToast } from "@/hooks/use-toast";

interface KrNpsSurveyProps {
  consultingSessionId: string;
  surveyType: KrNpsSurveyType;
  krNumber: number;
  krNome?: string | null;
  krObjetivo?: string | null;
  consultantId?: string | null;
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
              "hover:border-[#93000E] hover:bg-[#93000E]/5 active:scale-95",
              value === i
                ? "border-[#93000E] bg-[#93000E] text-white"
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

// ─── Question text builders ─────────────────────────────────────────────

function buildIndicationQuestion(
  surveyType: KrNpsSurveyType,
  krNumber: number,
  krNome?: string | null,
): string {
  if (surveyType === "reuniao_final") {
    return "Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega após concluir todo o ciclo?";
  }
  const krLabel = krNome ? `KR ${krNumber} — ${krNome}` : `KR ${krNumber}`;
  return `Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega após executar o ${krLabel}?`;
}

function buildSatisfactionQuestion(
  surveyType: KrNpsSurveyType,
  krNumber: number,
  krNome?: string | null,
  krObjetivo?: string | null,
): string {
  if (surveyType === "reuniao_final") {
    return "Em uma escala de 0 a 10, o quão satisfeito você ficou com a reunião final de fechamento do ciclo da consultoria?";
  }
  const krLabel = krNome ? `KR ${krNumber} — ${krNome}` : `KR ${krNumber}`;
  if (krObjetivo) {
    const trimmedObjetivo = krObjetivo.replace(/[.!?]+\s*$/, "");
    return `Em uma escala de 0 a 10, o quão satisfeito você ficou com o processo de execução do ${krLabel}, cujo objetivo era: ${trimmedObjetivo}?`;
  }
  return `Em uma escala de 0 a 10, o quão satisfeito você ficou com o processo de execução do ${krLabel}?`;
}

function buildIntroSubtitle(
  surveyType: KrNpsSurveyType,
  krNumber: number,
): string {
  if (surveyType === "reuniao_final") {
    return "Antes de continuar, gostaríamos de saber como foi sua experiência com a reunião final de fechamento do ciclo.";
  }
  return `Antes de continuar, gostaríamos de saber como foi sua experiência com o KR ${krNumber}.`;
}

// ─── Main Component ─────────────────────────────────────────────────────

export function KrNpsSurvey({
  consultingSessionId,
  surveyType,
  krNumber,
  krNome,
  krObjetivo,
  consultantId,
  onComplete,
}: KrNpsSurveyProps) {
  const { submit, isSubmitting } = useKrNps(consultingSessionId);
  const { toast } = useToast();

  // step: -1 = intro, 0 = NPS, 1 = satisfaction, 2 = feedback, 3 = done
  const [step, setStep] = useState(-1);
  const [direction, setDirection] = useState(1);
  const [npsScore, setNpsScore] = useState<number | null>(null);
  const [satisfactionScore, setSatisfactionScore] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const totalSteps = 3; // NPS, satisfaction, feedback
  const progress =
    step < 0 ? 0 : step >= totalSteps ? 100 : ((step + 1) / totalSteps) * 100;

  const handleSubmit = useCallback(async () => {
    if (npsScore === null || satisfactionScore === null) return;
    try {
      await submit({
        survey: {
          program_indication: npsScore,
          consultoria: satisfactionScore,
          feedback: feedback.trim() || undefined,
        },
        surveyType,
        consultantId: consultantId ?? undefined,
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
  }, [npsScore, satisfactionScore, feedback, surveyType, consultantId, submit, toast]);

  const goNext = useCallback(() => {
    if (step === -1) {
      setDirection(1);
      setStep(0);
      return;
    }
    if (step === 2) {
      handleSubmit();
    }
  }, [step, handleSubmit]);

  const goBack = useCallback(() => {
    if (step > 0) {
      setDirection(-1);
      setStep((prev) => prev - 1);
    } else if (step === 0) {
      setDirection(-1);
      setStep(-1);
    }
  }, [step]);

  // Focus textarea on feedback step
  useEffect(() => {
    if (step === 2) setTimeout(() => textareaRef.current?.focus(), 350);
  }, [step]);

  // Enter key to advance (except textarea on feedback step)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey && step === -1) {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [step, goNext]);

  const indicationQ = buildIndicationQuestion(surveyType, krNumber, krNome);
  const satisfactionQ = buildSatisfactionQuestion(surveyType, krNumber, krNome, krObjetivo);
  const introSubtitle = buildIntroSubtitle(surveyType, krNumber);
  const introTitle = surveyType === "reuniao_final"
    ? "Como foi a reunião final?"
    : `Como foi o KR ${krNumber}?`;
  const introQuestionsLabel = "São apenas 3 perguntas rápidas.";
  const doneCta = surveyType === "reuniao_final"
    ? "Continuar"
    : "Voltar ao Planejamento";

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
            <Progress value={progress} className="flex-1 h-1.5 [&>div]:bg-[#93000E]" />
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
              <div className="w-16 h-16 rounded-2xl bg-[#93000E]/10 flex items-center justify-center mx-auto">
                <MessageSquareHeart className="w-8 h-8 text-[#93000E]" />
              </div>
              <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  {introTitle}
                </h1>
                <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">
                  {introSubtitle}
                  <br />
                  <span className="text-sm">{introQuestionsLabel}</span>
                </p>
              </div>
              <Button
                size="lg"
                onClick={goNext}
                disabled={isSubmitting}
                className="bg-gradient-to-r from-[#B80012] via-[#93000E] to-[#5C0009] hover:from-[#B80012]/90 hover:via-[#93000E]/90 hover:to-[#5C0009]/90 text-white text-base px-8"
              >
                Responder agora
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </motion.div>
          )}

          {/* ─── Q1: NPS indication ─────────────────────── */}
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
                  {indicationQ}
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

          {/* ─── Q2: Satisfaction with KR / final meeting ──────────── */}
          {step === 1 && (
            <motion.div
              key="satisfaction"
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
                  {satisfactionQ}
                </h2>
              </div>
              <ScoreSelector
                value={satisfactionScore}
                onChange={(v) => {
                  setSatisfactionScore(v);
                  setTimeout(() => {
                    setDirection(1);
                    setStep(2);
                  }, 350);
                }}
                lowLabel="Nada satisfeito"
                highLabel="Muito satisfeito"
              />
            </motion.div>
          )}

          {/* ─── Q3: Feedback (optional) ──────────────── */}
          {step === 2 && (
            <motion.div
              key="feedback"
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
                  Gostaria de deixar alguma sugestão, elogio ou feedback?
                </h2>
                <p className="text-muted-foreground text-sm">Opcional</p>
              </div>
              <Textarea
                ref={textareaRef}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Escreva aqui seu feedback..."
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
                  Sua opinião nos ajuda a melhorar cada vez mais.
                </p>
              </div>
              <Button
                size="lg"
                onClick={onComplete}
                className="bg-[#93000E] text-white hover:bg-[#93000E]/90 text-base px-8"
              >
                {doneCta}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
