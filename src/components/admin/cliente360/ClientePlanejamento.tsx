import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CheckCircle2, Circle, Calendar, ChevronDown, ChevronRight, Download, ExternalLink, FileText, Loader2, MessageSquareHeart, Check, X, AlertCircle, History, Clock, Pencil } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import type { ImplementationTimeline, FaseImplementacao, KpiEvidence, PlanningProgress, PlanningTools, PlanningActionTool } from "@/types/implementation-timeline";
import { ActionToolsEditor } from "@/components/implementation-timeline/ActionToolsEditor";
import { computeOverallProgress, isKpiCompleted, getKpiEvidence, getEvidenceFiles } from "@/hooks/usePlanejamento";
import { downloadStorageFile, getFreshSignedUrl } from "@/lib/storage-url";
import { useToggleKrNps } from "@/hooks/useToggleKrNps";
import {
  useKrEvidenceReview,
  useKrEvidenceRejections,
  useKrEvidenceFeedback,
  useReviewKrEvidence,
  useDeleteKrFeedback,
  krActionKey,
  type KrEvidenceReview,
  type KrEvidenceRejection,
  type KrEvidenceFeedback,
  type KrEvidenceIdentity,
  type KrFeedbackInput,
} from "@/hooks/useKrEvidenceReview";
import { KrFeedbackComposer } from "@/components/planejamento/KrFeedbackComposer";
import { KrFeedbackThread } from "@/components/planejamento/KrFeedbackThread";
import { SkeletonRows } from "@/components/shared/Skeletons";

// ── File preview helper ──────────────────────────────────────

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "svg"]);

function getFileExt(name: string): string {
  return (name.split(".").pop() || "").toLowerCase();
}

/** Render de um único arquivo de prova (preview de imagem/PDF + download). */
function EvidenceFileItem({ url, name }: { url: string; name: string }) {
  const fileName = name || "arquivo";
  const ext = getFileExt(fileName);
  const isImage = IMAGE_EXTS.has(ext);
  const isPdf = ext === "pdf";

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const loadPreview = async () => {
    if (signedUrl || loading || !url) return;
    setLoading(true);
    const fresh = await getFreshSignedUrl(url);
    if (fresh) setSignedUrl(fresh);
    else setError(true);
    setLoading(false);
  };

  // Auto-load image previews
  if (isImage && !signedUrl && !loading && !error) {
    loadPreview();
  }

  return (
    <div className="space-y-1.5">
      {/* Image preview */}
      {isImage && (
        loading ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Carregando preview...
          </div>
        ) : signedUrl ? (
          <a href={signedUrl} target="_blank" rel="noopener noreferrer">
            <img
              src={signedUrl}
              alt={fileName}
              className="rounded-md border max-h-48 max-w-xs object-contain cursor-pointer hover:opacity-90 transition-opacity"
            />
          </a>
        ) : null
      )}

      {/* Action buttons */}
      <div className="flex items-center gap-3 flex-wrap">
        {isPdf && (
          <button
            type="button"
            className="flex items-center gap-1 text-xs text-[#93000E] hover:underline"
            onClick={async () => {
              const fresh = signedUrl || await getFreshSignedUrl(url);
              if (fresh) window.open(fresh, "_blank");
            }}
          >
            <ExternalLink className="h-3 w-3" />
            Abrir PDF
          </button>
        )}
        <button
          type="button"
          className="flex items-center gap-1 text-xs text-[#93000E] hover:underline"
          onClick={() => downloadStorageFile(url)}
        >
          <Download className="h-3 w-3" />
          {fileName}
        </button>
      </div>
    </div>
  );
}

/** Lista todos os arquivos de prova da evidência (1..N), retrocompatível (BRL-152). */
function EvidenceFile({ evidence }: { evidence: KpiEvidence }) {
  const files = getEvidenceFiles(evidence);
  if (files.length === 0) return null;
  return (
    <div className="mt-2 space-y-2">
      {files.length > 1 && (
        <p className="text-[10px] font-medium text-muted-foreground">{files.length} anexos</p>
      )}
      {files.map((f, i) => (
        <EvidenceFileItem key={`${f.url}-${i}`} url={f.url} name={f.name} />
      ))}
    </div>
  );
}

