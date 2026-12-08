import { useParams } from "react-router-dom";
import { useParticipants } from "@/hooks/core/useParticipants";
import { planoParaKanban, type PlanoSemana } from "@/lib/core/plano-kanban";
import { useMemo, useState } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useSyncPlanoKanban,
  usePlanProgress,
  useUpdatePlanAction,
  useEvidenceRejections,
  type PlanActionProgress,
  type EvidenceRejection,
} from "@/hooks/core/usePlanProgress";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  Calendar,
  GripVertical,
  KanbanSquare,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Target,
  User,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { arrasteDoCard, useAlcaDeArraste } from "@/hooks/useAlcaDeArraste";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  ProveTaskButton,
  RejectionHistoryDialog,
  ViewEvidenceDialog,
} from "@/components/core/plano/ProvaDaTarefa";
import { EVIDENCE_STATUS_META } from "@/components/core/plano/evidenceStatusMeta";
import { PlanoDoCliente } from "@/components/core/cliente/PlanoDoCliente";
import {
  PILAR_LABELS,
  type Pilar,
} from "@/lib/core-methodology";
import { estadoDaProva } from "@/lib/core/tarefas-do-plano";
import { cn } from "@/lib/utils";

type KanbanStatus = "pending" | "in_review" | "in_progress" | "done" | "refused";

const COLUMNS: Array<{
  id: KanbanStatus;
  label: string;
  bg: string;
  accent: string;
  dot: string;
}> = [
  {
    id: "pending",
    label: "Backlog",
    bg: "bg-muted/40",
    accent: "border-muted-foreground/40",
    dot: "bg-muted-foreground/60",
  },
  {
    id: "in_review",
    label: "A fazer",
    bg: "bg-primary/10",
    accent: "border-primary/40",
    dot: "bg-primary",
  },
  {
    id: "in_progress",
    label: "Em execução",
    bg: "bg-blue-500/10",
    accent: "border-blue-500/40",
    dot: "bg-blue-500 animate-pulse",
  },
  {
    id: "done",
    label: "Concluído",
    bg: "bg-emerald-500/10",
    accent: "border-emerald-500/40",
    dot: "bg-emerald-500",
  },
  {
    id: "refused",
    label: "Recusado pelo Cliente",
    bg: "bg-red-500/10",
    accent: "border-red-500/40",
    dot: "bg-red-500",
  },
];

const COLUMN_IDS = new Set<string>(COLUMNS.map((c) => c.id));

function columnOf(status: string | null | undefined): KanbanStatus {
  return status && COLUMN_IDS.has(status)
    ? (status as KanbanStatus)
    : "pending";
}

interface OkrContent {
  pilar: Pilar;
  objetivo: string;
  krs: Array<{ id: string; text: string }>;
}

/**
 * Fase 5 — Plano de Execução (Kanban).
 *
 * 4-column board over plan_action_progress: Backlog → Em execução → Em
 * validação → Concluído. Drag a card or use the inline status select to
 * advance it. Each card surfaces: tarefa, KR vinculado, responsável, prazo
 * (semana). Filterable by pilar.
 *
 * DONO e LÍDER têm o quadro deles (`PlanoDoCliente`, no design system da
 * visão do cliente) — mesmas regras de mover e de provar, sem as
 * ferramentas do consultor.
 */
export default function KanbanPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isOwner, isLeader, isStaff } = useCoreRole();
  if ((isOwner || isLeader) && !isStaff) {
    return <PlanoDoCliente engagementId={engagementId} />;
  }
  return <KanbanBody engagementId={engagementId} />;
}

/**
 * Corpo do Plano de Execução, route-free — usado pela rota do cliente acima e
 * embutido pelo `ExecucaoPanel` (console de Empresas), onde o consultor opera
 * o mesmo board sem entrar na visão do cliente.
 *
 * `showHeader={false}` troca o `CorePageHeader` por uma barra compacta com o
 * contador e o "Sincronizar" (o painel da fase já traz o título) e omite as
 * "Regras do plano", que falam com o cliente. `readOnly` desliga mover/provar
 * (ciclo encerrado no console).
 */
