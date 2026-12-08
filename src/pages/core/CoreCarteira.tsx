import { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { openLeaderMeetWithRoteiro } from "@/lib/core/openLeaderMeet";
import { CoreClientePanel } from "@/components/core/CoreClientePanel";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  Circle,
  Filter,
  KanbanSquare,
  Search,
  User,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useCoreCarteira,
  type CarteiraItem,
} from "@/hooks/core/useCoreCarteira";
import {
  FASES_ORDEM,
  FASE_BG_COLORS,
  FASE_BORDER_COLORS,
  FASE_LABELS,
  type Fase,
} from "@/lib/core-methodology";
import { cn } from "@/lib/utils";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { useConsultantSpecialties } from "@/hooks/useConsultantSpecialties";
import { pilaresDeEspecialidades } from "@/lib/consultant-specialties";
import {
  computeConsultantAttention,
  DOC_PILAR_LABELS,
  type AttentionReason,
  type ConsultantAttention,
} from "@/lib/core-consultant-attention";

/** Cabeçalho único das três variantes (consultor, admin, CS). */
function CarteirasHeader({ description }: { description: string }) {
  return (
    <CorePageHeader
      eyebrow="Operação"
      eyebrowIcon={Briefcase}
      title="Carteiras"
      description={description}
    />
  );
}

