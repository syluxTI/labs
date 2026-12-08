import { useState } from "react";
import { pdf } from "@react-pdf/renderer";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  CheckCircle2,
  Eye,
  Download,
  AlertCircle,
  Sparkles,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useSessionAtas,
  useGenerateAta,
  sessionAtasKey,
  type SessionAtaRow,
} from "@/hooks/useSessionAtas";
import { getAtaFilename, getMeetingLabel, type MeetingAta } from "@/lib/meeting-ata";
import { MeetingAtaPdf } from "./MeetingAtaPdf";
import { AtaReviewDialog } from "./AtaReviewDialog";
import { SkeletonRows } from "@/components/shared/Skeletons";

interface AtasReuniaoSectionProps {
  companyId: string | null | undefined;
  companyName: string;
  /** true for read-only viewers (e.g. CS) — hides generate/approve actions. */
  readOnly?: boolean;
  enabled?: boolean;
}

/**
 * Lista das reuniões da empresa com suas ATAs. O consultor gera, revisa/edita,
 * aprova e reabre cada ATA. Uma vez aprovada, o cliente passa a poder baixá-la
 * no card correspondente em /vanguard/consultorias.
 */
export function AtasReuniaoSection({
  companyId,
  companyName,
  readOnly = false,
  enabled = true,
}: AtasReuniaoSectionProps) {
  const { data: rows, isLoading } = useSessionAtas(companyId, enabled);
  const generateAta = useGenerateAta();
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  const [reviewSessionId, setReviewSessionId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const canEdit = !readOnly;

  // Derive the open row from live query data (not a snapshot) so that approve /
  // reopen / save — which invalidate this query — immediately reflect in the
  // open dialog. With a snapshot the dialog kept showing the stale status, so
  // "Reabrir para edição" toasted success but the document stayed read-only.
  const reviewSession = reviewSessionId
    ? (rows?.find((r) => r.id === reviewSessionId) ?? null)
    : null;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: sessionAtasKey(companyId) });

  const handleGenerate = async (sessionId: string) => {
    setGeneratingId(sessionId);
    try {
      await generateAta.mutateAsync(sessionId);
      toast.success("ATA gerada — revise e aprove");
      invalidate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao gerar ATA");
    } finally {
      setGeneratingId(null);
    }
  };

  const handleApprove = async (row: SessionAtaRow) => {
    const { error } = await supabase
      .from("consulting_sessions")
      .update({
        ata_status: "approved",
        ata_approved_at: new Date().toISOString(),
        ata_approved_by: user?.id || null,
      } as any)
      .eq("id", row.id);
    if (error) {
      toast.error("Erro ao aprovar ATA");
    } else {
      toast.success("ATA aprovada — disponível para o cliente");
      invalidate();
    }
  };

  const handleDownload = async (row: SessionAtaRow) => {
    if (!row.ata) return;
    const label = getMeetingLabel(row.session_type, row.kr_number);
    try {
      const blob = await pdf(
        <MeetingAtaPdf
          companyName={companyName}
          meetingDate={row.session_date}
          meetingLabel={label}
          ata={row.ata as MeetingAta}
        />,
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = getAtaFilename(companyName, label, row.session_date);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Erro ao gerar PDF da ATA");
    }
  };

  if (isLoading) {
    return (
      <SkeletonRows rows={2} rowClassName="h-14" className="py-2" label="Carregando ATAs" />
    );
  }

  if (!rows || rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma reunião registrada.</p>;
  }

  return (
    <div className="space-y-2">
      {rows.map((row) => {
        const label = getMeetingLabel(row.session_type, row.kr_number);
        const hasTranscript = row.transcript_status === "ready";
        const hasAta = !!row.ata;
        const status = row.ata_status;

        return (
          <div
            key={row.id}
            className="flex items-center gap-2 p-3 rounded-lg border bg-card flex-wrap"
          >
            <FileText className="h-4 w-4 text-[#93000E] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{label}</p>
              <p className="text-xs text-muted-foreground">
                {row.session_date.split("-").reverse().join("/")}
              </p>
            </div>

            {/* Status + ações por estado */}
            {status === "generating" ? (
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Gerando...
              </span>
            ) : status === "failed" ? (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1 text-sm text-red-600">
                  <AlertCircle className="h-3.5 w-3.5" /> Falhou
                </span>
                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={() => handleGenerate(row.id)}
                    disabled={generatingId === row.id}
                  >
                    <Sparkles className="h-3 w-3" /> Tentar novamente
                  </Button>
                )}
              </div>
            ) : hasAta && (status === "draft" || status === "approved") ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge
                  className={
                    status === "approved"
                      ? "text-[10px] bg-emerald-100 text-emerald-700 border-emerald-200"
                      : "text-[10px] bg-[#93000E]/15 text-[#93000E] border-[#93000E]/30"
                  }
                >
                  {status === "approved" ? "Aprovada" : "Rascunho"}
                </Badge>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1 px-2"
                  onClick={() => setReviewSessionId(row.id)}
                >
                  <Eye className="h-3 w-3" />
                  <span className="hidden sm:inline">
                    {canEdit && status === "draft" ? "Revisar" : "Visualizar"}
                  </span>
                </Button>
                {canEdit && status === "draft" && (
                  <Button
                    size="sm"
                    className="h-7 text-xs gap-1 px-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => handleApprove(row)}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span className="hidden sm:inline">Aprovar</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1 px-2"
                  onClick={() => handleDownload(row)}
                >
                  <Download className="h-3 w-3" />
                  <span className="hidden sm:inline">PDF</span>
                </Button>
              </div>
            ) : canEdit && hasTranscript ? (
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1.5"
                onClick={() => handleGenerate(row.id)}
                disabled={generatingId === row.id}
              >
                {generatingId === row.id ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                Gerar ATA
              </Button>
            ) : (
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                Sem transcrição
              </Badge>
            )}
          </div>
        );
      })}

      {reviewSession && reviewSession.ata && (
        <AtaReviewDialog
          open={!!reviewSession}
          onOpenChange={(o) => !o && setReviewSessionId(null)}
          sessionId={reviewSession.id}
          companyId={companyId}
          companyName={companyName}
          meetingLabel={getMeetingLabel(reviewSession.session_type, reviewSession.kr_number)}
          meetingDate={reviewSession.session_date}
          ata={reviewSession.ata as MeetingAta}
          status={reviewSession.ata_status}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}
