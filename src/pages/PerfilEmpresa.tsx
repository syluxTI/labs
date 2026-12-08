import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  Check,
  Building2,
  Loader2,
  Rocket,
  SkipForward,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Question Definitions ──────────────────────────────────────────────

interface QuestionOption {
  label: string;
  value: string;
}

interface Question {
  id: string;
  type: "choice" | "text" | "number" | "textarea" | "multi-field";
  title: string;
  subtitle?: string;
  field: string;
  options?: QuestionOption[];
  placeholder?: string;
  prefix?: string;
  required: boolean;
  fields?: { name: string; placeholder: string; label: string }[];
  gridCols?: string;
}

// BRL-310: os dados da empresa (segmento, faturamento, sócios, presença
// online etc.) agora são coletados no cadastro da empresa em
// /selecionar-empresa (AddCompanyDialog/NoCompanyDialog). Só resta a pergunta
// de dores, que é dado do produto Vanguard e segue como gate do onboarding
// (company.main_pain_points). O motor de perguntas genérico fica — novas
// perguntas entram só adicionando itens aqui.
const QUESTIONS: Question[] = [
  {
    id: "pain_points",
    type: "textarea",
    title: "Quais as principais dores do seu negócio hoje?",
    subtitle: "Seja breve: o que mais tira seu sono?",
    field: "main_pain_points",
    required: true,
    placeholder: "Ex: Falta de processos claros, dificuldade para escalar, equipe desalinhada...",
  },
];

// ─── Animation Variants ─────────────────────────────────────────────────

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 200 : -200,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -200 : 200,
    opacity: 0,
  }),
};

const slideTransition = {
  type: "tween" as const,
  ease: [0.25, 0.46, 0.45, 0.94] as const,
  duration: 0.3,
};

// ─── Main Component ─────────────────────────────────────────────────────

