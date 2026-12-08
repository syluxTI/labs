import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { BRAND_AUDIT_DIMENSIONS } from "@/data/brand-audit-data";
import { computeOverallScore } from "@/lib/brand-audit-scoring";
import { BrandAuditIntro } from "@/components/brand-audit/BrandAuditIntro";
import { BrandAuditContext } from "@/components/brand-audit/BrandAuditContext";
import { BrandAuditAssessment } from "@/components/brand-audit/BrandAuditAssessment";
import { BrandAuditGenerating } from "@/components/brand-audit/BrandAuditGenerating";
import { BrandAuditReport } from "@/components/brand-audit/BrandAuditReport";
import { downloadBrandAuditPdf } from "@/components/brand-audit/BrandAuditPdf";
import { ShieldCheck, AlertCircle, AlertTriangle, Download, Loader2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { captureError } from "@/lib/sentry";
import {
  useGenerateBrandAuditAi,
  useBrandAuditSession,
  useLatestBrandAudit,
  useCreateDraftSession,
  useUpdateDraftAnswers,
  useFinalizeSession,
} from "@/hooks/useBrandAudit";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type {
  IndicatorAnswers,
  IndicatorScore,
  BrandAuditStep,
} from "@/types/brand-audit";
import { SkeletonLines, SkeletonCards } from "@/components/shared/Skeletons";

const DEBOUNCE_MS = 2000;

const BrandAudit = () => {
  const { toast } = useToast();
  const { profile, company } = useAuthContext();

  // Wizard step
  const [step, setStep] = useState<BrandAuditStep>("intro");
  const [initialized, setInitialized] = useState(false);

  // Context
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [segment, setSegment] = useState("");
  const [mainProduct, setMainProduct] = useState("");

  // Questionnaire
  const [answers, setAnswers] = useState<IndicatorAnswers>({});

  // Session tracking
  const [sessionId, setSessionId] = useState<string | null>(null);

  // PDF
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Mutations
  const createDraft = useCreateDraftSession();
  const updateDraft = useUpdateDraftAnswers();
  const finalizeSession = useFinalizeSession();
  const generateAi = useGenerateBrandAuditAi();

  // Fetch latest session for this company
  const { data: latestSession, isLoading: loadingSession } = useLatestBrandAudit();

  // Debounce ref for auto-saving answers
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Restore state on mount ──────────────────────────────────
  useEffect(() => {
    if (initialized || loadingSession || !company?.id) return;

    if (latestSession) {
      const { ai_status } = latestSession;

      if (ai_status === "completed") {
        setSessionId(latestSession.id);
        setAnswers(latestSession.answers || {});
        setSegment(latestSession.segment || "");
        setMainProduct(latestSession.main_product || "");
        setStep("report");
        setInitialized(true);
        return;
      }

      if (ai_status === "generating") {
        setSessionId(latestSession.id);
        setAnswers(latestSession.answers || {});
        setSegment(latestSession.segment || "");
        setMainProduct(latestSession.main_product || "");
        setStep("generating");
        setInitialized(true);
        return;
      }

      if (ai_status === "failed") {
        // Failed session — let user retry from questionnaire
        setSessionId(latestSession.id);
        setAnswers(latestSession.answers || {});
        setSegment(latestSession.segment || "");
        setMainProduct(latestSession.main_product || "");
        setStep("questionnaire");
        setInitialized(true);
        return;
      }

      // "pending" = draft in progress
      if (ai_status === "pending") {
        setSessionId(latestSession.id);
        setAnswers(latestSession.answers || {});
        setSegment(latestSession.segment || "");
        setMainProduct(latestSession.main_product || "");
        const hasAnswers = latestSession.answers && Object.keys(latestSession.answers).length > 0;
        setStep(hasAnswers ? "questionnaire" : "brand_access");
        setInitialized(true);
        return;
      }
    }

    // No session at all — fresh start
    setInitialized(true);
  }, [latestSession, loadingSession, initialized, company?.id]);

  // ── Auto-save answers to DB (debounced) ─────────────────────
  useEffect(() => {
    if (!sessionId || !initialized) return;
    if (step !== "questionnaire") return;
    if (Object.keys(answers).length === 0) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      updateDraft.mutate({ sessionId, answers, segment, mainProduct });
    }, DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [sessionId, initialized, step, answers, segment, mainProduct]);

  // Poll session for AI completion
  const { data: session } = useBrandAuditSession(sessionId, {
    enabled: step === "generating" || step === "report",
  });

  // When session AI completes, advance to report
  const aiStatus = session?.ai_status;
  if (aiStatus === "completed" && step === "generating") {
    setStep("report");
  } else if (aiStatus === "failed" && step === "generating") {
    setStep("error");
  }

  const handleAnswer = useCallback((indicatorId: string, value: IndicatorScore) => {
    setAnswers((prev) => ({ ...prev, [indicatorId]: value }));
  }, []);

  const result = useMemo(
    () => computeOverallScore(BRAND_AUDIT_DIMENSIONS, answers),
    [answers],
  );

  const authReady = !!profile?.id && !!company?.id;

  // ── Create draft session when entering questionnaire ────────
  const handleContextComplete = async () => {
    if (!authReady) return;

    // Already have a draft session — just advance
    if (sessionId) {
      // Save context fields
      updateDraft.mutate({ sessionId, answers, segment, mainProduct });
      setStep("questionnaire");
      return;
    }

    // Create new draft session
    try {
      const draft = await createDraft.mutateAsync({ segment, mainProduct });
      setSessionId(draft.id);
      setStep("questionnaire");
    } catch (err: any) {
      toast({
        title: "Erro ao iniciar auditoria",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
    }
  };

  // ── Finalize + generate AI report ──────────────────────────
  const handleQuestionnaireComplete = async () => {
    if (!authReady || !sessionId) return;

    setStep("generating");
    window.scrollTo({ top: 0, behavior: "smooth" });

    try {
      // Upload logo to storage if provided
      let logoStoragePath: string | undefined;
      if (logoFile) {
        const ext = logoFile.name.split(".").pop()?.toLowerCase() || "png";
        const path = `${company!.id}/brand-audit/${Date.now()}_logo.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("diagnostic-materials")
          .upload(path, logoFile, { cacheControl: "3600", upsert: false });
        if (uploadError) throw uploadError;
        logoStoragePath = path;
      }

      // Update session with final scores
      await finalizeSession.mutateAsync({
        sessionId,
        answers,
        logoStoragePath,
        segment,
        mainProduct,
        overallScore: result.score,
        overallClassification: result.classification,
        dimensionResults: result.dimensionResults,
      });

      // Trigger AI generation
      generateAi.mutateAsync(sessionId).catch((err) => {
        console.warn("generateAi invoke error (polling will detect final status):", err);
      });
    } catch (err: any) {
      captureError(err, { source: 'BrandAudit', operation: 'finalize' });
      toast({
        title: "Erro ao salvar auditoria",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
      setStep("error");
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadBrandAuditPdf(BRAND_AUDIT_DIMENSIONS, result, session?.ai_insights ?? undefined, {
        companyId: company?.id,
        sessionId: sessionId ?? undefined,
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleRetry = () => {
    setStep("questionnaire");
  };

  // ── Loading state ──────────────────────────────────────────
  if (!initialized || loadingSession) {
    return (
      <div className="space-y-6">
        <SkeletonLines lines={2} label="Carregando auditoria" />
        <SkeletonCards count={4} columns={2} cardClassName="h-32" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header — only show when not on intro */}
      {step !== "intro" && (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Auditoria de Marca</h1>
            <p className="text-sm text-muted-foreground">
              Diagnóstico de Saúde da Marca &middot; {BRAND_AUDIT_DIMENSIONS.length} dimensões &middot; 125 indicadores
            </p>
          </div>
        </div>
      )}

      {/* One-time warning — show on context and questionnaire steps */}
      {(step === "brand_access" || step === "segment" || step === "product" || step === "questionnaire") && (
        <Alert variant="default" className="border-amber-500/50 bg-amber-50 dark:bg-amber-950/20">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-amber-800 dark:text-amber-200">
            <strong>Atenção:</strong> Você pode gerar o relatório apenas <strong>uma vez</strong>.
            Certifique-se de responder todos os 125 indicadores e enviar o logotipo da sua empresa
            antes de finalizar. Suas respostas são salvas automaticamente.
          </AlertDescription>
        </Alert>
      )}

      {/* Wizard steps */}
      {step === "intro" && (
        <BrandAuditIntro onStart={() => setStep("brand_access")} />
      )}

      {(step === "brand_access" || step === "segment" || step === "product") && (
        <BrandAuditContext
          logoFile={logoFile}
          setLogoFile={setLogoFile}
          segment={segment}
          setSegment={setSegment}
          mainProduct={mainProduct}
          setMainProduct={setMainProduct}
          onComplete={handleContextComplete}
          onBack={() => setStep("intro")}
        />
      )}

      {step === "questionnaire" && (
        <BrandAuditAssessment
          dimensions={BRAND_AUDIT_DIMENSIONS}
          answers={answers}
          result={result}
          onAnswer={handleAnswer}
          onComplete={handleQuestionnaireComplete}
          onBack={() => setStep("brand_access")}
        />
      )}

      {step === "generating" && (
        <BrandAuditGenerating />
      )}

      {step === "report" && (
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
          <div className="space-y-8 max-w-md">
            <div className="mx-auto w-20 h-20 rounded-full bg-emerald-50 flex items-center justify-center">
              <FileText className="w-10 h-10 text-emerald-600" />
            </div>

            <div>
              <h2 className="text-2xl font-bold mb-2">Auditoria de Marca concluída</h2>
              <p className="text-muted-foreground text-sm">
                Seu relatório está pronto. Clique abaixo para baixar o PDF completo com o diagnóstico
                de saúde da sua marca.
              </p>
            </div>

            <Button
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="gap-2 h-12 text-base shadow-lg shadow-primary/20 font-sora w-full"
            >
              {downloadingPdf ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Download className="w-5 h-5" />
              )}
              Baixar PDF da Auditoria
            </Button>
          </div>
        </div>
      )}

      {step === "error" && (
        <div className="max-w-lg mx-auto py-12">
          <Card className="border-red-500/20">
            <CardContent className="py-8 text-center space-y-4">
              <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
              <h2 className="text-xl font-bold">Erro ao gerar relatório</h2>
              <p className="text-sm text-muted-foreground">
                {session?.ai_error || "Ocorreu um erro durante a geração do relatório. Seus dados foram salvos."}
              </p>
              <div className="flex gap-3 justify-center pt-2">
                <Button variant="outline" onClick={() => setStep("questionnaire")}>
                  Voltar ao questionário
                </Button>
                <Button onClick={handleRetry}>
                  Tentar novamente
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default BrandAudit;
