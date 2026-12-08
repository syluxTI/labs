import { useEffect, useState } from "react";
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
import { useSaveDisciplina, type AdminDisciplina } from "@/hooks/academia/useAcademiaAdmin";

/**
 * Criar e editar disciplina — o nível que reúne módulos.
 *
 * Mesmo formato do `ModuloFormDialog`, de propósito: quem monta o curso mexe
 * nos dois na mesma sessão, e formulários irmãos com layouts diferentes fazem
 * a pessoa reaprender a tela a cada nível.
 */
interface DisciplinaFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ausente = criar. */
  disciplina?: AdminDisciplina | null;
  /** Para a nova entrar no fim da lista. */
  proximaOrdem: number;
}

export function DisciplinaFormDialog({
  open,
  onOpenChange,
  disciplina,
  proximaOrdem,
}: DisciplinaFormDialogProps) {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  const salvar = useSaveDisciplina();

  useEffect(() => {
    if (!open) return;
    setTitle(disciplina?.title ?? "");
    setSubtitle(disciplina?.subtitle ?? "");
    setDescription(disciplina?.description ?? "");
    setIsPublished(disciplina?.is_published ?? false);
  }, [open, disciplina]);

  function handleSave() {
    salvar.mutate(
      {
        id: disciplina?.id,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        description: description.trim() || null,
        is_published: isPublished,
        // Só na criação: editar não pode reposicionar sem querer — a ordem se
        // muda arrastando na lista.
        ...(disciplina ? {} : { sort_order: proximaOrdem }),
      },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{disciplina ? "Editar disciplina" : "Nova disciplina"}</DialogTitle>
          <DialogDescription>
            A disciplina reúne módulos. O aluno só chega na seguinte depois de ser aprovado na
            prova desta.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="disciplina-title">Título</Label>
            <Input
              id="disciplina-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Gestão Financeira"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="disciplina-subtitle">Subtítulo</Label>
            <Input
              id="disciplina-subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Uma linha sobre o que o aluno vai aprender"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="disciplina-description">Descrição</Label>
            <Textarea
              id="disciplina-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="resize-none"
            />
          </div>

          <label className="flex items-center justify-between rounded-lg border border-border p-3">
            <span>
              <span className="block text-sm font-medium">Publicada</span>
              <span className="block text-xs text-muted-foreground">
                Despublicada, ela some da trilha do aluno — inclusive os módulos de dentro.
              </span>
            </span>
            <Switch checked={isPublished} onCheckedChange={setIsPublished} />
          </label>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button disabled={!title.trim() || salvar.isPending} onClick={handleSave}>
            {salvar.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
