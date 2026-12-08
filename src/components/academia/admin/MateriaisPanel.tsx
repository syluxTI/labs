import { useEffect, useRef, useState } from "react";
import { Download, EyeOff, FileText, Loader2, Lock, Plus, Trash2, Upload } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { SortableList } from "./SortableList";
import { downloadCourseMaterial } from "@/lib/storage-course-materials";
import {
  ACADEMIA_MATERIALS_BUCKET,
  MATERIAL_KIND_LABELS,
  useDeleteMaterial,
  useReorderMateriais,
  useUpdateMaterial,
  useUploadMaterial,
  type Material,
  type MaterialKind,
} from "@/hooks/academia/useAcademiaMateriais";

/** Teto do bucket. Livro didático é grande; por isso 100 MB e não os 50 do Vanguard. */
const TAMANHO_MAXIMO = 100 * 1024 * 1024;

interface Props {
  moduloId: string;
  /** Null = materiais do módulo; preenchido = materiais daquela aula. */
  aulaId: string | null;
  /** Já filtrados para este escopo pelo chamador. */
  materiais: Material[];
  titulo: string;
  descricao: string;
}

function tamanhoLegivel(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function MateriaisPanel({ moduloId, aulaId, materiais, titulo, descricao }: Props) {
  const reorder = useReorderMateriais();
  const update = useUpdateMaterial();
  const deleteMaterial = useDeleteMaterial();
  const [formOpen, setFormOpen] = useState(false);
  const [paraExcluir, setParaExcluir] = useState<Material | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);

  const baixar = async (m: Material) => {
    setBaixando(m.id);
    const ok = await downloadCourseMaterial(m.file_path, m.file_name, ACADEMIA_MATERIALS_BUCKET);
    setBaixando(null);
    if (!ok) toast.error("Não consegui gerar o link do arquivo.");
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{titulo}</h3>
          <p className="text-xs text-muted-foreground">{descricao}</p>
        </div>
        <Button size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={() => setFormOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Material
        </Button>
      </div>

      {materiais.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Nenhum material aqui ainda.
        </p>
      ) : (
        <SortableList
          items={materiais}
          onReorder={(ids) => reorder.mutate(ids)}
          className="space-y-2"
          renderItem={(m, handle) => (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-background p-2">
              {handle}
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{m.title}</span>
                  {!m.is_published && <EyeOff className="h-3 w-3 shrink-0 text-muted-foreground" />}
                  {/* O gabarito é invisível para o aluno pela RLS da tabela E
                      pela policy do bucket. O cadeado é o lembrete disso. */}
                  {m.kind === "gabarito" && (
                    <Lock className="h-3 w-3 shrink-0 text-amber-600" aria-label="Só admin" />
                  )}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {MATERIAL_KIND_LABELS[m.kind]} · {m.file_name}
                  {m.file_size ? ` · ${tamanhoLegivel(m.file_size)}` : ""}
                </span>
              </span>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                aria-label={`Baixar ${m.title}`}
                disabled={baixando === m.id}
                onClick={() => baixar(m)}
              >
                {baixando === m.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
              </Button>
              <Switch
                checked={m.is_published}
                aria-label={`Publicar ${m.title}`}
                onCheckedChange={(v) => update.mutate({ id: m.id, is_published: v })}
              />
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive"
                aria-label={`Excluir ${m.title}`}
                onClick={() => setParaExcluir(m)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        />
      )}

      <MaterialFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        moduloId={moduloId}
        aulaId={aulaId}
      />

      <AlertDialog open={!!paraExcluir} onOpenChange={(o) => !o && setParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{paraExcluir?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              O arquivo é apagado do armazenamento junto. Se quiser só tirar do ar, use o
              interruptor de publicado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (paraExcluir) deleteMaterial.mutate(paraExcluir.id);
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

function MaterialFormDialog({
  open,
  onOpenChange,
  moduloId,
  aulaId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  moduloId: string;
  aulaId: string | null;
}) {
  const upload = useUploadMaterial();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<MaterialKind>("pratico");
  const [isPublished, setIsPublished] = useState(true);
  const [arrastando, setArrastando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setArquivo(null);
    setTitle("");
    setKind("pratico");
    setIsPublished(true);
    setErro(null);
  }, [open]);

  const escolher = (f: File | undefined) => {
    if (!f) return;
    setErro(null);
    if (f.size > TAMANHO_MAXIMO) {
      setErro(`O arquivo tem ${(f.size / 1024 / 1024).toFixed(1)} MB e o limite é 100 MB.`);
      return;
    }
    setArquivo(f);
    // Sugere o título pelo nome do arquivo, sem a extensão. O admin sobrescreve.
    setTitle((atual) => atual || f.name.replace(/\.[^.]+$/, ""));
  };

  // Gabarito publicado continua invisível para o aluno (RLS da tabela + policy
  // do bucket). Sem dizer isso aqui, o interruptor parece não funcionar.
  const gabarito = kind === "gabarito";

  const salvar = () => {
    if (!arquivo) return setErro("Escolha um arquivo.");
    if (!title.trim()) return setErro("Dê um nome ao material.");
    upload.mutate(
      { file: arquivo, title, kind, moduloId, aulaId, isPublished },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (upload.isPending ? null : onOpenChange(o))}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar material</DialogTitle>
          <DialogDescription>
            {aulaId ? "Fica junto desta aula." : "Fica no módulo, fora de qualquer aula."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!arquivo ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setArrastando(true);
              }}
              onDragLeave={() => setArrastando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastando(false);
                escolher(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors",
                arrastando
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/25 hover:border-primary/50",
              )}
            >
              <Upload className="h-7 w-7 text-muted-foreground" />
              <span className="text-sm font-medium">Arraste o arquivo ou clique para escolher</span>
              <span className="text-xs text-muted-foreground">
                PDF, ePub, Office, CSV, imagem ou ZIP — até 100 MB
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{arquivo.name}</p>
                <p className="text-xs text-muted-foreground">{tamanhoLegivel(arquivo.size)}</p>
              </div>
              {!upload.isPending && (
                <Button variant="ghost" size="sm" onClick={() => setArquivo(null)}>
                  Trocar
                </Button>
              )}
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={(e) => escolher(e.target.files?.[0])}
          />

          <div className="space-y-1.5">
            <Label htmlFor="mat-title">Nome que o aluno vê</Label>
            <Input
              id="mat-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Planilha de fluxo de caixa"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as MaterialKind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(MATERIAL_KIND_LABELS) as MaterialKind[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {MATERIAL_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="mat-published" className="text-sm">
                Publicado
              </Label>
              <p className="text-xs text-muted-foreground">
                {gabarito
                  ? "Gabarito nunca aparece para o aluno, publicado ou não."
                  : "Despublicado, o aluno não vê nem consegue baixar."}
              </p>
            </div>
            <Switch
              id="mat-published"
              checked={isPublished}
              disabled={gabarito}
              onCheckedChange={setIsPublished}
            />
          </div>

          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={upload.isPending}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={upload.isPending || !arquivo}>
            {upload.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
