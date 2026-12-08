import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useCoreJourneyProgress, type PhaseState } from "@/hooks/core/useCoreJourneyProgress";
import { usePerfilViews } from "@/hooks/core/usePerfilViews";
import { useCoreUnreadCompanyChats } from "@/hooks/core/useCoreUnreadCompanyChats";
import { useCoreNotifications } from "@/hooks/core/useCoreNotifications";
import { useEngagement } from "@/hooks/core/useEngagements";
import { toast } from "sonner";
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
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  ClipboardList,
  FolderOpen,
  Home,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  LogOut,
  Search,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  FASES_ORDEM,
  FASE_LABELS,
  PILAR_LABELS,
  type Fase,
} from "@/lib/core-methodology";
import {
  FASE_ICONS,
  FASE_ROUTES,
  TOTAL_FASES,
  faseNumero,
} from "@/lib/core/journey";
import { cn } from "@/lib/utils";
import { useCoreCommand } from "@/components/core/CoreCommandPalette";
import coreLogo from "@/assets/core-product-logo-sidebar.png";
import { safeSignOut } from "@/lib/safeSignOut";

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Use exact match for the `active` indicator (default: prefix match). */
  end?: boolean;
  /** If set, the row's lock state mirrors this phase's journey state. */
  fase?: Fase;
  /** If set, the row stays locked until the cycle reaches this phase
   *  (used by transversal rows like "Perfil" that have no `fase` of their own). */
  unlocksAtFase?: Fase;
  /** If set, the row shows the green "completed" check once the client has
   *  opened all 4 Perfil Ideal cards (tracked by `usePerfilViews`). */
  completesWhenAllPerfilViewed?: boolean;
  /** Sub-rows that appear nested below the row when it's active. */
  children?: NavChild[];
}

interface NavChild {
  label: string;
  to: string;
  /** Query-string match used to highlight the active child (e.g. "view=leaders"). */
  matchSearch?: string;
}

interface NavSection {
  /** Rótulo em caixa-alta acima do grupo. Sem rótulo = grupo solto no topo. */
  label?: string;
  items: NavItem[];
  /** Renderiza as linhas de fase como trilha numerada (stepper vertical). */
  journey?: boolean;
}

const ROLE_LABEL: Record<string, string> = {
  staff: "Staff CORE",
  owner: "Cliente",
  leader: "Líder",
  none: "Acesso limitado",
};

/**
 * Sub-ferramentas da Execução Guiada (Fase 5), expostas como sub-rows da
 * linha quando ela está ativa — o staff abre direto as ferramentas de
 * execução, sem precisar entrar na página primeiro. O Controle (indicadores)
 * é sub-fase da Execução, não fase própria.
 */
function execucaoChildren(base: string): NavChild[] {
  return [
    { label: "Plano de Execução", to: `${base}/kanban` },
    { label: "Checklists de Tarefas", to: `${base}/checklists` },
    { label: "Guia de Implementação", to: `${base}/guia-implementacao` },
    { label: "Controle", to: `${base}/controle` },
  ];
}

function faseItem(base: string, fase: Fase): NavItem {
  const to = `${base}${FASE_ROUTES[fase]}`;
  return {
    label: FASE_LABELS[fase],
    to,
    icon: FASE_ICONS[fase],
    fase,
    // Imersão é a fase-wizard multi-coluna; expõe as colunas como sub-rows.
    // Execução Guiada expõe as ferramentas (Kanban/Checklists/Guia) como
    // sub-rows para acesso direto.
    children:
      fase === "imersao"
        ? [
            {
              label: "Sua entrevista",
              to: `${to}?view=interview`,
              matchSearch: "view=interview",
            },
            {
              label: "Líderes",
              to: `${to}?view=leaders`,
              matchSearch: "view=leaders",
            },
            {
              label: "Documentos",
              to: `${to}?view=documents`,
              matchSearch: "view=documents",
            },
          ]
        : fase === "execucao_guiada"
          ? execucaoChildren(base)
          : undefined,
  };
}

