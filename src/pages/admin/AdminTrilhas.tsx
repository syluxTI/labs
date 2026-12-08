import { useState, useMemo, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BookOpen, Loader2, Plus, FolderTree, Download } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTrilhaModulos } from "@/hooks/useTrilhas";
import { ModuleCardGrid, groupByProgram } from "@/components/trilhas/ModuleCardGrid";
import { AulaCardGrid } from "@/components/trilhas/AulaCardGrid";
import { AulaDetailView } from "@/components/trilhas/AulaDetailView";
import { parsePandaInput, DEFAULT_PANDA_WORKSPACE } from "@/lib/panda-video";
import { AlpaClassSyncButton } from "@/components/admin/AlpaClassSyncButton";
import { PandaFolderMappingButton } from "@/components/admin/PandaFolderMappingDialog";

type TrilhasView =
  | { kind: "programs" }
  | { kind: "aulas"; programName: string }
  | { kind: "detail"; programName: string; moduloId: string; aulaId: string };

const alwaysUnlocked = () => true;

/**
 * Módulos para o select do "Adicionar Aula".
 *
 * O mapeamento de pastas do Panda saiu daqui para
 * `@/components/admin/PandaFolderMappingDialog` (compartilhado com a Academia),
 * mas o select de módulo continua precisando desta lista.
 */
function useModulosWithFolders() {
  return useQuery({
    queryKey: ["admin-trilha-modulos-folders"],
    queryFn: async (): Promise<Array<{ id: string; title: string; sort_order: number }>> => {
      const { data, error } = await (supabase as any)
        .schema("vanguard")
        .from("trilha_modulos")
        .select("id, title, sort_order")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return data as Array<{ id: string; title: string; sort_order: number }>;
    },
  });
}

