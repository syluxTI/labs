import { useState, useEffect, useRef, useCallback } from "react";
import { computeReportDiff } from "@/lib/report-diff";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Save, CheckCircle2, Download, Plus, Trash2, CircleDot } from "lucide-react";
import { downloadImplementationTimelinePdf } from "./ImplementationTimelinePdf";
import { captureError } from "@/lib/sentry";
import type {
  ImplementationTimeline,
  ImplementationTimelineData,
  FaseImplementacao,
  PlanningTools,
  PlanningActionTool,
} from "@/types/implementation-timeline";
import { cn } from "@/lib/utils";
import { ActionToolsEditor } from "./ActionToolsEditor";

/**
 * Ao remover a execução `ei` da fase `fi`, descarta seus materiais e reindexa as ações
 * seguintes (espelha o reconcile de planning_progress). BRL-66.
 */
function shiftToolsAfterRemoval(tools: PlanningTools, fi: number, ei: number): PlanningTools {
  const faseKey = String(fi);
  const faseTools = tools[faseKey];
  if (!faseTools) return tools;
  const next: Record<string, PlanningActionTool[]> = {};
  Object.entries(faseTools).forEach(([k, v]) => {
    const idx = Number(k);
    if (idx === ei) return;
    next[String(idx > ei ? idx - 1 : idx)] = v;
  });
  return { ...tools, [faseKey]: next };
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  report: ImplementationTimeline;
  companyName: string;
  status?: "draft" | "approved" | string | null;
  isPublished?: boolean;
}

function EditableText({
  value,
  onChange,
  readOnly = false,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  readOnly?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      readOnly={readOnly}
      rows={1}
      className={cn(
        "w-full bg-transparent resize-none overflow-hidden border border-transparent rounded-md px-2 py-1",
        readOnly
          ? "cursor-default"
          : "hover:border-border focus:border-primary focus:ring-1 focus:ring-primary/30 focus:outline-none",
        "transition-colors text-sm leading-relaxed",
        className,
      )}
    />
  );
}