const PerfilEmpresa = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading, profile, company } = useAuthContext();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(-1); // -1 = intro, 0..N-1 = questions, N = done
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [direction, setDirection] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isLoading = authLoading;
  const totalQuestions = QUESTIONS.length;
  const currentQuestion = step >= 0 && step < totalQuestions ? QUESTIONS[step] : null;
  const userName = profile?.full_name?.split(" ")[0] || "Empreendedor";

  // ─── Helpers ─────────────────────────────────────────────────────────

  const isCurrentAnswered = useCallback((): boolean => {
    if (!currentQuestion) return false;
    if (!currentQuestion.required) return true;
    if (currentQuestion.type === "multi-field") return true;
    return !!answers[currentQuestion.field];
  }, [currentQuestion, answers]);

  const handleComplete = useCallback(async () => {
    setIsSaving(true);

    const companyUpdates: Record<string, any> = {};
    // Dores são dado do produto (BRL-295): vão para vanguard.company_data,
    // não para shared.companies.
    const profileFields = new Set(["main_pain_points"]);
    const profileUpdates: Record<string, any> = {};

    for (const q of QUESTIONS) {
      if (q.type === "multi-field" && q.fields) {
        for (const f of q.fields) {
          if (answers[f.name]) companyUpdates[f.name] = answers[f.name];
        }
      } else {
        const val = answers[q.field];
        if (val) {
          if (q.field === "has_partners") {
            companyUpdates[q.field] = val === "true";
          } else if (q.field === "number_employees") {
            companyUpdates[q.field] = val;
          } else if (q.type === "number") {
            companyUpdates[q.field] = parseFloat(val.replace(/\./g, "").replace(",", "."));
          } else if (profileFields.has(q.field)) {
            profileUpdates[q.field] = val;
          } else {
            companyUpdates[q.field] = val;
          }
        }
      }
    }

    if (Object.keys(companyUpdates).length > 0 && profile?.company_id) {
      await supabase
        .from("companies")
        .update(companyUpdates)
        .eq("id", profile.company_id);
    }

    if (Object.keys(profileUpdates).length > 0 && profile?.company_id) {
      await supabase
        .schema("vanguard")
        .from("company_data" as never)
        .upsert(
          { company_id: profile.company_id, ...profileUpdates } as never,
          { onConflict: "company_id" },
        );
    }

    queryClient.invalidateQueries({ queryKey: ["company"] });

    setIsSaving(false);
    setDirection(1);
    setStep(totalQuestions);
  }, [answers, profile?.company_id, queryClient, totalQuestions]);

  const goNext = useCallback(() => {
    if (step === -1) {
      setDirection(1);
      setStep(0);
      return;
    }
    if (!isCurrentAnswered()) return;
    if (step >= totalQuestions - 1) {
      handleComplete();
    } else {
      setDirection(1);
      setStep(prev => prev + 1);
    }
  }, [step, totalQuestions, isCurrentAnswered, handleComplete]);

  const handleChoiceSelect = useCallback((field: string, value: string) => {
    setAnswers(prev => ({ ...prev, [field]: value }));
    setTimeout(() => {
      setDirection(1);
      setStep(prev => prev + 1);
    }, 350);
  }, []);

  // ─── Effects ─────────────────────────────────────────────────────────

  // Focus input when step changes
  useEffect(() => {
    if (!currentQuestion) return;
    if (currentQuestion.type === "text" || currentQuestion.type === "number" || currentQuestion.type === "multi-field") {
      setTimeout(() => inputRef.current?.focus(), 350);
    } else if (currentQuestion.type === "textarea") {
      setTimeout(() => textareaRef.current?.focus(), 350);
    }
  }, [step]);

  // Enter key for text inputs and intro
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        if (step === -1) {
          e.preventDefault();
          goNext();
        } else if (currentQuestion && currentQuestion.type !== "choice" && currentQuestion.type !== "textarea") {
          e.preventDefault();
          goNext();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [step, currentQuestion, goNext]);

  // ─── Guards ──────────────────────────────────────────────────────────

  if (!isLoading && !isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  // Bounce-away guard: o perfil da empresa é preenchido pelo DONO da própria
  // empresa. Se o cliente está operando como empresa SECUNDÁRIA (membro, empresa
  // ativa ≠ empresa primária do perfil), ele não onboarda essa empresa — e o save
  // gravaria em profile.company_id (a primária), causando loop. Manda pro produto.
  if (!isLoading && company && profile && company.id !== profile.company_id) {
    return <Navigate to="/vanguard" replace />;
  }
  // Bounce-away guard: typeform já respondido. Gate por main_pain_points
  // (campo do typeform), não por segment, que o admin pode pré-preencher.
  // Manda para o dashboard, que encaminha ao onboarding apenas se ele ainda
  // não foi concluído — a página de Boas Vindas não redireciona mais sozinha.
  if (!isLoading && company?.main_pain_points) {
    return <Navigate to="/vanguard" replace />;
  }
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-[300px]">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Content area */}
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <AnimatePresence mode="wait" custom={direction}>
          {/* ─── Intro Screen ──────────────────────────────────── */}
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
                <Building2 className="w-8 h-8 text-primary" />
              </div>
              <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  Olá, {userName}!
                </h1>
                <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">
                  Antes de começar, queremos conhecer melhor sua empresa.
                  <br />
                  <span className="text-sm">É uma única pergunta rápida que vai personalizar sua experiência.</span>
                </p>
              </div>
              <Button
                size="lg"
                onClick={goNext}
                className="bg-gradient-to-r from-primary to-amber-500 hover:from-primary/90 hover:to-amber-500/90 text-base px-8"
              >
                Vamos lá
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </motion.div>
          )}

          {/* ─── Question Screens ─────────────────────────────── */}
          {currentQuestion && (
            <motion.div
              key={currentQuestion.id}
              variants={slideVariants}
              custom={direction}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
              className="w-full max-w-2xl mx-auto space-y-6"
            >
              {/* Question header */}
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  {currentQuestion.title}
                </h2>
                {currentQuestion.subtitle && (
                  <p className="text-muted-foreground text-sm sm:text-base">
                    {currentQuestion.subtitle}
                  </p>
                )}
              </div>

              {/* Choice */}
              {currentQuestion.type === "choice" && currentQuestion.options && (
                <div className={cn("grid gap-3", currentQuestion.gridCols || "grid-cols-1 sm:grid-cols-2")}>
                  {currentQuestion.options.map((opt) => {
                    const isSelected = answers[currentQuestion.field] === opt.value;
                    return (
                      <button
                        key={opt.value}
                        onClick={() => handleChoiceSelect(currentQuestion.field, opt.value)}
                        className={cn(
                          "p-4 rounded-xl border-2 text-left text-sm sm:text-base font-medium transition-all",
                          "hover:border-primary hover:bg-primary/5",
                          "active:scale-[0.98]",
                          isSelected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-card"
                        )}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={cn(
                              "w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors",
                              isSelected
                                ? "border-primary bg-primary"
                                : "border-muted-foreground/30"
                            )}
                          >
                            {isSelected && <Check className="w-3 h-3 text-white" />}
                          </span>
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Text */}
              {currentQuestion.type === "text" && (
                <div className="space-y-4">
                  <Input
                    ref={inputRef}
                    value={answers[currentQuestion.field] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [currentQuestion.field]: e.target.value }))
                    }
                    placeholder={currentQuestion.placeholder}
                    className="text-base h-12"
                  />
                  <div className="flex justify-end">
                    <Button
                      onClick={goNext}
                      disabled={currentQuestion.required && !answers[currentQuestion.field]}
                    >
                      Continuar
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Number */}
              {currentQuestion.type === "number" && (
                <div className="space-y-4">
                  <div className="relative max-w-xs">
                    {currentQuestion.prefix && (
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">
                        {currentQuestion.prefix}
                      </span>
                    )}
                    <Input
                      ref={inputRef}
                      inputMode="numeric"
                      value={answers[currentQuestion.field] || ""}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^\d]/g, "");
                        const formatted = raw ? Number(raw).toLocaleString("pt-BR") : "";
                        setAnswers((prev) => ({ ...prev, [currentQuestion.field]: formatted }));
                      }}
                      placeholder={currentQuestion.placeholder}
                      className={cn("text-base h-12", currentQuestion.prefix && "pl-12")}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button
                      onClick={goNext}
                      disabled={currentQuestion.required && !answers[currentQuestion.field]}
                    >
                      Continuar
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Textarea */}
              {currentQuestion.type === "textarea" && (
                <div className="space-y-4">
                  <Textarea
                    ref={textareaRef}
                    value={answers[currentQuestion.field] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [currentQuestion.field]: e.target.value }))
                    }
                    placeholder={currentQuestion.placeholder}
                    rows={4}
                    className="text-base resize-none"
                  />
                  <div className="flex justify-end">
                    <Button
                      onClick={goNext}
                      disabled={currentQuestion.required && !answers[currentQuestion.field]}
                    >
                      {step >= totalQuestions - 1 ? "Finalizar" : "Continuar"}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Multi-field */}
              {currentQuestion.type === "multi-field" && currentQuestion.fields && (
                <div className="space-y-4">
                  {currentQuestion.fields.map((f) => (
                    <div key={f.name} className="space-y-1.5">
                      <label className="text-sm font-medium text-muted-foreground">
                        {f.label}
                      </label>
                      <Input
                        ref={f.name === currentQuestion.fields![0].name ? inputRef : undefined}
                        value={answers[f.name] || ""}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [f.name]: e.target.value }))
                        }
                        placeholder={f.placeholder}
                        className="text-base h-12"
                      />
                    </div>
                  ))}
                  <div className="flex justify-between">
                    <Button variant="ghost" size="sm" onClick={goNext} className="text-muted-foreground">
                      <SkipForward className="w-4 h-4 mr-1" />
                      Pular
                    </Button>
                    <Button onClick={goNext}>
                      Continuar
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* ─── Completion Screen ─────────────────────────────── */}
          {step >= totalQuestions && (
            <motion.div
              key="complete"
              variants={slideVariants}
              custom={direction}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
              className="text-center max-w-lg mx-auto space-y-8"
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center mx-auto">
                <Rocket className="w-8 h-8 text-emerald-500" />
              </div>
              <div className="space-y-3">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  Tudo pronto!
                </h1>
                <p className="text-muted-foreground text-base sm:text-lg leading-relaxed">
                  Agora conhecemos melhor sua empresa.
                  <br />
                  Vamos começar sua jornada no Vanguard.
                </p>
              </div>
              <Button
                size="lg"
                onClick={() => navigate("/vanguard/onboarding", { replace: true })}
                disabled={isSaving}
                className="bg-gradient-to-r from-primary to-amber-500 hover:from-primary/90 hover:to-amber-500/90 text-base px-8"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    Ir para o Dashboard
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </>
                )}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default PerfilEmpresa;