interface BuildNavParams {
  isStaff: boolean;
  /** CS-only nav items. Strict subset de isStaff. */
  isCS: boolean;
  /** Consultor (não-CS). Strict subset de isStaff. */
  isConsultant: boolean;
  /** Admin (acesso a Equipe). Strict subset de isStaff. */
  isAdmin: boolean;
  ownedEngagementId: string | null;
  firstLeaderEngagementId: string | null;
  routeEngagementId: string | null;
}

/**
 * Navegação agrupada. Dentro de um engagement: "Visão geral" (Início +
 * Mapa) e a "Jornada" com as fases em ordem. Staff sem engagement em
 * contexto (ex.: lista de engagements) recebe o nav global da operação.
 *
 * É a barra do STAFF. A visão do cliente — dono e líder — usa a
 * `ClienteSidebar` (components/core/cliente).
 */
function buildNav(params: BuildNavParams): NavSection[] {
  const {
    isStaff,
    isCS,
    isConsultant,
    isAdmin,
    ownedEngagementId,
    firstLeaderEngagementId,
    routeEngagementId,
  } = params;

  const eid =
    routeEngagementId ||
    ownedEngagementId ||
    firstLeaderEngagementId;

  if (!eid) {
    // Itens do nav global (sem engagement em contexto). Visibilidade:
    // - Agenda: CS, consultor (têm reuniões com clientes) ou admin (visão total)
    // - Carteira: CS (com filtro "Minha/Equipe"), consultor e admin
    // - Inbox: CS/consultor/admin. BRL-349: admin vê o Inbox do CORE (todos
    //   os clientes), mas sem receber notificações (toast/som/badge da aba).
    // - Notificações: BRL-349 — feed de acompanhamento do cliente.
    // - Roteiros: CS e consultor
    // - Empresas / Pipeline / Visão do Cliente: todos staff
    // - Equipe: admin only
    const teamMember = isCS || isConsultant || isAdmin;
    const operacao: NavItem[] = [
      ...(teamMember
        ? [{ label: "Agenda", to: "/core/agenda", icon: CalendarClock }]
        : []),
      ...(teamMember
        ? [{ label: "Carteiras", to: "/core/carteira", icon: Briefcase }]
        : []),
      ...(teamMember
        ? [{ label: "Inbox", to: "/core/inbox", icon: Inbox }]
        : []),
      ...(teamMember
        ? [{ label: "Notificações", to: "/core/notificacoes", icon: Bell }]
        : []),
      ...(isCS || isConsultant
        ? [{ label: "Roteiros", to: "/core/roteiros", icon: ClipboardList }]
        : []),
    ];
    const gestao: NavItem[] = [
      ...(isStaff
        ? [
            { label: "Empresas", to: "/core/empresas", icon: Building2 },
            { label: "Pipeline", to: "/core/pipeline", icon: KanbanSquare },
          ]
        : []),
      // Equipe interna agrupada (consultores/CS + empresas por responsável).
      ...(isAdmin ? [{ label: "Equipe", to: "/core/equipe", icon: Users }] : []),
    ];
    const clientes: NavItem[] = isStaff
      ? [{ label: "Jornada do Cliente", to: "/core/engagements", icon: FolderOpen }]
      : [];

    return [
      {
        items: [
          { label: "Dashboard", to: "/core", icon: LayoutDashboard, end: true },
        ],
      },
      { label: "Operação", items: operacao },
      { label: "Gestão", items: gestao },
      { label: "Clientes", items: clientes },
    ].filter((s) => s.items.length > 0);
  }

  const base = `/core/engagements/${eid}`;
  const inicio: NavItem = { label: "Início", to: base, icon: Home, end: true };
  const visaoGeral: NavSection = {
    label: "Visão geral",
    items: [inicio],
  };

  // Agenda só aparece no nav global (branch sem eid). Quando o CS está
  // dentro de um engagement de cliente, a navegação é focada nas 6 fases —
  // a Agenda fica acessível voltando pra `/core`.
  // "Perfil" saiu da sidebar (vista interna de revisão do perfil ideal).
  // As rotas `${base}/perfil` continuam válidas e acessíveis por link
  // direto / pelas telas da Imersão.
  return [
    visaoGeral,
    {
      label: isStaff ? "Jornada" : "Sua jornada",
      journey: true,
      items: FASES_ORDEM.map((fase) => faseItem(base, fase)),
    },
  ];
}

