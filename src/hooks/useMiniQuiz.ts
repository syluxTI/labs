import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { miniQuizPilares } from "@/data/mini-quiz-perguntas";
import {
  analisarMaturidade,
  type AnaliseVanguard,
} from "@/lib/vanguard-methodology";
import { supabase } from "@/integrations/supabase/client";

export interface LeadData {
  nome: string;
  email: string;
  telefone: string;
  // Pessoas
  numeroFuncionarios: string;
  // Financeiro
  empresa: string;
  segmento: string;
  faturamento: string;
  ticketMedio: string;
  cnpj: string;
  // Vendas
  possuiCrm: string;
  utilizaIa: string;
  quantosVendedores: string;
  // Processos
  gestorProjetos: string;
  areaGovernanca: string;
  areaSucessoCliente: string;
  // Marketing
  trafegoPago: string;
  melhorCanalAquisicao: string;
  diferencialEmpresa: string;
}

export type MiniQuizPhase =
  | "lead-form"
  | "how-it-works"
  | "pillar-intro"
  | "questions"
  | "pillar-complete"
  | "results";

function leadToProfilePayload(lead: LeadData) {
  return {
    empresa: lead.empresa,
    segmento: lead.segmento,
    numero_funcionarios: lead.numeroFuncionarios,
    cnpj: lead.cnpj,
    ticket_medio: lead.ticketMedio,
    faturamento_medio: lead.faturamento,
    possui_crm: lead.possuiCrm,
    utiliza_ia: lead.utilizaIa,
    quantos_vendedores: lead.quantosVendedores,
    gestor_projetos: lead.gestorProjetos,
    area_governanca: lead.areaGovernanca,
    area_sucesso_cliente: lead.areaSucessoCliente,
    trafego_pago: lead.trafegoPago,
    melhor_canal_aquisicao: lead.melhorCanalAquisicao,
    diferencial_empresa: lead.diferencialEmpresa,
  };
}

