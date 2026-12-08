import { useState } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";
import { PlanejamentoGantt } from "@/components/planejamento/PlanejamentoGantt";
import { KpiEvidenceDialog } from "@/components/planejamento/KpiEvidenceDialog";
import { usePlanejamentoMarketing } from "@/hooks/usePlanejamentoMarketing";
import { isKpiCompleted, getKpiEvidence, getEvidenceFiles } from "@/hooks/usePlanejamento";
import type { KpiEvidence } from "@/types/implementation-timeline";
import {
  ChevronDown,
  CheckCircle2,
  Lock,
  FileCheck,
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

const ACCENT = "#0D9488"; // teal-600

const PlanejamentoMarketing = () => {
  const {
    session,
    fases,
    progress,
    overallProgress,
    isLoading,
    hasTimeline,
    submitEvidence,
    companyId,
  } = usePlanejamentoMarketing();

  const [openPhase, setOpenPhase] = useState<number>(0);
  const [evidenceDialog, setEvidenceDialog] = useState<{
    open: boolean;
    faseIndex: number;
    actionIndex: number;
    kpiName: string;
  }>({ open: false, faseIndex: 0, actionIndex: 0, kpiName: "" });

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
        title="Planejamento Marketing"
        description="O plano de marketing será liberado após a geração do relatório de Auditoria de Marca."
      />
    );
  }

  const totalFases = fases.length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Planejamento Marketing</h1>
        <p className="text-muted-foreground mt-1">
          Transformação em {totalFases} Fases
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
            <Progress value={overallProgress} className="h-2 [&>div]:bg-[#0D9488]" />
          </div>
        </CardContent>
      </Card>

      {/* Fases de Implementação */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold">Fases de Implementação</h2>

        {fases.map((fase, faseIndex) => {
          const isOpen = openPhase === faseIndex;
          const actions = progress[String(faseIndex)] || [];
          const totalActions = fase.execucoes.length;
          const doneActions = actions.filter((entry) => isKpiCompleted(entry)).length;
          const phasePct = totalActions > 0 ? Math.round((doneActions / totalActions) * 100) : 0;
          const isComplete = phasePct === 100;

          // Phase is unlocked if it's the first phase or previous phase is complete
          const prevActions = faseIndex > 0 ? (progress[String(faseIndex - 1)] || []) : [];
          const prevTotal = faseIndex > 0 ? fases[faseIndex - 1].execucoes.length : 0;
          const prevDone = prevActions.filter((entry) => isKpiCompleted(entry)).length;
          const isUnlocked = faseIndex === 0 || (prevTotal > 0 && prevDone === prevTotal);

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
                      isComplete ? "bg-muted-foreground" : "bg-[#0D9488]"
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
                        Fase {fase.fase} — {fase.nome}
                      </p>
                      {isComplete && (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground border-border mt-0.5">
                          Completa
                        </Badge>
                      )}
                      {!isUnlocked && (
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          Complete a fase anterior para desbloquear
                        </p>
                      )}
                    </div>

                    {/* Phase badge */}
                    <Badge variant="secondary" className="text-xs shrink-0">
                      Fase {fase.fase}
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
                        <p className="text-sm leading-relaxed">{fase.objetivo}</p>
                      </div>
                      <div className="rounded-lg border bg-muted/30 px-4 py-3">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                          Resultado Esperado
                        </p>
                        <p className="text-sm leading-relaxed">{fase.resultado_esperado}</p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div>
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                        Entregas
                      </p>
                      {totalActions === 0 ? (
                        <p className="text-sm text-muted-foreground italic">
                          Nenhuma entrega definida para esta fase.
                        </p>
                      ) : (
                        <TooltipProvider>
                          <div className="space-y-2">
                            {fase.execucoes.map((acao, actionIndex) => {
                              const entry = actions[actionIndex];
                              const isDone = isKpiCompleted(entry);
                              const evidence = getKpiEvidence(entry);
                              return (
                                <div
                                  key={actionIndex}
                                  className={cn(
                                    "flex items-center gap-3 group rounded-lg border px-4 py-3 transition-colors",
                                    isDone
                                      ? "bg-muted/50 border-border"
                                      : "bg-card hover:bg-muted/50 border-[#0D9488]/30"
                                  )}
                                >
                                  <Checkbox
                                    checked={isDone}
                                    disabled={isDone}
                                    className="border-[#0D9488] data-[state=checked]:bg-[#0D9488] data-[state=checked]:border-[#0D9488]"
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
                                    isDone && "line-through text-muted-foreground"
                                  )}>
                                    {acao}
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
                                  {isDone && (
                                    <Badge variant="outline" className="text-[10px] text-muted-foreground border-border shrink-0">
                                      Concluído
                                    </Badge>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </TooltipProvider>
                      )}
                    </div>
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
          onSubmit={(evidence) =>
            submitEvidence({
              faseIndex: evidenceDialog.faseIndex,
              actionIndex: evidenceDialog.actionIndex,
              evidence,
            })
          }
        />
      )}
    </div>
  );
};

export default PlanejamentoMarketing;
