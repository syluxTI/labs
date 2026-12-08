import type { ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  ChevronsUpDown,
  ArrowRight,
  Compass,
  Gift,
  Handshake,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  LogOut,
  MessageCircle,
  Search,
  Settings,
  Smartphone,
  Store,
  Users,
} from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MatchLogo } from "@/components/match/branding/MatchLogo";
import { cn } from "@/lib/utils";
import { safeSignOut } from "@/lib/safeSignOut";
import { CompanyAvatar } from "@/match-app/components/ui";
import { useMatchNav } from "@/match-app/lib/nav";
import { matchWebToPwaPath } from "@/match-app/lib/web-to-pwa";
import { useMatchShellData } from "./useMatchShellData";

// Navegação do Match web no computador — mesma identidade do PWA (branco,
// navy, ícones do app) num menu lateral, como o Instagram/WhatsApp na web.
// Entre 768 e 1024px fica só com os ícones (nome no tooltip); acima, com nome.
// No celular quem navega é a <MatchBottomNav/>, igual ao PWA.

interface Item {
  to: string;
  label: string;
  icon: ReactNode;
  count?: number;
  end?: boolean;
  /** Seção social — some para cliente quando o lock temporário está ligado. */
  social?: boolean;
}

function CountBadge({ count, compact }: { count: number; compact?: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={`${count} ${count === 1 ? "novo" : "novos"}`}
      className={cn(
        "min-w-[18px] rounded-full bg-[#e5304a] px-1 text-center text-[10px] font-bold leading-[18px] text-white",
        compact ? "absolute -right-1.5 -top-1.5 ring-2 ring-white" : "ml-auto",
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function SideLink({ item, locked }: { item: Item; locked: boolean }) {
  const body = (active: boolean) => (
    <>
      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
        {item.icon}
        <span className="lg:hidden">
          <CountBadge count={item.count ?? 0} compact />
        </span>
        {locked ? <Lock className="absolute -bottom-1 -right-1 h-3 w-3" strokeWidth={2.4} /> : null}
      </span>
      <span className={cn("hidden truncate lg:inline", active && "font-semibold")}>{item.label}</span>
      <span className="hidden lg:contents">
        <CountBadge count={item.count ?? 0} />
      </span>
    </>
  );
  const base =
    "group relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors md:justify-center lg:justify-start";

  const node = locked ? (
    <span
      aria-disabled="true"
      aria-label={`${item.label} — seção temporariamente bloqueada`}
      className={cn(base, "cursor-not-allowed text-[#b0b4bb]")}
    >
      {body(false)}
    </span>
  ) : (
    <NavLink
      to={item.to}
      end={item.end}
      aria-label={item.label}
      className={({ isActive }) =>
        cn(
          base,
          isActive
            ? "bg-[var(--match-accent-soft)] text-[var(--match-navy)]"
            : "text-[var(--match-grey-shadow)] hover:bg-black/[0.04]",
        )
      }
    >
      {({ isActive }) => body(isActive)}
    </NavLink>
  );

  // O trigger é um <div>: com asChild direto no NavLink, o Slot do Radix junta
  // os classNames e transforma a função de className do NavLink em texto.
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div>{node}</div>
      </TooltipTrigger>
      <TooltipContent side="right" className="lg:hidden">
        {locked ? `${item.label} — temporariamente bloqueada` : item.label}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Atalho chamativo para a versão mobile (o app /m). É um <a>, não <Link>:
 * /m é outra entrada do Vite (m.html), fora do router do site. Leva para a
 * tela equivalente à rota atual; no admin (sem versão no app) vai à home.
 */
function OpenAppButton({ href }: { href: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div>
          <a
            href={href}
            aria-label="Abrir a versão mobile do Match"
            className="group relative flex items-center gap-3 overflow-hidden rounded-xl bg-gradient-to-br from-[var(--match-navy)] via-[var(--match-navy)] to-[#e5304a] px-3 py-2.5 text-white shadow-[0_6px_18px_-6px_rgba(229,48,74,0.65)] ring-1 ring-white/15 transition-transform hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-6px_rgba(229,48,74,0.75)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e5304a]/50 md:justify-center lg:justify-start"
          >
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <span aria-hidden className="absolute inset-0 animate-ping rounded-lg bg-white/20 [animation-duration:2.4s]" />
              <Smartphone className="relative h-5 w-5" strokeWidth={2.2} />
            </span>
            <span className="hidden min-w-0 flex-1 lg:block">
              <span className="block truncate text-sm font-bold leading-tight">Abrir no celular</span>
              <span className="block truncate text-xs text-white/80">Versão mobile do Match</span>
            </span>
            <ArrowRight className="hidden h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 lg:block" strokeWidth={2.2} />
          </a>
        </div>
      </TooltipTrigger>
      <TooltipContent side="right" className="lg:hidden">
        Abrir no celular (versão mobile)
      </TooltipContent>
    </Tooltip>
  );
}

export function MatchSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin } = useAuthContext();
  const { paths } = useMatchNav();
  const appHref = matchWebToPwaPath(location.pathname, location.search) ?? "/m";
  const { unreadMatches, unreadDms, eventosSemResposta, myName, myAvatar, accountHint, sectionsLocked } =
    useMatchShellData();

  const items: Item[] = [
    { to: paths.descobrir, label: "Descobrir", icon: <Compass className="h-6 w-6" strokeWidth={1.9} />, end: true, social: true },
    { to: paths.buscar, label: "Buscar", icon: <Search className="h-6 w-6" strokeWidth={1.9} />, social: true },
    { to: paths.matches, label: "Matches", icon: <Handshake className="h-6 w-6" strokeWidth={1.9} />, count: unreadMatches, social: true },
    { to: paths.conversas, label: "Conversas", icon: <MessageCircle className="h-6 w-6" strokeWidth={1.9} />, count: unreadDms, social: true },
    { to: paths.eventos, label: "Eventos", icon: <CalendarDays className="h-6 w-6" strokeWidth={1.9} />, count: eventosSemResposta },
    { to: paths.indicacoes, label: "Indicações", icon: <Gift className="h-6 w-6" strokeWidth={1.9} />, social: true },
    {
      to: paths.perfil,
      label: "Perfil",
      icon: <CompanyAvatar src={myAvatar} name={myName} size={26} />,
    },
  ];

  const adminItems: Item[] = [
    { to: "/match/admin", label: "Painel", icon: <LayoutDashboard className="h-6 w-6" strokeWidth={1.9} />, end: true },
    { to: "/match/admin/membros", label: "Membros", icon: <Users className="h-6 w-6" strokeWidth={1.9} /> },
    { to: "/match/admin/perfis", label: "Perfis", icon: <Store className="h-6 w-6" strokeWidth={1.9} /> },
    { to: "/match/admin/eventos", label: "Gerenciar eventos", icon: <CalendarDays className="h-6 w-6" strokeWidth={1.9} /> },
    { to: "/match/admin/notificacoes", label: "Notificações", icon: <Bell className="h-6 w-6" strokeWidth={1.9} /> },
    { to: "/match/admin/configuracoes", label: "Configurações", icon: <Settings className="h-6 w-6" strokeWidth={1.9} /> },
  ];

  const handleLogout = async () => {
    await safeSignOut();
    navigate("/login");
  };

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        aria-label="Navegação BRL Match"
        className="hidden w-[76px] shrink-0 flex-col border-r border-[var(--match-border)] bg-white md:flex lg:w-[248px]"
      >
        <Link
          to={paths.descobrir}
          aria-label="BRL Match — Descobrir"
          className="flex h-[72px] shrink-0 items-center justify-center px-4 lg:justify-start lg:px-6"
        >
          <span className="hidden lg:block">
            <MatchLogo variant="light" size={32} />
          </span>
          <span className="lg:hidden">
            <MatchLogo variant="icon" size={32} />
          </span>
        </Link>

        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3">
          {items.map((item) => (
            <SideLink key={item.to} item={item} locked={!!item.social && sectionsLocked} />
          ))}

          {isAdmin ? (
            <>
              <p className="mt-5 hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--match-grey-medium)] lg:block">
                Administração
              </p>
              <div className="mx-3 mt-4 border-t border-[var(--match-border)] pt-3 lg:hidden" />
              {adminItems.map((item) => (
                <SideLink key={item.to} item={item} locked={false} />
              ))}
            </>
          ) : null}
        </nav>

        <div className="shrink-0 px-3 pb-3">
          <OpenAppButton href={appHref} />
        </div>

        <div className="shrink-0 border-t border-[var(--match-border)] p-3">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Menu da conta"
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-black/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--match-navy)]/30 md:justify-center lg:justify-start"
            >
              <CompanyAvatar src={myAvatar} name={myName} size={36} />
              <span className="hidden min-w-0 flex-1 lg:block">
                <span className="block truncate text-sm font-semibold text-[var(--match-grey-shadow)]">{myName}</span>
                <span className="block text-xs text-[var(--match-grey-medium)]">{accountHint}</span>
              </span>
              <ChevronsUpDown className="hidden h-4 w-4 shrink-0 text-[var(--match-grey-medium)] lg:block" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-60">
              <DropdownMenuLabel className="truncate text-xs text-muted-foreground">{myName}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate(paths.perfil)} className="gap-2">
                <Store className="h-4 w-4" /> Minha empresa
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/produtos")} className="gap-2">
                <LayoutGrid className="h-4 w-4" /> Trocar produto
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="gap-2 text-destructive focus:text-destructive">
                <LogOut className="h-4 w-4" /> Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>
    </TooltipProvider>
  );
}
