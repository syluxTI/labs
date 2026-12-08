import { useState } from "react";
import { motion } from "framer-motion";
import { Upload, X, FileText, Loader2, Check, AlertCircle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { captureError } from "@/lib/sentry";
import { toast } from "sonner";
import type { KpiEvidence, EvidenceFileRef } from "@/types/implementation-timeline";

interface KpiEvidenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kpiName: string;
  sessionId: string;
  companyId: string;
  faseIndex: number;
  actionIndex: number;
  onSubmit: (evidence: KpiEvidence) => void;
}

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
const MAX_FILES = 10;

export function KpiEvidenceDialog({
  open,
  onOpenChange,
  kpiName,
  sessionId,
  companyId,
  faseIndex,
  actionIndex,
  onSubmit,
}: KpiEvidenceDialogProps) {
  const [description, setDescription] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const resetState = () => {
    setDescription("");
    setSelectedFiles([]);
    setUploading(false);
    setUploadProgress(0);
    setError(null);
  };

  const handleClose = () => {
    if (!uploading) {
      resetState();
      onOpenChange(false);
    }
  };

  const validateFile = (file: File): string | null => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return "Tipo de arquivo não suportado. Use PDF, Excel, Word, PowerPoint ou imagens.";
    }
    if (file.size > MAX_FILE_SIZE) {
      return "Arquivo muito grande. O limite é 50MB.";
    }
    return null;
  };

  const addFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;
    setError(null);
    setSelectedFiles((prev) => {
      const next = [...prev];
      for (const file of list) {
        if (next.length >= MAX_FILES) {
          setError(`Você pode anexar no máximo ${MAX_FILES} arquivos.`);
          break;
        }
        const validationError = validateFile(file);
        if (validationError) {
          setError(validationError);
          continue;
        }
        // Evita duplicatas óbvias (mesmo nome + tamanho).
        if (next.some((f) => f.name === file.name && f.size === file.size)) continue;
        next.push(file);
      }
      return next;
    });
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) addFiles(e.target.files);
    e.target.value = "";
  };

  const handleSubmit = async () => {
    if (!description.trim()) {
      setError("Descreva a evidência realizada.");
      return;
    }

    setUploading(true);
    setUploadProgress(10);
    setError(null);

    try {
      const files: EvidenceFileRef[] = [];
      const timestamp = Date.now();

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
        const filePath = `${companyId}/${sessionId}/planning-evidence/${faseIndex}_${actionIndex}/${timestamp}_${i}_${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("diagnostic-materials")
          .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) throw uploadError;

        files.push({ url: filePath, name: file.name });
        setUploadProgress(20 + Math.round(((i + 1) / selectedFiles.length) * 70));
      }

      setUploadProgress(100);

      const evidence: KpiEvidence = {
        completed: true,
        description: description.trim(),
        files: files.length > 0 ? files : undefined,
        // Retrocompat: primeiro arquivo nos campos singulares (mirror em kr_evidence_review).
        file_url: files[0]?.url,
        file_name: files[0]?.name,
        completed_at: new Date().toISOString(),
      };

      onSubmit(evidence);
      toast.success("Evidência registrada com sucesso!");
      handleClose();
    } catch (err: any) {
      captureError(err, { source: "KpiEvidenceDialog", operation: "upload" });
      setError(err.message || "Erro ao enviar arquivo. Tente novamente.");
      setUploading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="sm:max-w-xl"
        onInteractOutside={(e) => {
          // Prevent Radix from blocking native file dialog
          if ((e.target as HTMLElement)?.closest?.('input[type="file"]')) {
            e.preventDefault();
          }
        }}
        onFocusOutside={(e) => {
          // Allow focus to move to native file picker
          e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Check className="w-5 h-5 text-[#93000E]" />
            Registrar Evidência
          </DialogTitle>
          <DialogDescription className="text-sm">
            {kpiName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Warning */}
          <div className="flex items-start gap-2 p-3 bg-[#93000E]/10 border border-[#93000E]/20 rounded-lg">
            <Info className="w-4 h-4 text-[#93000E] mt-0.5 shrink-0" />
            <p className="text-sm text-[#b8001a]">
              Confirme apenas ações efetivamente realizadas — esta marcação é definitiva e não poderá ser desfeita. As evidências registradas serão acompanhadas pelo nosso time e integradas ao processo de consultoria.
            </p>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="evidence-desc" className="text-sm font-semibold">
              Descrição da execução *
            </Label>
            <Textarea
              id="evidence-desc"
              placeholder="Descreva o que foi realizado para concluir esta ação..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={6}
              disabled={uploading}
            />
          </div>

          {/* File upload */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">
              Comprovantes (opcional) — até {MAX_FILES} arquivos
            </Label>

            {/* Lista de arquivos selecionados */}
            {selectedFiles.length > 0 && (
              <div className="space-y-1.5">
                {selectedFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${file.size}-${idx}`}
                    className="flex items-center gap-2 rounded-md border bg-[#93000E]/5 border-[#93000E]/20 px-2.5 py-1.5"
                  >
                    <FileText className="w-4 h-4 text-[#93000E] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate">{file.name}</p>
                      <p className="text-[10px] text-muted-foreground">{formatFileSize(file.size)}</p>
                    </div>
                    {!uploading && (
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="p-1 text-muted-foreground hover:text-destructive transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Dropzone para adicionar (mais) arquivos */}
            {selectedFiles.length < MAX_FILES && (
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                className={cn(
                  "relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
                  isDragging
                    ? "border-[#93000E] bg-[#93000E]/5"
                    : "border-border hover:border-[#93000E]/50 hover:bg-muted/50"
                )}
              >
                {/* Invisible file input covering the entire drop zone */}
                <input
                  type="file"
                  multiple
                  accept={ACCEPTED_TYPES.join(",")}
                  onChange={handleInputChange}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
                <div className="space-y-1 pointer-events-none">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#93000E]/10">
                    <Upload className="w-5 h-5 text-[#93000E]" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {selectedFiles.length > 0 ? "Adicionar mais arquivos" : "Arraste ou clique para enviar"}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    PDF, Excel, Word, imagens (máx. 50MB cada) · {selectedFiles.length}/{MAX_FILES}
                  </p>
                </div>

                {uploading && (
                  <div className="absolute inset-0 bg-background/80 backdrop-blur-sm rounded-xl flex flex-col items-center justify-center z-30">
                    <Loader2 className="w-6 h-6 text-[#93000E] animate-spin mb-2" />
                    <p className="text-sm font-medium">Enviando...</p>
                    <div className="w-32 h-1.5 bg-secondary rounded-full mt-2 overflow-hidden">
                      <motion.div
                        className="h-full bg-[#93000E] rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
              <AlertCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={handleClose} disabled={uploading}>
              Cancelar
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={!description.trim() || uploading}
              className="gap-2 bg-[#93000E] hover:bg-[#b8001a] text-white"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  Confirmar
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
