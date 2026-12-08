import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { CoreClientePanel } from "@/components/core/CoreClientePanel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Building2,
  Clock,
  FileWarning,
  Headset,
  KanbanSquare,
  Search,
  User,
  Users,
} from "lucide-react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useCoreCarteira,
  type CarteiraItem,
} from "@/hooks/core/useCoreCarteira";
import { useConsultantSpecialties } from "@/hooks/useConsultantSpecialties";
import { pilaresDeEspecialidades } from "@/lib/consultant-specialties";
import {
  computeConsultantAttention,
  DOC_PILAR_LABELS,
  type ConsultantAttention,
} from "@/lib/core-consultant-attention";
import {
  FASES_ORDEM,
  FASE_BG_COLORS,
  FASE_LABELS,
  PILAR_LABELS,
  type Fase,
} from "@/lib/core-methodology";
import { cn } from "@/lib/utils";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";

/** "há X" desde o último update do ciclo — proxy de tempo na fase atual. */
function tempoNaFase(cycle: CarteiraItem["cycle"]): string | null {
  const since = cycle?.updated_at ?? cycle?.started_at;
  if (!since) return null;
  try {
    return formatDistanceToNow(parseISO(since), {
      addSuffix: true,
      locale: ptBR,
    });
  } catch {
    return null;
  }
}

/**
 * CS responsável pelo cliente. Source-of-truth: `engagement.cs_user_id`
 * (novo modelo, migration 20260522120000), com fallback pra
 * `cycle.cs_user_id` em dados legados — mesma regra da Carteira. O filtro
 * de equipe lia só o ciclo, e clientes com o CS gravado apenas no
 * engagement sumiam do chip do CS.
 */
function csIdOf(it: {
  engagement: object;
  cycle?: { cs_user_id?: string | null } | null;
}): string | null {
  const engCs = (it.engagement as { cs_user_id?: string | null }).cs_user_id;
  return engCs ?? it.cycle?.cs_user_id ?? null;
}

/**
 * Pipeline do CORE — kanban por fase com tabs Minha/Equipe (igual ao
 * pattern de Carteiras e Empresas). Read-only por enquanto: cards levam
 * pro engagement detail.
 *
 * "Meu pipeline": CS filtra por cs_user_id; consultor filtra por
 * especialidade × pilar do ciclo + docs pendentes de revisão (BRL-208,
 * ver core-consultant-attention). Admin/director veem só Equipe.
 */
