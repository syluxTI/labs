import { useState, useEffect, useRef, useCallback } from "react";
import { pdf } from "@react-pdf/renderer";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Loader2,
  Save,
  CheckCircle2,
  Download,
  CircleDot,
  Unlock,
  Plus,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { captureError } from "@/lib/sentry";
import { computeReportDiff } from "@/lib/report-diff";
import { useAuthContext } from "@/contexts/AuthContext";
import { MeetingAtaPdf } from "./MeetingAtaPdf";
import { getAtaFilename, type MeetingAta } from "@/lib/meeting-ata";
import { sessionAtasKey } from "@/hooks/useSessionAtas";

interface AtaReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  companyId: string | null | undefined;
  companyName: string;
  meetingLabel: string;
  meetingDate: string;
  ata: MeetingAta;
  status?: string | null;
  /** false for read-only viewers (e.g. CS). Defaults to true (consultant/admin). */
  canEdit?: boolean;
}

/** Normalizes an ATA payload into editable, always-present fields. */
function normalizeAta(ata: MeetingAta): MeetingAta {
  return {
    ...ata,
    participants: Array.isArray(ata.participants) ? ata.participants : [],
    summary: ata.summary ?? "",
    next_steps: Array.isArray(ata.next_steps) ? ata.next_steps : [],
  };
}