export function KanbanBody({
  engagementId,
  showHeader = true,
  readOnly = false,
}: {
  engagementId: string | undefined;
  showHeader?: boolean;
  readOnly?: boolean;
}) {
  const { isStaff, isOwner, isLeader, pilaresResponsaveis } = useCoreRole();
  const { isCS } = useAuthContext();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: rows, isLoading: rowsLoading } = usePlanProgress(cycle?.id);
  const { data: okrPrincipal } = useArtifactByType(cycle?.id, "okr", {
    pilar: cycle?.pilar_principal as Pilar | undefined,
  });
  const { data: okrSecundario } = useArtifactByType(cycle?.id, "okr", {
    pilar: cycle?.pilar_secundario as Pilar | undefined,
  });
  const { data: rejectionsByTask } = useEvidenceRejections(cycle?.id);
  const update = useUpdatePlanAction();
  const { data: participants } = useParticipants(engagementId);
  const { data: planoPrincipal } = useArtifactByType(cycle?.id, "plano_16_semanas", {
    pilar: cycle?.pilar_principal as Pilar | undefined,
  });
  const { data: planoSecundario } = useArtifactByType(cycle?.id, "plano_16_semanas", {
    pilar: cycle?.pilar_secundario as Pilar | undefined,
  });
  const syncKanban = useSyncPlanoKanban();

  // Reconstrói os cards a partir do Plano aprovado (fase 4). Normalmente o
  // sync acontece sozinho ao aprovar o plano; o botão cobre replanejamentos
  // e ciclos aprovados antes dessa automação. Não perde progresso: ação já
  // existente só atualiza texto/semana/dono.
  function sincronizarComPlano() {
    if (!cycle) return;
    const nomesPorId = new Map(
      (participants ?? []).map((p) => [p.user_id, p.full_name ?? p.email ?? ""]),
    );
    // Pareia cada artifact ao pilar do ciclo que o buscou: sem pilar
    // secundário a segunda query volta SEM filtro (o mesmo plano do
    // principal) e o lote duplicaria as ações.
    const fontes: Array<[string | null | undefined, typeof planoPrincipal]> = [
      [cycle.pilar_principal, planoPrincipal],
      [cycle.pilar_secundario, planoSecundario],
    ];
    const rows = fontes.flatMap(([pilarDoCiclo, art]) => {
      if (!pilarDoCiclo || !art?.content || typeof art.content !== "object")
        return [];
      if ((art as { pilar?: string }).pilar !== pilarDoCiclo) return [];
      const weeks = (art.content as { weeks?: PlanoSemana[] }).weeks;
      if (!weeks) return [];
      return planoParaKanban(weeks, {
        cycleId: cycle.id,
        pilar: pilarDoCiclo,
        nomesPorId,
      });
    });
    syncKanban.mutate({ cycleId: cycle.id, rows });
  }
  const temPlano = !!(planoPrincipal ?? planoSecundario);

  // A pure leader (líder, not staff) só enxerga as tarefas do(s) seu(s)
  // pilar(es). Staff (consultor/admin) e o dono veem o board completo.
  const restrictToOwnPilares = isLeader && !isStaff;

  // Card sendo arrastado — usado para decidir, em cada coluna, se o drop é
  // permitido (líder não pode soltar em "Concluído").
  const [draggingRow, setDraggingRow] = useState<PlanActionProgress | null>(
    null,
  );

  const krLabels = useMemo(() => {
    const map = new Map<string, { pilar: Pilar; label: string }>();
    for (const okr of [okrPrincipal, okrSecundario]) {
      if (!okr) continue;
      const c = okr.content as Partial<OkrContent>;
      const pilar = (okr.pilar as Pilar) ?? c.pilar;
      if (!pilar) continue;
      (c.krs ?? []).forEach((kr, idx) =>
        map.set(`${pilar}:${kr.id}`, {
          pilar,
          label: kr.text || `KR${idx + 1}`,
        }),
      );
    }
    return map;
  }, [okrPrincipal, okrSecundario]);

  // O Backlog é a fila de preparo do consultor: tarefas que ainda não foram
  // liberadas. Na visão do cliente (dono e líder) a coluna não
  // aparece — e os cards nela também não, para que o contador de concluídas e
  // o estado vazio batam com o que está na tela.
  const visibleColumns = useMemo(
    () => (isStaff ? COLUMNS : COLUMNS.filter((c) => c.id !== "pending")),
    [isStaff],
  );

  const filteredRows = useMemo(() => {
    if (!rows) return [];
    let out = rows;
    if (restrictToOwnPilares) {
      out = out.filter((r) => pilaresResponsaveis.includes(r.pilar as Pilar));
    }
    if (!isStaff) {
      out = out.filter((r) => columnOf(r.status) !== "pending");
    }
    return out;
  }, [rows, restrictToOwnPilares, pilaresResponsaveis, isStaff]);

  const byColumn = useMemo(() => {
    const map: Record<KanbanStatus, PlanActionProgress[]> = {
      pending: [],
      in_progress: [],
      in_review: [],
      done: [],
      refused: [],
    };
    for (const r of filteredRows) {
      map[columnOf(r.status)].push(r);
    }
    return map;
  }, [filteredRows]);

  if (cycleLoading || rowsLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  // Per CORE methodology:
  //   • O consultor move cards livremente, sincroniza o quadro com o plano e
  //     revisa as provas.
  //   • O CLIENTE TAMBÉM MOVE (05/10/2026), arrastando ou pelo seletor, para
  //     qualquer coluna que vê — inclusive "Concluído". O dono move todos; o
  //     líder, só os do seu pilar (a RLS "leader update own pilar" é quem
  //     garante — o board dele já mostra só esses).
  //   • The leader proves execution to the consultor by attaching
  //     evidence on tasks of their own pilar.
  //   • CS é staff porém somente-leitura — não move cards.
  const canMove = isStaff && !isCS && !readOnly;
  const canProve = (rowPilar: string | null) => {
    if (readOnly || !isLeader) return false;
    if (pilaresResponsaveis.length === 0) return false;
    return !!rowPilar && pilaresResponsaveis.includes(rowPilar as Pilar);
  };
  const canMoveRow = (row: PlanActionProgress) =>
    canMove || (isOwner && !readOnly) || canProve(row.pilar);
  // As colunas que não aparecem (o Backlog, para o cliente) nem chegam a ser
  // renderizadas, então não há alvo de drop para elas.
  const canDropRow = (row: PlanActionProgress | null) =>
    !!row && canMoveRow(row);
  const totalDone = byColumn.done.length;
  const totalAll = filteredRows.length;

  const headerActions = (
    <>
      <Chip tone="neutral" className="text-[11px] tabular-nums">
        {totalDone}/{totalAll} concluídas
      </Chip>
      {canMove && temPlano ? (
        <Button
          variant="outline"
          size="sm"
          onClick={sincronizarComPlano}
          disabled={syncKanban.isPending}
          title="Reconstrói os cards a partir do Plano de 16 Semanas aprovado, sem perder o progresso das tarefas existentes."
        >
          {syncKanban.isPending ? (
            <Loader2 className="h-4 w-4 mr-1 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4 mr-1" />
          )}
          Sincronizar com o plano
        </Button>
      ) : null}
    </>
  );

  return (
    <div className={cn("space-y-6", showHeader && "max-w-[1400px]")}>
      {showHeader ? (
        <CorePageHeader
          fase="execucao_guiada"
          back={{
            to: `/core/engagements/${engagementId}/execucao`,
            label: "Execução Guiada",
          }}
          title="Plano de Execução"
          description="O quadro de tarefas do ciclo. Cada tarefa está ligada a um resultado-chave e avança de A fazer → Em execução → Concluído."
          actions={headerActions}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            O quadro de tarefas do ciclo, o mesmo que o cliente vê. Cada tarefa
            avança de Backlog → A fazer → Em execução → Concluído.
          </p>
          <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
        </div>
      )}

      {filteredRows.length === 0 ? (
        <CoreEmptyState
          icon={KanbanSquare}
          title="Nenhuma tarefa no quadro ainda"
          action={
            canMove && temPlano ? (
              <Button onClick={sincronizarComPlano} disabled={syncKanban.isPending}>
                {syncKanban.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                Sincronizar com o plano
              </Button>
            ) : undefined
          }
        >
          As tarefas nascem do Plano de 16 Semanas aprovado na Arquitetura.
        </CoreEmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {visibleColumns.map((col) => (
            <Column
              key={col.id}
              engagementId={engagementId}
              id={col.id}
              label={col.label}
              bg={col.bg}
              accent={col.accent}
              dot={col.dot}
              items={byColumn[col.id]}
              columns={visibleColumns}
              krLabels={krLabels}
              rejectionsByTask={rejectionsByTask}
              canReview={canMove}
              canProve={canProve}
              canMoveRow={canMoveRow}
              canDropRow={canDropRow}
              draggingRow={draggingRow}
              setDraggingRow={setDraggingRow}
              onMove={(rowId, status) =>
                update.mutate({ id: rowId, status })
              }
            />
          ))}
        </div>
      )}

      {showHeader ? (
        <CorePanel
          icon={ShieldCheck}
          title="Regras do plano"
          description="Valem para todo Plano de Execução do CORE."
        >
          <ul className="space-y-2 text-sm text-muted-foreground">
            {[
              "Toda tarefa está ligada a um resultado-chave (KR).",
              "Todo resultado-chave é medido por um indicador (KPI).",
              "A execução é do seu time — o consultor conduz e valida.",
              "O acompanhamento é quinzenal (atas), e os indicadores são medidos no Controle.",
            ].map((regra) => (
              <li key={regra} className="flex items-start gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                <span>{regra}</span>
              </li>
            ))}
          </ul>
        </CorePanel>
      ) : null}
    </div>
  );
}

function Column({
  engagementId,
  id,
  label,
  bg,
  accent,
  dot,
  items,
  columns,
  krLabels,
  rejectionsByTask,
  canReview,
  canProve,
  canMoveRow,
  canDropRow,
  draggingRow,
  setDraggingRow,
  onMove,
}: {
  engagementId: string | undefined;
  id: KanbanStatus;
  label: string;
  bg: string;
  accent: string;
  dot: string;
  items: PlanActionProgress[];
  columns: typeof COLUMNS;
  krLabels: Map<string, { pilar: Pilar; label: string }>;
  rejectionsByTask: Map<string, EvidenceRejection[]> | undefined;
  canReview: boolean;
  canProve: (rowPilar: string | null) => boolean;
  canMoveRow: (row: PlanActionProgress) => boolean;
  canDropRow: (row: PlanActionProgress | null) => boolean;
  draggingRow: PlanActionProgress | null;
  setDraggingRow: (row: PlanActionProgress | null) => void;
  onMove: (rowId: string, status: KanbanStatus) => void;
}) {
  const [hover, setHover] = useState(false);
  const droppable = canDropRow(draggingRow);
  return (
    <div
      className={`rounded-xl ${bg} border-t-2 ${accent} border-x border-b border-border p-3 min-h-[160px] transition-all ${hover && droppable ? "ring-2 ring-primary/40 scale-[1.01]" : ""}`}
      onDragOver={(e) => {
        if (!droppable) return;
        e.preventDefault();
        setHover(true);
      }}
      onDragLeave={() => setHover(false)}
      onDrop={() => {
        setHover(false);
        if (!draggingRow || !droppable) return;
        onMove(draggingRow.id, id);
      }}
    >
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${dot}`} />
          <h3 className="text-sm font-semibold leading-tight">{label}</h3>
        </div>
        <span className="rounded-md border border-border bg-card px-2 py-0.5 text-xs font-semibold tabular-nums">
          {items.length}
        </span>
      </div>
      <ul className="space-y-2 max-h-[calc(100vh-320px)] overflow-y-auto pr-1">
        {items.length === 0 ? (
          <li className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
            Nenhuma tarefa aqui.
          </li>
        ) : (
          items.map((row) => (
            <KanbanCard
              key={row.id}
              engagementId={engagementId}
              row={row}
              kr={
                row.action_key
                  ? krLabels.get(`${row.pilar}:${row.action_key}`) ?? null
                  : null
              }
              rejections={rejectionsByTask?.get(row.id) ?? []}
              columns={columns}
              canReview={canReview}
              canProve={canProve(row.pilar)}
              canMove={canMoveRow(row)}
              currentColumn={id}
              onMove={onMove}
              onDragStartRow={() => setDraggingRow(row)}
              onDragEndRow={() => setDraggingRow(null)}
            />
          ))
        )}
      </ul>
    </div>
  );
}

function KanbanCard({
  engagementId,
  row,
  kr,
  rejections,
  columns,
  canReview,
  canProve,
  canMove,
  currentColumn,
  onMove,
  onDragStartRow,
  onDragEndRow,
}: {
  engagementId: string | undefined;
  row: PlanActionProgress;
  kr: { pilar: Pilar; label: string } | null;
  rejections: EvidenceRejection[];
  columns: typeof COLUMNS;
  canReview: boolean;
  canProve: boolean;
  canMove: boolean;
  currentColumn: KanbanStatus;
  onMove: (rowId: string, status: KanbanStatus) => void;
  onDragStartRow: () => void;
  onDragEndRow: () => void;
}) {
  const blocked = row.status === "blocked";
  const evStatus = estadoDaProva(row);
  const hasEvidence = evStatus !== null;
  // Arrasta pela alça; o resto do card deixa selecionar e copiar o texto.
  const alca = useAlcaDeArraste(canMove);
  return (
    <li
      draggable={alca.draggable}
      onDragStart={(e) => {
        if (!canMove || !arrasteDoCard(e)) return;
        e.dataTransfer.setData("text/plan-action-id", row.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStartRow();
      }}
      onDragEnd={() => {
        alca.desarmar();
        onDragEndRow();
      }}
      className="p-3 rounded-lg bg-card border border-border space-y-2"
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium leading-snug">{row.title}</p>
        {canMove ? (
          <span
            {...alca.alcaProps}
            title="Arraste para mover"
            aria-hidden
            className="-mr-1 shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Target className="h-3 w-3" />
          {kr ? kr.label.slice(0, 60) : `${PILAR_LABELS[row.pilar as Pilar]}`}
        </span>
        {row.owner_name ? (
          <span className="inline-flex items-center gap-1">
            <User className="h-3 w-3" /> {row.owner_name}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1">
          <Calendar className="h-3 w-3" /> Semana {row.week_number}
        </span>
        {blocked ? (
          <span className="inline-flex items-center gap-1 text-red-400">
            <AlertTriangle className="h-3 w-3" /> Bloqueada
          </span>
        ) : null}
        {evStatus ? (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-1.5 font-medium ${EVIDENCE_STATUS_META[evStatus].badge}`}
          >
            {(() => {
              const Icon = EVIDENCE_STATUS_META[evStatus].Icon;
              return <Icon className="h-3 w-3" />;
            })()}
            {EVIDENCE_STATUS_META[evStatus].label}
          </span>
        ) : null}
      </div>

      {/* Quem pode mover (consultor e cliente): select de status — o único
          jeito de mover no celular, onde arrastar não funciona. Só oferece as
          colunas que a pessoa vê. */}
      {canMove ? (
        <Select
          value={currentColumn}
          onValueChange={(v) => onMove(row.id, v as KanbanStatus)}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {columns.map((c) => (
              <SelectItem key={c.id} value={c.id} className="text-xs">
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

      {/* Consultor: popup com a prova enviada pelo líder, para revisar.
          Líder responsável: envia a prova. */}
      {canReview ? (
        hasEvidence ? (
          <ViewEvidenceDialog row={row} rejections={rejections} />
        ) : null
      ) : canProve ? (
        <ProveTaskButton
          engagementId={engagementId}
          row={row}
          rejections={rejections}
        />
      ) : null}

      {/* Histórico de rejeições — visível a todos que veem o board
          (staff incl. CS, dono e líder), somente leitura. */}
      {rejections.length > 0 ? (
        <RejectionHistoryDialog row={row} rejections={rejections} />
      ) : null}
    </li>
  );
}

