import { useEffect, useState } from "react";
import { EyeOff, Library, Loader2, Pencil, Plus, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { SortableList } from "./SortableList";
import { VideoPickerDialog } from "@/components/admin/VideoPickerDialog";
import type { CatalogoVideo } from "@/hooks/useCourseVideoCatalog";
import {
  DEFAULT_PANDA_WORKSPACE,
  pandaEmbedUrl,
  pandaThumbnailUrl,
  parsePandaInput,
} from "@/lib/panda-video";
import {
  useBoasVindasPassos,
  useDeletePasso,
  useReorderPassos,
  useSavePasso,
  type BoasVindasPasso,
} from "@/hooks/academia/useAcademiaBoasVindas";
import { SkeletonRows } from "@/components/shared/Skeletons";

export function BoasVindasPanel() {
  const { data: passos, isLoading } = useBoasVindasPassos();
  const reorder = useReorderPassos();
  const deletePasso = useDeletePasso();

  const [formOpen, setFormOpen] = useState(false);
  const [emEdicao, setEmEdicao] = useState<BoasVindasPasso | null>(null);
  const [paraExcluir, setParaExcluir] = useState<BoasVindasPasso | null>(null);

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Boas-vindas</h2>
          <p className="text-xs text-muted-foreground">
            Vídeos de apresentação. O aluno assiste em ordem e confirma cada um antes de seguir
            para o diagnóstico.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 gap-1.5"
          onClick={() => {
            setEmEdicao(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Novo passo
        </Button>
      </div>

      {isLoading ? (
        <SkeletonRows rows={3} rowClassName="h-14" />
      ) : !passos?.length ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Nenhum passo criado. Sem isso, o aluno não consegue sair das boas-vindas.
        </p>
      ) : (
        <SortableList
          items={passos}
          onReorder={(ids) => reorder.mutate(ids)}
          className="space-y-2"
          renderItem={(passo, handle) => (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-background p-2">
              {handle}
              {passo.thumbnail_url ? (
                <img
                  src={passo.thumbnail_url}
                  alt=""
                  className="h-10 w-16 shrink-0 rounded object-cover"
                />
              ) : (
                <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded bg-muted">
                  <Video className="h-4 w-4 text-muted-foreground" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{passo.title}</span>
                  {!passo.is_published && (
                    <EyeOff className="h-3 w-3 shrink-0 text-muted-foreground" />
                  )}
                </span>
                {passo.subtitle && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {passo.subtitle}
                  </span>
                )}
              </span>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                aria-label={`Editar ${passo.title}`}
                onClick={() => {
                  setEmEdicao(passo);
                  setFormOpen(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive"
                aria-label={`Excluir ${passo.title}`}
                onClick={() => setParaExcluir(passo)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        />
      )}

      <PassoFormDialog open={formOpen} onOpenChange={setFormOpen} passo={emEdicao} />

      <AlertDialog open={!!paraExcluir} onOpenChange={(o) => !o && setParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{paraExcluir?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Se algum aluno já confirmou este passo, ele não pode ser apagado — nesse caso,
              despublique-o.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (paraExcluir) deletePasso.mutate(paraExcluir.id);
                setParaExcluir(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function PassoFormDialog({
  open,
  onOpenChange,
  passo,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  passo: BoasVindasPasso | null;
}) {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [body, setBody] = useState("");
  const [videoInput, setVideoInput] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  /**
   * Capa vinda do catálogo. O vídeo com capa personalizada tem URL própria; a
   * construída (`pandaThumbnailUrl`) devolveria o frame automático, que não é o
   * que o admin subiu no Panda.
   */
  const [thumbEscolhida, setThumbEscolhida] = useState<string | null>(null);
  /**
   * O que o último vídeo escolhido preencheu sozinho. Serve para decidir se
   * pode sobrescrever: se o campo ainda é exatamente o que veio do catálogo, o
   * admin não o tocou e trocar o vídeo deve trocar o texto junto. Se ele
   * digitou por cima, o que ele escreveu vence.
   */
  const [autoPreenchido, setAutoPreenchido] = useState<{ title: string; body: string } | null>(
    null,
  );
  const savePasso = useSavePasso();

  useEffect(() => {
    if (!open) return;
    setTitle(passo?.title ?? "");
    setSubtitle(passo?.subtitle ?? "");
    setBody(passo?.body ?? "");
    setVideoInput(passo?.panda_video_id ?? passo?.panda_video_url ?? "");
    setIsPublished(passo?.is_published ?? true);
    setThumbEscolhida(passo?.thumbnail_url ?? null);
    setAutoPreenchido(null);
  }, [open, passo]);

  const pandaInfo = parsePandaInput(videoInput);

  const aplicarVideoDoCatalogo = (v: CatalogoVideo) => {
    // Grava a URL de embed (e não o id cru) para o workspace vir junto: vídeo
    // fora do workspace padrão tocaria da conta errada se só o id fosse salvo.
    setVideoInput(v.embed_url);
    setThumbEscolhida(v.thumbnail_url);

    const novoTitulo = v.title;
    const novoBody = v.description ?? "";
    setTitle((atual) => (!atual.trim() || atual === autoPreenchido?.title ? novoTitulo : atual));
    setBody((atual) => (!atual.trim() || atual === autoPreenchido?.body ? novoBody : atual));
    setAutoPreenchido({ title: novoTitulo, body: novoBody });
  };

  const previewThumb = pandaInfo
    ? (thumbEscolhida ?? pandaThumbnailUrl(pandaInfo.videoId, pandaInfo.workspace))
    : null;

  const handleSave = () => {
    if (!title.trim()) {
      toast.error("Informe o título do passo.");
      return;
    }
    if (!pandaInfo) {
      toast.error("ID ou URL do vídeo do Panda inválido.");
      return;
    }
    savePasso.mutate(
      {
        id: passo?.id,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        body: body.trim() || null,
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
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{passo ? "Editar passo" : "Novo passo"}</DialogTitle>
          <DialogDescription>
            O aluno vê estes passos na ordem da lista, um liberando o próximo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bv-title">Título</Label>
            <Input
              id="bv-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Palavra do CEO"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bv-subtitle">Subtítulo</Label>
            <Input
              id="bv-subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Opcional"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="bv-video">Vídeo</Label>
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
              id="bv-video"
              value={videoInput}
              onChange={(e) => {
                setVideoInput(e.target.value);
                // Digitou um vídeo à mão: a capa do catálogo não vale mais.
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
                Workspace não detectado — usando o padrão (<code>{DEFAULT_PANDA_WORKSPACE}</code>).
              </p>
            )}
          </div>

          {previewThumb && (
            <img
              src={previewThumb}
              alt="Prévia"
              className="aspect-video w-full rounded-lg border border-border object-cover"
            />
          )}

          <div className="space-y-1.5">
            <Label htmlFor="bv-body">Descrição (texto abaixo do vídeo)</Label>
            <Textarea
              id="bv-body"
              rows={4}
              className="resize-none"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="bv-published" className="text-sm">
                Publicado
              </Label>
              <p className="text-xs text-muted-foreground">
                Passo despublicado não aparece e não conta para liberar o diagnóstico.
              </p>
            </div>
            <Switch id="bv-published" checked={isPublished} onCheckedChange={setIsPublished} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={savePasso.isPending}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={savePasso.isPending}>
            {savePasso.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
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
