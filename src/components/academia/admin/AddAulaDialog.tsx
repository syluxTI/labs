import { useEffect, useMemo, useState } from "react";
import { Library, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_PANDA_WORKSPACE,
  pandaEmbedUrl,
  pandaThumbnailUrl,
  parsePandaInput,
} from "@/lib/panda-video";
import { VideoPickerDialog } from "@/components/admin/VideoPickerDialog";
import type { CatalogoVideo } from "@/hooks/useCourseVideoCatalog";
import { useCreateAula } from "@/hooks/academia/useAcademiaAdmin";

interface AddAulaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moduloId: string;
  moduloTitle: string;
}

export function AddAulaDialog({
  open,
  onOpenChange,
  moduloId,
  moduloTitle,
}: AddAulaDialogProps) {
  const [videoInput, setVideoInput] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("");
  const [durationLoading, setDurationLoading] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Capa do catálogo: vídeo com capa personalizada tem URL própria, e a
  // construída devolveria o frame automático.
  const [thumbEscolhida, setThumbEscolhida] = useState<string | null>(null);

  const createAula = useCreateAula();

  useEffect(() => {
    if (!open) return;
    setVideoInput("");
    setTitle("");
    setDescription("");
    setDuration("");
    setIsPublished(true);
    setThumbEscolhida(null);
  }, [open]);

  const pandaInfo = useMemo(() => parsePandaInput(videoInput), [videoInput]);
  const videoId = pandaInfo?.videoId ?? null;

  // Busca duração e título no Panda assim que o vídeo é reconhecido. A edge
  // function get-panda-video é product-agnostic (proxy puro da API do Panda),
  // então é reusada sem alteração.
  useEffect(() => {
    if (!open || !videoId) {
      setDuration("");
      setDurationLoading(false);
      return;
    }
    let cancelled = false;
    setDurationLoading(true);
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const res = await fetch(
          `${(supabase as any).supabaseUrl}/functions/v1/get-panda-video`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${session?.access_token ?? ""}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ video_id: videoId }),
          },
        );
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
        if (cancelled) return;
        if (data.duration) setDuration(data.duration);
        // Só sugere o título se o admin ainda não digitou nada.
        if (data.title) setTitle((atual) => atual || data.title);
      } catch {
        // Falha silenciosa: os campos seguem editáveis para preencher à mão.
      } finally {
        if (!cancelled) setDurationLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, videoId]);

  const previewThumb = pandaInfo
    ? (thumbEscolhida ?? pandaThumbnailUrl(pandaInfo.videoId, pandaInfo.workspace))
    : null;

  // Escolher do catálogo é o caminho principal; colar a URL continua valendo
  // para o vídeo que ainda não está numa pasta.
  const aplicarVideoDoCatalogo = (v: CatalogoVideo) => {
    // Grava a URL de embed (e não o id cru) para o workspace vir junto.
    setVideoInput(v.embed_url);
    setThumbEscolhida(v.thumbnail_url);
    setTitle((atual) => atual || v.title);
    setDescription((atual) => atual || (v.description ?? ""));
    if (v.duration) setDuration(v.duration);
  };

  const handleSave = () => {
    if (!pandaInfo) {
      toast.error("ID ou URL do vídeo do Panda inválido.");
      return;
    }
    if (!title.trim()) {
      toast.error("Informe o título da aula.");
      return;
    }

    createAula.mutate(
      {
        modulo_id: moduloId,
        title: title.trim(),
        description: description.trim() || null,
        duration: duration.trim() || null,
        panda_video_url: pandaEmbedUrl(pandaInfo.videoId, pandaInfo.workspace),
        panda_video_id: pandaInfo.videoId,
        thumbnail_url: previewThumb,
        is_published: isPublished,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar aula</DialogTitle>
          <DialogDescription>Em «{moduloTitle}»</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="aula-video">Vídeo</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1.5"
                onClick={() => setPickerOpen(true)}
              >
                <Library className="h-3.5 w-3.5" />
                Escolher do Panda/AlpaClass
              </Button>
            </div>
            <Input
              id="aula-video"
              value={videoInput}
              onChange={(e) => {
                setVideoInput(e.target.value);
                setThumbEscolhida(null);
              }}
              placeholder="Ou cole aqui a URL do player / o ID do vídeo"
            />
            {videoInput && !pandaInfo && (
              <p className="text-xs text-destructive">
                Não consegui reconhecer um ID de vídeo nessa entrada.
              </p>
            )}
            {pandaInfo && !pandaInfo.workspaceFromInput && (
              <p className="text-xs text-muted-foreground">
                Workspace não detectado na URL — usando o padrão (
                <code>{DEFAULT_PANDA_WORKSPACE}</code>).
              </p>
            )}
          </div>

          {previewThumb && (
            <img
              src={previewThumb}
              alt="Prévia do vídeo"
              className="aspect-video w-full rounded-lg border border-border object-cover"
            />
          )}

          <div className="space-y-1.5">
            <Label htmlFor="aula-title">Título</Label>
            <Input
              id="aula-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título da aula"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="aula-duration">
              Duração
              {durationLoading && (
                <Loader2 className="ml-2 inline h-3 w-3 animate-spin text-muted-foreground" />
              )}
            </Label>
            <Input
              id="aula-duration"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="Preenchida automaticamente pelo Panda"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="aula-description">Descrição</Label>
            <Textarea
              id="aula-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="aula-published" className="text-sm">
              Publicada
            </Label>
            <Switch id="aula-published" checked={isPublished} onCheckedChange={setIsPublished} />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={createAula.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={createAula.isPending || !pandaInfo || !title.trim()}>
            {createAula.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Adicionar
          </Button>
        </DialogFooter>

        <VideoPickerDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          onEscolher={aplicarVideoDoCatalogo}
        />
      </DialogContent>
    </Dialog>
  );
}