export default function CorePipeline() {
  const { isStaff, isCS, isConsultant, user } = useAuthContext();
  const { data: items = [], isLoading } = useCoreCarteira();
  const { data: specialties = [], isLoading: specialtiesLoading } =
    useConsultantSpecialties(user?.id, { enabled: isConsultant });
  const [search, setSearch] = useState("");
  const [equipeStaffId, setEquipeStaffId] = useState<string>("all");
  const [panelEngagementId, setPanelEngagementId] = useState<string | null>(null);
  const openPanel = (engagementId: string) => setPanelEngagementId(engagementId);

  const mineItems = useMemo(() => {
    if (!user?.id) return [];
    // Consultor saiu do filtro porque o modelo atual não tem mais
    // "consultor responsável por cliente".
    return items.filter((it) => csIdOf(it) === user.id);
  }, [items, user?.id]);

  // Consultor: engagement → motivo pelo qual ele precisa da minha atenção
  // (pilar priorizado coberto pelas minhas especialidades e/ou docs
  // pendentes do meu pilar). Só entra no map quando isMine.
  const attentionByEngagement = useMemo(() => {
    const map = new Map<string, ConsultantAttention>();
    if (!isConsultant || specialties.length === 0) return map;
    const pilares = pilaresDeEspecialidades(specialties);
    for (const it of items) {
      const attention = computeConsultantAttention({
        pilares,
        pilarPrincipal: it.cycle?.pilar_principal,
        pilarSecundario: it.cycle?.pilar_secundario,
        pendingDocCountByPilar: it.pending_docs_by_pilar,
      });
      if (attention.isMine) map.set(it.engagement.id, attention);
    }
    return map;
  }, [items, specialties, isConsultant]);

  const consultantMineItems = useMemo(
    () => items.filter((it) => attentionByEngagement.has(it.engagement.id)),
    [items, attentionByEngagement],
  );

  const equipeStaffOptions = useMemo(() => {
    const set = new Map<string, string>();
    for (const it of items) {
      const csId = csIdOf(it);
      if (csId && it.cs_name) set.set(csId, it.cs_name);
    }
    return Array.from(set.entries()).map(([id, name]) => ({ id, name }));
  }, [items]);

  const equipeItems = useMemo(() => {
    if (equipeStaffId === "all") return items;
    return items.filter((it) => csIdOf(it) === equipeStaffId);
  }, [items, equipeStaffId]);

  if (!isStaff) {
    return <Navigate to="/core" replace />;
  }

  // Header + search reusados em ambos os layouts (CS com tabs, demais
  // direto na view de equipe).
  const header = (
    <div className="space-y-4">
      <CorePageHeader
        eyebrow="Gestão"
        eyebrowIcon={KanbanSquare}
        title="Pipeline"
        description="Engagements distribuídos pelas 6 fases do CORE."
      />
      <div className="relative w-full max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar por empresa, dono, e-mail ou CNPJ..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>
    </div>
  );

  const equipeContent = (
    <div className="space-y-3">
      {equipeStaffOptions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setEquipeStaffId("all")}
            className={cn(
              "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
              equipeStaffId === "all"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50",
            )}
          >
            <Users className="w-4 h-4" />
            Todos
          </button>
          {equipeStaffOptions.map((s) => {
            const initials = s.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return (
              <button
                key={s.id}
                onClick={() => setEquipeStaffId(s.id)}
                className={cn(
                  "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
                  equipeStaffId === s.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/50",
                )}
              >
                <Avatar className="w-6 h-6">
                  <AvatarFallback className="text-[10px]">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                {s.name}
              </button>
            );
          })}
        </div>
      ) : null}

      <PipelineBoard
        list={equipeItems}
        search={search}
        isLoading={isLoading}
        onOpen={openPanel}
      />
    </div>
  );

  const drawer = (
    <CoreClientePanel
      open={!!panelEngagementId}
      onOpenChange={(o) => !o && setPanelEngagementId(null)}
      engagementId={panelEngagementId}
    />
  );

  // Admin / director: sem aba "Meu" — veem o kanban inteiro direto.
  if (!isCS && !isConsultant) {
    return (
      <div className="space-y-6">
        {header}
        {equipeContent}
        {drawer}
      </div>
    );
  }

  // CS filtra por responsabilidade (cs_user_id); consultor por
  // especialidade × pilar/docs pendentes.
  const meuList = isCS ? mineItems : consultantMineItems;

  const consultantSemEspecialidade =
    isConsultant && !specialtiesLoading && specialties.length === 0;

  const meuContent = consultantSemEspecialidade ? (
    <CoreEmptyState
      icon={Users}
      title="Você ainda não tem especialidades de pilar cadastradas."
    >
      Peça a um admin para configurar seus pilares em Equipe → Perfil.
    </CoreEmptyState>
  ) : isConsultant && !isLoading && !specialtiesLoading && meuList.length === 0 ? (
    <CoreEmptyState
      icon={Building2}
      title="Nenhum cliente precisa da sua atenção agora."
    >
      Clientes aparecem aqui quando têm documentos do seu pilar aguardando
      revisão ou o pilar priorizado do ciclo é uma especialidade sua.
    </CoreEmptyState>
  ) : (
    <PipelineBoard
      list={meuList}
      search={search}
      isLoading={isLoading || (isConsultant && specialtiesLoading)}
      onOpen={openPanel}
      attentionByEngagement={isConsultant ? attentionByEngagement : undefined}
    />
  );

  return (
    <div className="space-y-6">
      {header}

      <Tabs defaultValue="meu">
        <TabsList>
          <TabsTrigger value="meu" className="gap-2">
            Meu pipeline
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {meuList.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="equipe" className="gap-2">
            <Users className="h-3.5 w-3.5" />
            {isCS ? "Equipe" : "Todos"}
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {items.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="meu" className="mt-4">
          {meuContent}
        </TabsContent>

        <TabsContent value="equipe" className="mt-4">
          {equipeContent}
        </TabsContent>
      </Tabs>

      {drawer}
    </div>
  );
}

interface PipelineBoardProps {
  list: CarteiraItem[];
  search: string;
  isLoading: boolean;
  onOpen: (engagementId: string) => void;
  /** Aba "Meu" do consultor: motivo pelo qual cada engagement está aqui
   * (badges de pilar/docs pendentes no card). */
  attentionByEngagement?: Map<string, ConsultantAttention>;
}

function PipelineBoard({
  list,
  search,
  isLoading,
  onOpen,
  attentionByEngagement,
}: PipelineBoardProps) {
  const [faseFilter, setFaseFilter] = useState<"all" | Fase>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    const qDigits = q.replace(/\D/g, "");
    return list.filter((it) => {
      const cnpj = (it.company_cnpj ?? "").toLowerCase();
      const cnpjMatch =
        cnpj.includes(q) ||
        (qDigits.length > 0 && cnpj.replace(/\D/g, "").includes(qDigits));
      return (
        (it.company_name ?? "").toLowerCase().includes(q) ||
        (it.company_trading_name ?? "").toLowerCase().includes(q) ||
        (it.owner_name ?? "").toLowerCase().includes(q) ||
        (it.owner_email ?? "").toLowerCase().includes(q) ||
        (it.cs_name ?? "").toLowerCase().includes(q) ||
        cnpjMatch
      );
    });
  }, [list, search]);

  const byFase = useMemo(() => {
    const map = new Map<Fase, CarteiraItem[]>();
    for (const f of FASES_ORDEM) map.set(f, []);
    for (const item of filtered) {
      const fase = item.cycle?.current_fase as Fase | undefined;
      if (fase && map.has(fase)) map.get(fase)!.push(item);
    }
    return map;
  }, [filtered]);

  if (isLoading) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-4 min-h-[60vh]">
        {FASES_ORDEM.map((f) => (
          <div key={f} className="flex-shrink-0 w-72">
            <Skeleton className="h-10 mb-3 rounded-lg" />
            <div className="space-y-3">
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const visibleFases =
    faseFilter === "all" ? FASES_ORDEM : ([faseFilter] as readonly Fase[]);
  const single = faseFilter !== "all";

  return (
    <div className="space-y-3">
      {/* Filtro por fase — chips com contagem por etapa do CORE. */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFaseFilter("all")}
          className={cn(
            "px-3 py-1.5 rounded-full border text-sm font-medium transition-colors",
            faseFilter === "all"
              ? "border-primary bg-primary/10 text-primary"
              : "border-border text-muted-foreground hover:border-primary/50",
          )}
        >
          Todas
          <span className="ml-1.5 tabular-nums">{filtered.length}</span>
        </button>
        {FASES_ORDEM.map((f) => {
          const count = byFase.get(f)?.length ?? 0;
          const active = faseFilter === f;
          return (
            <button
              key={f}
              onClick={() => setFaseFilter(active ? "all" : f)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-medium transition-colors",
                active
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:border-primary/50",
              )}
            >
              <span className={cn("w-2.5 h-2.5 rounded-full", FASE_BG_COLORS[f])} />
              {FASE_LABELS[f]}
              <span className="tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2 min-h-[50vh]">
      {visibleFases.map((f) => {
        const cards = byFase.get(f) ?? [];
        const bg = FASE_BG_COLORS[f];
        return (
          <div
            key={f}
            className={cn(
              "flex-shrink-0 flex flex-col",
              single ? "w-full max-w-md" : "w-72",
            )}
          >
            <div className="flex items-center gap-2 mb-2 px-1">
              <div className={cn("w-2.5 h-2.5 rounded-full", bg)} />
              <h3 className="text-sm font-semibold">{FASE_LABELS[f]}</h3>
              <span className="text-xs font-bold text-muted-foreground ml-auto tabular-nums">
                {cards.length}
              </span>
            </div>

            <div className="flex-1 rounded-xl bg-muted/30 border border-border/50 p-2 overflow-y-auto max-h-[calc(100vh-260px)]">
              {cards.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                  <Building2 className="h-8 w-8 mb-2 opacity-30" />
                  <p className="text-xs">Nenhum cliente</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {cards.map((item) => (
                    <PipelineCard
                      key={item.engagement.id}
                      item={item}
                      onOpen={onOpen}
                      attention={attentionByEngagement?.get(item.engagement.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}

function PipelineCard({
  item,
  onOpen,
  attention,
}: {
  item: CarteiraItem;
  onOpen: (engagementId: string) => void;
  attention?: ConsultantAttention;
}) {
  const fase = item.cycle?.current_fase as Fase | undefined;
  const displayName =
    item.company_trading_name || item.company_name || "(sem empresa)";
  return (
    <button
      type="button"
      onClick={() => onOpen(item.engagement.id)}
      className="text-left w-full block"
    >
      <div className="cursor-pointer rounded-lg border border-border bg-background p-3 transition-all hover:border-primary/40 hover:shadow-md">
        <div className="flex items-start gap-2.5">
          <Avatar className="h-8 w-8 shrink-0">
            <AvatarImage src={item.company_logo_url ?? undefined} />
            <AvatarFallback className="text-[10px] font-semibold">
              {(item.company_name ?? "??").substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate leading-tight">
              {displayName}
            </p>
            {item.company_segment ? (
              <p className="text-[11px] text-muted-foreground truncate">
                {item.company_segment}
              </p>
            ) : null}
          </div>
          {item.cycle?.cycle_number ? (
            <div className="text-[10px] text-muted-foreground shrink-0">
              C{item.cycle.cycle_number}
            </div>
          ) : null}
        </div>

        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
          {fase ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium">
              <span aria-hidden className={cn("h-2 w-2 rounded-full", FASE_BG_COLORS[fase])} />
              {FASE_LABELS[fase]}
            </span>
          ) : null}
          {(attention?.reasons ?? [])
            .filter((r) => r.kind === "pilar")
            .map((r) =>
              r.kind === "pilar" ? (
                <span
                  key={`${r.pilar}-${r.which}`}
                  title={`Pilar ${r.which === "principal" ? "principal" : "secundário"} do ciclo`}
                >
                  <Chip tone="yellow">{PILAR_LABELS[r.pilar]}</Chip>
                </span>
              ) : null,
            )}
          {(attention?.reasons ?? [])
            .filter((r) => r.kind === "docs")
            .map((r) =>
              r.kind === "docs" ? (
                <span
                  key={`docs-${r.pilar}`}
                  title="Documentos frios do seu pilar aguardando sua revisão — o pilar do ciclo ainda pode não estar decidido"
                >
                  <Chip tone="amber" className="whitespace-normal">
                    <FileWarning className="h-3 w-3 shrink-0" />
                    {r.count} {r.count === 1 ? "doc" : "docs"} de{" "}
                    {DOC_PILAR_LABELS[r.pilar]} p/ revisar
                  </Chip>
                </span>
              ) : null,
            )}
        </div>

        {item.owner_name ? (
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <User className="h-3 w-3 shrink-0" />
            <span className="truncate">{item.owner_name}</span>
          </div>
        ) : null}

        {item.cs_name ? (
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Headset className="h-3 w-3 shrink-0" />
            <span className="truncate">CS: {item.cs_name}</span>
          </div>
        ) : null}

        {tempoNaFase(item.cycle) ? (
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Clock className="h-3 w-3 shrink-0" />
            <span className="truncate">Nesta fase {tempoNaFase(item.cycle)}</span>
          </div>
        ) : null}
      </div>
    </button>
  );
}