export function AtaReviewDialog({
  open,
  onOpenChange,
  sessionId,
  companyId,
  companyName,
  meetingLabel,
  meetingDate,
  ata: incomingAta,
  status: currentStatus,
  canEdit = true,
}: AtaReviewDialogProps) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [ata, setAta] = useState<MeetingAta>(() => normalizeAta(incomingAta));
  const savedRef = useRef<string>(JSON.stringify(normalizeAta(incomingAta)));
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [showUnsavedAlert, setShowUnsavedAlert] = useState(false);
  const [showReopenAlert, setShowReopenAlert] = useState(false);

  const isApproved = currentStatus === "approved";
  // Approved ATAs are visible to the client and locked. The consultant reopens
  // (→ draft) to edit again. CS viewers can never edit.
  const editable = canEdit && !isApproved;

  useEffect(() => {
    const incoming = JSON.stringify(normalizeAta(incomingAta));
    if (incoming !== savedRef.current) {
      setAta(normalizeAta(incomingAta));
      savedRef.current = incoming;
    }
  }, [incomingAta]);

  // Snapshot the original AI output on first open (mirrors ai_insights_original).
  useEffect(() => {
    if (!open || !sessionId || !canEdit) return;
    (async () => {
      try {
        const { data } = await supabase
          .from("consulting_sessions")
          .select("ata_original")
          .eq("id", sessionId)
          .single();
        if (!(data as any)?.ata_original) {
          await supabase
            .from("consulting_sessions")
            .update({ ata_original: incomingAta } as any)
            .eq("id", sessionId);
        }
      } catch {
        /* non-blocking */
      }
    })();
  }, [open, sessionId, canEdit]);

  const isDirty = JSON.stringify(ata) !== savedRef.current;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isDirty) {
      setShowUnsavedAlert(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: sessionAtasKey(companyId) });
  };

  const buildAta = (approved: boolean): MeetingAta & Record<string, any> => {
    const next: MeetingAta & Record<string, any> = { ...ata };
    if (approved) {
      next.approved_at = new Date().toISOString();
      next.approved_by = user?.id || null;
    }
    return next;
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const blob = await pdf(
        <MeetingAtaPdf
          companyName={companyName}
          meetingDate={meetingDate}
          meetingLabel={meetingLabel}
          ata={ata}
        />,
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = getAtaFilename(companyName, meetingLabel, meetingDate);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      captureError(err, { source: "AtaReviewDialog", operation: "downloadPdf" });
      toast.error("Erro ao gerar PDF da ATA");
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({ ata: buildAta(false) as any, ata_status: "draft" } as any)
        .eq("id", sessionId);
      if (error) throw error;
      savedRef.current = JSON.stringify(ata);
      toast.success("Rascunho da ATA salvo");
      invalidate();
    } catch (err) {
      captureError(err, { source: "AtaReviewDialog", operation: "saveDraft" });
      toast.error("Erro ao salvar rascunho");
    } finally {
      setSaving(false);
    }
  };

  const saveAtaDiff = useCallback(
    async (original: any, edited: any) => {
      try {
        const diff = computeReportDiff(original, edited);
        if (diff.length === 0) return;
        await (supabase as any).schema('vanguard').from("report_diffs").insert({
          session_id: sessionId,
          report_type: "ata",
          original,
          edited,
          diff,
          change_count: diff.length,
          approved_by: user?.id || null,
          company_id: companyId || null,
        });
      } catch (err) {
        console.warn("[AtaDiff] Failed to save diff:", err);
      }
    },
    [sessionId, companyId, user?.id],
  );

  const handleApprove = async () => {
    setApproving(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({
          ata: buildAta(true) as any,
          ata_status: "approved",
          ata_approved_at: new Date().toISOString(),
          ata_approved_by: user?.id || null,
        } as any)
        .eq("id", sessionId);
      if (error) throw error;

      // Diff between original AI output and consultant edits (non-blocking).
      const { data: origRow } = await supabase
        .from("consulting_sessions")
        .select("ata_original")
        .eq("id", sessionId)
        .single();
      const original = (origRow as any)?.ata_original;
      if (original) saveAtaDiff(original, ata);

      savedRef.current = JSON.stringify(ata);
      toast.success("ATA aprovada — disponível para o cliente");
      onOpenChange(false);
      invalidate();
    } catch (err) {
      captureError(err, { source: "AtaReviewDialog", operation: "approve" });
      toast.error("Erro ao aprovar ATA");
    } finally {
      setApproving(false);
    }
  };

  const handleReopen = async () => {
    setReopening(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({
          ata_status: "draft",
          ata_approved_at: null,
          ata_approved_by: null,
        } as any)
        .eq("id", sessionId);
      if (error) throw error;
      toast.success("ATA reaberta para edição — não visível ao cliente");
      setShowReopenAlert(false);
      invalidate();
    } catch (err) {
      captureError(err, { source: "AtaReviewDialog", operation: "reopen" });
      toast.error("Erro ao reabrir ATA");
    } finally {
      setReopening(false);
    }
  };

  // ── Editing helpers ────────────────────────────────────────
  const setParticipants = (raw: string) =>
    setAta((prev) => ({
      ...prev,
      participants: raw.split("\n").map((p) => p.trim()).filter(Boolean),
    }));

  const setStep = (i: number, field: "atividade" | "data", value: string) =>
    setAta((prev) => {
      const next_steps = [...prev.next_steps];
      next_steps[i] = { ...next_steps[i], [field]: field === "data" ? value || null : value };
      return { ...prev, next_steps };
    });

  const addStep = () =>
    setAta((prev) => ({ ...prev, next_steps: [...prev.next_steps, { atividade: "", data: null }] }));

  const removeStep = (i: number) =>
    setAta((prev) => ({ ...prev, next_steps: prev.next_steps.filter((_, idx) => idx !== i) }));

  const statusBadge = isApproved ? (
    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
      <CheckCircle2 className="w-3 h-3 mr-1" />
      Aprovada — disponível ao cliente
    </Badge>
  ) : (
    <Badge className="bg-[#93000E]/10 text-[#93000E] border-[#93000E]/20">
      <CircleDot className="w-3 h-3 mr-1" />
      Rascunho — pendente de aprovação
    </Badge>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-3xl w-full max-h-[92vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 py-3 border-b shrink-0">
            <div className="flex items-center justify-between gap-3 pr-8 flex-wrap">
              <div className="flex items-center gap-3 flex-wrap">
                <div>
                  <DialogTitle className="text-lg">ATA — {meetingLabel}</DialogTitle>
                  <DialogDescription className="text-sm text-muted-foreground">
                    {companyName}
                  </DialogDescription>
                </div>
                {statusBadge}
                {isDirty && (
                  <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200 text-[10px]">
                    Rascunho não salvo
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                {editable && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSaveDraft}
                    disabled={saving || approving || !isDirty}
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Salvar Rascunho
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={handleDownloadPdf} disabled={downloading}>
                  {downloading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Download className="w-4 h-4 mr-2" />}
                  Baixar PDF
                </Button>
                {editable && (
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
                {canEdit && isApproved && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowReopenAlert(true)}
                    disabled={reopening}
                    className="border-amber-300 text-amber-700 hover:bg-amber-50"
                  >
                    {reopening ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Unlock className="w-4 h-4 mr-2" />}
                    Reabrir para edição
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-6">
            {/* Participantes */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#93000E] uppercase tracking-wider">
                Participantes
              </Label>
              {editable ? (
                <Textarea
                  value={ata.participants.join("\n")}
                  onChange={(e) => setParticipants(e.target.value)}
                  placeholder="Um participante por linha"
                  className="min-h-[80px]"
                />
              ) : ata.participants.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {ata.participants.map((p, i) => (
                    <Badge key={`${p}-${i}`} variant="secondary" className="text-xs">
                      {p}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhum participante registrado.</p>
              )}
            </div>

            {/* Resumo */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#93000E] uppercase tracking-wider">
                Resumo da reunião
              </Label>
              {editable ? (
                <Textarea
                  value={ata.summary}
                  onChange={(e) => setAta((prev) => ({ ...prev, summary: e.target.value }))}
                  className="min-h-[160px]"
                />
              ) : (
                <p className="text-sm whitespace-pre-wrap text-foreground/90">
                  {ata.summary?.trim() || "Resumo não disponível."}
                </p>
              )}
            </div>

            {/* Próximas atividades */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-[#93000E] uppercase tracking-wider">
                  Próximas atividades / Passos
                </Label>
                {editable && (
                  <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={addStep}>
                    <Plus className="h-3 w-3" /> Adicionar
                  </Button>
                )}
              </div>
              {ata.next_steps.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sem atividades pendentes identificadas.</p>
              ) : (
                <div className="space-y-2">
                  {ata.next_steps.map((step, i) => (
                    <div key={i} className="flex items-start gap-2">
                      {editable ? (
                        <>
                          <Textarea
                            value={step.atividade}
                            onChange={(e) => setStep(i, "atividade", e.target.value)}
                            placeholder="Ação concreta para o cliente"
                            className="min-h-[40px] flex-1"
                          />
                          <Input
                            type="date"
                            value={step.data ?? ""}
                            onChange={(e) => setStep(i, "data", e.target.value)}
                            className="w-[150px] shrink-0"
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() => removeStep(i)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <div className="flex items-start justify-between gap-3 w-full rounded-md border p-2.5">
                          <span className="text-sm text-foreground">{step.atividade}</span>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {step.data || "—"}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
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
                setAta(JSON.parse(savedRef.current));
                onOpenChange(false);
              }}
            >
              Descartar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setShowUnsavedAlert(false);
                await handleSaveDraft();
                onOpenChange(false);
              }}
            >
              Salvar Rascunho
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showReopenAlert} onOpenChange={setShowReopenAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reabrir ATA para edição?</AlertDialogTitle>
            <AlertDialogDescription>
              A ATA deixará de ficar disponível para o cliente até ser aprovada novamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reopening}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleReopen} disabled={reopening}>
              {reopening ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Reabrir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
