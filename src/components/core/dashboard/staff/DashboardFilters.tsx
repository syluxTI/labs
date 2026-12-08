import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Search, X } from "lucide-react";
import {
  CICLOS_MATURIDADE,
  CICLO_LABELS,
  FASES_ORDEM,
  FASE_LABELS,
  type CicloMaturidade,
  type Fase,
} from "@/lib/core-methodology";
import { ALL, PERIOD_OPTIONS, type FilterState } from "./filters";

/**
 * Os `SelectContent` são portais no <body>. No CORE o `<html>` já carrega o
 * tema; no Hub (que embute este dashboard) não — tema explícito nos dois.
 */
const PORTAL_THEME = "core-theme dark";

interface Props {
  filters: FilterState;
  csOptions: { id: string; name: string }[];
  onChange: (patch: Partial<FilterState>) => void;
  onExport: () => void;
}

export default function DashboardFilters({
  filters,
  csOptions,
  onChange,
  onExport,
}: Props) {
  const csLabel = csOptions.find((c) => c.id === filters.cs)?.name;
  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (filters.search.trim())
    chips.push({
      key: "search",
      label: `"${filters.search.trim()}"`,
      clear: () => onChange({ search: "" }),
    });
  if (filters.cs !== ALL)
    chips.push({
      key: "cs",
      label: `CS: ${csLabel ?? filters.cs}`,
      clear: () => onChange({ cs: ALL }),
    });
  if (filters.fase !== ALL)
    chips.push({
      key: "fase",
      label: `Fase: ${FASE_LABELS[filters.fase as Fase]}`,
      clear: () => onChange({ fase: ALL }),
    });
  if (filters.ciclo !== ALL)
    chips.push({
      key: "ciclo",
      label: `Ciclo: ${CICLO_LABELS[filters.ciclo as CicloMaturidade]}`,
      clear: () => onChange({ ciclo: ALL }),
    });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder="Buscar cliente ou empresa…"
            className="pl-8 h-9"
            aria-label="Buscar cliente"
          />
        </div>

        <Select value={filters.cs} onValueChange={(v) => onChange({ cs: v })}>
          <SelectTrigger className="w-[160px] h-9">
            <SelectValue placeholder="CS" />
          </SelectTrigger>
          <SelectContent className={PORTAL_THEME}>
            <SelectItem value={ALL}>Todos os CSs</SelectItem>
            {csOptions.map((cs) => (
              <SelectItem key={cs.id} value={cs.id}>
                {cs.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.fase}
          onValueChange={(v) => onChange({ fase: v as FilterState["fase"] })}
        >
          <SelectTrigger className="w-[150px] h-9">
            <SelectValue placeholder="Fase" />
          </SelectTrigger>
          <SelectContent className={PORTAL_THEME}>
            <SelectItem value={ALL}>Todas as fases</SelectItem>
            {FASES_ORDEM.map((f) => (
              <SelectItem key={f} value={f}>
                {FASE_LABELS[f]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.ciclo}
          onValueChange={(v) => onChange({ ciclo: v as FilterState["ciclo"] })}
        >
          <SelectTrigger className="w-[170px] h-9">
            <SelectValue placeholder="Ciclo" />
          </SelectTrigger>
          <SelectContent className={PORTAL_THEME}>
            <SelectItem value={ALL}>Todos os ciclos</SelectItem>
            {CICLOS_MATURIDADE.map((c) => (
              <SelectItem key={c} value={c}>
                {CICLO_LABELS[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={String(filters.period)}
          onValueChange={(v) => onChange({ period: Number(v) })}
        >
          <SelectTrigger className="w-[120px] h-9" aria-label="Período de comparação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={PORTAL_THEME}>
            {PERIOD_OPTIONS.map((p) => (
              <SelectItem key={p.value} value={String(p.value)}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button variant="outline" size="sm" className="h-9" onClick={onExport}>
          <Download className="h-4 w-4 mr-1.5" /> Exportar CSV
        </Button>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <Badge
              key={chip.key}
              variant="secondary"
              className="gap-1 rounded-md pl-2 pr-1 font-normal"
            >
              {chip.label}
              <button
                type="button"
                onClick={chip.clear}
                aria-label={`Remover filtro ${chip.label}`}
                className="hover:bg-muted-foreground/20 rounded-sm p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}
