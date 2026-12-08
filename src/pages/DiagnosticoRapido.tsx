import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMiniQuiz } from "@/hooks/useMiniQuiz";
import { LeadForm } from "@/components/mini-quiz/LeadForm";
import { MiniQuizHowItWorks } from "@/components/mini-quiz/MiniQuizHowItWorks";
import { MiniQuizQuestion } from "@/components/mini-quiz/MiniQuizQuestion";
import { MiniQuizPillarIntro } from "@/components/mini-quiz/MiniQuizPillarIntro";
import { MiniQuizPillarComplete } from "@/components/mini-quiz/MiniQuizPillarComplete";
import { MiniDevolutiva } from "@/components/mini-quiz/MiniDevolutiva";
import { motion, AnimatePresence } from "framer-motion";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import { MAPA_ACELERACAO_PIXEL_ID, trackMetaPageView } from "@/lib/meta-pixel";

const MAPA_URL = "/mapa-aceleracao-de-receita";
const MAPA_RESULTADO_URL = `${MAPA_URL}/resultado`;

export default function DiagnosticoRapido() {
  const {
    phase,
    pillarIndex,
    questionIndex,
    currentPilar,
    answers,
    analise,
    lead,
    answeredCount,
    pillarProgress,
    handleLeadSubmit,
    handleContinueFromHowItWorks,
    updateLead,
    handleStartPillar,
    handleAnswer,
    handleNext,
    handleContinueAfterPillar,
    handleRestart,
  } = useMiniQuiz();

  const location = useLocation();
  const navigate = useNavigate();
  const naUrlDeResultado = location.pathname.replace(/\/+$/, "") === MAPA_RESULTADO_URL;

  // Concluiu o questionário → a URL vira /resultado, para o pixel rastrear a
  // conclusão por URL. O caminho inverso cobre quem abre /resultado sem ter
  // respondido (refresh, link copiado): o estado do quiz vive só em memória,
  // não há resultado a mostrar, então volta para o início. `replace` mantém o
  // "voltar" do navegador saindo da página, como antes. A query (UTMs) segue.
  useEffect(() => {
    if (phase === "results" && !naUrlDeResultado) {
      navigate({ pathname: MAPA_RESULTADO_URL, search: location.search }, { replace: true });
    } else if (phase !== "results" && naUrlDeResultado) {
      navigate({ pathname: MAPA_URL, search: location.search }, { replace: true });
    }
  }, [phase, naUrlDeResultado, navigate, location.search]);

  // Um PageView por URL exibida: a entrada e o resultado. O pixel tem
  // disablePushState (não dispara sozinho em navegação client-side) e lê a
  // URL no momento do disparo — por isso roda aqui, depois da troca. Um
  // /resultado sem resultado não conta: é redirecionado acima.
  const ultimaUrlRastreada = useRef<string | null>(null);
  useEffect(() => {
    if (naUrlDeResultado && phase !== "results") return;
    if (ultimaUrlRastreada.current === location.pathname) return;
    ultimaUrlRastreada.current = location.pathname;
    trackMetaPageView(MAPA_ACELERACAO_PIXEL_ID);
  }, [location.pathname, naUrlDeResultado, phase]);

  // Auto-advance timer ref
  const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear auto-advance timer whenever phase changes
  useEffect(() => {
    if (phase !== "questions" && autoAdvanceTimer.current) {
      clearTimeout(autoAdvanceTimer.current);
      autoAdvanceTimer.current = null;
    }
  }, [phase]);

  // Answer with auto-advance
  const handleAnswerAndAdvance = useCallback(
    (questionId: string, value: number) => {
      handleAnswer(questionId, value);
      // Clear any pending auto-advance
      if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
      // Auto-advance after brief delay for visual feedback
      autoAdvanceTimer.current = setTimeout(() => {
        handleNext();
      }, 400);
    },
    [handleAnswer, handleNext]
  );

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (phase !== "questions" || !currentPilar) return;
      const pergunta = currentPilar.perguntas[questionIndex];
      if (!pergunta) return;

      const hasAnswer = answers[pergunta.id] !== undefined;

      // Numeric shortcuts for scale — auto-advance
      const num = parseInt(e.key);
      if (num >= 1 && num <= 5) {
        handleAnswerAndAdvance(pergunta.id, num);
      }
    },
    [phase, currentPilar, questionIndex, answers, handleAnswerAndAdvance]
  );

  const currentQuestion = currentPilar?.perguntas[questionIndex];

  return (
    <div
      className="min-h-screen bg-background flex flex-col"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {/* Lead Form — full page, no header */}
      {phase === "lead-form" && (
        <div className="flex-1 flex items-center justify-center px-4 py-8">
          <LeadForm onSubmit={handleLeadSubmit} />
        </div>
      )}

      {/* How it works — dedicated page after lead form */}
      {phase === "how-it-works" && (
        <div className="flex-1 overflow-y-auto">
          <MiniQuizHowItWorks onContinue={handleContinueFromHowItWorks} />
        </div>
      )}

      {/* Pillar Intro — full page like BlockIntro */}
      {phase === "pillar-intro" && currentPilar && (
        <div className="flex-1 overflow-y-auto">
          <MiniQuizPillarIntro
            pilar={currentPilar}
            pillarIndex={pillarIndex}
            totalPillars={5}
            lead={lead}
            onUpdateLead={updateLead}
            onStart={handleStartPillar}
          />
        </div>
      )}

      {/* Pillar Completion — full page with confetti */}
      {phase === "pillar-complete" && currentPilar && (
        <div className="flex-1 flex items-center justify-center p-4 overflow-y-auto">
          <MiniQuizPillarComplete
            pillarName={currentPilar.nome}
            pillarNumber={pillarIndex + 1}
            totalPillars={5}
            totalQuestions={currentPilar.perguntas.length}
            onContinue={handleContinueAfterPillar}
            isLastPillar={pillarIndex === 4}
          />
        </div>
      )}

      {/* Questions — same layout as DiagnosticoPilarIntegrado */}
      {phase === "questions" && currentPilar && currentQuestion && (
        <>
          {/* Sticky header */}
          <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-lg border-b border-border">
            <div className="max-w-4xl mx-auto px-4 py-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <img src={brlLabsLogo} alt="BRL Labs" className="h-5" />
                </div>
                <div className="text-center">
                  <h1 className="text-sm font-semibold">{currentPilar.nome}</h1>
                  <p className="text-xs text-muted-foreground">
                    Pilar {pillarIndex + 1} de 5
                  </p>
                </div>
                <span className="text-xs text-muted-foreground w-20 text-right">
                  {answeredCount} respondidas
                </span>
              </div>

              {/* Progress bar */}
              <div className="relative h-2 bg-secondary rounded-full overflow-hidden">
                <motion.div
                  className="absolute inset-y-0 left-0 bg-[#93000E] rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${pillarProgress}%` }}
                  transition={{ type: "spring", stiffness: 100, damping: 20 }}
                />
              </div>
              <div className="flex justify-between mt-1 text-xs text-muted-foreground">
                <span>{pillarProgress}% completo</span>
              </div>
            </div>
          </header>

          {/* Main content */}
          <main className="flex flex-col items-center justify-center px-4 py-8" style={{ minHeight: 'calc(100vh - 100px)' }}>
            {/* Question */}
            <AnimatePresence mode="wait">
              <MiniQuizQuestion
                key={currentQuestion.id}
                pilar={currentPilar}
                questionIndex={questionIndex}
                value={answers[currentQuestion.id]}
                onAnswer={(v) => handleAnswerAndAdvance(currentQuestion.id, v)}
              />
            </AnimatePresence>
          </main>

          {/* Sticky footer — keyboard hint only */}
          <footer className="sticky bottom-0 bg-background/80 backdrop-blur-lg border-t border-border">
            <div className="max-w-xl mx-auto px-4 py-3">
              <p className="text-center text-xs text-muted-foreground">
                Clique em um número ou pressione{" "}
                <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs">
                  1-5
                </kbd>{" "}
                para responder
              </p>
            </div>
          </footer>
        </>
      )}

      {/* Results */}
      {phase === "results" && analise && (
        <div className="flex-1 overflow-y-auto px-4 py-8">
          <MiniDevolutiva analise={analise} lead={lead} answers={answers} onRestart={handleRestart} />
        </div>
      )}
    </div>
  );
}
