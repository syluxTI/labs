import { useState } from "react";
import { MessageSquare, ExternalLink, Download, Check, AlertCircle, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getFreshSignedUrl, downloadStorageFile } from "@/lib/storage-url";
import type { KrEvidenceFeedback, KrFeedbackAttachment } from "@/hooks/useKrEvidenceReview";

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "gif", "webp", "svg"]);

function getFileExt(name: string): string {
  return (name.split(".").pop() || "").toLowerCase();
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

const DECISION_META: Record<string, { label: string; className: string; Icon: typeof Check }> = {
  approved: { label: "Aprovou", className: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30", Icon: Check },
  rejected: { label: "Pediu ajustes", className: "bg-destructive/15 text-destructive border-destructive/30", Icon: AlertCircle },
};

function FeedbackAttachment({ att }: { att: KrFeedbackAttachment }) {
  const ext = getFileExt(att.name);
  const isImage = IMAGE_EXTS.has(ext);
  const isPdf = ext === "pdf";

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const loadPreview = async () => {
    if (signedUrl || loading || !att.path) return;
    setLoading(true);
    const url = await getFreshSignedUrl(att.path);
    if (url) setSignedUrl(url);
    else setError(true);
    setLoading(false);
  };

  // Auto-load image previews.
  if (isImage && !signedUrl && !loading && !error) {
    loadPreview();
  }

  return (
    <div className="space-y-1.5">
      {isImage &&
        (loading ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Carregando preview...
          </div>
        ) : signedUrl ? (
          <a href={signedUrl} target="_blank" rel="noopener noreferrer">
            <img
              src={signedUrl}
              alt={att.name}
              className="rounded-md border max-h-40 max-w-xs object-contain cursor-pointer hover:opacity-90 transition-opacity"
            />
          </a>
        ) : null)}

      <div className="flex items-center gap-3 flex-wrap">
        {isPdf && (
          <button
            type="button"
            className="flex items-center gap-1 text-xs text-[#93000E] hover:underline"
            onClick={async () => {
              const url = signedUrl || (await getFreshSignedUrl(att.path));
              if (url) window.open(url, "_blank");
            }}
          >
            <ExternalLink className="h-3 w-3" />
            Abrir PDF
          </button>
        )}
        <button
          type="button"
          className="flex items-center gap-1 text-xs text-[#93000E] hover:underline"
          onClick={() => downloadStorageFile(att.path)}
        >
          <Download className="h-3 w-3" />
          {att.name}
        </button>
      </div>
    </div>
  );
}

interface Props {
  feedbacks: KrEvidenceFeedback[] | undefined;
  /** When set, shows a delete affordance per feedback authored by this user (consultant view). */
  onDelete?: (feedbackId: string) => void;
  deletingId?: string | null;
}

/**
 * Thread de feedback do consultor numa ação de KR (BRL-145): texto + links + documentos,
 * mais recente primeiro. Reutilizado pela visão do consultor (Cliente 360) e do cliente.
 */
export function KrFeedbackThread({ feedbacks, onDelete, deletingId }: Props) {
  if (!feedbacks || feedbacks.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
        <MessageSquare className="h-3 w-3" />
        Feedback do consultor
      </p>
      {feedbacks.map((fb) => {
        const meta = fb.decision ? DECISION_META[fb.decision] : null;
        return (
          <div key={fb.id} className="rounded-md border bg-background px-3 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {meta && (
                  <Badge variant="outline" className={`text-[10px] gap-1 ${meta.className}`}>
                    <meta.Icon className="h-3 w-3" />
                    {meta.label}
                  </Badge>
                )}
                <span className="text-[10px] text-muted-foreground">{formatDate(fb.created_at)}</span>
              </div>
              {onDelete && (
                <button
                  type="button"
                  className="p-0.5 text-muted-foreground hover:text-destructive transition-colors"
                  onClick={() => onDelete(fb.id)}
                  disabled={deletingId === fb.id}
                  title="Remover feedback"
                >
                  {deletingId === fb.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </div>

            {fb.feedback_text && (
              <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap">{fb.feedback_text}</p>
            )}

            {fb.links?.length > 0 && (
              <div className="space-y-1">
                {fb.links.map((l, i) => (
                  <a
                    key={i}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-[#93000E] hover:underline w-fit"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    {l.title || l.url}
                  </a>
                ))}
              </div>
            )}

            {fb.attachments?.length > 0 && (
              <div className="space-y-2 pt-0.5">
                {fb.attachments.map((a, i) => (
                  <FeedbackAttachment key={i} att={a} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