export function useMiniQuiz() {
  const [pillarIndex, setPillarIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [phase, setPhase] = useState<MiniQuizPhase>("lead-form");
  const [lead, setLead] = useState<LeadData | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [analise, setAnalise] = useState<AnaliseVanguard | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentPilar = miniQuizPilares[pillarIndex] || null;

  const totalQuestions = 50;
  const answeredCount = Object.keys(answers).length;

  const flatQuestionIndex = useMemo(() => {
    let count = 0;
    for (let i = 0; i < pillarIndex; i++) {
      count += miniQuizPilares[i].perguntas.length;
    }
    return count + questionIndex;
  }, [pillarIndex, questionIndex]);

  const pillarProgress = useMemo(() => {
    if (!currentPilar) return 0;
    const answered = currentPilar.perguntas.filter(
      (p) => answers[p.id] !== undefined
    ).length;
    return Math.round((answered / currentPilar.perguntas.length) * 100);
  }, [currentPilar, answers]);

  // Debounced progress persistence.
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leadRef = useRef<LeadData | null>(null);
  useEffect(() => {
    leadRef.current = lead;
  }, [lead]);

  const saveProgress = useCallback(
    (snapshot: {
      phase: MiniQuizPhase;
      pillar_index: number;
      question_index: number;
      answers: Record<string, number>;
      includeProfile?: boolean;
    }) => {
      const currentLead = leadRef.current;
      if (!currentLead) return;

      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
      progressTimerRef.current = setTimeout(async () => {
        try {
          const { data, error } = await supabase.functions.invoke(
            "track-mini-quiz-progress",
            {
              body: {
                lead: {
                  nome: currentLead.nome,
                  email: currentLead.email,
                  telefone: currentLead.telefone || undefined,
                },
                profile: snapshot.includeProfile
                  ? leadToProfilePayload(currentLead)
                  : undefined,
                progress: {
                  phase: snapshot.phase,
                  pillar_index: snapshot.pillar_index,
                  question_index: snapshot.question_index,
                  answers: snapshot.answers,
                },
              },
            }
          );
          if (!error && data && typeof (data as { lead_id?: string }).lead_id === "string") {
            setLeadId((data as { lead_id: string }).lead_id);
          }
        } catch (err) {
          console.error("Failed to track mini quiz progress:", err);
        }
      }, 500);
    },
    []
  );

  // Flush any pending progress save on unmount.
  useEffect(() => {
    return () => {
      if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
    };
  }, []);

  const handleLeadSubmit = useCallback(
    (data: LeadData) => {
      setLead(data);
      leadRef.current = data;
      setPillarIndex(0);
      setQuestionIndex(0);
      setPhase("how-it-works");
      saveProgress({
        phase: "how-it-works",
        pillar_index: 0,
        question_index: 0,
        answers: {},
        includeProfile: true,
      });
    },
    [saveProgress]
  );

  const updateLead = useCallback((partial: Partial<LeadData>) => {
    setLead((prev) => (prev ? { ...prev, ...partial } : null));
  }, []);

  const handleContinueFromHowItWorks = useCallback(() => {
    setPhase("pillar-intro");
    saveProgress({
      phase: "pillar-intro",
      pillar_index: pillarIndex,
      question_index: questionIndex,
      answers,
    });
  }, [pillarIndex, questionIndex, answers, saveProgress]);

  const handleStartPillar = useCallback(() => {
    setPhase("questions");
    saveProgress({
      phase: "questions",
      pillar_index: pillarIndex,
      question_index: questionIndex,
      answers,
    });
  }, [pillarIndex, questionIndex, answers, saveProgress]);

  const handleAnswer = useCallback(
    (questionId: string, value: number) => {
      setAnswers((prev) => {
        const next = { ...prev, [questionId]: value };
        saveProgress({
          phase: "questions",
          pillar_index: pillarIndex,
          question_index: questionIndex,
          answers: next,
        });
        return next;
      });
    },
    [pillarIndex, questionIndex, saveProgress]
  );

  const calculateAndSubmit = useCallback(
    async (finalAnswers: Record<string, number>) => {
      const dadosDiagnostico = miniQuizPilares.map((pilar) => {
        const respostasLikert = pilar.perguntas
          .map((p) => finalAnswers[p.id])
          .filter((v): v is number => v !== undefined);

        return {
          pilarId: pilar.id,
          pilarNome: pilar.nome,
          respostasLikert,
          materiaisEnviados: 0,
          materiaisObrigatorios: 0,
        };
      });

      const result = analisarMaturidade(dadosDiagnostico);
      setAnalise(result);
      setPhase("results");

      if (lead) {
        // CRM (Clint): todo quiz concluído vai ao webhook de integração, por uma
        // função própria. Sem await e com o erro engolido — falhar ou demorar lá
        // não pode atrasar nem impedir a gravação do resultado logo abaixo.
        void supabase.functions
          .invoke("clint-mini-quiz-webhook", {
            body: {
              nome: lead.nome,
              email: lead.email,
              telefone: lead.telefone || undefined,
              numero_funcionarios: lead.numeroFuncionarios || undefined,
              faturamento_medio: lead.faturamento || undefined,
              segmento: lead.segmento || undefined,
            },
          })
          .catch((err) => console.error("Failed to notify Clint:", err));

        setIsSubmitting(true);
        try {
          const scores: Record<string, number> = {};
          result.maturidades.forEach((m) => {
            scores[m.pilarId] = m.mediaLikert;
          });

          const scoreGeral = result.maturidades.length > 0
            ? Math.round(
                (result.maturidades.reduce((a, b) => a + b.mediaLikert, 0) /
                  result.maturidades.length) *
                  10
              ) / 10
            : 0;

          if (progressTimerRef.current) {
            clearTimeout(progressTimerRef.current);
            progressTimerRef.current = null;
          }

          await supabase.functions.invoke("submit-mini-quiz", {
            body: {
              nome: lead.nome,
              email: lead.email,
              telefone: lead.telefone || undefined,
              faturamento_medio: lead.faturamento || undefined,
              empresa: lead.empresa || undefined,
              segmento: lead.segmento || undefined,
              ticket_medio: lead.ticketMedio || undefined,
              cnpj: lead.cnpj || undefined,
              numero_funcionarios: lead.numeroFuncionarios || undefined,
              possui_crm: lead.possuiCrm || undefined,
              utiliza_ia: lead.utilizaIa || undefined,
              quantos_vendedores: lead.quantosVendedores || undefined,
              gestor_projetos: lead.gestorProjetos || undefined,
              area_governanca: lead.areaGovernanca || undefined,
              area_sucesso_cliente: lead.areaSucessoCliente || undefined,
              trafego_pago: lead.trafegoPago || undefined,
              melhor_canal_aquisicao: lead.melhorCanalAquisicao || undefined,
              diferencial_empresa: lead.diferencialEmpresa || undefined,
              respostas: finalAnswers,
              scores,
              score_geral: scoreGeral,
              estagio_geral: result.estagioGeral,
              gargalo_principal: result.gargaloPrincipal?.pilarNome || "",
            },
          });
        } catch (err) {
          console.error("Failed to submit mini quiz:", err);
        } finally {
          setIsSubmitting(false);
        }
      }
    },
    [lead]
  );

  const handleNext = useCallback(() => {
    if (!currentPilar) return;

    if (questionIndex < currentPilar.perguntas.length - 1) {
      const nextQuestion = questionIndex + 1;
      setQuestionIndex(nextQuestion);
      saveProgress({
        phase: "questions",
        pillar_index: pillarIndex,
        question_index: nextQuestion,
        answers,
      });
    } else {
      setPhase("pillar-complete");
      saveProgress({
        phase: "pillar-complete",
        pillar_index: pillarIndex,
        question_index: questionIndex,
        answers,
      });
    }
  }, [currentPilar, questionIndex, pillarIndex, answers, saveProgress]);

  const handleContinueAfterPillar = useCallback(() => {
    if (pillarIndex < 4) {
      const nextPillar = pillarIndex + 1;
      setPillarIndex(nextPillar);
      setQuestionIndex(0);
      setPhase("pillar-intro");
      saveProgress({
        phase: "pillar-intro",
        pillar_index: nextPillar,
        question_index: 0,
        answers,
      });
    } else {
      calculateAndSubmit(answers);
    }
  }, [pillarIndex, answers, calculateAndSubmit, saveProgress]);

  const handleBack = useCallback(() => {
    if (phase === "how-it-works") {
      setPhase("lead-form");
      return;
    }

    if (phase === "pillar-intro") {
      if (pillarIndex > 0) {
        const prevPilar = miniQuizPilares[pillarIndex - 1];
        setPillarIndex((prev) => prev - 1);
        setQuestionIndex(prevPilar.perguntas.length - 1);
        setPhase("questions");
      } else {
        setPhase("how-it-works");
      }
      return;
    }

    if (questionIndex > 0) {
      setQuestionIndex((prev) => prev - 1);
    } else if (pillarIndex > 0) {
      const prevPilar = miniQuizPilares[pillarIndex - 1];
      setPillarIndex((prev) => prev - 1);
      setQuestionIndex(prevPilar.perguntas.length - 1);
      setPhase("questions");
    }
  }, [phase, pillarIndex, questionIndex]);

  const handleRestart = useCallback(() => {
    setPillarIndex(0);
    setQuestionIndex(0);
    setPhase("lead-form");
    setLead(null);
    setLeadId(null);
    setAnswers({});
    setAnalise(null);
  }, []);

  const progressStep = useMemo(() => {
    if (phase === "lead-form") return 0;
    if (phase === "results") return 6;
    return pillarIndex + 1;
  }, [phase, pillarIndex]);

  return {
    phase,
    pillarIndex,
    questionIndex,
    currentPilar,
    answers,
    analise,
    lead,
    leadId,
    isSubmitting,
    totalQuestions,
    answeredCount,
    flatQuestionIndex,
    pillarProgress,
    progressStep,
    handleLeadSubmit,
    handleContinueFromHowItWorks,
    updateLead,
    handleStartPillar,
    handleAnswer,
    handleNext,
    handleContinueAfterPillar,
    handleBack,
    handleRestart,
  };
}
