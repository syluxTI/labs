import { Fragment, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Rows3,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import type { ClientMetrics } from "@/hooks/core/useCorePortfolio";
import {
  FASES_ORDEM,
  FASE_BG_COLORS,
  FASE_LABELS,
  PLANO_EXECUCAO_WEEKS,
  type Fase,
} from "@/lib/core-methodology";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { cn } from "@/lib/utils";

type ColKey =
  | "company"
  | "fase"
  | "week"
  | "execution"
  | "nps"
  | "alerts"
  | "cs"
  | "next";

interface ColDef {
  key: ColKey;
  label: string;
  align?: "left" | "right" | "center";
  /** Coluna sempre disponível (não escondida por falta de dado). */
  always?: boolean;
  hasData: (cs: ClientMetrics[]) => boolean;
  sortValue: (c: ClientMetrics) => number | string;
}

const faseIndex = (f: Fase | null) => (f ? FASES_ORDEM.indexOf(f) : -1);

const COLUMNS: ColDef[] = [
  {
    key: "company",
    label: "Empresa",
    always: true,
    hasData: () => true,
    sortValue: (c) => (c.company_name ?? "").toLowerCase(),
  },
  {
    key: "fase",
    label: "Fase",
    hasData: (cs) => cs.some((c) => c.current_fase),
    sortValue: (c) => faseIndex(c.current_fase),
  },
  {
    key: "week",
    label: "Semana",
    align: "center",
    hasData: (cs) => cs.some((c) => c.current_week !== null),
    sortValue: (c) => c.current_week ?? -1,
  },
  {
    key: "execution",
    label: "Execução",
    hasData: (cs) => cs.some((c) => c.plan_total > 0),
    sortValue: (c) => (c.plan_total > 0 ? c.execution_rate : -1),
  },
  {
    key: "nps",
    label: "NPS",
    align: "center",
    hasData: (cs) => cs.some((c) => c.nps_score !== null),
    sortValue: (c) => c.nps_score ?? -Infinity,
  },
  {
    key: "alerts",
    label: "Alertas",
    align: "center",
    always: true,
    hasData: () => true,
    sortValue: (c) => c.alerts.length,
  },
  {
    key: "cs",
    label: "CS",
    always: true,
    hasData: () => true,
    sortValue: (c) => (c.cs_name ?? "").toLowerCase(),
  },
  {
    key: "next",
    label: "Próxima reunião",
    hasData: (cs) => cs.some((c) => c.next_meeting_at),
    sortValue: (c) => c.next_meeting_at ?? "",
  },
];

const PAGE_SIZE = 10;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

function alertTone(n: number): Tone {
  if (n >= 3) return "red";
  if (n >= 1) return "amber";
  return "neutral";
}

function nextMeetingLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ClientsTable({ clients }: { clients: ClientMetrics[] }) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<{ key: ColKey; dir: "asc" | "desc" }>({
    key: "alerts",
    dir: "desc",
  });
  const [page, setPage] = useState(0);
  const [grouped, setGrouped] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // Visibilidade inicial: esconde colunas sem nenhum dado (exceto as fixas).
  const [visible, setVisible] = useState<Record<ColKey, boolean> | null>(null);
  const resolvedVisible = useMemo(() => {
    if (visible) return visible;
    const v = {} as Record<ColKey, boolean>;
    for (const col of COLUMNS) v[col.key] = col.always || col.hasData(clients);
    return v;
  }, [visible, clients]);
  const cols = COLUMNS.filter((c) => resolvedVisible[c.key]);

  const sorted = useMemo(() => {
    const def = COLUMNS.find((c) => c.key === sort.key)!;
    const arr = [...clients];
    arr.sort((a, b) => {
      const va = def.sortValue(a);
      const vb = def.sortValue(b);
      const cmp =
        typeof va === "string" || typeof vb === "string"
          ? String(va).localeCompare(String(vb))
          : va - vb;
      return sort.dir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [clients, sort]);

  const toggleSort = (key: ColKey) =>
    setSort((p) =>
      p.key === key
        ? { key, dir: p.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "company" || key === "cs" ? "asc" : "desc" },
    );

  const pageCount = Math.ceil(sorted.length / PAGE_SIZE);
  const pageRows = grouped
    ? sorted
    : sorted.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  // Agrupa por fase (preserva a ordem de sorted dentro de cada grupo).
  const groups = useMemo(() => {
    if (!grouped) return null;
    const map = new Map<string, ClientMetrics[]>();
    for (const c of sorted) {
      const k = c.current_fase ?? "_sem_fase";
      (map.get(k) ?? map.set(k, []).get(k)!).push(c);
    }
    const order = [...FASES_ORDEM, "_sem_fase"];
    return order
      .filter((k) => map.has(k))
      .map((k) => ({ key: k, rows: map.get(k)! }));
  }, [grouped, sorted]);

  const renderCell = (c: ClientMetrics, key: ColKey) => {
    switch (key) {
      case "company":
        return (
          <TableCell className="font-medium max-w-[200px] truncate">
            {c.company_name ?? "(sem empresa)"}
          </TableCell>
        );
      case "fase":
        return (
          <TableCell>
            {c.current_fase ? (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
                <span
                  aria-hidden
                  className={cn("h-2 w-2 shrink-0 rounded-full", FASE_BG_COLORS[c.current_fase])}
                />
                {FASE_LABELS[c.current_fase]}
              </span>
            ) : (
              <span className="text-muted-foreground text-xs">—</span>
            )}
          </TableCell>
        );
      case "week":
        return (
          <TableCell className="text-center text-xs">
            {c.current_week !== null ? (
              <div className="flex flex-col items-center gap-0.5 min-w-[64px]">
                <span className="tabular-nums">
                  {c.current_week}/{PLANO_EXECUCAO_WEEKS}
                </span>
                <Progress
                  value={(c.current_week / PLANO_EXECUCAO_WEEKS) * 100}
                  className="h-1 w-14"
                />
              </div>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </TableCell>
        );
      case "execution":
        return (
          <TableCell>
            {c.plan_total > 0 ? (
              <div className="flex items-center gap-2 min-w-[120px]">
                <Progress value={Math.round(c.execution_rate * 100)} className="h-1.5 flex-1" />
                <span className="text-xs tabular-nums w-9 text-right">
                  {Math.round(c.execution_rate * 100)}%
                </span>
              </div>
            ) : (
              <span className="text-muted-foreground text-xs italic">Não iniciado</span>
            )}
          </TableCell>
        );
      case "nps":
        return (
          <TableCell className="text-center tabular-nums text-xs">
            {c.nps_score !== null ? (
              c.nps_score
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </TableCell>
        );
      case "alerts":
        return (
          <TableCell className="text-center">
            <Chip tone={alertTone(c.alerts.length)} className="tabular-nums">
              {c.alerts.length}
            </Chip>
          </TableCell>
        );
      case "cs":
        return (
          <TableCell className="max-w-[160px]">
            {c.cs_name ? (
              <div className="flex items-center gap-2 min-w-0">
                <Avatar className="h-6 w-6 shrink-0">
                  <AvatarFallback className="text-[10px]">
                    {initials(c.cs_name)}
                  </AvatarFallback>
                </Avatar>
                <span className="text-xs truncate">{c.cs_name}</span>
              </div>
            ) : (
              <Chip tone="amber">Sem CS</Chip>
            )}
          </TableCell>
        );
      case "next":
        return (
          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
            {c.next_meeting_at ? nextMeetingLabel(c.next_meeting_at) : "—"}
          </TableCell>
        );
    }
  };

  const renderRow = (c: ClientMetrics) => (
    <TableRow
      key={c.engagement_id}
      className="cursor-pointer"
      onClick={() => navigate(`/core/engagements/${c.engagement_id}`)}
    >
      {cols.map((col) => (
        <Fragment key={col.key}>{renderCell(c, col.key)}</Fragment>
      ))}
    </TableRow>
  );

  const toggleCollapse = (k: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  return (
    <section className="flex flex-col rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Users className="h-4 w-4 shrink-0 text-primary" />
            Clientes
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {sorted.length} cliente{sorted.length === 1 ? "" : "s"} — clique numa linha para abrir.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={grouped ? "secondary" : "outline"}
            size="sm"
            onClick={() => setGrouped((g) => !g)}
            aria-pressed={grouped}
          >
            <Rows3 className="h-4 w-4 mr-1.5" /> Agrupar por fase
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Configurar colunas">
                <SlidersHorizontal className="h-4 w-4 mr-1.5" /> Colunas
              </Button>
            </DropdownMenuTrigger>
            {/* Portal no <body>: no Hub fica fora do `.core-theme` — tema explícito. */}
            <DropdownMenuContent align="end" className="core-theme dark">
              <DropdownMenuLabel>Colunas visíveis</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {COLUMNS.map((col) => (
                <DropdownMenuCheckboxItem
                  key={col.key}
                  checked={resolvedVisible[col.key]}
                  disabled={col.always}
                  onCheckedChange={(checked) =>
                    setVisible({ ...resolvedVisible, [col.key]: !!checked })
                  }
                  onSelect={(e) => e.preventDefault()}
                >
                  {col.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="pb-2">
        {sorted.length === 0 ? (
          <CoreEmptyState icon={Users} title="Nenhum cliente para exibir" className="mx-5 mb-3">
            Ajuste a busca ou os filtros para ver outros clientes.
          </CoreEmptyState>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {cols.map((col) => (
                    <TableHead
                      key={col.key}
                      className={`h-10 cursor-pointer select-none whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] hover:text-foreground ${
                        col.align === "right"
                          ? "text-right"
                          : col.align === "center"
                            ? "text-center"
                            : ""
                      }`}
                      onClick={() => toggleSort(col.key)}
                    >
                      <span
                        className={`inline-flex items-center gap-1 ${
                          col.align === "right" ? "flex-row-reverse" : ""
                        }`}
                      >
                        {col.label}
                        {sort.key === col.key &&
                          (sort.dir === "asc" ? (
                            <ArrowUp className="h-3 w-3" />
                          ) : (
                            <ArrowDown className="h-3 w-3" />
                          ))}
                      </span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {grouped && groups
                  ? groups.map((g) => {
                      const isCollapsed = collapsed.has(g.key);
                      const label =
                        g.key === "_sem_fase"
                          ? "Sem fase"
                          : FASE_LABELS[g.key as Fase];
                      return (
                        <Fragment key={g.key}>
                          <TableRow
                            className="bg-muted/60 hover:bg-muted/60"
                            onClick={() => toggleCollapse(g.key)}
                          >
                            <TableCell
                              colSpan={cols.length}
                              className="cursor-pointer font-medium text-xs"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                {isCollapsed ? (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                                {label}
                                <span className="text-muted-foreground font-normal">
                                  ({g.rows.length})
                                </span>
                              </span>
                            </TableCell>
                          </TableRow>
                          {!isCollapsed && g.rows.map(renderRow)}
                        </Fragment>
                      );
                    })
                  : pageRows.map(renderRow)}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      {!grouped && pageCount > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3">
          <span className="text-xs tabular-nums text-muted-foreground">
            Página {page + 1} de {pageCount}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              Próxima
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
