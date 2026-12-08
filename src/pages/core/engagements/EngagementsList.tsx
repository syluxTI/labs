import { Link } from "react-router-dom";
import { useState, useMemo } from "react";
import {
  useEngagements,
  type EngagementWithRelations,
} from "@/hooks/core/useEngagements";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import {
  useActiveCycle,
  useActiveCyclesByEngagement,
} from "@/hooks/core/useCycles";
import { usePhaseQuests } from "@/hooks/core/usePhaseQuests";
import {
  FASE_LABELS,
  FASE_BG_COLORS,
  FASE_BORDER_COLORS,
  FASES_ORDEM,
  CICLO_LABELS,
  CICLOS_MATURIDADE,
  type Fase,
  type CicloMaturidade,
} from "@/lib/core-methodology";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  Search,
  FolderOpen,
  CheckCircle2,
  Circle,
  X,
} from "lucide-react";

type StatusFilter = "all" | "onboarding" | "active" | "paused" | "completed";
type CicloFilter = "all" | CicloMaturidade;
type FaseFilter = "all" | Fase;

/** Rótulos PT-BR do status do engagement (fallback quando não há ciclo/fase). */
const STATUS_LABELS: Record<string, string> = {
  onboarding: "Aguardando início",
  active: "Ativo",
  paused: "Pausado",
  completed: "Encerrado",
  cancelled: "Cancelado",
};