const AdminTrilhas = () => {
  const { data: modulos, isLoading } = useTrilhaModulos();
  const qc = useQueryClient();
  const [view, setView] = useState<TrilhasView>({ kind: "programs" });
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aulas")
        .delete()
        .eq("id", deleteTarget.id);
      if (error) throw error;
      toast.success("Aula removida.");
      qc.invalidateQueries({ queryKey: ["trilha-modulos"] });
      setDeleteTarget(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error("Falha ao remover aula.", { description: msg });
    } finally {
      setDeleting(false);
    }
  }

  const programs = useMemo(
    () => (modulos ? groupByProgram(modulos, true) : []),
    [modulos],
  );

  const currentProgram =
    view.kind !== "programs"
      ? programs.find((p) => p.name === view.programName) ?? null
      : null;

  const currentAula =
    view.kind === "detail" && currentProgram
      ? currentProgram.modulos.flatMap((m) => m.aulas).find((a) => a.id === view.aulaId)
      : null;

  const totalAulas = modulos?.reduce((acc, m) => acc + m.aulas.length, 0) ?? 0;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {view.kind === "programs" && (
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Trilhas de Conhecimento</h1>
            <p className="text-muted-foreground mt-1">
              Visão admin — todas as aulas desbloqueadas. Adicione novas aulas com o ID do vídeo do Panda.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right mr-2">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-lg font-semibold text-[#93000E] flex items-center gap-1.5">
                <BookOpen className="w-5 h-5" />
                {totalAulas} aulas
              </p>
            </div>
            <PandaFolderMappingButton target="vanguard" />
            <AlpaClassSyncButton
              target="vanguard"
              onImported={() => qc.invalidateQueries({ queryKey: ["trilha-modulos"] })}
            />
            <Button
              onClick={() => setAddDialogOpen(true)}
              className="gap-2 bg-[#93000E] hover:bg-[#93000E]/90 text-white"
            >
              <Plus className="w-4 h-4" />
              Adicionar Aula
            </Button>
          </div>
        </div>
      )}

      {modulos && modulos.length > 0 ? (
        <>
          {view.kind === "programs" && (
            <ModuleCardGrid
              modulos={modulos}
              onSelectProgram={(programName) => setView({ kind: "aulas", programName })}
            />
          )}

          {(view.kind === "aulas" || view.kind === "detail") && currentProgram && (
            <AulaCardGrid
              programName={currentProgram.name}
              modulos={currentProgram.modulos}
              isUnlocked={alwaysUnlocked}
              onSelectAula={(moduloId, aulaId) =>
                setView({ kind: "detail", programName: currentProgram.name, moduloId, aulaId })
              }
              onBack={() => setView({ kind: "programs" })}
              onDeleteAula={(id, title) => setDeleteTarget({ id, title })}
            />
          )}

          {currentProgram && currentAula && (
            <AulaDetailView
              open={view.kind === "detail"}
              onOpenChange={(o) => {
                if (!o) setView({ kind: "aulas", programName: currentProgram.name });
              }}
              programName={currentProgram.name}
              modulos={currentProgram.modulos}
              moduloId={view.kind === "detail" ? view.moduloId : ""}
              aula={currentAula}
              isUnlocked={alwaysUnlocked}
              onBack={() => setView({ kind: "aulas", programName: currentProgram.name })}
              onNavigateAula={(moduloId, aulaId) =>
                setView({ kind: "detail", programName: currentProgram.name, moduloId, aulaId })
              }
              referenceMode
            />
          )}
        </>
      ) : (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            Nenhuma trilha disponível ainda.
          </CardContent>
        </Card>
      )}

      <AddAulaDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover esta aula?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{deleteTarget?.title}</strong>
              <br />
              Esta ação não pode ser desfeita. Likes, comentários e progresso dos clientes
              nessa aula também serão removidos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function AddAulaDialog({ open, onOpenChange }: DialogProps) {
  const { data: modulos } = useModulosWithFolders();
  const qc = useQueryClient();
  const [moduleId, setModuleId] = useState("");
  const [videoInput, setVideoInput] = useState("");
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("");
  const [durationLoading, setDurationLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  function reset() {
    setModuleId("");
    setVideoInput("");
    setTitle("");
    setDuration("");
  }

  useEffect(() => {
    if (open) reset();
  }, [open]);

  const pandaInfo = useMemo(() => parsePandaInput(videoInput), [videoInput]);
  const videoId = pandaInfo?.videoId ?? null;

  // Busca a duração no Panda assim que o vídeo é reconhecido.
  useEffect(() => {
    if (!open || !videoId) {
      setDuration("");
      setDurationLoading(false);
      return;
    }
    let cancelled = false;
    setDuration("");
    setDurationLoading(true);
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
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
        if (!cancelled && data.duration) setDuration(data.duration);
      } catch {
        // Falha silenciosa — o campo continua editável para preencher à mão.
      } finally {
        if (!cancelled) setDurationLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, videoId]);
  const previewThumb = pandaInfo
    ? `https://b-${pandaInfo.workspace}.tv.pandavideo.com.br/${pandaInfo.videoId}/thumbnail.jpg`
    : null;

  async function handleSave() {
    if (!moduleId) return toast.error("Escolha um módulo.");
    if (!pandaInfo) return toast.error("ID/URL do vídeo do Panda inválido.");
    if (!title.trim()) return toast.error("Informe o título da aula.");

    setSaving(true);
    try {
      const { data: maxRow } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aulas")
        .select("sort_order")
        .eq("module_id", moduleId)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextSortOrder = (maxRow?.sort_order ?? -1) + 1;

      const row = {
        module_id: moduleId,
        panda_video_id: pandaInfo.videoId,
        title: title.trim(),
        description: null,
        duration: duration.trim() || null,
        panda_video_url: `https://player-${pandaInfo.workspace}.tv.pandavideo.com.br/embed/?v=${pandaInfo.videoId}`,
        thumbnail_url: `https://b-${pandaInfo.workspace}.tv.pandavideo.com.br/${pandaInfo.videoId}/thumbnail.jpg`,
        sort_order: nextSortOrder,
      };

      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aulas")
        .insert(row);
      if (error) {
        if (error.code === "23505") {
          toast.error("Essa aula já existe nesse módulo.", {
            description: "O mesmo vídeo do Panda já foi cadastrado nesse módulo.",
          });
          return;
        }
        throw error;
      }

      toast.success("Aula adicionada.");
      qc.invalidateQueries({ queryKey: ["trilha-modulos"] });
      onOpenChange(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error("Falha ao adicionar aula.", { description: msg });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar Aula</DialogTitle>
          <DialogDescription>
            Cole a URL do player do Panda (ou só o ID do vídeo) e preencha os dados.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="module">Módulo *</Label>
            <Select value={moduleId} onValueChange={setModuleId}>
              <SelectTrigger id="module">
                <SelectValue placeholder="Selecione o módulo" />
              </SelectTrigger>
              <SelectContent>
                {modulos?.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="video">URL de incorporação (embed) do Panda *</Label>
            <Input
              id="video"
              placeholder="https://player-vz-XXXXX.tv.pandavideo.com.br/embed/?v=UUID"
              value={videoInput}
              onChange={(e) => setVideoInput(e.target.value)}
              className="font-mono text-sm"
            />
            <p className="text-xs text-muted-foreground">
              No painel do Panda, abra o vídeo → botão <strong>Incorporar</strong> / <strong>Embed</strong> / <strong>{'</>'}</strong> → copie a URL do <code>src=</code> do iframe.
            </p>
            {videoInput && !pandaInfo && (
              <p className="text-xs text-destructive">
                Não consegui extrair o ID. Cole o link completo do player do Panda ou só o UUID.
              </p>
            )}
            {pandaInfo && (
              <>
                <div className="flex items-center gap-3 mt-2 p-2 rounded border bg-muted/30">
                  {previewThumb && (
                    <img
                      src={previewThumb}
                      alt="thumb"
                      className="w-20 h-12 object-cover rounded"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                  )}
                  <div className="text-xs font-mono text-muted-foreground break-all">
                    <div>ID: {pandaInfo.videoId}</div>
                    <div>Workspace: {pandaInfo.workspace}</div>
                    <div className="flex items-center gap-1.5">
                      Duração:{" "}
                      {durationLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        duration || "—"
                      )}
                    </div>
                  </div>
                </div>
                {!pandaInfo.workspaceFromInput && (
                  <p className="text-xs text-amber-600 dark:text-amber-500">
                    ⚠️ Workspace não detectado na URL — usando o padrão (<code>{DEFAULT_PANDA_WORKSPACE}</code>).
                    Se o vídeo não tocar, cole a URL de incorporação (embed) do Panda em vez de só o ID.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="title">Título *</Label>
            <Input
              id="title"
              placeholder="Ex: Aula 5 — Precificação"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default AdminTrilhas;
