import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlayCircle, Link2, Plus, Trash2, X, Check, FileText, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { captureError } from "@/lib/sentry";
import type { PlanningActionTool } from "@/types/implementation-timeline";
import { TrilhaAulaPicker } from "./TrilhaAulaPicker";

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
  tools: PlanningActionTool[];
  onChange: (tools: PlanningActionTool[]) => void;
  readOnly?: boolean;
  /** Necessários para o upload de documento (BRL-152). Sem eles, só vídeo + link. */
  companyId?: string;
  sessionId?: string;
  faseIndex?: number;
  actionIndex?: number;
}

/**
 * Editor das ferramentas/materiais de uma ação do cronograma (BRL-66 / BRL-152). O consultor
 * pode anexar vídeo-aulas da trilha (picker), links/exemplos externos e documentos (upload).
 * Opcional por ação.
 */
export function ActionToolsEditor({
  tools,
  onChange,
  readOnly = false,
  companyId,
  sessionId,
  faseIndex,
  actionIndex,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addingLink, setAddingLink] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkDesc, setLinkDesc] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUpload = !!companyId && !!sessionId;

  const add = (tool: PlanningActionTool) => onChange([...tools, tool]);
  const remove = (idx: number) => onChange(tools.filter((_, i) => i !== idx));

  const uploadDocumento = async (file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error("Tipo de arquivo não suportado. Use PDF, Excel, Word, PowerPoint ou imagens.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error("Arquivo muito grande. O limite é 50MB.");
      return;
    }
    setUploading(true);
    try {
      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const path = `${companyId}/${sessionId}/planning-tools/${faseIndex ?? 0}_${actionIndex ?? 0}/${timestamp}_${safeName}`;
      const { error } = await supabase.storage
        .from("diagnostic-materials")
        .upload(path, file, { cacheControl: "3600", upsert: false });
      if (error) throw error;
      add({ tipo: "documento", title: file.name, path, file_type: file.type, file_size: file.size });
    } catch (err: any) {
      captureError(err, { source: "ActionToolsEditor", operation: "uploadDocumento" });
      toast.error(err?.message || "Erro ao enviar documento.");
    } finally {
      setUploading(false);
    }
  };

  const saveLink = () => {
    const title = linkTitle.trim();
    const url = linkUrl.trim();
    if (!title || !url) return;
    add({ tipo: "link", title, url, description: linkDesc.trim() || undefined });
    setLinkTitle("");
    setLinkUrl("");
    setLinkDesc("");
    setAddingLink(false);
  };

  return (
    <div className="mt-1.5 pl-4 space-y-1.5">
      {/* Lista de materiais anexados */}
      {tools.map((t, idx) => (
        <div
          key={idx}
          className="flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5"
        >
          {t.tipo === "trilha_aula" ? (
            <PlayCircle className="w-3.5 h-3.5 text-[#93000E] shrink-0" />
          ) : t.tipo === "documento" ? (
            <FileText className="w-3.5 h-3.5 text-[#93000E] shrink-0" />
          ) : (
            <Link2 className="w-3.5 h-3.5 text-[#93000E] shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium truncate">{t.title}</p>
            {t.tipo === "link" && t.url && (
              <p className="text-[10px] text-muted-foreground truncate">{t.url}</p>
            )}
            {t.tipo === "trilha_aula" && (
              <p className="text-[10px] text-muted-foreground">Vídeo-aula da trilha</p>
            )}
            {t.tipo === "documento" && (
              <p className="text-[10px] text-muted-foreground">Documento</p>
            )}
          </div>
          {!readOnly && (
            <button
              onClick={() => remove(idx)}
              className="p-1 text-muted-foreground hover:text-destructive transition-colors shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}

      {/* Form de novo link */}
      {addingLink && !readOnly && (
        <div className="rounded-md border bg-background px-2.5 py-2 space-y-1.5">
          <Input
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
            placeholder="Título (ex: Exemplo de pipeline)"
            className="h-7 text-xs"
          />
          <Input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="URL (https://...)"
            className="h-7 text-xs"
          />
          <Input
            value={linkDesc}
            onChange={(e) => setLinkDesc(e.target.value)}
            placeholder="Descrição (opcional)"
            className="h-7 text-xs"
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
                setLinkDesc("");
              }}
            >
              <X className="w-3 h-3" />
              Cancelar
            </Button>
            <Button
              size="sm"
              className="h-6 text-[11px] gap-1"
              disabled={!linkTitle.trim() || !linkUrl.trim()}
              onClick={saveLink}
            >
              <Check className="w-3 h-3" />
              Adicionar
            </Button>
          </div>
        </div>
      )}

      {/* Botões de ação */}
      {!readOnly && !addingLink && (
        <div className="flex flex-wrap items-center gap-3 pt-0.5">
          <button
            onClick={() => setPickerOpen(true)}
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-[#93000E] transition-colors"
          >
            <PlayCircle className="w-3 h-3" />
            Adicionar vídeo da trilha
          </button>
          <button
            onClick={() => setAddingLink(true)}
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-[#93000E] transition-colors"
          >
            <Plus className="w-3 h-3" />
            Adicionar link/exemplo
          </button>
          {canUpload && (
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-[#93000E] transition-colors disabled:opacity-60"
            >
              {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
              {uploading ? "Enviando..." : "Adicionar documento"}
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadDocumento(file);
              e.target.value = "";
            }}
          />
        </div>
      )}

      <TrilhaAulaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(a) =>
          add({
            tipo: "trilha_aula",
            title: a.title,
            aula_id: a.aula_id,
            panda_video_url: a.panda_video_url,
          })
        }
      />
    </div>
  );
}
