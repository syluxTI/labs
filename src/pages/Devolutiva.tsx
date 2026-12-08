import { useState } from "react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useNavigate, Navigate } from "react-router-dom";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  Download,
  Loader2,
  FileText,
  Clock,
  Calendar,
} from "lucide-react";
import { CASO_REAL_EMPRESA } from "@/lib/vanguard-methodology";
import { useUserDiagnosticSession } from "@/hooks/useDiagnosticFlow";
import { useDevolutivaStatus } from "@/hooks/useConsulting";
import { downloadDevolutivaPdf } from "@/components/devolutiva/DevolutivaPdf";
import { downloadExecutiveReportPdf } from "@/components/executive-report/ExecutiveReportPdf";
import { downloadImplementationTimelinePdf } from "@/components/implementation-timeline/ImplementationTimelinePdf";
import { useReportStatuses } from "@/hooks/useReportGeneration";
import { useNpsSurvey } from "@/hooks/useNpsSurvey";
import { NpsSurvey } from "@/components/devolutiva/NpsSurvey";
import type { AiInsightsReport } from "@/types/devolutiva";
import type { ExecutiveReport } from "@/types/executive-report";
import type { ImplementationTimeline } from "@/types/implementation-timeline";
import { motion } from "framer-motion";
import vanguardLogo from "@/assets/vanguard-product-logo.png";

// ── Main Component ───────────────────────────────────────────────

const Devolutiva = () => {
  const { company } = useAuthContext();
  const navigate = useNavigate();
  const { session: diagnosticSession } = useUserDiagnosticSession();
  const { data: devolutivaData } = useDevolutivaStatus();
  const { hasCompleted: hasCompletedNps, isLoading: npsLoading } = useNpsSurvey();
  const [surveyDismissed, setSurveyDismissed] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingExec, setDownloadingExec] = useState(false);
  const [downloadingTimeline, setDownloadingTimeline] = useState(false);

  const sessionId = devolutivaData?.session?.id || null;
  const { data: reportStatuses } = useReportStatuses(sessionId);

  const realDiagnosticoCompleto = diagnosticSession?.status === 'completed' || (diagnosticSession?.status as string) === 'reviewed';

  if (realDiagnosticoCompleto && devolutivaData?.status === 'not_scheduled') {
    return <Navigate to="/vanguard/agendar-devolutiva" replace />;
  }

  if (!realDiagnosticoCompleto) {
    return <ModuloLockScreen />;
  }

  const isPublished = !!(reportStatuses?.reports_published_at || (devolutivaData?.session as any)?.reports_published_at);

  const aiReport: AiInsightsReport | null =
    isPublished &&
    devolutivaData?.session?.ai_insights &&
    typeof devolutivaData.session.ai_insights === "object" &&
    "report" in devolutivaData.session.ai_insights
      ? (devolutivaData.session.ai_insights as AiInsightsReport)
      : null;

  const companyName = company?.name ?? CASO_REAL_EMPRESA.nome;

  const executiveReport: ExecutiveReport | null =
    isPublished && reportStatuses?.executive_report
      ? (reportStatuses.executive_report as ExecutiveReport)
      : null;

  const implementationTimeline: ImplementationTimeline | null =
    isPublished && reportStatuses?.implementation_timeline
      ? (reportStatuses.implementation_timeline as ImplementationTimeline)
      : null;

  // Show NPS survey gate: only when report is ready AND survey not completed yet
  if (aiReport && !npsLoading && !hasCompletedNps && !surveyDismissed) {
    const consultantId = (devolutivaData?.session as any)?.consultant_id || undefined;
    const diagnosticSessionId = diagnosticSession?.id || undefined;

    return (
      <NpsSurvey
        consultantId={consultantId}
        diagnosticSessionId={diagnosticSessionId}
        onComplete={() => setSurveyDismissed(true)}
      />
    );
  }

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadDevolutivaPdf(aiReport, companyName);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadExecPdf = async () => {
    setDownloadingExec(true);
    try {
      await downloadExecutiveReportPdf(executiveReport, companyName);
    } finally {
      setDownloadingExec(false);
    }
  };

  const handleDownloadTimelinePdf = async () => {
    setDownloadingTimeline(true);
    try {
      await downloadImplementationTimelinePdf(implementationTimeline, companyName);
    } finally {
      setDownloadingTimeline(false);
    }
  };

  // Report not yet approved — show waiting state
  if (!aiReport) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6 max-w-md"
        >
          <div className="mx-auto w-16 h-16 rounded-full bg-[#93000E]/10 flex items-center justify-center">
            <Clock className="w-8 h-8 text-[#93000E]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold mb-2">Devolutiva em preparação</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Seu Insight 360° Estratégico está sendo preparado pelo seu consultor.
              Você será notificado assim que estiver disponível para download.
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  // Approved — show download page
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-8 max-w-md"
      >
        <img src={vanguardLogo} alt="Vanguard" className="w-40 mx-auto" />

        <div>
          <h1 className="text-2xl font-bold mb-2">Insight 360° Estratégico</h1>
          <p className="text-muted-foreground text-sm">
            Diagnóstico de Maturidade Empresarial — {companyName}
          </p>
        </div>

        <div className="mx-auto w-20 h-20 rounded-full bg-[#93000E]/10 flex items-center justify-center">
          <FileText className="w-10 h-10 text-[#93000E]" />
        </div>

        <p className="text-sm text-muted-foreground">
          Sua devolutiva está pronta. Clique abaixo para baixar o PDF completo.
        </p>

        <div className="flex flex-col gap-3">
          <Button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="gap-2 h-12 text-base shadow-lg shadow-[#93000E]/20 font-sora bg-[#93000E] hover:bg-[#b8001a] text-white"
          >
            {downloadingPdf ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Download className="w-5 h-5" />
            )}
            Baixar PDF da Devolutiva
          </Button>

          {executiveReport && (
            <Button
              variant="outline"
              onClick={handleDownloadExecPdf}
              disabled={downloadingExec}
              className="gap-2 h-11 font-sora"
            >
              {downloadingExec ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              Relatório Executivo
            </Button>
          )}

          {implementationTimeline && (
            <Button
              variant="outline"
              onClick={handleDownloadTimelinePdf}
              disabled={downloadingTimeline}
              className="gap-2 h-11 font-sora"
            >
              {downloadingTimeline ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Calendar className="w-4 h-4" />
              )}
              Cronograma de Implementação
            </Button>
          )}

          <Button
            variant="outline"
            onClick={() => navigate("/vanguard/planejamento")}
            className="gap-2 h-11 font-sora"
          >
            Ir para Planejamento
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

export default Devolutiva;