/** Staff view: list all CORE engagements (RLS restricts for non-staff). */
export default function EngagementsList() {
  const { isStaff } = useCoreRole();
  const { data, isLoading } = useEngagements();
  const { data: cyclesByEngagement } = useActiveCyclesByEngagement();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [ciclo, setCiclo] = useState<CicloFilter>("all");
  const [fase, setFase] = useState<FaseFilter>("all");

  const hasActiveFilter =
    status !== "all" || ciclo !== "all" || fase !== "all" || query.trim() !== "";

  const filtered = useMemo(() => {
    let rows = data ?? [];
    if (status !== "all") rows = rows.filter((r) => r.status === status);
    // Filtros por ciclo de maturidade / fase usam o ciclo ativo do engagement.
    if (ciclo !== "all") {
      rows = rows.filter(
        (r) => cyclesByEngagement?.get(r.id)?.ciclo_maturidade === ciclo,
      );
    }
    if (fase !== "all") {
      rows = rows.filter(
        (r) => cyclesByEngagement?.get(r.id)?.current_fase === fase,
      );
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      rows = rows.filter(
        (r) =>
          (r.company_name ?? "").toLowerCase().includes(q) ||
          (r.owner_name ?? "").toLowerCase().includes(q) ||
          (r.owner_email ?? "").toLowerCase().includes(q),
      );
    }
    return rows;
  }, [data, query, status, ciclo, fase, cyclesByEngagement]);

  return (
    <div className="space-y-6">
      <CorePageHeader
        eyebrow="Clientes"
        eyebrowIcon={FolderOpen}
        title="Jornada do Cliente"
        description="Clientes do programa CORE que você acompanha pelas 6 fases. Abra um para ver a jornada como o cliente vê."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 max-w-sm flex-1 basis-60">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por empresa, dono ou email..."
            className="pl-9"
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => setStatus(v as StatusFilter)}
        >
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="onboarding">Onboarding</SelectItem>
            <SelectItem value="active">Ativos</SelectItem>
            <SelectItem value="paused">Pausados</SelectItem>
            <SelectItem value="completed">Encerrados</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={ciclo}
          onValueChange={(v) => setCiclo(v as CicloFilter)}
        >
          <SelectTrigger className="w-full sm:w-52">
            <SelectValue placeholder="Ciclo de maturidade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os ciclos</SelectItem>
            {CICLOS_MATURIDADE.map((c) => (
              <SelectItem key={c} value={c}>
                {CICLO_LABELS[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={fase} onValueChange={(v) => setFase(v as FaseFilter)}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder="Etapa (fase)" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as etapas</SelectItem>
            {FASES_ORDEM.map((f, i) => (
              <SelectItem key={f} value={f}>
                {i + 1}. {FASE_LABELS[f]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasActiveFilter ? (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => {
              setQuery("");
              setStatus("all");
              setCiclo("all");
              setFase("all");
            }}
          >
            <X className="h-4 w-4 mr-1" /> Limpar
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <CoreEmptyState
          icon={FolderOpen}
          title="Nenhum acompanhamento encontrado"
          className="py-16"
        >
          {hasActiveFilter
            ? "Ajuste os filtros ou limpe a busca."
            : isStaff
              ? "O acompanhamento é criado automaticamente ao liberar o CORE para o cliente na aba Cadastros."
              : "Você não está vinculado a nenhum acompanhamento ainda."}
        </CoreEmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((e) => (
            <EngagementCard key={e.id} engagement={e} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Card de cliente na "Visão do Cliente". Mostra a fase atual da jornada CORE
 * (ponto colorido + borda) e o checklist das etapas dessa fase com seu estado
 * de conclusão — reusa `useActiveCycle` + `usePhaseQuests` (mesma lógica do
 * Mapa do CORE). Sem ciclo iniciado, cai num badge de status PT-BR sem checklist.
 */
function EngagementCard({
  engagement: e,
}: {
  engagement: EngagementWithRelations;
}) {
  const { data: cycle } = useActiveCycle(e.id);
  const { quests, isLoading } = usePhaseQuests(e.id);

  const currentFase = (cycle?.current_fase ?? null) as Fase | null;
  const faseQuests = currentFase ? quests[currentFase] ?? [] : [];
  const doneCount = faseQuests.filter((q) => q.done).length;
  // Etapa atual = primeira pendente na ordem da fase.
  const currentQuestId = faseQuests.find((q) => !q.done)?.id ?? null;

  const borderClass = currentFase
    ? FASE_BORDER_COLORS[currentFase]
    : "border-l-muted-foreground/40";

  return (
    <Link
      to={`/core/engagements/${e.id}`}
      className="block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <div
        className={cn(
          "h-full space-y-3 rounded-xl border border-l-4 border-border bg-card p-5 transition-colors hover:bg-muted/30",
          borderClass,
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-semibold">
              {e.company_name ?? "(sem empresa)"}
            </h3>
            <p className="text-sm text-muted-foreground truncate">
              Dono: {e.owner_name ?? e.owner_email ?? "—"}
              {cycle?.cycle_number ? ` · Ciclo ${cycle.cycle_number}` : ""}
            </p>
          </div>
          {currentFase ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium">
              <span
                aria-hidden
                className={cn("h-2 w-2 rounded-full", FASE_BG_COLORS[currentFase])}
              />
              {FASE_LABELS[currentFase]}
            </span>
          ) : (
            <Chip>{STATUS_LABELS[e.status] ?? e.status}</Chip>
          )}
        </div>

        {/* Status secundário quando não está 'active' mas há fase (pausado/encerrado) */}
        {currentFase && e.status !== "active" ? (
          <p className="text-xs text-muted-foreground">
            {STATUS_LABELS[e.status] ?? e.status}
          </p>
        ) : null}

        {/* Checklist das etapas da fase atual */}
        {currentFase ? (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {isLoading
                ? "Carregando etapas…"
                : `${doneCount}/${faseQuests.length} ${
                    faseQuests.length === 1 ? "etapa" : "etapas"
                  }`}
            </p>
            {isLoading ? (
              <div className="space-y-1.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-4 w-3/4" />
                ))}
              </div>
            ) : (
              <ul className="space-y-1">
                {faseQuests.map((q) => {
                  const isCurrent = q.id === currentQuestId;
                  return (
                    <li
                      key={q.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      {q.done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                      ) : (
                        <Circle
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isCurrent
                              ? "text-primary"
                              : "text-muted-foreground/60",
                          )}
                        />
                      )}
                      <span
                        className={cn(
                          "flex-1 truncate",
                          q.done
                            ? "text-muted-foreground line-through"
                            : isCurrent
                              ? "font-medium text-foreground"
                              : "text-foreground",
                        )}
                      >
                        {q.label}
                      </span>
                      {q.progress ? (
                        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                          {q.progress.done}/{q.progress.total}
                        </span>
                      ) : null}
                      {isCurrent ? (
                        <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          atual
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </Link>
  );
}
