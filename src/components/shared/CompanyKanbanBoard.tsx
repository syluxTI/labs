import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Activity,
  Building2,
  User,
  Headset,
  AlertTriangle,
  Clock,
} from "lucide-react";
import {
  getStatusLabel,
  getStatusColor,
} from "@/lib/journey-status";
import { KANBAN_COLUMNS, statusNoQuadro } from "@/lib/vanguard-pipeline";

// ── Stuck indicator helpers ──────────────────────────────────

const STUCK_DAYS = 5;
const STUCK_EXEMPT = ["devolutiva_scheduled"];

function getStuckDays(company: KanbanCompany): number | null {
  if (STUCK_EXEMPT.includes(company.journey_status)) return null;
  const days = Math.floor(
    (Date.now() - new Date(company.updated_at).getTime()) / 86400000
  );
  return days >= STUCK_DAYS ? days : null;
}

// Days since the company's client user last signed in. `null` means we have
// no login on record (no client profile linked, or never signed in) — the
// card surfaces a neutral "—" in that case so the row always lines up.
function getDaysWithoutLogin(company: KanbanCompany): number | null {
  if (!company.last_sign_in_at) return null;
  const days = Math.floor(
    (Date.now() - new Date(company.last_sign_in_at).getTime()) / 86400000
  );
  return Math.max(0, days);
}

// ── Short KR labels for sub-headers ────────────────────────

const KR_SHORT_LABELS: Record<string, string> = {
  action_plan_kr1_doing: "Executando",
  meeting_kr1_pending_schedule: "Reunião — Ag. Agendamento",
  meeting_kr1_scheduled: "Reunião — Agendada",
  action_plan_kr2_doing: "Executando",
  meeting_kr2_pending_schedule: "Reunião — Ag. Agendamento",
  meeting_kr2_scheduled: "Reunião — Agendada",
  action_plan_kr3_doing: "Executando",
  meeting_kr3_pending_schedule: "Reunião — Ag. Agendamento",
  meeting_kr3_scheduled: "Reunião — Agendada",
  action_plan_kr4_doing: "Executando",
  meeting_kr4_pending_schedule: "Reunião — Ag. Agendamento",
  meeting_kr4_scheduled: "Reunião — Agendada",
  action_plan_kr5_doing: "Executando",
  meeting_kr5_pending_schedule: "Reunião — Ag. Agendamento",
  meeting_kr5_scheduled: "Reunião — Agendada",
  final_devolutiva: "Devolutiva Final",
  final_meeting_pending_schedule: "Ag. Agendamento",
  final_meeting_scheduled: "Agendada",
};

// ── Types ─────────────────────────────────────────────────────

export interface KanbanCompany {
  id: string;
  name: string;
  trading_name: string | null;
  journey_status: string;
  health_score: number | null;
  segment: string | null;
  logo_url: string | null;
  updated_at: string;
  is_active?: boolean | null;
  reports_published_at?: string | null;
  consultant_name?: string | null;
  /** Primary or decision-maker contact name from company_contacts. Used for
   *  searching by owner and shown on the card so it's clear which person the
   *  query matched. */
  owner_name?: string | null;
  /** Most recent client login (auth.users.last_sign_in_at). Null if no client
   *  user is linked or the client has never signed in. */
  last_sign_in_at?: string | null;
}

type StatusGroup = { status: string; items: KanbanCompany[] };

interface Props {
  companies: KanbanCompany[];
  isLoading: boolean;
  onCardClick?: (companyId: string) => void;
  contactsMap?: Map<string, string>;
}

// ── Component ─────────────────────────────────────────────────

