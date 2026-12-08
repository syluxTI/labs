import { useRef, useState } from "react";
import { Upload, X, Link2, Plus, Trash2, Loader2, FileText, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { captureError } from "@/lib/sentry";
import { toast } from "sonner";
import type { KrFeedbackInput, KrFeedbackAttachment } from "@/hooks/useKrEvidenceReview";

const ACCEPTED_TYPES = [
  "application/pdf",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg",
  "image/png",
  "image/webp",
];

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

interface Props {
  value: KrFeedbackInput;
  onChange: (value: KrFeedbackInput) => void;
  companyId: string;
  sessionId: string;
  krNumber: number;
  actionIndex: number;
  /** Bubble up while a file upload is in flight, so the parent can disable confirm. */
  onUploadingChange?: (uploading: boolean) => void;
  textPlaceholder?: string;
  disabled?: boolean;
}

/**
 * Compositor de feedback do consultor (BRL-145): texto + links + documentos. Os arquivos
 * sobem na hora para o bucket diagnostic-materials (privado, signed URL na exibição) e o
 * valor é totalmente controlado pelo pai. Usado tanto no fluxo de aprovar quanto no de reprovar.
 */
export function KrFeedbackComposer({
  value,
  onChange,
  companyId,
  sessionId,
  krNumber,
  actionIndex,
  onUploadingChange,
  textPlaceholder = "Escreva um feedback para o cliente (opcional)...",
  disabled = false,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [addingLink, setAddingLink] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  const links = value.links ?? [];
  const attachments = value.attachments ?? [];

  const setUploadingState = (v: boolean) => {
    setUploading(v);
    onUploadingChange?.(v);
  };

  const saveLink = () => {
    const title = linkTitle.trim();
    let url = linkUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    onChange({ ...value, links: [...links, { title: title || null, url }] });
    setLinkTitle("");
    setLinkUrl("");
    setAddingLink(false);
  };

  const removeLink = (idx: number) =>
    onChange({ ...value, links: links.filter((_, i) => i !== idx) });

  const removeAttachment = async (idx: number) => {
    const att = attachments[idx];
    onChange({ ...value, attachments: attachments.filter((_, i) => i !== idx) });
    // Best-effort cleanup of the orphaned object; ignore failures.
    if (att?.path) {
      await supabase.storage.from("diagnostic-materials").remove([att.path]);
    }
  };

  const uploadFile = async (file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error("Tipo de arquivo não suportado. Use PDF, Excel, Word, PowerPoint ou imagens.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error("Arquivo muito grande. O limite é 50MB.");
      return;
    }
    setUploadingState(true);
    try {
      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const path = `${companyId}/${sessionId}/kr-feedback/${krNumber}_${actionIndex}/${timestamp}_${safeName}`;
      const { error } = await supabase.storage
        .from("diagnostic-materials")
        .upload(path, file, { cacheControl: "3600", upsert: false });
      if (error) throw error;
      const next: KrFeedbackAttachment = {
        path,
        name: file.name,
        type: file.type,
        size: file.size,
      };
      onChange({ ...value, attachments: [...attachments, next] });
    } catch (err: any) {
      captureError(err, { source: "KrFeedbackComposer", operation: "upload" });
      toast.error(err?.message || "Erro ao enviar arquivo. Tente novamente.");
    } finally {
      setUploadingState(false);
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((f) => void uploadFile(f));
  };

  return (
    <div className="space-y-2">
      <Textarea
        value={value.text ?? ""}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        placeholder={textPlaceholder}
        rows={3}
        disabled={disabled}
        className="text-sm"
      />

      {/* Links já adicionados */}
      {links.map((l, idx) => (
        <div key={idx} className="flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5">
          <Link2 className="w-3.5 h-3.5 text-[#93000E] shrink-0" />
          <div className="min-w-0 flex-1">
            {l.title && <p className="text-xs font-medium truncate">{l.title}</p>}
            <p className="text-[10px] text-muted-foreground truncate">{l.url}</p>
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={() => removeLink(idx)}
              className="p-1 text-muted-foreground hover:text-destructive transition-colors shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}

      {/* Documentos anexados */}
      {attachments.map((a, idx) => (
        <div key={idx} className="flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5">
          <FileText className="w-3.5 h-3.5 text-[#93000E] shrink-0" />
          <p className="text-xs font-medium truncate flex-1">{a.name}</p>
          {!disabled && (
            <button
              type="button"
              onClick={() => void removeAttachment(idx)}
              className="p-1 text-muted-foreground hover:text-destructive transition-colors shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}

      {/* Form de novo link */}
      {addingLink && !disabled && (
        <div className="rounded-md border bg-background px-2.5 py-2 space-y-1.5">
          <Input
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
            placeholder="Título (opcional)"
            className="h-7 text-xs"
          />
          <Input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="URL (https://...)"
            className="h-7 text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                saveLink();
              }
            }}
          />
          <div className="flex justify-end gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-[11px] gap-1"
              onClick={() => {
                setAddingLink(false);
                setLinkTitle("");
                setLinkUrl("");
              }}
            >
              <X className="w-3 h-3" />
              Cancelar
            </Button>
            <Button
              size="sm"
              className="h-6 text-[11px] gap-1"
              disabled={!linkUrl.trim()}
              onClick={saveLink}
            >
              <Check className="w-3 h-3" />
              Adicionar
            </Button>
          </div>
        </div>
      )}

      {/* Dropzone compacta */}
      {!disabled && (
        <div
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            "flex items-center justify-center gap-2 rounded-md border border-dashed px-3 py-2 text-[11px] cursor-pointer transition-colors",
            isDragging ? "border-[#93000E] bg-[#93000E]/5" : "border-border hover:bg-muted/40",
          )}
        >
          {uploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
              <span className="text-muted-foreground">Enviando documento...</span>
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-muted-foreground">Anexar documento (PDF, Office, imagem)</span>
            </>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {/* Botão adicionar link */}
      {!disabled && !addingLink && (
        <button
          type="button"
          onClick={() => setAddingLink(true)}
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-[#93000E] transition-colors"
        >
          <Plus className="w-3 h-3" />
          Adicionar link
        </button>
      )}
    </div>
  );
}