// ── KR NPS unlock row ────────────────────────────────────────

interface NpsSessionInfo {
  id: string;
  kr_number: number;
  nps_unlocked: boolean;
  nps_unlocked_at: string | null;
  nps_response_at: string | null;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function KrNpsUnlockRow({
  companyId,
  session,
  krNumber,
  label,
}: {
  companyId: string;
  session: NpsSessionInfo | undefined;
  krNumber: number;
  label: string;
}) {
  const toggle = useToggleKrNps(companyId);

  const isUnlocked = !!session?.nps_unlocked;
  const responded = !!session?.nps_response_at;

  let statusText: string;
  if (responded && isUnlocked) {
    statusText = `${label}: respondida em ${formatShortDate(session!.nps_response_at)}`;
  } else if (responded) {
    statusText = `${label}: respondida em ${formatShortDate(session!.nps_response_at)} (bloqueada)`;
  } else if (isUnlocked) {
    statusText = `${label}: liberada em ${formatShortDate(session!.nps_unlocked_at)} — aguardando resposta`;
  } else {
    statusText = `${label}: não liberada`;
  }

  const StatusIcon = responded ? CheckCircle2 : MessageSquareHeart;
  const statusColor = responded
    ? "text-emerald-700"
    : isUnlocked
      ? "text-[#93000E]"
      : "text-muted-foreground";

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2">
      <span className={`flex items-center gap-2 text-xs ${statusColor}`}>
        <StatusIcon className="h-3.5 w-3.5" />
        {statusText}
      </span>
      <Button
        size="sm"
        className={
          isUnlocked
            ? "h-7 text-xs gap-1.5 bg-muted text-foreground hover:bg-muted/80"
            : "h-7 text-xs gap-1.5 bg-[#93000E] text-white hover:bg-[#93000E]/90"
        }
        disabled={toggle.isPending}
        onClick={async () => {
          try {
            await toggle.mutateAsync({
              companyId,
              kr_number: krNumber,
              sessionId: session?.id ?? null,
              unlock: !isUnlocked,
            });
            toast.success(
              isUnlocked
                ? "NPS bloqueada — o cliente não conseguirá responder."
                : "NPS liberada — o cliente verá no próximo acesso."
            );
          } catch {
            toast.error(isUnlocked ? "Erro ao bloquear NPS" : "Erro ao liberar NPS");
          }
        }}
      >
        {toggle.isPending ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <MessageSquareHeart className="h-3 w-3" />
        )}
        {isUnlocked ? "Bloquear NPS" : "Liberar NPS"}
      </Button>
    </div>
  );
}

// ── Consultant evidence review controls ──────────────────────

function formatRejectionDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