interface Props {
  /** Optional handler triggered when a nav item is clicked (mobile sheet uses this to close). */
  onNavigate?: () => void;
}

export function CoreSidebar({ onNavigate }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ engagementId?: string }>();
  const { profile, isStaff, isCS, role: authRole } = useAuthContext();
  const { openCommand } = useCoreCommand();
  const isConsultant = authRole === "consultant";
  const isAdmin = authRole === "admin";
  const {
    role,
    isLeader,
    ownedEngagementId,
    leaderEngagementIds,
    pilaresResponsaveis,
  } = useCoreRole();
  const [showProductsDialog, setShowProductsDialog] = useState(false);

  // Sob /core/empresas as ferramentas do consultor também carregam
  // :engagementId na rota, mas a sidebar deve continuar no nav global
  // (staff dentro de Empresas), não trocar para o nav do engagement.
  const routeEngagementId = location.pathname.startsWith("/core/empresas")
    ? null
    : params.engagementId ?? null;

  const engagementId =
    routeEngagementId ??
    ownedEngagementId ??
    leaderEngagementIds[0] ??
    undefined;
  const { phaseStates, currentFase } = useCoreJourneyProgress(engagementId);
  const { allViewed: allPerfilViewed } = usePerfilViews(engagementId);
  const { data: unreadInboxCompanies = [] } = useCoreUnreadCompanyChats();
  const inboxBadgeCount = unreadInboxCompanies.length;
  const { unreadCount: notifBadgeCount } = useCoreNotifications();

  const sections = useMemo(
    () =>
      buildNav({
        isStaff,
        isCS,
        isConsultant,
        isAdmin,
        ownedEngagementId,
        firstLeaderEngagementId: leaderEngagementIds[0] ?? null,
        routeEngagementId,
      }),
    [isStaff, isCS, isConsultant, isAdmin, ownedEngagementId, leaderEngagementIds, routeEngagementId],
  );

  // O cartão da empresa só aparece quando a sidebar está no nav do
  // engagement (a mesma condição do `buildNav`).
  const inEngagementNav = !!(
    routeEngagementId ||
    ownedEngagementId ||
    leaderEngagementIds[0]
  );
  const { data: engagement } = useEngagement(
    inEngagementNav ? engagementId : undefined,
  );

  const handleLogout = async () => {
    await safeSignOut();
    toast.success("Logout realizado com sucesso");
    navigate("/login");
  };

  const isItemActive = (to: string, end?: boolean) => {
    // `to` pode trazer query-string (a Imersão do líder abre em
    // ?view=documents); o destaque da linha considera só o caminho.
    const path = to.split("?")[0];
    if (end) return location.pathname === path;
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const displayName = profile?.full_name ?? "Usuário";

  return (
    <aside className="w-64 h-screen bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col sticky top-0">
      {/* Logo + papel */}
      <div className="px-4 pt-5 pb-4 border-b border-sidebar-border space-y-4">
        <div className="flex items-center justify-between gap-3">
          <img
            src={coreLogo}
            alt="CORE"
            className="h-7 w-auto object-contain"
          />
          {isStaff || role === "none" ? (
            <Badge
              variant="secondary"
              className="text-[10px] uppercase tracking-wide bg-sidebar-accent text-sidebar-accent-foreground border-0"
            >
              {ROLE_LABEL[role]}
            </Badge>
          ) : null}
        </div>

        {/* Cartão da empresa + progresso da jornada */}
        {inEngagementNav && engagement ? (
          <JourneyCard
            companyName={engagement.company_name ?? "Empresa"}
            eyebrow={
              isStaff
                ? "Jornada do cliente"
                : isLeader && pilaresResponsaveis.length > 0
                  ? `Você lidera · ${pilaresResponsaveis.map((p) => PILAR_LABELS[p]).join(", ")}`
                  : "Sua empresa"
            }
            phaseStates={phaseStates}
            currentFase={currentFase}
          />
        ) : null}

        {/* Busca rápida de cliente → Kanban (⌘K). Só staff. */}
        {isStaff ? (
          <button
            onClick={() => {
              openCommand();
              onNavigate?.();
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-md w-full text-left text-sm text-muted-foreground bg-sidebar-accent/40 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground transition-colors"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="truncate">Buscar cliente…</span>
            <kbd className="ml-auto shrink-0 rounded border border-sidebar-border bg-sidebar px-1.5 text-[10px] font-medium">
              ⌘K
            </kbd>
          </button>
        ) : null}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {sections.map((section, sIdx) => (
          <div key={section.label ?? `section-${sIdx}`}>
            {section.label ? (
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/45">
                {section.label}
              </p>
            ) : null}
            <ul className={cn("relative space-y-0.5")}>
              {/* Linha-guia da trilha: liga os círculos numerados das fases. */}
              {section.journey && section.items.length > 1 ? (
                <span
                  aria-hidden
                  className="absolute left-[21.5px] top-4 bottom-4 w-px bg-sidebar-border"
                />
              ) : null}
              {section.items.map((item) => {
                const phaseState: PhaseState | null = item.fase
                  ? phaseStates[item.fase]
                  : null;
                // Phase lock semantics:
                // - Staff (admin/director/cs/consultant) navega livre (lock é
                //   só visual — preview de fase futura é útil pra suporte).
                // - Cliente (dono/líder) tem o click bloqueado nas fases
                //   `locked` — vê um toast orientando a concluir a etapa
                //   atual primeiro. Mantém o lock visual.
                // Rows sem `fase` própria (ex: Perfil) podem declarar
                // `unlocksAtFase`: ficam locked até o ciclo alcançar essa fase.
                const gateLocked = item.unlocksAtFase
                  ? phaseStates[item.unlocksAtFase] === "locked"
                  : false;
                const isCompleted =
                  phaseState === "completed" ||
                  (item.completesWhenAllPerfilViewed === true && allPerfilViewed);
                // Filhos baseados em pathname (ex: ferramentas da Execução) mantêm
                // a linha-pai ativa — e o dropdown aberto — quando você está numa
                // dessas sub-páginas (que têm rota própria, não query-string).
                const childOnPath =
                  item.children?.some(
                    (c) =>
                      c.matchSearch === undefined && location.pathname === c.to,
                  ) ?? false;
                const isActive = isItemActive(item.to, item.end) || childOnPath;
                const isFuture = phaseState === "locked" || gateLocked;
                const isLockedForUser = isFuture && !isStaff;
                const badgeCount =
                  item.to === "/core/inbox"
                    ? inboxBadgeCount
                    : item.to === "/core/notificacoes"
                      ? notifBadgeCount
                      : 0;
                return (
                  <li key={item.to} className="relative">
                    <NavRow
                      item={item}
                      journey={section.journey === true}
                      phaseState={phaseState}
                      isActive={isActive}
                      isLocked={isLockedForUser}
                      isCompleted={isCompleted}
                      isStaffPreview={isFuture}
                      currentFase={currentFase}
                      badgeCount={badgeCount}
                      onClick={onNavigate}
                    />
                    {/* Children só aparecem quando o row está ativo. Se a fase
                        estiver locked pro user, isActive é false (ele nem
                        consegue navegar pra cá), então children não renderizam. */}
                    {item.children && isActive ? (
                      <ul className="relative mt-0.5 mb-1 ml-[21.5px] space-y-0.5 border-l border-sidebar-border pl-3">
                        {item.children.map((child) => {
                          const childActive =
                            child.matchSearch !== undefined
                              ? location.search.includes(child.matchSearch)
                              : location.pathname === child.to;
                          return (
                            <li key={child.to}>
                              <Link
                                to={child.to}
                                onClick={onNavigate}
                                className={cn(
                                  "relative flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors",
                                  childActive
                                    ? "bg-sidebar-accent text-white font-medium"
                                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-white",
                                )}
                              >
                                {childActive ? (
                                  <span
                                    aria-hidden
                                    className="absolute -left-[13px] top-1/2 h-4 w-px -translate-y-1/2 bg-sidebar-primary"
                                  />
                                ) : null}
                                <span className="truncate">{child.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Voltar pra lista de engagements (só staff dentro da visão do
          cliente — nas ferramentas sob /core/empresas não se aplica). */}
      {/*
        Sem "Definir ciclo de maturidade" aqui: esta é a visão do cliente e
        staff dentro dela não opera, só confere. O ciclo é definido na
        Priorização (`PriorizacaoPage`), que é a fase onde a decisão acontece.
        Fica só a navegação de volta.
      */}
      <div className="p-3 border-t border-sidebar-border space-y-1">
        {isStaff && routeEngagementId ? (
          <Link
            to="/core/engagements"
            onClick={onNavigate}
            className="flex items-center gap-3 px-3 py-2 rounded-md text-sm text-sidebar-foreground/80 hover:text-white hover:bg-sidebar-accent/60 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="truncate">Voltar para Acompanhamento</span>
          </Link>
        ) : null}

        {/* Quick switch back to BRL Labs hub */}
        <button
          onClick={() => setShowProductsDialog(true)}
          className="flex items-center gap-3 px-3 py-2 rounded-md w-full text-left text-sm text-sidebar-foreground/80 hover:text-white hover:bg-sidebar-accent/60 transition-colors"
        >
          <LayoutGrid className="w-4 h-4 shrink-0" />
          <span className="truncate">Produtos BRL Labs</span>
        </button>

        {/* Profile + logout */}
        <div className="mt-2 flex items-center gap-3 px-2 py-2 rounded-lg bg-sidebar-accent/40">
          <div className="w-8 h-8 rounded-full bg-sidebar-primary/15 text-sidebar-primary flex items-center justify-center shrink-0 text-xs font-semibold uppercase">
            {initials(displayName)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-white">
              {displayName}
            </p>
            <p className="text-xs text-sidebar-foreground/60 truncate">
              {profile?.email}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="p-1.5 rounded-md text-sidebar-foreground/60 hover:text-white hover:bg-sidebar-accent transition-colors"
            aria-label="Sair"
            title="Sair"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      <AlertDialog
        open={showProductsDialog}
        onOpenChange={setShowProductsDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Voltar para Produtos?</AlertDialogTitle>
            <AlertDialogDescription>
              Você será redirecionado para a tela de seleção de produtos
              da BRL Labs.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => navigate("/produtos")}>
              <ArrowLeftRight className="w-4 h-4 mr-2" />
              Ir para Produtos
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[parts.length - 1][0]}`;
}

/**
 * Cartão do topo da sidebar: de quem é esta jornada e em que ponto ela
 * está — 6 segmentos (concluídas cheias, a atual meio-tom) e a fase atual
 * por extenso.
 */
function JourneyCard({
  companyName,
  eyebrow,
  phaseStates,
  currentFase,
}: {
  companyName: string;
  eyebrow: string;
  phaseStates: Record<Fase, PhaseState>;
  currentFase: Fase | null;
}) {
  return (
    <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-3">
      <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/50">
        {eyebrow}
      </p>
      <p className="mt-0.5 truncate text-sm font-semibold text-white" title={companyName}>
        {companyName}
      </p>
      {currentFase ? (
        <>
          <div className="mt-3 flex gap-1" aria-hidden>
            {FASES_ORDEM.map((fase) => (
              <span
                key={fase}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  phaseStates[fase] === "completed" && "bg-sidebar-primary",
                  phaseStates[fase] === "active" && "bg-sidebar-primary/45",
                  phaseStates[fase] === "locked" && "bg-sidebar-border",
                )}
              />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-sidebar-foreground/70">
            Fase {faseNumero(currentFase)} de {TOTAL_FASES} ·{" "}
            <span className="font-medium text-sidebar-primary">
              {FASE_LABELS[currentFase]}
            </span>
          </p>
        </>
      ) : null}
    </div>
  );
}

interface NavRowProps {
  item: NavItem;
  /** Linha de fase dentro da trilha: número/check no lugar do ícone. */
  journey: boolean;
  phaseState: PhaseState | null;
  isActive: boolean;
  /** Quando true (cliente em fase locked), o click NÃO navega — toast
   *  orienta a concluir a fase atual antes. Staff sempre recebe false. */
  isLocked: boolean;
  isCompleted: boolean;
  /** Phase is in the future relative to cycle.current_fase. Render dimmed
   *  with a small lock badge. */
  isStaffPreview: boolean;
  /** Fase atual do ciclo — usada na mensagem do toast quando o cliente
   *  clica numa fase bloqueada ("Conclua a fase X primeiro"). */
  currentFase: Fase | null;
  badgeCount: number;
  onClick?: () => void;
}

/**
 * Uma linha da sidebar.
 *
 * Pra **staff**, sempre renderiza como `<Link>` — preview de qualquer fase
 * é liberado (útil pra suporte).
 *
 * Pra **cliente** (dono/líder), quando `isLocked=true` a linha vira um
 * botão que dispara um toast em vez de navegar — bloqueia acesso ao
 * conteúdo de fases que ainda não destravaram.
 */
function NavRow({
  item,
  journey,
  phaseState,
  isActive,
  isLocked,
  isCompleted,
  isStaffPreview,
  currentFase,
  badgeCount,
  onClick,
}: NavRowProps) {
  const Icon = item.icon;
  const isFuture = isStaffPreview;
  const isCurrent = phaseState === "active";

  const leading = journey && item.fase ? (
    // Círculo da trilha: ✓ concluída · número em amarelo sólido na atual ·
    // número apagado nas futuras. Fundo opaco para "cortar" a linha-guia.
    <span
      className={cn(
        "relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums transition-colors",
        isCompleted &&
          "bg-sidebar text-sidebar-primary ring-1 ring-sidebar-primary/50",
        isCurrent &&
          "bg-sidebar-primary text-sidebar-primary-foreground shadow-[0_0_0_3px_hsl(var(--sidebar-primary)/0.18)]",
        !isCompleted &&
          !isCurrent &&
          "bg-sidebar text-sidebar-foreground/45 ring-1 ring-sidebar-border",
      )}
    >
      {isCompleted ? (
        <Check className="h-3 w-3" strokeWidth={3} />
      ) : (
        faseNumero(item.fase)
      )}
    </span>
  ) : (
    <Icon
      className={cn(
        "h-4 w-4 shrink-0 transition-colors",
        isActive
          ? "text-sidebar-primary"
          : "text-sidebar-foreground/70 group-hover:text-sidebar-primary",
      )}
    />
  );

  const visual = (
    <span
      className={cn(
        "relative flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors group",
        isActive
          ? "bg-sidebar-accent text-white font-medium"
          : isCurrent && journey
            ? "text-white font-medium hover:bg-sidebar-accent/60"
            : isLocked
            ? "text-sidebar-foreground/40 cursor-not-allowed"
            : isFuture
              ? "text-sidebar-foreground/55 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground/80"
              : "hover:bg-sidebar-accent/60 hover:text-white",
      )}
    >
      {isActive ? (
        <span
          aria-hidden
          className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sidebar-primary"
        />
      ) : null}
      {leading}
      <span className="truncate flex-1">{item.label}</span>
      {isFuture && journey ? (
        <Lock className="h-3 w-3 shrink-0 text-sidebar-foreground/35" />
      ) : null}
      {badgeCount > 0 ? (
        <Badge className="h-5 min-w-[20px] px-1.5 text-[10px] bg-red-500 text-white border-0 pointer-events-none">
          {badgeCount > 9 ? "9+" : badgeCount}
        </Badge>
      ) : null}
    </span>
  );

  if (isLocked) {
    return (
      <button
        type="button"
        onClick={() => {
          toast.info("Etapa bloqueada", {
            description: currentFase
              ? `Conclua a fase ${FASE_LABELS[currentFase]} antes de acessar esta etapa.`
              : "Conclua a etapa anterior antes de avançar.",
          });
          onClick?.();
        }}
        aria-disabled="true"
        className="w-full text-left"
      >
        {visual}
      </button>
    );
  }

  return (
    <Link
      to={item.to}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
    >
      {visual}
    </Link>
  );
}