export function ImplementationTimelineReviewDialog({
  open,
  onOpenChange,
  sessionId,
  report: initial,
  companyName,
  status: currentStatus,
  isPublished = false,
}: Props) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const safeReport = initial?.report && typeof initial.report === 'object' && 'capa' in initial.report ? initial.report : null;
  const [data, setData] = useState<ImplementationTimelineData | null>(safeReport);
  const savedRef = useRef<string>(JSON.stringify(initial?.report));
  // Materiais por ação (BRL-66): faseIndex -> actionIndex -> ferramentas.
  const [tools, setTools] = useState<PlanningTools>({});
  const [companyId, setCompanyId] = useState<string | null>(null);
  const toolsSavedRef = useRef<string>("{}");
  const [saving, setSaving] = useState(false);
  const [savingTools, setSavingTools] = useState(false);
  const [approving, setApproving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showUnsavedAlert, setShowUnsavedAlert] = useState(false);

  useEffect(() => {
    const incoming = JSON.stringify(initial.report);
    if (incoming !== savedRef.current) {
      setData(initial.report);
      savedRef.current = incoming;
    }
  }, [initial]);

  // Snapshot original AI output + load attached tools (BRL-66) on open
  useEffect(() => {
    if (!open || !sessionId) return;
    (async () => {
      try {
        const { data: row } = await supabase
          .from("consulting_sessions")
          .select("implementation_timeline_original, implementation_timeline_tools, company_id")
          .eq("id", sessionId).single();
        setCompanyId(((row as any)?.company_id as string) ?? null);
        if (!(row as any)?.implementation_timeline_original) {
          await supabase
            .from("consulting_sessions")
            .update({ implementation_timeline_original: initial } as any)
            .eq("id", sessionId);
        }
        const loaded = ((row as any)?.implementation_timeline_tools ?? {}) as PlanningTools;
        setTools(loaded);
        toolsSavedRef.current = JSON.stringify(loaded);
      } catch {
        // best-effort: o snapshot do cronograma original é opcional
      }
    })();
  }, [open, sessionId]);

  const reportDirty = data ? JSON.stringify(data) !== savedRef.current : false;
  const toolsDirty = JSON.stringify(tools) !== toolsSavedRef.current;
  const isDirty = reportDirty || toolsDirty;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isDirty) {
      setShowUnsavedAlert(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  const buildReport = (): ImplementationTimeline => ({
    ...initial,
    report: data!,
  });

  // Reconcile planning_progress to match current execucoes lengths
  const reconcileProgress = async () => {
    if (!data) return;
    const { data: session } = await supabase
      .from("consulting_sessions")
      .select("planning_progress")
      .eq("id", sessionId)
      .single();
    const progress = (session?.planning_progress as Record<string, any[]>) || {};
    let changed = false;
    const reconciled: Record<string, any[]> = { ...progress };
    data.fases.forEach((fase, i) => {
      const key = String(i);
      const arr = reconciled[key];
      if (!arr) return;
      if (arr.length > fase.execucoes.length) {
        reconciled[key] = arr.slice(0, fase.execucoes.length);
        changed = true;
      }
    });
    // Remove progress entries for phases that no longer exist
    Object.keys(reconciled).forEach(key => {
      const idx = Number(key);
      if (idx >= data.fases.length) {
        delete reconciled[key];
        changed = true;
      }
    });
    if (changed) {
      await supabase
        .from("consulting_sessions")
        .update({ planning_progress: reconciled } as any)
        .eq("id", sessionId);
    }
  };

  const handleSaveDraft = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const revertToDraft = currentStatus === "approved";
      const updatePayload: Record<string, any> = {
        implementation_timeline: buildReport() as any,
        implementation_timeline_tools: tools as any,
      };
      if (revertToDraft) {
        updatePayload.implementation_timeline_status = "draft";
      }
      const { error } = await supabase
        .from("consulting_sessions")
        .update(updatePayload as any)
        .eq("id", sessionId);
      if (error) throw error;
      await reconcileProgress();
      savedRef.current = JSON.stringify(data);
      toolsSavedRef.current = JSON.stringify(tools);
      if (revertToDraft) {
        toast.success("Alterações salvas — status voltou para rascunho");
      } else {
        toast.success("Rascunho salvo");
      }
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    } catch (err) {
      captureError(err, { source: "TimelineReviewDialog", operation: "saveDraft" });
      toast.error("Erro ao salvar rascunho");
    } finally {
      setSaving(false);
    }
  };

  // Salva SÓ os materiais por ação, sem tocar no cronograma nem no status. Permite ao
  // consultor enriquecer/ajustar exemplos a qualquer momento, inclusive após publicar. (BRL-66)
  const handleSaveTools = async () => {
    setSavingTools(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({ implementation_timeline_tools: tools } as any)
        .eq("id", sessionId);
      if (error) throw error;
      toolsSavedRef.current = JSON.stringify(tools);
      toast.success("Materiais salvos");
    } catch (err) {
      captureError(err, { source: "TimelineReviewDialog", operation: "saveTools" });
      toast.error("Erro ao salvar materiais");
    } finally {
      setSavingTools(false);
    }
  };

  const saveReportDiff = useCallback(async (original: any, edited: any) => {
    try {
      const diff = computeReportDiff(original, edited);
      if (diff.length === 0) return;
      const { data: session } = await supabase
        .from("consulting_sessions").select("company_id").eq("id", sessionId).single();
      await (supabase as any).schema('vanguard').from("report_diffs").insert({
        session_id: sessionId, report_type: "cronograma", original, edited, diff,
        change_count: diff.length, approved_by: user?.id || null, company_id: session?.company_id || null,
      });
    } catch (err) { console.warn("[ReportDiff] Failed to save diff:", err); }
  }, [sessionId, user?.id]);

  const handleApprove = async () => {
    if (!data) return;
    setApproving(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({
          implementation_timeline: buildReport() as any,
          implementation_timeline_tools: tools as any,
          implementation_timeline_status: "approved",
        } as any)
        .eq("id", sessionId);
      if (error) throw error;
      toolsSavedRef.current = JSON.stringify(tools);

      // Save diff between original AI output and consultant edits
      const { data: origRow } = await supabase
        .from("consulting_sessions")
        .select("implementation_timeline_original")
        .eq("id", sessionId).single();
      const originalReport = (origRow as any)?.implementation_timeline_original?.report;
      if (originalReport && data) saveReportDiff(originalReport, data);

      await reconcileProgress();
      savedRef.current = JSON.stringify(data);
      toast.success("Cronograma aprovado");
      onOpenChange(false);
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    } catch (err) {
      captureError(err, { source: "TimelineReviewDialog", operation: "approve" });
      toast.error("Erro ao aprovar");
    } finally {
      setApproving(false);
    }
  };

  const handleDownload = async () => {
    if (!data) return;
    setDownloading(true);
    try {
      await downloadImplementationTimelinePdf(buildReport(), companyName);
    } catch (err) {
      captureError(err, { source: "TimelineReviewDialog", operation: "downloadPdf" });
      toast.error("Erro ao gerar PDF");
    } finally {
      setDownloading(false);
    }
  };

  const updateFase = (index: number, updates: Partial<FaseImplementacao>) => {
    setData((prev) => {
      if (!prev) return prev;
      const fases = [...prev.fases];
      fases[index] = { ...fases[index], ...updates };
      return { ...prev, fases };
    });
  };

  const updateExecucao = (faseIndex: number, execIndex: number, value: string) => {
    setData((prev) => {
      if (!prev) return prev;
      const fases = [...prev.fases];
      const execucoes = [...fases[faseIndex].execucoes];
      execucoes[execIndex] = value;
      fases[faseIndex] = { ...fases[faseIndex], execucoes };
      return { ...prev, fases };
    });
  };

  const addExecucao = (faseIndex: number) => {
    setData((prev) => {
      if (!prev) return prev;
      const fases = [...prev.fases];
      fases[faseIndex] = {
        ...fases[faseIndex],
        execucoes: [...fases[faseIndex].execucoes, ""],
      };
      return { ...prev, fases };
    });
  };

  const removeExecucao = (faseIndex: number, execIndex: number) => {
    setData((prev) => {
      if (!prev) return prev;
      const fases = [...prev.fases];
      const execucoes = fases[faseIndex].execucoes.filter((_, i) => i !== execIndex);
      fases[faseIndex] = { ...fases[faseIndex], execucoes };
      return { ...prev, fases };
    });
    // Mantém os materiais sincronizados com os novos índices das ações (BRL-66).
    setTools((prev) => shiftToolsAfterRemoval(prev, faseIndex, execIndex));
  };

  // Atualiza as ferramentas anexadas a uma ação específica (BRL-66).
  const updateActionTools = (faseIndex: number, execIndex: number, next: PlanningActionTool[]) => {
    setTools((prev) => {
      const faseKey = String(faseIndex);
      const faseTools = { ...(prev[faseKey] ?? {}) };
      if (next.length === 0) delete faseTools[String(execIndex)];
      else faseTools[String(execIndex)] = next;
      return { ...prev, [faseKey]: faseTools };
    });
  };

  const isApproved = currentStatus === "approved";
  const statusBadge = isPublished ? (
    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
      <CheckCircle2 className="w-3 h-3 mr-1" />
      Publicado — somente leitura
    </Badge>
  ) : isApproved ? (
    <Badge className="bg-amber-100 text-amber-700 border-amber-200">
      <CheckCircle2 className="w-3 h-3 mr-1" />
      Documento Revisado
    </Badge>
  ) : (
    <Badge className="bg-[#93000E]/10 text-[#93000E] border-[#93000E]/20">
      <CircleDot className="w-3 h-3 mr-1" />
      Pendente Avaliação
    </Badge>
  );

  return (
    <>
      <Dialog open={open && !!data?.capa} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-[95vw] w-full h-[95vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 py-3 border-b shrink-0">
            <div className="flex items-center justify-between pr-8">
              <div className="flex items-center gap-3">
                <div>
                  <DialogTitle className="text-lg">Revisar Cronograma de Implementação</DialogTitle>
                  <DialogDescription className="text-sm text-muted-foreground">{companyName}</DialogDescription>
                </div>
                {statusBadge}
                {isDirty && (
                  <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200 text-[10px]">
                    Rascunho não salvo
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!isPublished && (
                  <Button variant="outline" size="sm" onClick={handleSaveDraft} disabled={saving || approving || !reportDirty}>
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Salvar Rascunho
                  </Button>
                )}
                {/* Materiais por ação — salva só a coluna de tools, sem reverter aprovação (BRL-66) */}
                {toolsDirty && !reportDirty && (
                  <Button variant="outline" size="sm" onClick={handleSaveTools} disabled={savingTools}>
                    {savingTools ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Salvar materiais
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={handleDownload} disabled={downloading}>
                  {downloading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Download className="w-4 h-4 mr-2" />}
                  Baixar PDF
                </Button>
                {!isApproved && !isPublished && (
                  <Button
                    size="sm"
                    onClick={handleApprove}
                    disabled={saving || approving}
                    className="bg-emerald-600 hover:bg-emerald-700"
                  >
                    {approving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                    Aprovar
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6">
            {data?.capa && <div className="max-w-3xl mx-auto space-y-8">
              <div className="space-y-2 border-b pb-6">
                <EditableText
                  readOnly={isPublished}
                  value={data.capa.subtitulo}
                  onChange={(v) => setData((prev) => prev ? { ...prev, capa: { ...prev.capa, subtitulo: v } } : prev)}
                  rows={1}
                  className="text-lg font-semibold"
                />
                <p className="text-sm text-muted-foreground px-2">{data.capa.empresa} - {data.capa.data}</p>
              </div>

              {data.fases.map((fase, fi) => (
                <div key={fi} className="space-y-3 border rounded-xl p-5">
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className="text-xs font-bold shrink-0">
                      Fase {fase.fase}
                    </Badge>
                    <EditableText
                      readOnly={isPublished}
                      value={fase.nome}
                      onChange={(v) => updateFase(fi, { nome: v })}
                      rows={1}
                      className="font-semibold text-base"
                    />
                  </div>

                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm pl-2">
                    <span className="text-muted-foreground font-medium">Periodo:</span>
                    <EditableText
                      readOnly={isPublished}
                      value={fase.periodo}
                      onChange={(v) => updateFase(fi, { periodo: v })}
                      rows={1}
                    />
                    <span className="text-muted-foreground font-medium">Objetivo:</span>
                    <EditableText
                      readOnly={isPublished}
                      value={fase.objetivo}
                      onChange={(v) => updateFase(fi, { objetivo: v })}
                    />
                  </div>

                  <div className="space-y-2 pl-2">
                    <span className="text-sm text-muted-foreground font-medium">Execucoes:</span>
                    {fase.execucoes.map((exec, ei) => (
                      <div key={ei} className="space-y-1">
                        <div className="flex items-start gap-2">
                          <span className="text-muted-foreground mt-2 text-xs">*</span>
                          <EditableText
                            readOnly={isPublished}
                            value={exec}
                            onChange={(v) => updateExecucao(fi, ei, v)}
                            className="flex-1"
                          />
                          {!isPublished && (
                            <button
                              onClick={() => removeExecucao(fi, ei)}
                              className="p-1 text-muted-foreground hover:text-destructive transition-colors mt-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {/* Materiais por ação — editável mesmo após publicar (BRL-66 / BRL-152) */}
                        <ActionToolsEditor
                          tools={tools[String(fi)]?.[String(ei)] ?? []}
                          onChange={(next) => updateActionTools(fi, ei, next)}
                          companyId={companyId ?? undefined}
                          sessionId={sessionId}
                          faseIndex={fi}
                          actionIndex={ei}
                        />
                      </div>
                    ))}
                    {!isPublished && (
                      <button
                        onClick={() => addExecucao(fi)}
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors pl-4"
                      >
                        <Plus className="w-3 h-3" />
                        Adicionar execucao
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm pl-2">
                    <span className="text-muted-foreground font-medium">Resultado esperado:</span>
                    <EditableText
                      readOnly={isPublished}
                      value={fase.resultado_esperado}
                      onChange={(v) => updateFase(fi, { resultado_esperado: v })}
                    />
                  </div>
                </div>
              ))}

              <div className="space-y-4 border rounded-xl p-5">
                <h3 className="font-semibold text-base">Visao Final</h3>
                {data.visao_final.itens.map((item, i) => (
                  <div key={i} className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm pl-2">
                    <EditableText
                      readOnly={isPublished}
                      value={item.periodo}
                      onChange={(v) => {
                        setData((prev) => {
                          if (!prev) return prev;
                          const itens = [...prev.visao_final.itens];
                          itens[i] = { ...itens[i], periodo: v };
                          return { ...prev, visao_final: { ...prev.visao_final, itens } };
                        });
                      }}
                      rows={1}
                      className="font-medium"
                    />
                    <EditableText
                      readOnly={isPublished}
                      value={item.estrutura}
                      onChange={(v) => {
                        setData((prev) => {
                          if (!prev) return prev;
                          const itens = [...prev.visao_final.itens];
                          itens[i] = { ...itens[i], estrutura: v };
                          return { ...prev, visao_final: { ...prev.visao_final, itens } };
                        });
                      }}
                    />
                  </div>
                ))}
                <div className="pt-2 border-t">
                  <EditableText
                    readOnly={isPublished}
                    value={data.visao_final.frase_final}
                    onChange={(v) =>
                      setData((prev) => prev ? ({
                        ...prev,
                        visao_final: { ...prev.visao_final, frase_final: v },
                      }) : prev)
                    }
                    className="font-medium italic"
                  />
                </div>
              </div>
            </div>}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showUnsavedAlert} onOpenChange={setShowUnsavedAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Alterações não salvas</AlertDialogTitle>
            <AlertDialogDescription>
              Você tem alterações não salvas. Deseja salvar o rascunho antes de sair?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowUnsavedAlert(false);
                setData(JSON.parse(savedRef.current));
                setTools(JSON.parse(toolsSavedRef.current));
                onOpenChange(false);
              }}
            >
              Descartar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setShowUnsavedAlert(false);
                // Só materiais mudaram → salva apenas tools (não reverte aprovação).
                if (reportDirty) await handleSaveDraft();
                else await handleSaveTools();
                onOpenChange(false);
              }}
            >
              Salvar alterações
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
