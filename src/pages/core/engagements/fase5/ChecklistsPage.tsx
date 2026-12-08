import { useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  usePlanProgress,
  useUpdatePlanAction,
  type PlanActionProgress,
} from "@/hooks/core/usePlanProgress";
import {
  fetchArtifactByType,
  useArtifactByType,
  useUpsertArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  ListChecks,
  Loader2,
  RotateCcw,
  Save,
  Upload,
  X,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import {
  getCoreDocumentSignedUrl,
  uploadCoreFile,
} from "@/lib/core-document-upload";

/** Arquivo anexado a uma tarefa (path no bucket `core-documents`). */
interface ChecklistFile {
  path: string;
  name: string;
  size: number;
  uploaded_at: string;
}

interface TaskChecklist {
  files: ChecklistFile[];
  criterio_conclusao: string;
}

interface ChecklistsContent {
  byTask: Record<string, TaskChecklist>;
}

function emptyChecklist(): TaskChecklist {
  return { files: [], criterio_conclusao: "" };
}

/** Normaliza um registro vindo do artefato (conteúdo legado pode não ter `files`). */
function readChecklist(raw: unknown): TaskChecklist {
  const c = (raw ?? {}) as Partial<TaskChecklist>;
  return {
    files: Array.isArray(c.files) ? c.files : [],
    criterio_conclusao:
      typeof c.criterio_conclusao === "string" ? c.criterio_conclusao : "",
  };
}

function readContent(raw: unknown): ChecklistsContent {
  const c = (raw ?? {}) as { byTask?: Record<string, unknown> };
  const byTask: Record<string, TaskChecklist> = {};
  for (const [taskId, task] of Object.entries(c.byTask ?? {})) {
    byTask[taskId] = readChecklist(task);
  }
  return { byTask };
}

/** Anexos de `server` com os critérios de `local` (o que o editor digitou). */
function withLocalCriterios(
  server: ChecklistsContent,
  local: ChecklistsContent,
): ChecklistsContent {
  const byTask = { ...server.byTask };
  for (const [taskId, task] of Object.entries(local.byTask)) {
    byTask[taskId] = {
      ...(byTask[taskId] ?? emptyChecklist()),
      criterio_conclusao: task.criterio_conclusao,
    };
  }
  return { byTask };
}

function patchFiles(
  content: ChecklistsContent,
  taskId: string,
  change: (files: ChecklistFile[]) => ChecklistFile[],
): ChecklistsContent {
  const current = content.byTask[taskId] ?? emptyChecklist();
  return {
    ...content,
    byTask: {
      ...content.byTask,
      [taskId]: { ...current, files: change(current.files) },
    },
  };
}

// Anexos aceitos na tarefa — planilha (CSV), PDF e Word (DOCX).
const ACCEPTED_EXTENSIONS = [".csv", ".pdf", ".docx"];
const ACCEPTED_ATTR = [
  ".csv",
  ".pdf",
  ".docx",
  "text/csv",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
].join(",");
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Fase 5 — Checklists.
 *
 * Por tarefa do Plano de Execução: o critério objetivo de conclusão, os
 * arquivos de apoio (opcionais — CSV, PDF, DOCX) e o gesto de concluir a
 * tarefa, que grava `status = done` em `plan_action_progress` (o mesmo
 * estado do Kanban, logo os dois ficam em sincronia).
 *
 * O critério e a lista de arquivos ficam num único artefato
 * (artifact_type = "task_checklists") indexado por plan_action_progress.id.
 *
 * Consultor e dono editam tudo. O líder anexa arquivos em qualquer tarefa,
 * como o dono, e remove só o que ele mesmo enviou; critério e conclusão
 * continuam com consultor/dono. (No banco ele já passa como dono: a promoção
 * o vincula à empresa, e `core.is_engagement_owner` aceita membros dela.)
 */
export default function ChecklistsPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isStaff, isOwner, isLeader } = useCoreRole();
  const { isCS, user } = useAuthContext();
  const { toast } = useToast();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: rows, isLoading: rowsLoading } = usePlanProgress(cycle?.id);
  const { data: artifact, isLoading: artLoading } = useArtifactByType(
    cycle?.id,
    "task_checklists",
  );
  const upsert = useUpsertArtifact();
  const updateAction = useUpdatePlanAction();

  // CS é staff porém somente-leitura; consultor/admin/director e o dono editam.
  const canEdit = (isStaff && !isCS) || isOwner;
  const canAttach = canEdit || isLeader;
  // 1ª pasta do path = uid de quem enviou (convenção do bucket).
  const canRemoveFile = (file: ChecklistFile) =>
    canEdit ||
    (isLeader && !!user?.id && file.path.startsWith(`${user.id}/`));
  const [state, setState] = useState<ChecklistsContent>({ byTask: {} });
  /** Id da tarefa com upload em andamento (um por vez). */
  const [uploadingTask, setUploadingTask] = useState<string | null>(null);

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      setState(readContent(artifact.content));
    }
  }, [artifact?.id]);

  const stats = useMemo(() => {
    const tasks = rows ?? [];
    const done = tasks.filter((t) => t.status === "done").length;
    return { done, tasks: tasks.length };
  }, [rows]);

  if (cycleLoading || rowsLoading || artLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  function patchTask(taskId: string, patch: Partial<TaskChecklist>) {
    setState((s) => ({
      ...s,
      byTask: {
        ...s.byTask,
        [taskId]: { ...(s.byTask[taskId] ?? emptyChecklist()), ...patch },
      },
    }));
  }

  /**
   * Grava aplicando `change` sobre o conteúdo ATUAL do banco, não sobre o que
   * a página carregou: consultor, dono e líderes anexam no mesmo artefato, e
   * regravar o estado local apagaria os anexos que os outros enviaram depois.
   * Quem edita critérios leva junto o que digitou.
   */
  async function persist(
    change: (server: ChecklistsContent) => ChecklistsContent,
  ) {
    if (!cycle) return;
    const fresh = await fetchArtifactByType(cycle.id, "task_checklists");
    let next = change(readContent(fresh?.content));
    if (canEdit) next = withLocalCriterios(next, state);
    await upsert.mutateAsync({
      id: fresh?.id,
      cycle_id: cycle.id,
      artifact_type: "task_checklists",
      content: next as unknown as Record<string, unknown>,
      status: "draft",
    });
    setState((s) => (canEdit ? withLocalCriterios(next, s) : next));
  }

  async function save() {
    await persist((server) => server);
    toast({ title: "Checklists salvos" });
  }

  /**
   * Sobe o arquivo para o bucket `core-documents` e grava o artefato na
   * hora — o anexo não depende do "Salvar checklists" (senão um refresh
   * deixaria o arquivo órfão no storage).
   */
  async function uploadForTask(taskId: string, file: File | null) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      toast({
        title: "Tipo de arquivo não suportado",
        description: "Use CSV, PDF ou DOCX.",
        variant: "destructive",
      });
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({
        title: "Arquivo muito grande",
        description: "O limite é 50MB por arquivo.",
        variant: "destructive",
      });
      return;
    }
    if (!user?.id || !engagementId) {
      toast({
        title: "Sessão inválida",
        description: "Recarregue a página e tente novamente.",
        variant: "destructive",
      });
      return;
    }

    setUploadingTask(taskId);
    try {
      const safeName =
        file.name
          .normalize("NFKD")
          .replace(/[^\w.-]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 80) || "arquivo";
      // 1ª pasta = auth.uid() (gate de RLS do bucket core-documents).
      const path = `${user.id}/${engagementId}/task-checklists/${taskId}/${Date.now()}-${safeName}`;
      const { path: stored } = await uploadCoreFile(file, path);

      const entry: ChecklistFile = {
        path: stored,
        name: file.name,
        size: file.size,
        uploaded_at: new Date().toISOString(),
      };
      await persist((server) =>
        patchFiles(server, taskId, (files) => [...files, entry]),
      );
      toast({ title: "Arquivo anexado", description: file.name });
    } catch (err: unknown) {
      toast({
        title: "Erro ao anexar arquivo",
        description:
          err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setUploadingTask(null);
    }
  }

  /** Remove a referência do anexo e grava na hora (mesma lógica do upload). */
  async function removeFile(taskId: string, path: string) {
    const without = (files: ChecklistFile[]) =>
      files.filter((f) => f.path !== path);
    setState((s) => patchFiles(s, taskId, without));
    await persist((server) => patchFiles(server, taskId, without));
  }

  /** Conclui / reabre a tarefa no mesmo estado que o Kanban lê. */
  function toggleDone(task: PlanActionProgress) {
    updateAction.mutate(
      {
        id: task.id,
        status: task.status === "done" ? "in_progress" : "done",
      },
      {
        onSuccess: (data) =>
          toast({
            title:
              data.status === "done" ? "Tarefa concluída" : "Tarefa reaberta",
            description: task.title,
          }),
      },
    );
  }

  const tasks = rows ?? [];

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="execucao_guiada"
        back={{
          to: `/core/engagements/${engagementId}/execucao`,
          label: "Execução Guiada",
        }}
        title="Checklists de Tarefas"
        description="Cada tarefa do plano com o critério objetivo de conclusão, os arquivos de apoio e o gesto de concluir."
        actions={
          <>
            <Chip
              tone={
                stats.tasks > 0 && stats.done === stats.tasks
                  ? "green"
                  : "neutral"
              }
              className="text-[11px] tabular-nums"
            >
              {stats.done}/{stats.tasks} concluídas
            </Chip>
            <Chip tone="neutral" className="text-[11px] tabular-nums">
              {stats.tasks} tarefas
            </Chip>
          </>
        }
      />

      {tasks.length === 0 ? (
        <CoreEmptyState icon={ClipboardCheck} title="Nenhuma tarefa no plano ainda">
          As tarefas chegam aqui quando o Plano de 16 Semanas da Arquitetura
          é sincronizado com o quadro de execução.
        </CoreEmptyState>
      ) : (
        <CorePanel
          icon={ListChecks}
          title="Tarefas do ciclo"
          description="Abra uma tarefa para ver o critério de conclusão, anexar arquivos e concluí-la."
        >
            <Accordion type="multiple" className="w-full">
              {tasks.map((t) => {
                const cl = state.byTask[t.id] ?? emptyChecklist();
                const isDone = t.status === "done";
                const isUploading = uploadingTask === t.id;
                return (
                  <AccordionItem key={t.id} value={t.id}>
                    <AccordionTrigger className="text-left">
                      <div className="flex items-center justify-between w-full pr-3 gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{t.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {PILAR_LABELS[t.pilar as Pilar]} · Semana{" "}
                            {t.week_number} ·{" "}
                            {t.owner_name ?? "sem responsável"}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {cl.files.length > 0 ? (
                            <Chip tone="neutral" className="tabular-nums">
                              {cl.files.length}{" "}
                              {cl.files.length === 1 ? "anexo" : "anexos"}
                            </Chip>
                          ) : null}
                          <Chip tone={isDone ? "green" : "neutral"}>
                            {isDone ? "Concluída" : "Em aberto"}
                          </Chip>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-4 pt-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            Critério de conclusão
                          </Label>
                          <Textarea
                            disabled={!canEdit}
                            value={cl.criterio_conclusao}
                            onChange={(e) =>
                              patchTask(t.id, {
                                criterio_conclusao: e.target.value,
                              })
                            }
                            rows={2}
                            placeholder="A tarefa é considerada concluída quando..."
                          />
                        </div>

                        <div className="space-y-2">
                          <Label className="text-xs">
                            Arquivos de apoio{" "}
                            <span className="font-normal text-muted-foreground">
                              (opcional — CSV, PDF ou DOCX, máx. 50MB)
                            </span>
                          </Label>

                          {cl.files.length > 0 ? (
                            <ul className="space-y-1.5">
                              {cl.files.map((f) => (
                                <ChecklistFileRow
                                  key={f.path}
                                  file={f}
                                  canRemove={canRemoveFile(f)}
                                  disabled={isUploading}
                                  onRemove={() => removeFile(t.id, f.path)}
                                />
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs italic text-muted-foreground">
                              Nenhum arquivo anexado.
                            </p>
                          )}

                          {canAttach ? (
                            <div className="relative inline-flex">
                              <input
                                type="file"
                                accept={ACCEPTED_ATTR}
                                disabled={isUploading}
                                onChange={(e) => {
                                  const file = e.target.files?.[0] ?? null;
                                  // Permite re-selecionar o mesmo arquivo.
                                  e.target.value = "";
                                  void uploadForTask(t.id, file);
                                }}
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                              />
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={isUploading}
                                className="pointer-events-none"
                              >
                                {isUploading ? (
                                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                                ) : (
                                  <Upload className="h-4 w-4 mr-1" />
                                )}
                                {isUploading
                                  ? "Enviando..."
                                  : "Anexar arquivo"}
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        {canEdit ? (
                          <div className="flex justify-end border-t border-border pt-3">
                            <Button
                              variant={isDone ? "outline" : "default"}
                              size="sm"
                              disabled={updateAction.isPending}
                              onClick={() => toggleDone(t)}
                            >
                              {isDone ? (
                                <>
                                  <RotateCcw className="h-4 w-4 mr-1" />{" "}
                                  Reabrir tarefa
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-4 w-4 mr-1" />{" "}
                                  Concluir tarefa
                                </>
                              )}
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
        </CorePanel>
      )}

      {canEdit ? (
        // No mobile sobe acima do botão flutuante do chat (bottom-right).
        <div className="sticky bottom-24 z-10 flex justify-end rounded-xl border border-border bg-card/95 p-3 shadow-2xl shadow-black/40 backdrop-blur md:bottom-4">
          <Button onClick={save} disabled={upsert.isPending}>
            {upsert.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar checklists
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Uma linha de anexo: nome, tamanho, link de download (signed URL resolvida
 * sob demanda, já que o bucket é privado) e remoção para quem pode.
 */
function ChecklistFileRow({
  file,
  canRemove,
  disabled,
  onRemove,
}: {
  file: ChecklistFile;
  canRemove: boolean;
  disabled: boolean;
  onRemove: () => void;
}) {
  const [resolving, setResolving] = useState(false);

  async function open() {
    setResolving(true);
    try {
      const url = await getCoreDocumentSignedUrl(file.path);
      if (url) window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setResolving(false);
    }
  }

  return (
    <li className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-2.5">
      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{file.name}</p>
        <p className="text-[11px] text-muted-foreground tabular-nums">
          {formatFileSize(file.size)}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 shrink-0 text-xs"
        disabled={resolving}
        onClick={open}
      >
        {resolving ? (
          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
        ) : (
          <Download className="h-3 w-3 mr-1" />
        )}
        Baixar
      </Button>
      {canRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 text-xs text-destructive hover:text-destructive"
          disabled={disabled}
          onClick={onRemove}
        >
          <X className="h-3 w-3 mr-1" /> Remover
        </Button>
      ) : null}
    </li>
  );
}
