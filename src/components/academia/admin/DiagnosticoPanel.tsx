import { useEffect, useState } from "react";
import { EyeOff, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { SortableList } from "./SortableList";
import {
  DIAGNOSTICO_INPUT_LABELS,
  DIAGNOSTICO_INPUT_TYPES,
  TIPOS_PONTUAVEIS,
  type DiagnosticoInputType,
} from "@/lib/academia/diagnostico-input";
import {
  useDeleteBloco,
  useDeleteDiagPergunta,
  useDiagnosticoBlocos,
  useReorderDiagBlocos,
  useReorderDiagPerguntas,
  useSaveBloco,
  useSaveDiagPergunta,
  type DiagnosticoBloco,
} from "@/hooks/academia/useAcademiaDiagnostico";
import { SkeletonRows } from "@/components/shared/Skeletons";

type PerguntaDoBloco = DiagnosticoBloco["perguntas"][number];

export function DiagnosticoPanel() {
  const { data: blocos, isLoading } = useDiagnosticoBlocos();
  const reorderBlocos = useReorderDiagBlocos();
  const reorderPerguntas = useReorderDiagPerguntas();
  const deleteBloco = useDeleteBloco();
  const deletePergunta = useDeleteDiagPergunta();

  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [blocoFormOpen, setBlocoFormOpen] = useState(false);
  const [blocoEmEdicao, setBlocoEmEdicao] = useState<DiagnosticoBloco | null>(null);
  const [perguntaFormOpen, setPerguntaFormOpen] = useState(false);
  const [perguntaEmEdicao, setPerguntaEmEdicao] = useState<PerguntaDoBloco | null>(null);
  const [blocoParaExcluir, setBlocoParaExcluir] = useState<DiagnosticoBloco | null>(null);
  const [perguntaParaExcluir, setPerguntaParaExcluir] = useState<PerguntaDoBloco | null>(null);

  useEffect(() => {
    if (!blocos?.length) {
      setSelecionadoId(null);
      return;
    }
    if (!selecionadoId || !blocos.some((b) => b.id === selecionadoId)) {
      setSelecionadoId(blocos[0].id);
    }
  }, [blocos, selecionadoId]);

  const selecionado = blocos?.find((b) => b.id === selecionadoId) ?? null;

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Diagnóstico empresarial</h2>
          <p className="text-xs text-muted-foreground">
            Questionário que o aluno preenche antes da trilha. As perguntas de escala 1–5 geram a
            nota por bloco que orienta o plano de estudo.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 gap-1.5"
          onClick={() => {
            setBlocoEmEdicao(null);
            setBlocoFormOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Novo bloco
        </Button>
      </div>

      {isLoading ? (
        <SkeletonRows rows={3} rowClassName="h-16" />
      ) : !blocos?.length ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Nenhum bloco criado. O diagnóstico só aparece para o aluno com pelo menos um bloco
          publicado e com perguntas.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <SortableList
            items={blocos}
            onReorder={(ids) => reorderBlocos.mutate(ids)}
            className="space-y-2"
            renderItem={(bloco, handle) => (
              <div
                className={cn(
                  "flex items-center gap-1 rounded-lg border bg-background p-2",
                  bloco.id === selecionadoId ? "border-brl-primary bg-brl-primary/5" : "border-border",
                )}
              >
                {handle}
                <button
                  type="button"
                  onClick={() => setSelecionadoId(bloco.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{bloco.title}</span>
                    {!bloco.is_published && (
                      <EyeOff className="h-3 w-3 shrink-0 text-muted-foreground" />
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {bloco.perguntas.length} pergunta(s)
                  </span>
                </button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label={`Editar ${bloco.title}`}
                  onClick={() => {
                    setBlocoEmEdicao(bloco);
                    setBlocoFormOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive"
                  aria-label={`Excluir ${bloco.title}`}
                  onClick={() => setBlocoParaExcluir(bloco)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          />

          <div className="space-y-2">
            {!selecionado ? null : (
              <>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Perguntas de «{selecionado.title}»</h3>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => {
                      setPerguntaEmEdicao(null);
                      setPerguntaFormOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Pergunta
                  </Button>
                </div>

                {selecionado.is_published && selecionado.perguntas.length === 0 && (
                  <p className="rounded border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-400">
                    Bloco publicado e sem perguntas: ele não aparece para o aluno.
                  </p>
                )}

                {selecionado.perguntas.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    Nenhuma pergunta neste bloco.
                  </p>
                ) : (
                  <SortableList
                    items={selecionado.perguntas}
                    onReorder={(ids) =>
                      reorderPerguntas.mutate({ blocoId: selecionado.id, ids })
                    }
                    className="space-y-1.5"
                    renderItem={(q, handle) => (
                      <div className="flex items-center gap-2 rounded border border-border bg-background p-2">
                        {handle}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{q.text}</span>
                          <span className="block text-[11px] text-muted-foreground">
                            {DIAGNOSTICO_INPUT_LABELS[q.input_type as DiagnosticoInputType] ??
                              q.input_type}
                            {q.is_required ? " · obrigatória" : " · opcional"}
                            {TIPOS_PONTUAVEIS.includes(q.input_type as DiagnosticoInputType) &&
                              " · pontua"}
                          </span>
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          aria-label={`Editar pergunta ${q.text}`}
                          onClick={() => {
                            setPerguntaEmEdicao(q);
                            setPerguntaFormOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          aria-label={`Excluir pergunta ${q.text}`}
                          onClick={() => setPerguntaParaExcluir(q)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  />
                )}
              </>
            )}
          </div>
        </div>
      )}

      <BlocoFormDialog open={blocoFormOpen} onOpenChange={setBlocoFormOpen} bloco={blocoEmEdicao} />

      {selecionado && (
        <DiagPerguntaFormDialog
          open={perguntaFormOpen}
          onOpenChange={setPerguntaFormOpen}
          blocoId={selecionado.id}
          pergunta={perguntaEmEdicao}
        />
      )}

      <AlertDialog open={!!blocoParaExcluir} onOpenChange={(o) => !o && setBlocoParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{blocoParaExcluir?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Blocos com perguntas ou já respondidos não podem ser apagados — remova as perguntas
              ou despublique.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (blocoParaExcluir) deleteBloco.mutate(blocoParaExcluir.id);
                setBlocoParaExcluir(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!perguntaParaExcluir}
        onOpenChange={(o) => !o && setPerguntaParaExcluir(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta pergunta?</AlertDialogTitle>
            <AlertDialogDescription>
              «{perguntaParaExcluir?.text}». Se algum aluno já respondeu, ela não pode ser apagada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (perguntaParaExcluir) deletePergunta.mutate(perguntaParaExcluir.id);
                setPerguntaParaExcluir(null);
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

/** Slug a partir do título: é a chave estável do bloco nos relatórios. */
function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function BlocoFormDialog({
  open,
  onOpenChange,
  bloco,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  bloco: DiagnosticoBloco | null;
}) {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [isPublished, setIsPublished] = useState(false);
  const saveBloco = useSaveBloco();

  useEffect(() => {
    if (!open) return;
    setTitle(bloco?.title ?? "");
    setSlug(bloco?.slug ?? "");
    setDescription(bloco?.description ?? "");
    setIsPublished(bloco?.is_published ?? false);
  }, [open, bloco]);

  const handleSave = () => {
    if (!title.trim()) {
      toast.error("Informe o título do bloco.");
      return;
    }
    const slugFinal = (slug.trim() || slugify(title)).trim();
    if (!slugFinal) {
      toast.error("Não consegui gerar um identificador a partir do título.");
      return;
    }
    saveBloco.mutate(
      {
        id: bloco?.id,
        title: title.trim(),
        slug: slugFinal,
        description: description.trim() || null,
        icon: null,
        weight: 1,
        is_published: isPublished,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{bloco ? "Editar bloco" : "Novo bloco"}</DialogTitle>
          <DialogDescription>
            Um bloco agrupa perguntas de um mesmo tema e ganha nota própria no resultado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bl-title">Título</Label>
            <Input
              id="bl-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Gestão financeira"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bl-slug">Identificador</Label>
            <Input
              id="bl-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder={title ? slugify(title) : "gerado a partir do título"}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bl-desc">Descrição</Label>
            <Textarea
              id="bl-desc"
              rows={2}
              className="resize-none"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="bl-published" className="text-sm">
              Publicado
            </Label>
            <Switch id="bl-published" checked={isPublished} onCheckedChange={setIsPublished} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saveBloco.isPending}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saveBloco.isPending}>
            {saveBloco.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const TIPOS_COM_OPCOES: DiagnosticoInputType[] = ["escolha_unica", "escolha_multipla"];

function DiagPerguntaFormDialog({
  open,
  onOpenChange,
  blocoId,
  pergunta,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  blocoId: string;
  pergunta: PerguntaDoBloco | null;
}) {
  const [text, setText] = useState("");
  const [description, setDescription] = useState("");
  const [inputType, setInputType] = useState<DiagnosticoInputType>("escala");
  const [isRequired, setIsRequired] = useState(true);
  const [opcoesTexto, setOpcoesTexto] = useState("");
  const [placeholder, setPlaceholder] = useState("");
  const [sufixo, setSufixo] = useState("");
  const savePergunta = useSaveDiagPergunta();

  useEffect(() => {
    if (!open) return;
    const config = (pergunta?.config ?? {}) as Record<string, any>;
    setText(pergunta?.text ?? "");
    setDescription(pergunta?.description ?? "");
    setInputType((pergunta?.input_type as DiagnosticoInputType) ?? "escala");
    setIsRequired(pergunta?.is_required ?? true);
    const opcoes = config.opcoes ?? config.options;
    setOpcoesTexto(
      Array.isArray(opcoes)
        ? opcoes.map((o: any) => (typeof o === "string" ? o : o.label ?? o.texto ?? "")).join("\n")
        : "",
    );
    setPlaceholder(config.placeholder ?? "");
    setSufixo(config.sufixo ?? config.suffix ?? "");
  }, [open, pergunta]);

  const precisaOpcoes = TIPOS_COM_OPCOES.includes(inputType);

  const handleSave = () => {
    if (!text.trim()) {
      toast.error("Escreva o enunciado da pergunta.");
      return;
    }
    const opcoes = opcoesTexto
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (precisaOpcoes && opcoes.length < 2) {
      toast.error("Informe pelo menos duas opções, uma por linha.");
      return;
    }

    const config: Record<string, unknown> = {};
    if (precisaOpcoes) config.opcoes = opcoes;
    if (placeholder.trim()) config.placeholder = placeholder.trim();
    if (sufixo.trim()) config.sufixo = sufixo.trim();

    savePergunta.mutate(
      {
        id: pergunta?.id,
        bloco_id: blocoId,
        text: text.trim(),
        description: description.trim() || null,
        input_type: inputType,
        config,
        is_required: isRequired,
        weight: 1,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{pergunta ? "Editar pergunta" : "Nova pergunta"}</DialogTitle>
          <DialogDescription>
            {TIPOS_PONTUAVEIS.includes(inputType)
              ? "Perguntas de escala geram a nota do bloco."
              : "Este tipo coleta informação, mas não entra no cálculo da nota."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="dq-text">Enunciado</Label>
            <Textarea
              id="dq-text"
              rows={2}
              className="resize-none"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="dq-desc">Texto de ajuda</Label>
            <Input
              id="dq-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Opcional"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Tipo de resposta</Label>
            <Select
              value={inputType}
              onValueChange={(v) => setInputType(v as DiagnosticoInputType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIAGNOSTICO_INPUT_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {DIAGNOSTICO_INPUT_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {precisaOpcoes && (
            <div className="space-y-1.5">
              <Label htmlFor="dq-opcoes">Opções (uma por linha)</Label>
              <Textarea
                id="dq-opcoes"
                rows={4}
                className="resize-none"
                value={opcoesTexto}
                onChange={(e) => setOpcoesTexto(e.target.value)}
              />
            </div>
          )}

          {["texto", "lista"].includes(inputType) && (
            <div className="space-y-1.5">
              <Label htmlFor="dq-placeholder">Placeholder</Label>
              <Input
                id="dq-placeholder"
                value={placeholder}
                onChange={(e) => setPlaceholder(e.target.value)}
              />
            </div>
          )}

          {["numero", "percentual"].includes(inputType) && (
            <div className="space-y-1.5">
              <Label htmlFor="dq-sufixo">Sufixo</Label>
              <Input
                id="dq-sufixo"
                value={sufixo}
                onChange={(e) => setSufixo(e.target.value)}
                placeholder="Ex.: colaboradores, %"
              />
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <Label htmlFor="dq-required" className="text-sm">
              Obrigatória
            </Label>
            <Switch id="dq-required" checked={isRequired} onCheckedChange={setIsRequired} />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={savePergunta.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={savePergunta.isPending}>
            {savePergunta.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