function formatDateBR(iso: string) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1,
  ).padStart(2, "0")}/${d.getFullYear()}`;
}

function formatTimeBR(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

/**
 * Carteiras do CORE.
 *
 * Filtros por role:
 *   - CS: 2 tabs — "Minha carteira" (default, engagements onde
 *     engagements.cs_user_id = me — com fallback pra cycles.cs_user_id
 *     em dados legados) + "Equipe" (todos)
 *   - Consultor: 2 tabs também, mas a carteira dele é por ESPECIALIDADE, não
 *     por vínculo com o cliente. Um engagement é dele quando tem documento do
 *     pilar dele esperando aprovação, ou quando o pilar priorizado do ciclo
 *     cai na especialidade dele — a regra do BRL-208, já implementada em
 *     `computeConsultantAttention` e usada em Empresas e Pipeline.
 *   - Admin/director: sem aba, vê todos. Não são especialistas, então não há
 *     carteira a montar.
 *
 * A distinção CS ↔ consultor é o ponto: o CS é dono do RELACIONAMENTO com o
 * cliente (1 CS por engagement); o consultor é dono de uma ÁREA e aparece em
 * todos os clientes que têm trabalho da área dele.
 *
 * Dados vêm de `useCoreCarteira` (sem filtro de role server-side; o
 * componente decide pelo papel + tab). O hook já traz
 * `pending_docs_by_pilar` justamente pra alimentar isso.
 */
export default function CoreCarteira() {
  const { user, isStaff, isCS, isConsultant } = useAuthContext();
  const { data: items = [], isLoading } = useCoreCarteira();
  const { data: specialties = [] } = useConsultantSpecialties(user?.id, {
    enabled: isConsultant,
  });
  const [search, setSearch] = useState("");
  const [faseFilter, setFaseFilter] = useState<"all" | Fase>("all");
  const [equipeStaffId, setEquipeStaffId] = useState<string>("all");
  const [panelEngagementId, setPanelEngagementId] = useState<string | null>(null);
  const openPanel = (engagementId: string) => setPanelEngagementId(engagementId);

  const mineItems = useMemo(() => {
    if (!user?.id) return [];
    return items.filter((it) => {
      // Source-of-truth: engagement.cs_user_id (novo modelo). Fallback
      // pra cycle.cs_user_id pra dados legados. Consultor saiu do filtro
      // porque o modelo atual não tem mais "consultor responsável".
      if (it.engagement.cs_user_id === user.id) return true;
      return it.cycle?.cs_user_id === user.id;
    });
  }, [items, user?.id]);

  /**
   * Carteira do consultor: engagement → por que ele está aqui.
   *
   * Só entra quando `isMine`. Guardamos os `reasons` pra mostrar no card o
   * motivo concreto ("3 docs de Pessoas aguardando"), em vez de uma lista sem
   * explicação.
   */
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

  const minhaCarteiraConsultor = useMemo(
    () => items.filter((it) => attentionByEngagement.has(it.engagement.id)),
    [items, attentionByEngagement],
  );

  const equipeStaffOptions = useMemo(() => {
    // Apenas CS aparece nos chips de filtro — consultor não vincula mais a
    // clientes específicos. Lê do engagement.cs_user_id (novo modelo) com
    // fallback pro cycle pra dados legados.
    const set = new Map<string, string>();
    for (const it of items) {
      const csId = it.engagement.cs_user_id ?? it.cycle?.cs_user_id ?? null;
      if (csId && it.cs_name) set.set(csId, it.cs_name);
    }
    return Array.from(set.entries()).map(([id, name]) => ({ id, name }));
  }, [items]);

  const equipeItems = useMemo(() => {
    if (equipeStaffId === "all") return items;
    return items.filter((it) => {
      const csId = it.engagement.cs_user_id ?? it.cycle?.cs_user_id ?? null;
      return csId === equipeStaffId;
    });
  }, [items, equipeStaffId]);

  if (!isStaff) {
    return <Navigate to="/core" replace />;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-72" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-52 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  // Chips de filtro por colega + view (reusados em ambos os layouts).
  const equipeChips = equipeStaffOptions.length > 0 ? (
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
  ) : null;

  const drawer = (
    <CoreClientePanel
      open={!!panelEngagementId}
      onOpenChange={(o) => !o && setPanelEngagementId(null)}
      engagementId={panelEngagementId}
    />
  );

  // Consultor: carteira por especialidade. "Minha carteira" = clientes com
  // trabalho da área dele (documento do pilar dele esperando aprovação, ou
  // pilar priorizado dentro da especialidade).
  if (isConsultant) {
    const semEspecialidade = specialties.length === 0;
    return (
      <div className="space-y-6">
        <CarteirasHeader description="Sua carteira é por especialidade: aparecem os clientes com documento da sua área esperando aprovação, ou com o pilar do ciclo dentro dela." />

        <Tabs defaultValue="minha-carteira">
          <TabsList>
            <TabsTrigger value="minha-carteira" className="gap-2">
              Minha carteira
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {minhaCarteiraConsultor.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="equipe" className="gap-2">
              <Users className="h-3.5 w-3.5" />
              Todos
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {items.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="minha-carteira" className="mt-4 space-y-6">
            <CarteiraView
              list={minhaCarteiraConsultor}
              search={search}
              setSearch={setSearch}
              faseFilter={faseFilter}
              setFaseFilter={setFaseFilter}
              onOpen={openPanel}
              attentionByEngagement={attentionByEngagement}
              emptyHint={
                semEspecialidade
                  ? "Você ainda não tem especialidade cadastrada, então não dá pra montar sua carteira. Peça a um admin pra definir a sua área."
                  : "Nenhum cliente com trabalho da sua área no momento."
              }
            />
          </TabsContent>

          <TabsContent value="equipe" className="mt-4 space-y-4">
            <CarteiraView
              list={items}
              search={search}
              setSearch={setSearch}
              faseFilter={faseFilter}
              setFaseFilter={setFaseFilter}
              onOpen={openPanel}
              attentionByEngagement={attentionByEngagement}
              emptyHint="Nenhum cliente cadastrado no CORE."
            />
          </TabsContent>
        </Tabs>

        {drawer}
      </div>
    );
  }

  // Admin / director: não são especialistas, não há carteira a montar.
  if (!isCS) {
    return (
      <div className="space-y-6">
        <CarteirasHeader description="Todos os clientes do CORE." />

        {equipeChips}

        <CarteiraView
          list={equipeItems}
          search={search}
          setSearch={setSearch}
          faseFilter={faseFilter}
          setFaseFilter={setFaseFilter}
          onOpen={openPanel}
          emptyHint="Nenhum cliente cadastrado no CORE."
        />

        {drawer}
      </div>
    );
  }

  // CS: mantém as 2 abas.
  return (
    <div className="space-y-6">
      <CarteirasHeader description="Clientes do CORE — sua carteira e a da equipe." />

      <Tabs defaultValue="minha-carteira">
        <TabsList>
          <TabsTrigger value="minha-carteira" className="gap-2">
            Minha carteira
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {mineItems.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="equipe" className="gap-2">
            <Users className="h-3.5 w-3.5" />
            Equipe
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {items.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="minha-carteira" className="mt-4 space-y-6">
          <CarteiraView
            list={mineItems}
            search={search}
            setSearch={setSearch}
            faseFilter={faseFilter}
            setFaseFilter={setFaseFilter}
            onOpen={openPanel}
            emptyHint="Você ainda não é CS responsável por nenhum cliente do CORE."
          />
        </TabsContent>

        <TabsContent value="equipe" className="mt-4 space-y-4">
          {equipeChips}

          <CarteiraView
            list={equipeItems}
            search={search}
            setSearch={setSearch}
            faseFilter={faseFilter}
            setFaseFilter={setFaseFilter}
            onOpen={openPanel}
            emptyHint="Nenhum cliente da equipe corresponde ao filtro."
          />
        </TabsContent>
      </Tabs>

      {drawer}
    </div>
  );
}

interface CarteiraViewProps {
  list: CarteiraItem[];
  search: string;
  setSearch: (s: string) => void;
  faseFilter: "all" | Fase;
  setFaseFilter: (v: "all" | Fase) => void;
  onOpen: (engagementId: string) => void;
  emptyHint: string;
  /** Só na visão do consultor: motivo pelo qual o cliente é dele. */
  attentionByEngagement?: Map<string, ConsultantAttention>;
}

function CarteiraView({
  list,
  search,
  setSearch,
  faseFilter,
  setFaseFilter,
  onOpen,
  emptyHint,
  attentionByEngagement,
}: CarteiraViewProps) {
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((it) => {
      if (faseFilter !== "all") {
        if (!it.cycle || it.cycle.current_fase !== faseFilter) return false;
      }
      if (!q) return true;
      return (
        (it.company_name ?? "").toLowerCase().includes(q) ||
        (it.company_trading_name ?? "").toLowerCase().includes(q) ||
        (it.owner_name ?? "").toLowerCase().includes(q) ||
        (it.owner_email ?? "").toLowerCase().includes(q)
      );
    });
  }, [list, search, faseFilter]);

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar empresa ou dono..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={faseFilter}
          onValueChange={(v) => setFaseFilter(v as "all" | Fase)}
        >
          <SelectTrigger className="w-full sm:w-[200px]">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Filtrar fase" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as fases</SelectItem>
            {FASES_ORDEM.map((f) => (
              <SelectItem key={f} value={f}>
                {FASE_LABELS[f]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <CoreEmptyState icon={Building2}>
          {search || faseFilter !== "all"
            ? "Nenhum cliente bate com os filtros aplicados"
            : emptyHint}
        </CoreEmptyState>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <CarteiraCard
              key={item.engagement.id}
              item={item}
              onOpen={onOpen}
              attention={attentionByEngagement?.get(item.engagement.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** "3 documentos de Pessoas aguardando" / "Pilar principal do ciclo". */
function motivoLabel(reason: AttentionReason): string {
  if (reason.kind === "docs") {
    return `${reason.count} documento${reason.count === 1 ? "" : "s"} de ${DOC_PILAR_LABELS[reason.pilar]} aguardando aprovação`;
  }
  return `Pilar ${reason.which === "principal" ? "principal" : "secundário"} do ciclo: ${DOC_PILAR_LABELS[reason.pilar]}`;
}

function CarteiraCard({
  item,
  onOpen,
  attention,
}: {
  item: CarteiraItem;
  onOpen: (engagementId: string) => void;
  attention?: ConsultantAttention;
}) {
  const navigate = useNavigate();
  const fase = (item.cycle?.current_fase ?? null) as Fase | null;
  const borderClass = fase ? FASE_BORDER_COLORS[fase] : "border-l-muted-foreground/40";
  const dotClass = fase ? FASE_BG_COLORS[fase] : "bg-muted-foreground";
  const displayName =
    item.company_trading_name || item.company_name || "(sem empresa)";
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(item.engagement.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(item.engagement.id);
        }
      }}
      className="block w-full cursor-pointer rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <div
        className={cn(
          "h-full rounded-xl border border-l-4 border-border bg-card px-5 pb-4 pt-5 transition-colors hover:bg-muted/30",
          borderClass,
        )}
      >
        <div className="flex items-start gap-3">
          <Avatar className="h-11 w-11 shrink-0">
            <AvatarImage src={item.company_logo_url ?? undefined} />
            <AvatarFallback className="text-sm font-semibold">
              {(item.company_name ?? "??").substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-sm truncate leading-tight">
              {displayName}
            </h3>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium">
                <span aria-hidden className={cn("h-2 w-2 rounded-full", dotClass)} />
                {fase ? FASE_LABELS[fase] : "Sem ciclo"}
              </span>
              {item.company_segment ? (
                <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                  {item.company_segment}
                </span>
              ) : null}
            </div>
          </div>
          {item.cycle?.cycle_number ? (
            <div className="flex flex-col items-center shrink-0">
              <span className="text-lg font-semibold leading-none tabular-nums">
                {item.cycle.cycle_number}
              </span>
              <span className="text-[10px] text-muted-foreground">ciclo</span>
            </div>
          ) : null}
        </div>

        <div className="mt-3 space-y-1.5 border-t border-border pt-3 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <CalendarDays className="h-3 w-3 shrink-0" />
            <span>Próxima</span>
            <span className="ml-auto font-medium tabular-nums text-foreground">
              {item.next_meeting_at
                ? `${formatDateBR(item.next_meeting_at)} ${formatTimeBR(item.next_meeting_at)}`
                : "—"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <CalendarCheck className="h-3 w-3 shrink-0" />
            <span>Última</span>
            <span className="ml-auto font-medium tabular-nums text-foreground">
              {item.last_meeting_at ? formatDateBR(item.last_meeting_at) : "—"}
            </span>
          </div>
          {item.owner_name ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <User className="h-3 w-3 shrink-0" />
              <span className="truncate">{item.owner_name}</span>
            </div>
          ) : null}
        </div>

        <div className="mt-2 flex flex-wrap gap-2">
          {item.cycle ? (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/core/engagements/${item.engagement.id}/kanban`);
              }}
              className="h-7 text-xs gap-1"
            >
              <KanbanSquare className="h-3 w-3" />
              Kanban
            </Button>
          ) : null}
        </div>

        {item.next_meeting_url ? (
          <div className="mt-2">
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                openLeaderMeetWithRoteiro(
                  {
                    kind: item.next_meeting_kind ?? "",
                    meeting_url: item.next_meeting_url,
                    leader_contact_id: item.next_meeting_leader_contact_id,
                  },
                  item.next_meeting_leader_cargo,
                  navigate,
                );
              }}
              className="h-7 text-xs gap-1"
            >
              <Video className="h-3 w-3" />
              Entrar na próxima
            </Button>
          </div>
        ) : null}

        {/* Por que este cliente está na minha carteira. Sem isso a lista
            vira um recorte sem explicação. */}
        {attention && attention.reasons.length > 0 ? (
          <div className="mt-3 space-y-1 border-t border-border pt-2">
            {attention.reasons.map((r, i) => (
              <div
                key={i}
                className="flex items-start gap-1.5 text-[11px] text-primary"
              >
                <Circle className="mt-1 h-1.5 w-1.5 shrink-0 fill-current" />
                <span>{motivoLabel(r)}</span>
              </div>
            ))}
          </div>
        ) : null}

        {item.cs_name ? (
          <div className="mt-3 border-t border-border pt-2 text-[11px] text-muted-foreground">
            <div>CS: {item.cs_name}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