const REVIEW_STATUS_META: Record<string, { label: string; className: string }> = {
  submitted: { label: "Em avaliação", className: "bg-amber-500/15 text-amber-700 border-amber-500/30" },
  approved: { label: "Aprovada", className: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
  rejected: { label: "Reprovada", className: "bg-destructive/15 text-destructive border-destructive/30" },
};

/**
 * Per-action approve/reject controls for the consultant, plus the rejection history
 * so they can compare what the client resubmitted against what was rejected before.
 * Mirrors the CORE Fase 5 review flow (ReviewEvidencePanel / RejectionHistoryDialog).
 */
const EMPTY_FEEDBACK: KrFeedbackInput = { text: "", links: [], attachments: [] };

function EvidenceReviewControls({
  review,
  rejections,
  feedbacks,
  sessionId,
  completed,
  identity,
  readOnly = false,
}: {
  review: KrEvidenceReview | undefined;
  rejections: KrEvidenceRejection[] | undefined;
  feedbacks: KrEvidenceFeedback[] | undefined;
  sessionId: string;
  completed: boolean;
  identity: KrEvidenceIdentity;
  /** Past/future KRs: show status read-only, no approve/reject (avoids re-blocking the client). */
  readOnly?: boolean;
}) {
  const reviewMut = useReviewKrEvidence(sessionId);
  const deleteMut = useDeleteKrFeedback(sessionId);
  const [mode, setMode] = useState<null | "approve" | "reject">(null);
  const [feedback, setFeedback] = useState<KrFeedbackInput>(EMPTY_FEEDBACK);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Client hasn't completed this action yet — nothing to validate.
  if (!completed) return null;
  // Not the current KR and never reviewed → nothing meaningful to show here.
  if (readOnly && !review && !(feedbacks?.length)) return null;

  // A completed action with no review row (legacy / pre-feature) is treated as pending.
  const status = review?.evidence_status ?? "submitted";
  const meta = REVIEW_STATUS_META[status];
  const hasHistory = (rejections?.length ?? 0) > 0;

  const closeComposer = () => {
    setMode(null);
    setFeedback(EMPTY_FEEDBACK);
    setUploading(false);
    setEditing(false);
  };

  const approve = async () => {
    try {
      await reviewMut.mutateAsync({ reviewId: review?.id ?? null, identity, decision: "approved", feedback });
      toast.success("Evidência aprovada.");
      closeComposer();
    } catch {
      toast.error("Erro ao aprovar evidência.");
    }
  };

  const reject = async () => {
    if (!feedback.text?.trim()) {
      toast.error("Descreva o que precisa ser ajustado.");
      return;
    }
    try {
      await reviewMut.mutateAsync({
        reviewId: review?.id ?? null,
        identity,
        decision: "rejected",
        reason: feedback.text,
        feedback,
      });
      toast.success("Evidência reprovada — o cliente foi avisado para reenviar.");
      closeComposer();
    } catch {
      toast.error("Erro ao reprovar evidência.");
    }
  };

  const deleteFeedback = async (id: string) => {
    try {
      await deleteMut.mutateAsync(id);
      toast.success("Feedback removido.");
    } catch {
      toast.error("Erro ao remover feedback.");
    }
  };

  return (
    <div className="mt-3 rounded-md border bg-muted/20 px-3 py-2.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Badge variant="outline" className={`text-[10px] gap-1 ${meta?.className ?? ""}`}>
          {status === "approved" ? <Check className="h-3 w-3" /> : status === "rejected" ? <AlertCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
          {meta?.label ?? status}
        </Badge>
        {hasHistory && (
          <button
            type="button"
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={() => setShowHistory((v) => !v)}
          >
            <History className="h-3 w-3" />
            {rejections!.length} reprova{rejections!.length > 1 ? "ções" : "ção"} anterior{rejections!.length > 1 ? "es" : ""}
          </button>
        )}
      </div>

      {/* Current rejection reason (still pending resubmission) */}
      {status === "rejected" && review?.evidence_rejection_reason && (
        <p className="text-xs text-muted-foreground border-l-2 border-destructive/40 pl-2.5">
          {review.evidence_rejection_reason}
        </p>
      )}

      {/* Re-submission: surface the last rejection inline so the consultant compares the evolution */}
      {status === "submitted" && hasHistory && (
        <div className="rounded-md border border-destructive/20 bg-destructive/5 px-2.5 py-1.5 text-xs">
          <p className="text-destructive font-medium flex items-center gap-1">
            <History className="h-3 w-3" /> Reenviado após reprovação
          </p>
          <p className="text-muted-foreground mt-0.5">
            <span className="font-medium">Motivo anterior:</span> {rejections![0].rejection_reason}
          </p>
          {rejections![0].evidence_note && (
            <p className="text-muted-foreground/80 mt-0.5 italic">
              Antes: {rejections![0].evidence_note}
            </p>
          )}
        </div>
      )}

      {/* Rejection history snapshots */}
      {showHistory && hasHistory && (
        <div className="space-y-2 rounded-md border border-border bg-background px-2.5 py-2">
          {rejections!.map((r) => (
            <div key={r.id} className="text-xs">
              <div className="flex items-center gap-1.5 text-destructive font-medium">
                <X className="h-3 w-3" />
                Reprovada em {formatRejectionDate(r.rejected_at)}
              </div>
              <p className="text-muted-foreground mt-0.5">{r.rejection_reason}</p>
              {r.evidence_note && (
                <p className="text-muted-foreground/80 mt-1 italic border-l-2 border-border pl-2">
                  Enviado na época: {r.evidence_note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Feedback thread (consultant ↔ client) for this action */}
      <KrFeedbackThread
        feedbacks={feedbacks}
        onDelete={readOnly ? undefined : deleteFeedback}
        deletingId={deleteMut.isPending ? (deleteMut.variables as string) : null}
      />

      {/* Action buttons — hidden on past/future KRs (read-only) */}
      {readOnly ? (
        <p className="text-[11px] text-muted-foreground">
          KR anterior — somente leitura. A validação fica disponível na KR atual do cliente.
        </p>
      ) : mode ? (
        <div className="space-y-2">
          <KrFeedbackComposer
            value={feedback}
            onChange={setFeedback}
            companyId={identity.companyId}
            sessionId={sessionId}
            krNumber={identity.krNumber}
            actionIndex={identity.actionIndex}
            onUploadingChange={setUploading}
            textPlaceholder={
              mode === "reject"
                ? "Explique o que o cliente precisa ajustar (obrigatório)..."
                : "Feedback para o cliente (opcional). Você pode anexar links e documentos."
            }
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={closeComposer}>
              Cancelar
            </Button>
            {mode === "approve" ? (
              <Button
                size="sm"
                className="h-7 text-xs gap-1 bg-emerald-600 text-white hover:bg-emerald-600/90"
                disabled={reviewMut.isPending || uploading}
                onClick={approve}
              >
                {reviewMut.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                Confirmar aprovação
              </Button>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                className="h-7 text-xs gap-1"
                disabled={reviewMut.isPending || uploading}
                onClick={reject}
              >
                {reviewMut.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
                Confirmar reprovação
              </Button>
            )}
          </div>
        </div>
      ) : (status === "approved" || status === "rejected") && !editing ? (
        // Already decided — let the consultant reopen to change the decision / add feedback.
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          onClick={() => setEditing(true)}
        >
          <Pencil className="h-3 w-3" />
          Editar avaliação
        </Button>
      ) : (
        <div className="flex items-center gap-2">
          <Button size="sm" className="h-7 text-xs gap-1 bg-emerald-600 text-white hover:bg-emerald-600/90" onClick={() => setMode("approve")}>
            <Check className="h-3 w-3" />
            {status === "approved" ? "Reaprovar" : "Aprovar"}
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1 border-destructive/40 text-destructive hover:bg-destructive/5" onClick={() => setMode("reject")}>
            <X className="h-3 w-3" />
            {status === "rejected" ? "Reprovar novamente" : "Reprovar"}
          </Button>
          {editing && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────

interface Props {
  companyId: string;
}

export function ClientePlanejamento({ companyId }: Props) {
  const [expandedPhases, setExpandedPhases] = useState<Set<number>>(new Set());

  const togglePhase = (index: number) => {
    setExpandedPhases(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const { data: npsSessions } = useQuery({
    queryKey: ["consulting-sessions-with-nps", companyId],
    queryFn: async (): Promise<NpsSessionInfo[]> => {
      const { data: sessions, error } = await supabase
        .from("consulting_sessions")
        .select("id, kr_number, nps_unlocked, nps_unlocked_at")
        .eq("company_id", companyId)
        .eq("session_type", "followup")
        .not("kr_number", "is", null);
      if (error) throw error;
      const rows = (sessions || []).filter((s) => s.kr_number != null);
      const ids = rows.map((s) => s.id);
      const responses: Record<string, string> = {};
      if (ids.length > 0) {
        const { data: surveys } = await supabase
          .schema('vanguard')
          .from("nps_surveys" as any)
          .select("consulting_session_id, created_at")
          .in("consulting_session_id", ids);
        for (const s of surveys || []) {
          const sid = (s as any).consulting_session_id as string;
          const ts = (s as any).created_at as string;
          if (!responses[sid] || ts < responses[sid]) responses[sid] = ts;
        }
      }
      return rows.map((s) => ({
        id: s.id,
        kr_number: s.kr_number as number,
        nps_unlocked: !!(s as any).nps_unlocked,
        nps_unlocked_at: (s as any).nps_unlocked_at ?? null,
        nps_response_at: responses[s.id] ?? null,
      }));
    },
    enabled: !!companyId,
  });

  const sessionByKr = (n: number): NpsSessionInfo | undefined =>
    npsSessions?.find((s) => s.kr_number === n);

  const { data, isLoading } = useQuery({
    queryKey: ["planejamento-360", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("id, implementation_timeline, planning_progress, implementation_timeline_tools")
        .eq("company_id", companyId)
        .eq("session_type", "devolutiva")
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as { id: string; implementation_timeline: ImplementationTimeline | null; planning_progress: PlanningProgress | null; implementation_timeline_tools: PlanningTools | null } | null;
    },
    enabled: !!companyId,
  });

  const sessionId = data?.id;
  const { data: reviewMap } = useKrEvidenceReview(sessionId);
  const { data: rejectionsMap } = useKrEvidenceRejections(sessionId);
  const { data: feedbackMap } = useKrEvidenceFeedback(sessionId);

  // Materiais por ação editáveis na própria aba (BRL-152): o consultor adiciona vídeos da
  // trilha, links e documentos a qualquer momento, mesmo depois do cronograma publicado.
  // Cada add/remove persiste o JSON inteiro em consulting_sessions.implementation_timeline_tools.
  const queryClient = useQueryClient();
  const [toolsState, setToolsState] = useState<PlanningTools>({});
  useEffect(() => {
    setToolsState(data?.implementation_timeline_tools || {});
  }, [data?.implementation_timeline_tools]);

  const saveTools = useMutation({
    mutationFn: async (next: PlanningTools) => {
      if (!sessionId) return;
      const { error } = await supabase
        .from("consulting_sessions")
        .update({ implementation_timeline_tools: next } as any)
        .eq("id", sessionId);
      if (error) throw error;
    },
    onError: () => toast.error("Erro ao salvar materiais."),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["planejamento-360", companyId] }),
  });

  const updateActionTools = (fi: number, ai: number, nextTools: PlanningActionTool[]) => {
    setToolsState((prev) => {
      const faseKey = String(fi);
      const faseTools = { ...(prev[faseKey] ?? {}) };
      if (nextTools.length === 0) delete faseTools[String(ai)];
      else faseTools[String(ai)] = nextTools;
      const next = { ...prev, [faseKey]: faseTools };
      saveTools.mutate(next);
      return next;
    });
  };

  // The consultant may only validate the KR the client is *currently* on. Touching a
  // past KR (e.g. rejecting an already-approved action) could re-block the client on
  // later KRs, so past/future KRs are read-only. The current KR comes from journey_status
  // (action_plan_krN_doing / meeting_krN_*), which is the single source of truth.
  const { data: companyRow } = useQuery({
    queryKey: ["company-journey-status", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("journey_status")
        .eq("id", companyId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });
  const currentKrMatch = (companyRow?.journey_status as string | undefined)?.match(/kr(\d)/);
  const currentKr = currentKrMatch ? parseInt(currentKrMatch[1], 10) : null;

  if (isLoading) {
    return (
      <Card>
        <CardHeader><CardTitle>Planejamento</CardTitle></CardHeader>
        <CardContent><SkeletonRows rows={3} rowClassName="h-16" /></CardContent>
      </Card>
    );
  }

  const timeline = data?.implementation_timeline;
  const fases: FaseImplementacao[] = timeline?.report?.fases ?? [];
  const progress: PlanningProgress = data?.planning_progress || {};
  const overall = fases.length > 0 ? computeOverallProgress(fases, progress) : 0;

  // Actions the client has completed that still need the consultant's decision —
  // restricted to the client's current KR (see currentKr note above). A completed
  // action with no review row yet (legacy/pre-feature) counts as pending.
  const pendingItems = fases.flatMap((fase, fi) => {
    if (currentKr === null || fi + 1 !== currentKr) return [];
    const phaseProgress = progress[String(fi)] || [];
    return fase.execucoes
      .map((action, ai) => {
        const entry = phaseProgress[ai];
        const completed = isKpiCompleted(entry);
        const review = reviewMap?.[krActionKey(fi + 1, ai)];
        const status = review?.evidence_status ?? (completed ? "submitted" : null);
        if (!completed || status !== "submitted") return null;
        return { fi, ai, fase, action, evidence: getKpiEvidence(entry), review };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  });
  const pendingCount = pendingItems.length;

  if (fases.length === 0) {
    return (
      <Card>
        <CardHeader><CardTitle>Planejamento</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground text-center py-8">
            Nenhum cronograma de implementação disponível
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CardTitle>Planejamento</CardTitle>
            {pendingCount > 0 && (
              <Badge className="gap-1 bg-amber-500/15 text-amber-700 border-amber-500/30">
                <Clock className="h-3 w-3" />
                {pendingCount} aguardando validação
              </Badge>
            )}
          </div>
          <span className="text-sm font-medium text-muted-foreground">{overall}% completo</span>
        </div>
        {/* Overall progress bar */}
        <div className="h-2.5 rounded-full bg-muted overflow-hidden mt-2">
          <div
            className="h-full rounded-full bg-[#93000E] transition-all"
            style={{ width: `${overall}%` }}
          />
        </div>
      </CardHeader>

      <CardContent className="space-y-8">
        {/* Validation queue — everything pending across all KRs, no need to open each */}
        {pendingItems.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-semibold text-amber-800">
                {pendingCount} {pendingCount === 1 ? "evidência aguardando" : "evidências aguardando"} sua validação
              </h3>
            </div>
            <div className="space-y-2.5">
              {pendingItems.map((item) => (
                <div key={`${item.fi}:${item.ai}`} className="rounded-md border bg-background px-3 py-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="text-[10px] shrink-0">KR {item.fase.fase}</Badge>
                    <span className="text-sm font-medium">{item.action}</span>
                  </div>
                  {item.evidence?.description && (
                    <p className="mt-1.5 text-xs text-muted-foreground border-l-2 border-[#93000E]/30 pl-2.5">
                      {item.evidence.description}
                    </p>
                  )}
                  {item.evidence?.file_url ? (
                    <EvidenceFile evidence={item.evidence} />
                  ) : (
                    <span className="mt-1 text-xs text-muted-foreground flex items-center gap-1">
                      <FileText className="h-3 w-3" /> Sem comprovação
                    </span>
                  )}
                  <EvidenceReviewControls
                    review={item.review}
                    rejections={rejectionsMap?.[krActionKey(item.fi + 1, item.ai)]}
                    feedbacks={feedbackMap?.[krActionKey(item.fi + 1, item.ai)]}
                    sessionId={sessionId!}
                    completed
                    identity={{
                      companyId,
                      sessionId: sessionId!,
                      krNumber: item.fi + 1,
                      actionIndex: item.ai,
                      actionTitle: item.action,
                      evidenceNote: item.evidence?.description ?? null,
                      evidenceFileUrl: item.evidence?.file_url ?? null,
                      evidenceFileName: item.evidence?.file_name ?? null,
                      evidenceSubmittedAt: item.evidence?.completed_at ?? null,
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {fases.map((fase, fi) => {
          const phaseProgress = progress[String(fi)] || [];
          const doneCount = phaseProgress.filter(e => isKpiCompleted(e)).length;
          const totalCount = fase.execucoes.length;
          const phasePct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

          const isExpanded = expandedPhases.has(fi);

          return (
            <section key={fi} className="border rounded-lg overflow-hidden">
              {/* Phase header — clickable toggle */}
              <button
                onClick={() => togglePhase(fi)}
                className="w-full flex items-center justify-between gap-4 p-3 bg-muted/30 hover:bg-muted/50 transition-colors text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold truncate">KR {fase.fase} — {fase.nome}</h3>
                    <p className="text-xs text-muted-foreground truncate">{fase.periodo} &middot; {fase.objetivo}</p>
                  </div>
                </div>
                <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">{doneCount}/{totalCount}</span>
              </button>

              {/* Phase progress bar */}
              <div className="h-1.5 bg-muted overflow-hidden">
                <div
                  className="h-full bg-[#93000E]/70 transition-all"
                  style={{ width: `${phasePct}%` }}
                />
              </div>

              {/* NPS unlock row */}
              <div className="border-t border-border bg-muted/10">
                <KrNpsUnlockRow
                  companyId={companyId}
                  session={sessionByKr(fase.fase)}
                  krNumber={fase.fase}
                  label="NPS do KR"
                />
              </div>

              {/* Collapsible actions list */}
              {isExpanded && (
                <div className="p-3 space-y-3">
                  <ul className="space-y-2">
                    {fase.execucoes.map((action, ai) => {
                      const entry = phaseProgress[ai];
                      const completed = isKpiCompleted(entry);
                      const evidence = getKpiEvidence(entry);
                      return (
                        <li key={ai} className={`rounded-lg border px-4 py-3 ${completed ? "border-[#686868]/15 bg-[#686868]/5" : ""}`}>
                          <div className="flex items-start gap-2.5">
                            {completed ? (
                              <CheckCircle2 className="h-4 w-4 text-[#93000E] mt-1 shrink-0" />
                            ) : (
                              <Circle className="h-4 w-4 text-muted-foreground/40 mt-1 shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-3">
                                <span className={`text-base ${completed ? "text-foreground" : "text-muted-foreground"}`}>
                                  {action}
                                </span>
                                {completed && evidence?.completed_at && (
                                  <span className="text-sm text-muted-foreground shrink-0 flex items-center gap-1 mt-0.5">
                                    <Calendar className="h-3.5 w-3.5" />
                                    {new Date(evidence.completed_at).toLocaleDateString("pt-BR")}
                                  </span>
                                )}
                              </div>

                              {completed && evidence?.description && (
                                <p className="mt-3 text-base text-muted-foreground leading-relaxed border-l-2 border-[#93000E]/30 pl-4">
                                  {evidence.description}
                                </p>
                              )}

                              {completed && evidence && (
                                <div className="mt-3">
                                  {evidence.file_url ? (
                                    <EvidenceFile evidence={evidence} />
                                  ) : (
                                    <span className="text-sm text-foreground flex items-center gap-1">
                                      <FileText className="h-3.5 w-3.5" />
                                      Sem comprovação
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Materiais por ação — editável aqui mesmo (vídeos da trilha, links, documentos) (BRL-66 / BRL-152) */}
                              <div className="ml-7 mt-2 space-y-1">
                                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                                  Materiais (vídeos / links / documentos)
                                </p>
                                <ActionToolsEditor
                                  tools={toolsState[String(fi)]?.[String(ai)] ?? []}
                                  onChange={(next) => updateActionTools(fi, ai, next)}
                                  companyId={companyId}
                                  sessionId={sessionId}
                                  faseIndex={fi}
                                  actionIndex={ai}
                                />
                              </div>

                              {/* Consultant approve/reject + rejection history */}
                              {sessionId && completed && (
                                <EvidenceReviewControls
                                  review={reviewMap?.[krActionKey(fi + 1, ai)]}
                                  rejections={rejectionsMap?.[krActionKey(fi + 1, ai)]}
                                  feedbacks={feedbackMap?.[krActionKey(fi + 1, ai)]}
                                  sessionId={sessionId}
                                  completed={completed}
                                  readOnly={currentKr === null || fi + 1 !== currentKr}
                                  identity={{
                                    companyId,
                                    sessionId,
                                    krNumber: fi + 1,
                                    actionIndex: ai,
                                    actionTitle: action,
                                    evidenceNote: evidence?.description ?? null,
                                    evidenceFileUrl: evidence?.file_url ?? null,
                                    evidenceFileName: evidence?.file_name ?? null,
                                    evidenceSubmittedAt: evidence?.completed_at ?? null,
                                  }}
                                />
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Expected result */}
                  <p className="text-xs text-muted-foreground italic">
                    Resultado esperado: {fase.resultado_esperado}
                  </p>
                </div>
              )}
            </section>
          );
        })}

        {/* Reunião Final NPS */}
        <section className="border rounded-lg overflow-hidden">
          <div className="flex items-center justify-between gap-4 p-3 bg-muted/30">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold truncate">Reunião Final</h3>
              <p className="text-xs text-muted-foreground truncate">
                Pesquisa de satisfação após a reunião final de fechamento do ciclo.
              </p>
            </div>
          </div>
          <KrNpsUnlockRow
            companyId={companyId}
            session={sessionByKr(6)}
            krNumber={6}
            label="NPS da Reunião Final"
          />
        </section>
      </CardContent>
    </Card>
  );
}
