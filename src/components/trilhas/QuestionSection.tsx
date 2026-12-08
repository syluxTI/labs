import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  ClipboardList,
  Check,
  Loader2,
  BookOpenCheck,
  ChevronDown,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  useAulaQuestions,
  useAulaResponses,
  useSaveResponse,
} from "@/hooks/useTrilhas";
import type { TrilhaQuestion } from "@/hooks/useTrilhas";

interface QuestionSectionProps {
  aulaId: string;
  onComplete?: () => void;
  referenceMode?: boolean;
}

// ── Parse embedded multiple choice from textarea text ────────────

interface ParsedMC {
  stem: string;
  options: string[];
}

function parseMultipleChoice(text: string): ParsedMC | null {
  const mcRegex = /^(.*?)\s*a\)\s*(.*?)\s*b\)\s*(.*?)\s*c\)\s*(.*?)\s*d\)\s*(.*?)$/i;
  const match = text.match(mcRegex);
  if (!match) return null;

  const stem = match[1].trim();
  const options = [match[2], match[3], match[4], match[5]].map((opt) =>
    opt.replace(/\s*Parte\s+\d+\s*[–—-].*$/, "").replace(/\.\s*$/, "").trim()
  );

  if (options.some((o) => !o)) return null;
  return { stem, options };
}

