import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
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
  useCreateModulo,
  useUpdateModulo,
  type AdminModulo,
} from "@/hooks/academia/useAcademiaAdmin";

interface ModuloFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ausente = criar. */
  modulo?: AdminModulo | null;
  /**
   * A disciplina em que o módulo NOVO nasce — a que está selecionada na tela,
   * já que é da coluna dela que o botão "Novo" sai.
   *
   * Só vale na criação. Na edição o módulo já tem a sua, e reenviá-la faria o
   * formulário MOVER o módulo de disciplina sem que ninguém tenha pedido, toda
   * vez que alguém editasse o título com outra disciplina selecionada.
   */
  disciplinaId?: string | null;
}

export function ModuloFormDialog({
  open,
  onOpenChange,
  modulo,
  disciplinaId,
}: ModuloFormDialogProps) {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [pandaFolderId, setPandaFolderId] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  const createModulo = useCreateModulo();
  const updateModulo = useUpdateModulo();
  const saving = createModulo.isPending || updateModulo.isPending;

  useEffect(() => {
    if (!open) return;
    setTitle(modulo?.title ?? "");
    setSubtitle(modulo?.subtitle ?? "");
    setDescription(modulo?.description ?? "");
    setPandaFolderId(modulo?.panda_folder_id ?? "");
    setIsPublished(modulo?.is_published ?? false);
  }, [open, modulo]);

  const handleSave = () => {
    const input = {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      description: description.trim() || null,
      panda_folder_id: pandaFolderId.trim() || null,
      is_published: isPublished,
    };
    const onDone = { onSuccess: () => onOpenChange(false) };
    if (modulo) {
      updateModulo.mutate({ id: modulo.id, ...input }, onDone);
      return;
    }
    // Sem disciplina não dá para criar: a coluna é NOT NULL no banco. Barrar
    // aqui, com o motivo escrito, em vez de deixar o insert voltar com
    // `null value in column "disciplina_id" ... violates not-null constraint`,
    // que é o que a tela mostrava.
    if (!disciplinaId) {
      toast.error("Selecione uma disciplina antes de criar o módulo.");
      return;
    }
    createModulo.mutate({ ...input, disciplina_id: disciplinaId }, onDone);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{modulo ? "Editar módulo" : "Novo módulo"}</DialogTitle>
          <DialogDescription>
            Os módulos aparecem para o aluno na ordem em que estão listados aqui.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="modulo-title">Título</Label>
            <Input
              id="modulo-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Gestão financeira do dia a dia"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="modulo-subtitle">Subtítulo</Label>
            <Input
              id="modulo-subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Opcional"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="modulo-description">Descrição</Label>
            <Textarea
              id="modulo-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="modulo-folder">Pasta no Panda Video</Label>
            <Input
              id="modulo-folder"
              value={pandaFolderId}
              onChange={(e) => setPandaFolderId(e.target.value)}
              placeholder="Opcional — usado pela sincronização automática"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="modulo-published" className="text-sm">
                Publicado
              </Label>
              <p className="text-xs text-muted-foreground">
                Módulo despublicado não aparece para o aluno nem conta na sequência.
              </p>
            </div>
            <Switch id="modulo-published" checked={isPublished} onCheckedChange={setIsPublished} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving || !title.trim()}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {modulo ? "Salvar" : "Criar módulo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