export function CompanyKanbanBoard({
  companies,
  isLoading,
  onCardClick,
  contactsMap,
}: Props) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const proxyRef = useRef<HTMLDivElement | null>(null);
  const [scrollWidth, setScrollWidth] = useState(0);

  const columnData = useMemo(() => {
    const statusMap = new Map<string, KanbanCompany[]>();
    for (const c of companies) {
      const effectiveStatus = statusNoQuadro(c);
      const list = statusMap.get(effectiveStatus) || [];
      list.push(c);
      statusMap.set(effectiveStatus, list);
    }

    return KANBAN_COLUMNS.map((col) => {
      const groups: StatusGroup[] = [];
      for (const status of col.statuses) {
        const items = statusMap.get(status);
        if (items?.length) groups.push({ status, items });
      }
      const total = groups.reduce((sum, g) => sum + g.items.length, 0);
      return { ...col, groups, total };
    });
  }, [companies]);

  // Keep proxy scrollbar width synced with the board's scrollWidth
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const update = () => setScrollWidth(board.scrollWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(board);
    for (const child of Array.from(board.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [columnData, isLoading]);

  // Two-way scrollLeft sync between proxy and board (guarded to avoid feedback loops).
  // Re-wires whenever isLoading flips (refs are null while the skeleton is rendered).
  useEffect(() => {
    const board = boardRef.current;
    const proxy = proxyRef.current;
    if (!board || !proxy) return;
    let source: "board" | "proxy" | null = null;
    const onBoard = () => {
      if (source === "proxy") { source = null; return; }
      source = "board";
      proxy.scrollLeft = board.scrollLeft;
    };
    const onProxy = () => {
      if (source === "board") { source = null; return; }
      source = "proxy";
      board.scrollLeft = proxy.scrollLeft;
    };
    board.addEventListener("scroll", onBoard, { passive: true });
    proxy.addEventListener("scroll", onProxy, { passive: true });
    return () => {
      board.removeEventListener("scroll", onBoard);
      proxy.removeEventListener("scroll", onProxy);
    };
  }, [isLoading]);

  if (isLoading) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-4 min-h-[60vh]">
        {KANBAN_COLUMNS.map((col) => (
          <div key={col.id} className="flex-shrink-0 w-72">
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

  return (
    <div className="space-y-2">
      {/* Proxy horizontal scrollbar (above the cards, always visible) */}
      <div
        ref={proxyRef}
        className="pipeline-scrollbar overflow-x-scroll overflow-y-hidden"
        style={{ height: 26 }}
        aria-hidden="true"
      >
        <div style={{ width: scrollWidth || 1, height: 1 }} />
      </div>

      <div
        ref={boardRef}
        className="flex gap-3 overflow-x-auto pipeline-scrollbar-hidden pb-2 min-h-[50vh]"
      >
      {columnData.map((col) => (
        <div key={col.id} className="flex-shrink-0 w-72 flex flex-col">
          {/* Column Header */}
          <div className="flex items-center gap-2 mb-2 px-1">
            <div className={`w-2.5 h-2.5 rounded-full ${col.color}`} />
            <h3 className="text-sm font-semibold">{col.label}</h3>
            <span className="text-xs font-bold text-muted-foreground ml-auto tabular-nums">
              {col.total}
            </span>
          </div>

          {/* Cards container */}
          <div className="flex-1 rounded-xl bg-muted/30 border border-border/50 p-2 overflow-y-auto max-h-[calc(100vh-200px)]">
            {col.total === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <Building2 className="h-8 w-8 mb-2 opacity-30" />
                <p className="text-xs">Nenhuma empresa</p>
              </div>
            )}

            {col.groups.map((group, gi) => (
              <div key={group.status}>
                {/* Sub-group header — always show for Execução column, otherwise only when multiple groups */}
                {(col.id === "plano" || col.groups.length > 1) && (
                  <div className={`flex items-center gap-2 px-1 py-1.5 ${gi > 0 ? "mt-2 border-t border-border/40 pt-2" : ""}`}>
                    <div
                      className={`w-2 h-2 rounded-full ${getStatusColor(group.status)}`}
                    />
                    <span className="text-xs font-semibold text-muted-foreground">
                      {KR_SHORT_LABELS[group.status] || getStatusLabel(group.status)}
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground/60 ml-auto tabular-nums">
                      {group.items.length}
                    </span>
                  </div>
                )}
                <div className="space-y-2">
                  {group.items.map((company) => {
                    const ownerName = company.owner_name || contactsMap?.get(company.id) || null;
                    const stuckDays = getStuckDays(company);
                    const daysWithoutLogin = getDaysWithoutLogin(company);
                    const loginColor =
                      daysWithoutLogin == null
                        ? "text-muted-foreground"
                        : daysWithoutLogin >= 14
                          ? "text-red-600"
                          : daysWithoutLogin >= 7
                            ? "text-amber-600"
                            : "text-muted-foreground";
                    return (
                      <div
                        key={company.id}
                        className="bg-background rounded-lg border border-border p-3 cursor-pointer hover:shadow-md hover:border-primary/30 transition-all"
                        onClick={() => onCardClick?.(company.id)}
                      >
                        {/* Company header */}
                        <div className="flex items-start gap-2.5">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarImage src={company.logo_url || undefined} />
                            <AvatarFallback className="text-[10px] font-semibold">
                              {company.name.substring(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate leading-tight">
                              {company.trading_name || company.name}
                            </p>
                            {company.segment && (
                              <p className="text-[11px] text-muted-foreground truncate">
                                {company.segment}
                              </p>
                            )}
                          </div>
                          {company.health_score != null && (
                            <div className="flex items-center gap-1 shrink-0">
                              <Activity className="h-3 w-3 text-muted-foreground" />
                              <span className="text-xs font-semibold">
                                {company.health_score}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Bottom row: status + stuck + consultant */}
                        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                          <Badge
                            className={`text-white text-[10px] px-1.5 py-0 ${getStatusColor(company.journey_status)}`}
                          >
                            {getStatusLabel(company.journey_status)}
                          </Badge>

                          {company.is_active === false && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 border-amber-500/50 text-amber-600"
                            >
                              Inativa
                            </Badge>
                          )}

                          {stuckDays != null && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10px] font-medium ${stuckDays >= 10 ? "text-red-600" : "text-amber-600"}`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {stuckDays}d
                            </span>
                          )}
                        </div>

                        {/* Owner (dono) */}
                        {ownerName && (
                          <div
                            className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground"
                            title="Dono"
                          >
                            <User className="h-3 w-3 shrink-0" />
                            <span className="truncate">{ownerName}</span>
                          </div>
                        )}

                        {/* Assigned consultant */}
                        {company.consultant_name && (
                          <div
                            className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground"
                            title="Consultor"
                          >
                            <Headset className="h-3 w-3 shrink-0" />
                            <span className="truncate">{company.consultant_name}</span>
                          </div>
                        )}

                        {/* Days without entering the platform */}
                        <div
                          className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-medium ${loginColor}`}
                          title={
                            company.last_sign_in_at
                              ? `Último acesso: ${new Date(company.last_sign_in_at).toLocaleString("pt-BR")}`
                              : "Sem registro de acesso"
                          }
                        >
                          <Clock className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {daysWithoutLogin == null
                              ? "Sem acesso registrado"
                              : daysWithoutLogin === 0
                                ? "Acessou hoje"
                                : `${daysWithoutLogin}d sem entrar`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
      </div>
    </div>
  );
}