/** Strip emoji characters (Unicode emoji ranges) from text */
function stripEmojis(text: string): string {
  return text
    .replace(
      // Removemos cada code point de emoji globalmente — incl. ZWJ (200D),
      // keycap (20E3) e variation selectors (FE00-FE0F) como pontos isolados.
      // Como a intenção é apagar todos os componentes, casar individualmente é
      // correto e o aviso de "misleading character class" não se aplica.
      // eslint-disable-next-line no-misleading-character-class
      /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu,
      ""
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

function resolveAnswerKey(configAnswer: any, options: string[]): string | null {
  if (!configAnswer || configAnswer === "") return null;
  const answer = String(configAnswer).trim();

  if (/^[a-dA-D]$/.test(answer)) {
    const idx = answer.toLowerCase().charCodeAt(0) - 97;
    return options[idx] ?? null;
  }

  const verboseMatch = answer.match(/^Resposta\s+correta:\s*([a-dA-D])\)/i);
  if (verboseMatch) {
    const idx = verboseMatch[1].toLowerCase().charCodeAt(0) - 97;
    return options[idx] ?? null;
  }

  const found = options.find((opt) => opt.toLowerCase() === answer.toLowerCase());
  if (found) return found;

  return null;
}

// ── Animation variants (same as MonitoriaNpsSurvey) ─────────────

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

// ── Main Component ──────────────────────────────────────────────

export function QuestionSection({ aulaId, onComplete, referenceMode }: QuestionSectionProps) {
  const { data: questions, isLoading: loadingQ } = useAulaQuestions(aulaId);
  const { data: responses, isLoading: loadingR } = useAulaResponses(aulaId);
  const saveResponse = useSaveResponse();
  const { toast } = useToast();

  const [localValues, setLocalValues] = useState<Record<string, any>>({});
  const [submitted, setSubmitted] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [attempt, setAttempt] = useState(1); // 1 = first try, 2 = retry
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  if (loadingQ || loadingR) return null;
  if (!questions || questions.length === 0) return null;

  const totalSteps = questions.length;
  const currentQ = questions[step];
  const progress = ((step + 1) / totalSteps) * 100;

  // Detect if this is a quiz (at least one question has a correct answer) or self-reflection
  const isQuizMode = questions.some((q) => {
    const parsed = q.input_type === "textarea" ? parseMultipleChoice(q.text) : null;
    const isMC = q.input_type === "radio" || parsed !== null;
    if (!isMC) return false;
    const ans = q.config?.answer;
    return ans != null && ans !== "";
  });

  const getValue = (qId: string) => {
    if (qId in localValues) return localValues[qId];
    if (retrying) return null;
    return responses?.[qId] ?? null;
  };

  const isMultiFilled = (q: TrilhaQuestion, val: any): boolean => {
    const parts = (q.config?.parts ?? []) as Array<{ key: string }>;
    if (parts.length === 0) return false;
    return parts.every((p) => {
      const v = val?.[p.key];
      return v != null && v !== "";
    });
  };

  const isValueFilled = (q: TrilhaQuestion, val: any): boolean => {
    if (q.input_type === "textarea_multi") return isMultiFilled(q, val);
    return val != null && val !== "";
  };

  const allSavedPreviously = questions.every((q) =>
    isValueFilled(q, responses?.[q.id])
  );
  const showGabarito = referenceMode || ((submitted || allSavedPreviously) && !retrying);

  const currentValue = currentQ ? getValue(currentQ.id) : null;
  const canAdvance = currentQ ? isValueFilled(currentQ, currentValue) : false;
  const isLastStep = step === totalSteps - 1;

  const answeredCount = questions.filter((q) => isValueFilled(q, getValue(q.id))).length;

  // Check if any MC question was answered incorrectly
  const hasWrongAnswers = showGabarito && questions.some((q) => {
    const parsed = q.input_type === "textarea" ? parseMultipleChoice(q.text) : null;
    const isMC = q.input_type === "radio" || parsed !== null;
    if (!isMC) return false;
    const opts = parsed?.options ?? q.config?.options ?? [];
    const correct = parsed
      ? resolveAnswerKey(q.config?.answer, parsed.options)
      : (q.config?.answer && q.config.answer !== "" ? String(q.config.answer) : null);
    if (!correct) return false;
    const val = getValue(q.id);
    return val != null && val !== "" && val !== correct;
  });

  const handleRetry = () => {
    setLocalValues({});
    setSubmitted(false);
    setRetrying(true);
    setAttempt(2);
    setDirection(-1);
    setStep(0);
  };

  const saveCurrentAnswer = async () => {
    if (!currentQ) return;
    const val = getValue(currentQ.id);
    if (isValueFilled(currentQ, val)) {
      await saveResponse.mutateAsync({ questionId: currentQ.id, value: val });
    }
  };

  const goNext = async () => {
    if (!canAdvance) return;

    if (isLastStep) {
      // Save all unsaved responses
      for (const q of questions) {
        const val = getValue(q.id);
        if (isValueFilled(q, val)) {
          await saveResponse.mutateAsync({ questionId: q.id, value: val });
        }
      }
      setSubmitted(true);
      setRetrying(false);
      setDirection(-1);
      setStep(0);
      toast({
        title: "Respostas salvas",
        description: "Suas respostas foram salvas com sucesso.",
      });

      // Auto-complete: any submission unlocks the next aula.
      onComplete?.();
    } else {
      await saveCurrentAnswer();
      setDirection(1);
      setStep((prev) => prev + 1);
    }
  };

  const goBack = () => {
    if (step > 0) {
      setDirection(-1);
      setStep((prev) => prev - 1);
    }
  };

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border border-border bg-card">
      <CollapsibleTrigger className="flex items-center justify-between w-full px-4 py-3 hover:bg-muted/50 transition-colors rounded-lg">
        <span className="text-base font-semibold flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-[#93000E]" />
          Atividades ({questions.length})
          {showGabarito && (
            <span className="text-xs text-muted-foreground font-normal ml-1">
              — {answeredCount}/{totalSteps} respondidas
            </span>
          )}
        </span>
        <ChevronDown className={`w-5 h-5 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </CollapsibleTrigger>

      <CollapsibleContent className="px-4 pb-4">
        <div className="border-t border-border pt-4">
          {/* Attempt indicator (quiz mode only, hidden in reference mode) */}
          {isQuizMode && !referenceMode && (
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-[#93000E]">
                Tentativa {attempt}/2
              </span>
            </div>
          )}
          <div className="flex items-center gap-3 mb-6">
            <button
              onClick={goBack}
              disabled={step === 0}
              className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <Progress value={progress} className="flex-1 h-1.5 [&>div]:bg-[#93000E]" />
            <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
              {step + 1}/{totalSteps}
            </span>
          </div>

          {/* Question content — one at a time with animation.
              -mx-2 px-2 widens the clip area horizontally so radio/input
              focus rings (2-3px) don't get cut by overflow-hidden. */}
          <div className="relative overflow-hidden min-h-[200px] -mx-2 px-2">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={step}
                variants={slideVariants}
                custom={direction}
                initial="enter"
                animate="center"
                exit="exit"
                transition={slideTransition}
                className="space-y-5"
              >
                {currentQ && (
                  <StepQuestion
                    question={currentQ}
                    index={step}
                    total={totalSteps}
                    value={getValue(currentQ.id)}
                    onChange={(val) =>
                      setLocalValues((prev) => ({ ...prev, [currentQ.id]: val }))
                    }
                    showGabarito={showGabarito}
                    disabled={showGabarito}
                    textareaRef={textareaRef}
                    referenceMode={referenceMode}
                  />
                )}

                {/* Navigation button */}
                {!showGabarito && (
                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={goNext}
                      disabled={!canAdvance || saveResponse.isPending}
                      className="gap-2 bg-[#93000E] hover:bg-[#93000E]/90"
                    >
                      {saveResponse.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isLastStep ? (
                        <>
                          <Check className="w-4 h-4" />
                          Enviar respostas
                        </>
                      ) : (
                        <>
                          Próxima
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </Button>
                  </div>
                )}

                {/* Review mode navigation */}
                {showGabarito && (
                  <div className="flex justify-end gap-2 pt-2">
                    {isQuizMode && isLastStep && hasWrongAnswers && attempt < 2 && (
                      <Button
                        onClick={handleRetry}
                        className="gap-2 bg-[#93000E] hover:bg-[#93000E]/90"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Tentar novamente
                      </Button>
                    )}
                    {!isLastStep && (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setDirection(1);
                          setStep((prev) => prev + 1);
                        }}
                        className="gap-2"
                      >
                        Próxima
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

// ── Single Step Question ────────────────────────────────────────

function StepQuestion({
  question,
  index,
  total,
  value,
  onChange,
  showGabarito,
  disabled,
  textareaRef,
  referenceMode,
}: {
  question: TrilhaQuestion;
  index: number;
  total: number;
  value: any;
  onChange: (val: any) => void;
  showGabarito: boolean;
  disabled: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  referenceMode?: boolean;
}) {
  const parsedMC = useMemo(
    () =>
      question.input_type === "textarea"
        ? parseMultipleChoice(question.text)
        : null,
    [question.text, question.input_type]
  );

  const isMultipleChoice = question.input_type === "radio" || parsedMC !== null;
  const mcOptions = parsedMC?.options ?? question.config?.options ?? [];

  const correctAnswer = useMemo(() => {
    if (!isMultipleChoice) return null;
    if (parsedMC) return resolveAnswerKey(question.config?.answer, parsedMC.options);
    const ans = question.config?.answer;
    if (!ans || ans === "") return null;
    return String(ans);
  }, [isMultipleChoice, parsedMC, question.config?.answer]);

  const displayText = stripEmojis(parsedMC ? parsedMC.stem : question.text);

  const userIsCorrect = showGabarito && correctAnswer != null && value === correctAnswer;
  const userIsIncorrect =
    showGabarito && correctAnswer != null && value != null && value !== "" && value !== correctAnswer;

  // Focus textarea when step mounts
  useEffect(() => {
    if (!isMultipleChoice && question.input_type === "textarea" && !disabled) {
      setTimeout(() => textareaRef.current?.focus(), 350);
    }
  }, [question.id]);

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
          Pergunta {index + 1} de {total}
        </p>
        <h2 className="text-lg sm:text-xl font-semibold tracking-tight leading-snug">
          {displayText}
        </h2>
      </div>

      {isMultipleChoice && (
        <RadioInput
          questionId={question.id}
          options={mcOptions}
          value={value}
          onChange={onChange}
          disabled={disabled}
          correctAnswer={showGabarito ? correctAnswer : null}
        />
      )}

      {!isMultipleChoice && question.input_type === "textarea" && (
        disabled ? (
          (referenceMode && !value) ? null : (
            <div className="w-full rounded-md border bg-muted/50 px-3 py-2 text-base text-foreground whitespace-pre-wrap break-words">
              {value || ""}
            </div>
          )
        ) : (
          <Textarea
            ref={textareaRef}
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            rows={4}
            className="resize-none text-base rounded focus-visible:ring-[#93000E] focus-visible:ring-offset-0"
            placeholder="Sua resposta..."
          />
        )
      )}

      {question.input_type === "textarea_multi" && (
        <MultiTextareaInput
          parts={(question.config?.parts ?? []) as MultiPart[]}
          value={value || {}}
          onChange={onChange}
          disabled={disabled}
          showGabarito={showGabarito}
          referenceMode={referenceMode}
        />
      )}

      {question.input_type === "rating" && (
        <RatingInput
          min={question.config?.min ?? 1}
          max={question.config?.max ?? 10}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      )}

      {/* MC correct/incorrect colored line + correct answer for wrong selections */}
      {showGabarito && isMultipleChoice && userIsCorrect && (
        <hr className="border-t-2 border-green-700" />
      )}
      {showGabarito && isMultipleChoice && userIsIncorrect && (
        <>
          <hr className="border-t-2 border-red-700" />
          <p className="text-sm text-gray-900">
            <span className="font-bold">Resposta correta:</span> {correctAnswer}
          </p>
        </>
      )}

      {/* Textarea gabarito */}
      {showGabarito &&
        !isMultipleChoice &&
        question.config?.answer &&
        question.config.answer !== "" && (
          <div className="flex items-start gap-2 rounded-md bg-gray-100 border border-gray-200 px-3 py-2.5">
            <BookOpenCheck className="w-4 h-4 text-gray-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-medium text-gray-600 mb-0.5">Gabarito</p>
              <p className="text-sm text-foreground">
                {typeof question.config.answer === "string"
                  ? question.config.answer
                  : JSON.stringify(question.config.answer)}
              </p>
            </div>
          </div>
        )}
    </div>
  );
}

// ── Multi textarea input ────────────────────────────────────────

interface MultiPart {
  key: string;
  label: string;
  question: string;
  answer?: string;
}

function MultiTextareaInput({
  parts,
  value,
  onChange,
  disabled,
  showGabarito,
  referenceMode,
}: {
  parts: MultiPart[];
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
  disabled: boolean;
  showGabarito: boolean;
  referenceMode?: boolean;
}) {
  return (
    <div className="space-y-5">
      {parts.map((part) => {
        const partValue = value?.[part.key] ?? "";
        return (
          <div key={part.key} className="space-y-2">
            <p className="text-sm font-medium">
              <span className="font-semibold">{part.label}</span>{" "}
              {stripEmojis(part.question)}
            </p>

            {disabled ? (
              (referenceMode && !partValue) ? null : (
                <div className="w-full rounded-md border bg-muted/50 px-3 py-2 text-base text-foreground whitespace-pre-wrap break-words">
                  {partValue}
                </div>
              )
            ) : (
              <Textarea
                value={partValue}
                onChange={(e) =>
                  onChange({ ...(value ?? {}), [part.key]: e.target.value })
                }
                rows={3}
                className="resize-none text-base rounded focus-visible:ring-[#93000E] focus-visible:ring-offset-0"
                placeholder="Sua resposta..."
              />
            )}

            {showGabarito && part.answer && part.answer !== "" && (
              <div className="flex items-start gap-2 rounded-md bg-gray-100 border border-gray-200 px-3 py-2.5">
                <BookOpenCheck className="w-4 h-4 text-gray-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-medium text-gray-600 mb-0.5">
                    Gabarito ({part.label})
                  </p>
                  <p className="text-sm text-foreground">{part.answer}</p>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Radio input ──────────────────────────────────────────────────

function RadioInput({
  questionId,
  options,
  value,
  onChange,
  disabled,
  correctAnswer,
}: {
  questionId: string;
  options: string[];
  value: string | null;
  onChange: (v: string) => void;
  disabled: boolean;
  correctAnswer?: string | null;
}) {
  const showingFeedback = correctAnswer != null;

  return (
    <RadioGroup value={value || ""} onValueChange={onChange} className="space-y-2" disabled={disabled}>
      {options.map((opt, i) => {
        const letter = String.fromCharCode(65 + i);
        const isCorrectOpt = showingFeedback && opt === correctAnswer;
        const isWrongSelection = showingFeedback && opt === value && opt !== correctAnswer;

        let optClasses = "flex items-center gap-2 rounded-md px-3 py-2.5 transition-colors cursor-pointer";
        if (isCorrectOpt) {
          optClasses += " bg-green-100 border border-green-400";
        } else if (isWrongSelection) {
          optClasses += " bg-red-100 border border-red-400";
        } else {
          optClasses += " border border-transparent hover:bg-muted/50";
        }

        return (
          <div
            key={i}
            className={optClasses}
            onClick={() => { if (!disabled) onChange(opt); }}
          >
            {isCorrectOpt ? (
              <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
            ) : isWrongSelection ? (
              <XCircle className="w-4 h-4 text-red-700 shrink-0" />
            ) : (
              <RadioGroupItem
                value={opt}
                id={`opt-${questionId}-${i}`}
                className="shrink-0 border-[#93000E] text-[#93000E]"
              />
            )}
            <Label
              htmlFor={showingFeedback ? undefined : `opt-${questionId}-${i}`}
              className="text-sm font-normal cursor-pointer"
            >
              {letter}) {stripEmojis(opt)}
            </Label>
          </div>
        );
      })}
    </RadioGroup>
  );
}

// ── Rating input ─────────────────────────────────────────────────

function RatingInput({
  min,
  max,
  value,
  onChange,
  disabled,
}: {
  min: number;
  max: number;
  value: number | null;
  onChange: (v: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center gap-4">
      <Slider
        min={min}
        max={max}
        step={1}
        value={[value ?? min]}
        onValueChange={([v]) => onChange(v)}
        className="flex-1"
        disabled={disabled}
      />
      <span className="text-sm font-semibold w-8 text-center">
        {value ?? "—"}
      </span>
    </div>
  );
}
