import { useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { usePlanProgress } from "@/hooks/core/usePlanProgress";
import {
  useArtifactByType,
  useUpsertArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BookOpen,
  Lightbulb,
  ListOrdered,
  Loader2,
  MousePointerClick,
  Save,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { cn } from "@/lib/utils";

/** Status da tarefa no quadro, na linguagem do cliente. */
const TASK_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Backlog", tone: "neutral" },
  in_review: { label: "Esta semana", tone: "yellow" },
  in_progress: { label: "Em execução", tone: "blue" },
  done: { label: "Concluída", tone: "green" },
  blocked: { label: "Bloqueada", tone: "red" },
  cancelled: { label: "Cancelada", tone: "neutral" },
};
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";

interface GuiaEntry {
  instrucao: string;
  exemplo: string;
  observacoes: string;
}

interface GuiaContent {
  byTask: Record<string, GuiaEntry>;
}

function emptyEntry(): GuiaEntry {
  return { instrucao: "", exemplo: "", observacoes: "" };
}

/**
 * Fase 5 — Guia de Implementação.
 *
 * Reading-pane that, for each tarefa, surfaces three blocks:
 *   - Instrução    (passo a passo do "como aplicar")
 *   - Exemplo      (caso ilustrativo, pronto para copiar)
 *   - Observações  (riscos, exceções, edge cases)
 *
 * The collaborator opens this screen to learn HOW to do the task before
 * marking it as done in the Kanban.
 */
export default function GuiaImplementacaoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isStaff } = useCoreRole();
  const { isCS } = useAuthContext();
  // CS é staff porém somente-leitura; consultor/admin/director editam o guia.
  const canEdit = isStaff && !isCS;
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: rows, isLoading: rowsLoading } = usePlanProgress(cycle?.id);
  const { data: artifact, isLoading: artLoading } = useArtifactByType(
    cycle?.id,
    "guia_implementacao",
  );
  const upsert = useUpsertArtifact();

  const [state, setState] = useState<GuiaContent>({ byTask: {} });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const c = artifact.content as Partial<GuiaContent>;
      setState({ byTask: c.byTask ?? {} });
    }
  }, [artifact?.id]);

  useEffect(() => {
    if (!selectedTaskId && rows && rows.length > 0) {
      setSelectedTaskId(rows[0].id);
    }
  }, [rows, selectedTaskId]);

  const selectedTask = useMemo(
    () => rows?.find((r) => r.id === selectedTaskId) ?? null,
    [rows, selectedTaskId],
  );

  const entry = selectedTaskId
    ? state.byTask[selectedTaskId] ?? emptyEntry()
    : emptyEntry();

  if (cycleLoading || rowsLoading || artLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  function patchEntry(taskId: string, patch: Partial<GuiaEntry>) {
    setState((s) => ({
      ...s,
      byTask: {
        ...s.byTask,
        [taskId]: { ...(s.byTask[taskId] ?? emptyEntry()), ...patch },
      },
    }));
  }

  async function save() {
    if (!cycle) return;
    await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "guia_implementacao",
      content: state as unknown as Record<string, unknown>,
      status: "draft",
    });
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
        title="Guia de Implementação"
        description="Para cada tarefa: como aplicar, um exemplo pronto e os cuidados. Feito para o time consultar durante a execução."
      />

      {tasks.length === 0 ? (
        <CoreEmptyState icon={BookOpen} title="Nenhuma tarefa no plano ainda">
          As tarefas chegam aqui quando o Plano de 16 Semanas da Arquitetura
          é sincronizado com o quadro de execução.
        </CoreEmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-xl border border-border bg-card p-3 md:max-h-[640px] md:overflow-auto">
            <div className="px-2 pb-2 pt-1">
              <p className="text-sm font-semibold">Tarefas</p>
              <p className="text-xs text-muted-foreground">{tasks.length} no ciclo</p>
            </div>
            <Select
              value={selectedTaskId ?? ""}
              onValueChange={(v) => setSelectedTaskId(v)}
            >
              <SelectTrigger className="md:hidden h-9">
                <SelectValue placeholder="Selecione uma tarefa" />
              </SelectTrigger>
              <SelectContent>
                {tasks.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ul className="hidden md:block space-y-1">
              {tasks.map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => setSelectedTaskId(t.id)}
                    className={cn(
                      "w-full rounded-lg px-2 py-2 text-left text-xs transition-colors",
                      selectedTaskId === t.id
                        ? "bg-primary/10 text-foreground ring-1 ring-primary/30"
                        : "hover:bg-muted/60",
                    )}
                  >
                    <span className="block font-medium leading-tight">
                      {t.title}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {PILAR_LABELS[t.pilar as Pilar]} · Semana {t.week_number}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <div className="min-w-0 space-y-4">
            {selectedTask ? (
              <>
                <CorePanel
                  title={selectedTask.title}
                  description={
                    <>
                      {PILAR_LABELS[selectedTask.pilar as Pilar]} · Semana{" "}
                      {selectedTask.week_number}
                      {selectedTask.owner_name
                        ? ` · ${selectedTask.owner_name}`
                        : ""}
                    </>
                  }
                  action={(() => {
                    const status = String(selectedTask.status);
                    const meta = TASK_STATUS[status];
                    return (
                      <Chip tone={meta?.tone ?? "neutral"}>
                        {meta?.label ?? status}
                      </Chip>
                    );
                  })()}
                />

                <Section
                  icon={ListOrdered}
                  label="Instrução"
                  hint="Passo a passo do como fazer."
                  value={entry.instrucao}
                  onChange={(v) =>
                    selectedTaskId &&
                    patchEntry(selectedTaskId, { instrucao: v })
                  }
                  readOnly={!canEdit}
                />
                <Section
                  icon={Lightbulb}
                  label="Exemplo"
                  hint="Um caso pronto que o time pode adaptar."
                  value={entry.exemplo}
                  onChange={(v) =>
                    selectedTaskId &&
                    patchEntry(selectedTaskId, { exemplo: v })
                  }
                  readOnly={!canEdit}
                />
                <Section
                  icon={TriangleAlert}
                  label="Observações"
                  hint="Riscos, exceções e dependências."
                  value={entry.observacoes}
                  onChange={(v) =>
                    selectedTaskId &&
                    patchEntry(selectedTaskId, { observacoes: v })
                  }
                  readOnly={!canEdit}
                />

                {canEdit ? (
                  <div className="flex justify-end">
                    <Button onClick={save} disabled={upsert.isPending}>
                      {upsert.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <Save className="h-4 w-4 mr-2" />
                      )}
                      Salvar guia
                    </Button>
                  </div>
                ) : null}
              </>
            ) : (
              <CoreEmptyState icon={MousePointerClick}>
                Selecione uma tarefa para ver o guia.
              </CoreEmptyState>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Section({
  icon,
  label,
  hint,
  value,
  onChange,
  readOnly,
}: {
  icon: LucideIcon;
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  readOnly: boolean;
}) {
  return (
    <CorePanel icon={icon} title={label} description={hint}>
      <Textarea
        disabled={readOnly}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={5}
        placeholder={readOnly ? "—" : `Escreva a ${label.toLowerCase()}...`}
      />
    </CorePanel>
  );
}

void Label;
