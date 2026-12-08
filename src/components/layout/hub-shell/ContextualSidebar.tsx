import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Home,
  Users,
  BarChart,
  Asterisk,
  Briefcase,
  Columns,
  CalendarDays,
  FileText,
  Sparkles,
  CreditCard,
  ListChecks,
  Target,
  Map,
  Mic,
  Building,
  Inbox,
  CheckSquare,
  MessageSquareHeart,
  GraduationCap,
  BookOpen,
  Handshake,
  ClipboardCheck,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActiveProduct, StaffRole } from "./types";
import { getHubTabs } from "@/pages/hub/hubNav";
import { safeSignOut } from "@/lib/safeSignOut";

/**
 * Resolves whether a sidebar link should be highlighted as active.
 * Handles three cases:
 *  - Hash links (e.g. "/hub#equipe"): match pathname AND hash, with
 *    "visao-geral" being the default when no hash is present.
 *  - Root paths (e.g. "/admin"): exact match on pathname only.
 *  - Deeper paths: pathname equals or starts with link.
 */
const ROOT_PATHS = new Set(["/admin", "/consultor", "/core", "/maestro", "/hub"]);

function isLinkActive(linkTo: string, pathname: string, hash: string): boolean {
  if (linkTo.includes("#")) {
    const [linkPath, linkHash] = linkTo.split("#");
    if (pathname !== linkPath) return false;
    const currentHash = hash.replace(/^#/, "");
    if (currentHash === linkHash) return true;
    // Treat empty hash as the canonical first tab.
    if (currentHash === "" && linkHash === "visao-geral") return true;
    return false;
  }
  if (ROOT_PATHS.has(linkTo)) return pathname === linkTo;
  return pathname === linkTo || pathname.startsWith(`${linkTo}/`);
}

interface ContextualSidebarProps {
  activeProduct: ActiveProduct;
  role: StaffRole | null;
}

interface SidebarLink {
  label: string;
  to: string;
  icon: typeof Home;
}

interface SidebarSection {
  label: string;
  links: SidebarLink[];
}

interface SidebarConfig {
  /** Small uppercase tag shown above the title. Hidden when omitted. */
  productLabel?: string;
  productAccent: string;
  productIcon: typeof Home;
  title: string;
  warning?: string;
  sections: SidebarSection[];
}

function buildHomeConfig(role: StaffRole | null): SidebarConfig | null {
  // Role-aware: mesma fonte (hubNav) que a HubPage usa para as abas, então
  // sidebar e conteúdo nunca divergem. consultant/cs veem o cockpit deles.
  const tabs = getHubTabs(role);
  if (tabs.length === 0) return null;

  return {
    // BRL Labs wordmark already appears in the topbar — omit here to avoid
    // duplication. Title alone is enough to anchor the sidebar context.
    productAccent: "#FFD633",
    productIcon: Asterisk,
    title: "Hub",
    sections: [
      {
        label: "Navegação",
        links: tabs
          .filter((t) => !t.hidden)
          .map((t) => ({ label: t.label, to: `/hub#${t.id}`, icon: t.icon })),
      },
    ],
  };
}

function buildVanguardConfig(role: StaffRole | null): SidebarConfig {
  const isAdmin = role === "admin" || role === "director";
  const portal = isAdmin ? "/admin" : "/consultor";
  const isCS = role === "cs";

  if (isAdmin) {
    return {
      productLabel: "Vanguard",
      productAccent: "#93000E",
      productIcon: Asterisk,
      title: "Gestão Vanguard",
      sections: [
        {
          label: "Principal",
          links: [
            { label: "Dashboard", to: "/admin", icon: Home },
            { label: "Empresas", to: "/admin/empresas", icon: Building },
            { label: "Carteiras", to: "/admin/carteiras", icon: Briefcase },
            { label: "Pipeline", to: "/admin/pipeline", icon: Columns },
            { label: "Agenda", to: "/admin/agenda", icon: CalendarDays },
          ],
        },
        {
          label: "Diagnósticos",
          links: [
            { label: "Questionários", to: "/admin/diagnosticos", icon: FileText },
            { label: "Respostas", to: "/admin/respostas", icon: FileText },
            { label: "NPS", to: "/admin/nps", icon: MessageSquareHeart },
            { label: "Match Vanguard", to: "/admin/match-vanguard", icon: Handshake },
          ],
        },
        {
          label: "Admin",
          links: [
            { label: "Usuários", to: "/admin/usuarios", icon: Users },
            { label: "Trilhas", to: "/admin/trilhas", icon: BookOpen },
          ],
        },
      ],
    };
  }

  // consultant / cs
  return {
    productLabel: "Vanguard",
    productAccent: "#93000E",
    productIcon: Asterisk,
    title: isCS ? "Portal CS" : "Portal do Consultor",
    sections: [
      {
        label: "Principal",
        links: [
          { label: "Dashboard", to: `${portal}`, icon: Home },
          { label: "Inbox", to: `${portal}/inbox`, icon: Inbox },
          { label: "Carteira", to: `${portal}/carteira`, icon: Briefcase },
          { label: "Empresas", to: `${portal}/empresas`, icon: Building },
          { label: "Pipeline", to: `${portal}/pipeline`, icon: Columns },
          { label: "Agenda", to: `${portal}/agenda`, icon: CalendarDays },
          { label: "Tarefas", to: `${portal}/tarefas`, icon: CheckSquare },
        ],
      },
      {
        label: "Acompanhamento",
        links: [
          { label: "Métricas", to: `${portal}/metricas`, icon: BarChart },
          { label: "Respostas", to: `${portal}/respostas`, icon: FileText },
          { label: "Cronograma", to: `${portal}/cronograma`, icon: ListChecks },
          ...(isCS
            ? [
                { label: "NPS", to: `${portal}/nps`, icon: MessageSquareHeart },
                { label: "Monitorias", to: `${portal}/monitorias`, icon: GraduationCap },
              ]
            : []),
          { label: "Trilhas", to: `${portal}/trilhas`, icon: BookOpen },
          { label: "Match Vanguard", to: `${portal}/match-vanguard`, icon: Handshake },
        ],
      },
    ],
  };
}

function buildMaestroConfig(role: StaffRole | null): SidebarConfig {
  const isAdmin = role === "admin" || role === "director";
  return {
    productLabel: "Maestro IA",
    productAccent: "#E63534",
    productIcon: Asterisk,
    title: "Gestão Maestro",
    sections: [
      {
        label: "Disponível agora",
        links: [
          { label: "Conteúdos", to: "/maestro", icon: BookOpen },
          { label: "Meus negócios", to: "/maestro/meus-negocios", icon: Briefcase },
          ...(isAdmin
            ? [
                { label: "Eventos", to: "/maestro/admin/events", icon: CalendarDays },
                { label: "Assinaturas", to: "/maestro/admin/assinaturas", icon: CreditCard },
                { label: "Usuários", to: "/maestro/admin/usuarios", icon: Users },
              ]
            : []),
        ],
      },
    ],
  };
}

function buildCoreConfig(role: StaffRole | null): SidebarConfig {
  void role;
  return {
    productLabel: "Core",
    productAccent: "#B8951F",
    productIcon: Asterisk,
    title: "Gestão Core",
    sections: [
      {
        label: "Principal",
        links: [
          { label: "Dashboard", to: "/core", icon: Home },
          { label: "Engajamentos", to: "/core/engagements", icon: Sparkles },
        ],
      },
      {
        label: "Ferramentas",
        links: [
          { label: "Entrevistas IA", to: "/core", icon: Mic },
          { label: "OKRs", to: "/core", icon: Target },
          { label: "Mapa de decisão", to: "/core", icon: Map },
        ],
      },
    ],
  };
}

function configFor(product: ActiveProduct, role: StaffRole | null): SidebarConfig | null {
  switch (product) {
    case "home":
      return buildHomeConfig(role);
    case "vanguard":
      return buildVanguardConfig(role);
    case "maestro":
      return buildMaestroConfig(role);
    case "core":
      return buildCoreConfig(role);
  }
}

function deriveInitials(fullName: string | null | undefined, email: string | null | undefined): string {
  const source = (fullName || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

interface UserFooterProps {
  /** "hub" uses --brl-* vars; "product" uses shadcn --sidebar-* tokens. */
  variant: "hub" | "product";
}

function UserFooter({ variant }: UserFooterProps) {
  const navigate = useNavigate();
  const { profile, user } = useAuthContext();
  const initials = deriveInitials(profile?.full_name, user?.email);

  const handleLogout = async () => {
    await safeSignOut();
    toast.success("Logout realizado com sucesso");
    navigate("/login");
  };

  const isHub = variant === "hub";

  return (
    <div
      className={cn(
        "mt-auto border-t",
        isHub ? "" : "border-sidebar-border",
      )}
      style={isHub ? { borderColor: "var(--brl-border)" } : undefined}
    >
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div
          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
          style={
            isHub
              ? { background: "#2E2E2E", color: "var(--brl-yellow)", border: "2px solid var(--brl-yellow)" }
              : { background: "hsl(var(--sidebar-accent))", color: "hsl(var(--sidebar-primary))" }
          }
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="truncate text-[12px] font-medium"
            style={isHub ? { color: "var(--brl-text-1)" } : undefined}
          >
            {profile?.full_name || "Usuário"}
          </div>
          <div
            className="truncate text-[10px]"
            style={isHub ? { color: "var(--brl-text-3)" } : { opacity: 0.6 }}
          >
            {user?.email}
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Sair"
          title="Sair"
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-red-500/15 hover:text-red-400"
          style={isHub ? { color: "var(--brl-text-2)" } : undefined}
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ContextualSidebar({ activeProduct, role }: ContextualSidebarProps) {
  const location = useLocation();
  const config = configFor(activeProduct, role);
  if (!config) return null;

  const HeaderIcon = config.productIcon;
  const isHub = activeProduct === "home";
  // Theme scoping per product so shadcn tokens render in the product's palette:
  //  - home    → BRL Hub palette (dark grey + Pineapple Yellow) via --brl-* vars
  //  - vanguard → no theme class → default light theme
  //  - maestro → .maestro-theme.dark (red + heavy grey, dark)
  //  - core    → .core-theme (yellow + heavy grey, light)
  const themeClass =
    activeProduct === "maestro"
      ? "maestro-theme dark"
      : activeProduct === "core"
        ? "core-theme"
        : "";

  if (isHub) {
    // Hub uses the BRL Hub dedicated dark palette (Pineapple Yellow on
    // Shadow Grey) defined in :root scope as --brl-* vars in index.css.
    return (
      <aside
        className="flex h-full w-[220px] flex-col overflow-hidden border-r"
        style={{
          background: "var(--brl-sidebar-bg)",
          borderColor: "var(--brl-border)",
        }}
      >
        <div
          className="border-b px-3.5 py-3.5"
          style={{ borderColor: "var(--brl-border)" }}
        >
          {config.productLabel && (
            <div
              className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--brl-yellow)" }}
            >
              <HeaderIcon className="h-3.5 w-3.5" strokeWidth={3} strokeLinecap="square" />
              {config.productLabel}
            </div>
          )}
          <div
            className="flex items-center gap-1.5 text-sm font-medium"
            style={{ color: "var(--brl-text-1)" }}
          >
            {!config.productLabel && (
              <HeaderIcon className="h-4 w-4" strokeWidth={3} strokeLinecap="square" style={{ color: "var(--brl-yellow)" }} />
            )}
            {config.title}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {config.sections.map((section) => (
            <div key={section.label} className="px-2 pb-1 pt-2">
              <div
                className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--brl-text-3)" }}
              >
                {section.label}
              </div>
              <nav className="flex flex-col">
                {section.links.map((link) => {
                  const Icon = link.icon;
                  const isActive = isLinkActive(link.to, location.pathname, location.hash);
                  return (
                    <Link
                      key={`${section.label}:${link.to}:${link.label}`}
                      to={link.to}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors"
                      style={
                        isActive
                          ? { background: "#2E2E2E", color: "var(--brl-yellow)" }
                          : { color: "var(--brl-text-2)" }
                      }
                    >
                      <Icon className="h-4 w-4" />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>
        <UserFooter variant="hub" />
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        "flex h-full w-[220px] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        themeClass,
      )}
    >
      <div className="border-b border-sidebar-border px-3.5 py-3.5">
        {config.productLabel && (
          <div
            className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: config.productAccent }}
          >
            <HeaderIcon className="h-3.5 w-3.5" strokeWidth={3} strokeLinecap="square" />
            {config.productLabel}
          </div>
        )}
        <div className="flex items-center gap-1.5 text-sm font-medium text-sidebar-accent-foreground">
          {!config.productLabel && (
            <HeaderIcon
              className="h-4 w-4"
              strokeWidth={3}
              strokeLinecap="square"
              style={{ color: config.productAccent }}
            />
          )}
          {config.title}
        </div>
      </div>

      {config.warning && (
        <div className="mx-2.5 mt-2 rounded-md border border-yellow-300/50 bg-yellow-50 px-2.5 py-2 text-[11px] leading-relaxed text-yellow-800 dark:border-yellow-700/40 dark:bg-yellow-950/40 dark:text-yellow-200">
          ⚠️ {config.warning}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {config.sections.map((section) => (
          <div key={section.label} className="px-2 pb-1 pt-2">
            <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider opacity-60">
              {section.label}
            </div>
            <nav className="flex flex-col">
              {section.links.map((link) => {
                const Icon = link.icon;
                const isActive = isLinkActive(link.to, location.pathname, location.hash);
                return (
                  <Link
                    key={`${section.label}:${link.to}:${link.label}`}
                    to={link.to}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                      isActive
                        ? "bg-sidebar-accent font-medium"
                        : "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                    )}
                    style={isActive ? { color: config.productAccent } : undefined}
                  >
                    <Icon
                      className="h-4 w-4"
                      style={isActive ? { color: config.productAccent } : undefined}
                    />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
      <UserFooter variant="product" />
    </aside>
  );
}
