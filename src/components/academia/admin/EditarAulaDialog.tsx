import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateAula, type AdminAula } from "@/hooks/academia/useAcademiaAdmin";

/**
 * Editar uma aula depois de criada.
 *
 * Até aqui não existia: `AddAulaDialog` escrevia os campos no momento da
 * criação e ninguém mais os tocava. O `useUpdateAula` já estava no repositório
 * — escrito, exportado e SEM NENHUM CHAMADOR. É ele que este diálogo passa a
 * usar; nada de hook novo.
 *
 * O QUE NÃO ESTÁ AQUI, e por quê:
 *
 * - O VÍDEO. Quem troca vídeo hoje apaga e cria de novo.
 * - A CAPA. Tem diálogo próprio, aberto pela miniatura da linha.
 * - O MÓDULO. É o que o botão de mover faz, e ele passa por RPC porque precisa
 *   renumerar a ordem dos dois lados.
 */
export function EditarAulaDialog({
  aula,
  onOpenChange,
}: {
  aula: AdminAula | null;
  onOpenChange: (aberto: boolean) => void;
}) {
  const atualizar = useUpdateAula();
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("");
  const [description, setDescription] = useState("");
  const [isPublished, setIsPublished] = useState(true);

  // Recarrega os campos a cada aula aberta. Sem isto, abrir a segunda aula
  // mostraria os valores da primeira — e salvar sobrescreveria com eles.
  useEffect(() => {
    if (!aula) return;
    setTitle(aula.title);
    setDuration(aula.duration ?? "");
    setDescription(aula.description ?? "");
    setIsPublished(aula.is_published);
  }, [aula]);

  const semTitulo = title.trim().length === 0;

  const salvar = () => {
    if (!aula || semTitulo) return;
    atualizar.mutate(
      {
        id: aula.id,
        title: title.trim(),
        // Vazio vira NULL, e não string vazia: o resto do código testa
        // `duration &&` e `description &&` para decidir se mostra o campo. Com
        // `""` o teste dá falso do mesmo jeito, mas o banco passa a ter duas
        // formas de dizer "não tem", e a primeira consulta que usar
        // `IS NULL` erra.
        duration: duration.trim() || null,
        description: description.trim() || null,
        is_published: isPublished,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={!!aula} onOpenChange={(a) => !atualizar.isPending && onOpenChange(a)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar aula</DialogTitle>
          <DialogDescription>
            O vídeo e a capa não mudam por aqui — a capa tem o botão na miniatura, e
            trocar o vídeo é apagar e criar de novo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="editar-aula-title">Título</Label>
            <Input
              id="editar-aula-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título da aula"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="editar-aula-duration">Duração</Label>
            <Input
              id="editar-aula-duration"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="12:30"
            />
            {/* A duração é texto livre digitado pelo staff, e a trilha do aluno
                escreve "de vídeo" ao lado dela justamente porque "12:30"
                sozinho lê como horário. */}
            <p className="text-xs text-muted-foreground">
              Aparece na trilha como «{duration.trim() || "12:30"} de vídeo».
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="editar-aula-description">Descrição</Label>
            <Textarea
              id="editar-aula-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="resize-none"
              placeholder="O que o aluno vai aprender nesta aula."
            />
            {/* A trilha corta em três linhas (`line-clamp-3`). Não é limite
                rígido: o texto inteiro fica salvo e aparece na tela da aula. */}
            <p className="text-xs text-muted-foreground">
              Na lista da trilha aparecem as três primeiras linhas; a tela da aula
              mostra tudo.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="editar-aula-published" className="text-sm">
              Publicada
            </Label>
            <Switch
              id="editar-aula-published"
              checked={isPublished}
              onCheckedChange={setIsPublished}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={atualizar.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={semTitulo || atualizar.isPending}>
            {atualizar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
