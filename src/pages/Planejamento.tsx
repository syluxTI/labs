import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";
import { GlossaryText } from "@/components/shared/GlossaryText";
import { PlanejamentoGantt } from "@/components/planejamento/PlanejamentoGantt";
import { KpiEvidenceDialog } from "@/components/planejamento/KpiEvidenceDialog";
import { ActionCompletion } from "@/components/planejamento/ActionCompletion";
import { ActionTools } from "@/components/planejamento/ActionTools";
import { usePlanejamento, isKpiCompleted, getKpiEvidence, getEvidenceFiles } from "@/hooks/usePlanejamento";
import { useKrEvidenceReview, useKrEvidenceFeedback, krActionKey } from "@/hooks/useKrEvidenceReview";
import { KrFeedbackThread } from "@/components/planejamento/KrFeedbackThread";
import { useKrMeetingRedirect } from "@/hooks/useKrMeetingRedirect";
import { getStatusIndex } from "@/lib/journey-status";
import { useAutoAdvanceMeeting } from "@/hooks/useAutoAdvanceMeeting";
import { useOkrStartDate } from "@/hooks/useOkrStartDate";
import { computeOkrDeadlines } from "@/lib/okr-deadlines";
import { usePendingKrNps } from "@/hooks/usePendingKrNps";
import { KrNpsSurvey } from "@/components/devolutiva/KrNpsSurvey";
import type { KrNpsSurveyType } from "@/hooks/useKrNps";
import type { KpiEvidence } from "@/types/implementation-timeline";
import {
  Calendar,
  ChevronDown,
  CheckCircle2,
  Clock,
  Lock,
  FileCheck,
  AlertCircle,
  Upload,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const PHASE_DOT_COLORS = [
  "bg-[#93000E]",
  "bg-[#B71C1C]",
  "bg-[#C62828]",
  "bg-[#D32F2F]",
  "bg-[#686868]",
];

const Planejamento = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useAutoAdvanceMeeting();
  const {
    timeline,
    session,
    fases,
    progress,
    tools,
    overallProgress,
    isLoading,
    hasTimeline,
    submitEvidence,
    companyId,
    journeyStatus,
  } = usePlanejamento();

  // Extract active KR number from journey status for deadline computation
  const activeKrMatch = journeyStatus?.match(/kr(\d)/);
  const activeKrNumber = activeKrMatch ? parseInt(activeKrMatch[1], 10) : 1;
  const { data: okrStartDate } = useOkrStartDate(companyId, activeKrNumber);
  const deadlineInfo = computeOkrDeadlines(okrStartDate);

  const [openPhase, setOpenPhase] = useState<number>(0);
  const [evidenceDialog, setEvidenceDialog] = useState<{
    open: boolean;
    faseIndex: number;
    actionIndex: number;
    kpiName: string;
  }>({ open: false, faseIndex: 0, actionIndex: 0, kpiName: "" });
  const [actionCompletion, setActionCompletion] = useState<{
    open: boolean;
    actionName: string;
    krNumber: number;
  }>({ open: false, actionName: "", krNumber: 1 });

  const { data: pendingNps } = usePendingKrNps();
  const npsToShow = pendingNps?.find((s) => s.kr_number >= 1 && s.kr_number <= 5);

  const { data: reviewMap } = useKrEvidenceReview(session?.id);
  const { data: feedbackMap } = useKrEvidenceFeedback(session?.id);

  // After the consultant approves every task of the KR, send the client straight to
  // scheduling — but ONLY if they genuinely completed the KR (all actions approved).
  // Deadline-advanced / legacy clients at the gate are NOT forced here, so they don't
  // get trapped on the booking screen. See useKrMeetingRedirect.
  const krMeetingRedirect = useKrMeetingRedirect();
  useEffect(() => {
    if (krMeetingRedirect) navigate(krMeetingRedirect, { replace: true });
  }, [krMeetingRedirect, navigate]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!hasTimeline) {
    return (
      <ModuloLockScreen
        title="Planejamento Estratégico"
        description="O plano de execução será liberado após a geração do cronograma de implementação na devolutiva."
      />
    );
  }

  if (npsToShow) {
    const fase = fases[npsToShow.kr_number - 1];
    return (
      <div className="fixed inset-0 z-50 bg-background overflow-y-auto">
        <KrNpsSurvey
          consultingSessionId={npsToShow.id}
          surveyType={`okr_${npsToShow.kr_number}` as KrNpsSurveyType}
          krNumber={npsToShow.kr_number}
          krNome={fase?.nome ?? null}
          krObjetivo={fase?.objetivo ?? null}
          consultantId={npsToShow.consultant_id}
          onComplete={async () => {
            queryClient.invalidateQueries({ queryKey: ["pending-kr-nps"] });
            // Secondary (BRL-109): após o NPS do KR, direciona o cliente direto para
            // agendar a reunião da próxima etapa, quando o agendamento já está liberado.
            if (companyId) {
              const { data: refreshed } = await supabase
                .from("companies")
                .select("journey_status")
                .eq("id", companyId)
                .maybeSingle();
              const gate = (refreshed?.journey_status as string | undefined)?.match(
                /^meeting_kr(\d)_pending_schedule$/,
              );
              if (gate) {
                navigate(`/vanguard/agendar-reuniao/${gate[1]}`);
                return;
              }
            }
            queryClient.invalidateQueries({ queryKey: ["planejamento-session", companyId] });
          }}
        />
      </div>
    );
  }

  const totalFases = fases.length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Planejamento Estratégico</h1>
        <p className="text-muted-foreground mt-1">
          <GlossaryText>{`Transformação em ${totalFases} Ondas`}</GlossaryText>
        </p>
      </div>

      {/* Plano de Execução */}
      <Card>
        <CardContent className="pt-5 pb-4 space-y-4">
          <h2 className="text-sm font-semibold">
            Plano de Execução em {totalFases} Fases
          </h2>

          {/* Gantt Chart */}
          <PlanejamentoGantt fases={fases} progress={progress} />

          {/* Overall Progress */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Progresso do Plano Geral</span>
              <span className="font-semibold">{overallProgress}%</span>
            </div>
            <Progress value={overallProgress} className="h-2 [&>div]:bg-[#B71C1C]" />
          </div>
        </CardContent>
      </Card>

      {/* Fases de Implementação */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold">Fases de Implementação</h2>

        {/* Deadline banner — shown at top when approaching deadline */}
        {deadlineInfo?.isInDeadlineWindow && journeyStatus?.startsWith(`action_plan_kr${activeKrNumber}_doing`) && (
          <div className="rounded-xl overflow-hidden shadow-md border border-[#93000E]/10">
            <div className="bg-[#93000E] px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-5 h-5 text-white/80" />
                <div>
                  <p className="font-semibold text-white text-sm">
                    Prazo se aproximando — {deadlineInfo.daysUntilDeadline} dias restantes
                  </p>
                  <p className="text-white/60 text-xs mt-0.5">
                    {deadlineInfo.daysUntilAutoSchedule > 0
                      ? `Agendamento automático em ${deadlineInfo.daysUntilAutoSchedule} dias`
                      : "Agendamento automático nas próximas horas"}
                  </p>
                </div>
              </div>
              <Button
                onClick={() => navigate(`/vanguard/agendar-reuniao/${activeKrNumber}`)}
                size="sm"
                className="bg-white text-[#93000E] hover:bg-white/90 font-semibold gap-1.5 shrink-0"
              >
                <Calendar className="w-3.5 h-3.5" />
                Agendar KR {activeKrNumber}
              </Button>
            </div>
          </div>
        )}

        {fases.map((fase, faseIndex) => {
          const isOpen = openPhase === faseIndex;
          const actions = progress[String(faseIndex)] || [];
          const totalActions = fase.execucoes.length;
          const doneActions = actions.filter((entry) => isKpiCompleted(entry)).length;
          const phasePct = totalActions > 0 ? Math.round((doneActions / totalActions) * 100) : 0;
          const isComplete = phasePct === 100;
          const colorIdx = faseIndex % PHASE_DOT_COLORS.length;

          // Phase is unlocked if it's the first phase or journey_status has advanced past its meeting gate
          const krNum = faseIndex + 1; // fase 0 = KR1, fase 1 = KR2, etc.
          const requiredStatus = `action_plan_kr${krNum}_doing`;
          const isUnlocked = faseIndex === 0 || getStatusIndex(journeyStatus || "") >= getStatusIndex(requiredStatus);

          // Meeting gate state for this phase
          const meetingPending = journeyStatus === `meeting_kr${krNum}_pending_schedule`;
          const meetingScheduled = journeyStatus === `meeting_kr${krNum}_scheduled`;

          // Consultant validation state for this phase's submitted evidence
          const phaseReviews = fase.execucoes.map((_, ai) => reviewMap?.[krActionKey(krNum, ai)]);
          const phaseHasRejection = phaseReviews.some((r) => r?.evidence_status === "rejected");
          const phaseAllApproved =
            totalActions > 0 && phaseReviews.every((r) => r?.evidence_status === "approved");

          return (
            <Collapsible
              key={faseIndex}
              open={isOpen && isUnlocked}
              onOpenChange={(open) => isUnlocked && setOpenPhase(open ? faseIndex : -1)}
            >
              <Card className={cn(
                "transition-colors",
                isOpen && isUnlocked && "border-primary/30",
                !isUnlocked && "opacity-60"
              )}>
                <CollapsibleTrigger className={cn("w-full", !isUnlocked && "cursor-not-allowed")}>
                  <CardContent className="py-3 flex items-center gap-3">
                    {/* Phase indicator */}
                    <div className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0",
                      !isUnlocked ? "bg-muted-foreground/40" :
                      isComplete ? "bg-muted-foreground" : "bg-[#B71C1C]"
                    )}>
                      {!isUnlocked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : isComplete ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        fase.fase
                      )}
                    </div>

                    {/* Title and period */}
                    <div className="flex-1 text-left min-w-0">
                      <p className={cn(
                        "text-sm font-medium truncate",
                        !isUnlocked && "text-muted-foreground"
                      )}>
                        KR{fase.fase} — {fase.nome}
                      </p>
                      {isComplete && (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground border-border mt-0.5">
                          Completa
                        </Badge>
                      )}
                      {!isUnlocked && (
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          Conclua a reunião da fase anterior para desbloquear
                        </p>
                      )}
                    </div>

                    {/* KR badge */}
                    <Badge variant="secondary" className="text-xs shrink-0">
                      KR{fase.fase}
                    </Badge>

                    {/* Chevron */}
                    {isUnlocked && (
                      <ChevronDown className={cn(
                        "w-4 h-4 text-muted-foreground transition-transform shrink-0",
                        isOpen && "rotate-180"
                      )} />
                    )}
                  </CardContent>
                </CollapsibleTrigger>

                <CollapsibleContent>
                  <div className="px-6 pb-4 space-y-4 border-t border-border pt-4">
                    {/* Meta and Resultado */}
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="rounded-lg border bg-muted/30 px-4 py-3">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                          Meta
                        </p>
                        <p className="text-sm leading-relaxed">
                          <GlossaryText>{fase.objetivo ?? ""}</GlossaryText>
                        </p>
                      </div>
                      <div className="rounded-lg border bg-muted/30 px-4 py-3">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                          Resultado Esperado
                        </p>
                        <p className="text-sm leading-relaxed">
                          <GlossaryText>{fase.resultado_esperado ?? ""}</GlossaryText>
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div>
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                        Ações de Execução
                      </p>
                      <TooltipProvider>
                        <div className="space-y-2">
                          {fase.execucoes.map((acao, actionIndex) => {
                            const entry = actions[actionIndex];
                            const isDone = isKpiCompleted(entry);
                            const evidence = getKpiEvidence(entry);
                            const review = reviewMap?.[krActionKey(krNum, actionIndex)];
                            const feedbacks = feedbackMap?.[krActionKey(krNum, actionIndex)];
                            const reviewStatus = review?.evidence_status;
                            const isApproved = reviewStatus === "approved";
                            const isRejected = reviewStatus === "rejected";
                            // When the rejection carried rich feedback, the thread below renders it —
                            // avoid printing the plain reason twice. Fallback shows it for legacy rejections.
                            const hasRejectionFeedback = (feedbacks ?? []).some((f) => f.decision === "rejected");
                            // Submitted but not yet decided by the consultant
                            const inReview = isDone && !isApproved && !isRejected;
                            return (
                              <div
                                key={actionIndex}
                                className={cn(
                                  "flex flex-col gap-2 group rounded-lg border px-4 py-3 transition-colors",
                                  isRejected
                                    ? "bg-destructive/5 border-destructive/40"
                                    : isApproved
                                      ? "bg-muted/50 border-border"
                                      : inReview
                                        ? "bg-amber-500/5 border-amber-500/30"
                                        : "bg-card hover:bg-muted/50 border-destructive/30"
                                )}
                              >
                                <div className="flex items-center gap-3">
                                  <Checkbox
                                    checked={isDone}
                                    disabled={isDone}
                                    className="border-[#B71C1C] data-[state=checked]:bg-[#B71C1C] data-[state=checked]:border-[#B71C1C]"
                                    onCheckedChange={() => {
                                      if (!isDone) {
                                        setEvidenceDialog({
                                          open: true,
                                          faseIndex,
                                          actionIndex,
                                          kpiName: acao,
                                        });
                                      }
                                    }}
                                  />
                                  <span className={cn(
                                    "text-sm flex-1",
                                    isApproved && "line-through text-muted-foreground"
                                  )}>
                                    <GlossaryText>{acao}</GlossaryText>
                                  </span>
                                  {isDone && evidence && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <FileCheck className="w-3.5 h-3.5 text-muted-foreground shrink-0 cursor-help" />
                                      </TooltipTrigger>
                                      <TooltipContent side="left" className="max-w-xs">
                                        <p className="text-xs font-medium mb-1">Evidência</p>
                                        <p className="text-xs text-muted-foreground">{evidence.description}</p>
                                        {getEvidenceFiles(evidence).length > 0 && (
                                          <p className="text-[10px] text-muted-foreground mt-1">
                                            {getEvidenceFiles(evidence).length === 1
                                              ? `Anexo: ${getEvidenceFiles(evidence)[0].name}`
                                              : `${getEvidenceFiles(evidence).length} anexos`}
                                          </p>
                                        )}
                                      </TooltipContent>
                                    </Tooltip>
                                  )}
                                  {isApproved && (
                                    <Badge className="text-[10px] shrink-0 bg-emerald-500/15 text-emerald-700 border-emerald-500/30 gap-1">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Aprovado
                                    </Badge>
                                  )}
                                  {inReview && (
                                    <Badge className="text-[10px] shrink-0 bg-amber-500/15 text-amber-700 border-amber-500/30 gap-1">
                                      <Clock className="w-3 h-3" />
                                      Em avaliação
                                    </Badge>
                                  )}
                                  {isRejected && (
                                    <Badge variant="destructive" className="text-[10px] shrink-0 gap-1">
                                      <AlertCircle className="w-3 h-3" />
                                      Ajustes solicitados
                                    </Badge>
                                  )}
                                </div>

                                {/* Consultant feedback when evidence was rejected */}
                                {isRejected && (
                                  <div className="ml-7 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">
                                    <p className="text-xs font-semibold text-destructive">
                                      O consultor pediu ajustes nesta evidência
                                    </p>
                                    {!hasRejectionFeedback && review?.evidence_rejection_reason && (
                                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                        {review.evidence_rejection_reason}
                                      </p>
                                    )}
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="mt-2 h-7 text-xs gap-1.5"
                                      onClick={() =>
                                        setEvidenceDialog({
                                          open: true,
                                          faseIndex,
                                          actionIndex,
                                          kpiName: acao,
                                        })
                                      }
                                    >
                                      <Upload className="w-3 h-3" />
                                      Reenviar evidência
                                    </Button>
                                  </div>
                                )}

                                {/* Feedback do consultor (texto + links + documentos) — BRL-145 */}
                                {feedbacks && feedbacks.length > 0 && (
                                  <div className="ml-7">
                                    <KrFeedbackThread feedbacks={feedbacks} />
                                  </div>
                                )}

                                {/* Materiais anexados pelo consultor (BRL-66) */}
                                <ActionTools
                                  tools={tools[String(faseIndex)]?.[String(actionIndex)] ?? []}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </TooltipProvider>
                    </div>

                    {/* Evidence submitted — awaiting consultant validation (blocking gate) */}
                    {isComplete && !phaseHasRejection && !phaseAllApproved && !meetingPending && !meetingScheduled && (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 flex items-start gap-2">
                        <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                        <p className="text-xs text-amber-700 leading-relaxed">
                          Todas as evidências desta etapa foram enviadas e estão <strong>em avaliação pelo consultor</strong>. Assim que forem aprovadas, o agendamento da reunião de acompanhamento será liberado.
                        </p>
                      </div>
                    )}

                    {/* Some evidence was rejected — client must resubmit before advancing */}
                    {phaseHasRejection && !meetingPending && !meetingScheduled && (
                      <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
                        <p className="text-xs text-destructive leading-relaxed">
                          O consultor solicitou ajustes em uma ou mais evidências. Reenvie os itens marcados acima para liberar a próxima etapa.
                        </p>
                      </div>
                    )}

                    {/* Meeting Gate CTA — tasks complete */}
                    {isComplete && meetingPending && (
                      <div className="pt-2">
                        <Button
                          onClick={() => navigate(`/vanguard/agendar-reuniao/${krNum}`)}
                          className="w-full gap-2"
                        >
                          <Calendar className="w-4 h-4" />
                          Agendar Reunião de Acompanhamento — KR {krNum}
                        </Button>
                      </div>
                    )}

                    {/* Deadline CTA moved to top of section */}

                    {/* Meeting scheduled — waiting */}
                    {meetingScheduled && (
                      <div className="pt-2 flex justify-center">
                        <Badge className="bg-amber-500/20 text-amber-600 border-amber-500/30 gap-1">
                          <Clock className="w-3 h-3" />
                          Reunião KR {krNum} Agendada — Aguardando
                        </Badge>
                      </div>
                    )}
                  </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          );
        })}
      </div>

      {/* Evidence Dialog */}
      {session?.id && companyId && (
        <KpiEvidenceDialog
          open={evidenceDialog.open}
          onOpenChange={(open) =>
            setEvidenceDialog((prev) => ({ ...prev, open }))
          }
          kpiName={evidenceDialog.kpiName}
          sessionId={session.id}
          companyId={companyId}
          faseIndex={evidenceDialog.faseIndex}
          actionIndex={evidenceDialog.actionIndex}
          onSubmit={(evidence) => {
            submitEvidence({
              faseIndex: evidenceDialog.faseIndex,
              actionIndex: evidenceDialog.actionIndex,
              evidence,
            });
            setActionCompletion({
              open: true,
              actionName: evidenceDialog.kpiName,
              krNumber: evidenceDialog.faseIndex + 1,
            });
          }}
        />
      )}

      {/* Celebration overlay after submitting evidence */}
      <ActionCompletion
        open={actionCompletion.open}
        actionName={actionCompletion.actionName}
        krNumber={actionCompletion.krNumber}
        onDismiss={() =>
          setActionCompletion((prev) => ({ ...prev, open: false }))
        }
      />
    </div>
  );
};

export default Planejamento;
