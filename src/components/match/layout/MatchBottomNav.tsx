import { NavLink, useLocation } from "react-router-dom";
import { CalendarDays, Compass, Handshake, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { CompanyAvatar } from "@/match-app/components/ui";
import { useMatchNav } from "@/match-app/lib/nav";
import { useMatchShellData } from "./useMatchShellData";

// Barra de abas do Match web no celular — a mesma do PWA (AppShell), com
// nome embaixo do ícone. Só nas telas principais: chat, página da empresa e
// edição ocupam a tela inteira, como no app.

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-[#e5304a] px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function MatchBottomNav() {
  const { pathname } = useLocation();
  const { paths } = useMatchNav();
  const { unreadMatches, unreadDms, eventosSemResposta, myName, myAvatar } = useMatchShellData();

  const main = [paths.descobrir, paths.matches, paths.conversas, paths.eventos, paths.perfil, paths.indicacoes];
  if (!main.includes(pathname.replace(/\/$/, "") || "/")) return null;

  const tabs = [
    { to: paths.descobrir, label: "Descobrir", icon: Compass, count: 0, end: true },
    { to: paths.matches, label: "Matches", icon: Handshake, count: unreadMatches },
    { to: paths.conversas, label: "Conversas", icon: MessageCircle, count: unreadDms },
    { to: paths.eventos, label: "Eventos", icon: CalendarDays, count: eventosSemResposta },
  ];
  const tabClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      "flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium",
      isActive ? "text-[var(--match-navy)]" : "text-[#8a8f98]",
    );

  return (
    <nav
      aria-label="Navegação BRL Match — celular"
      className="shrink-0 border-t border-[var(--match-border)] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto flex h-[60px] max-w-lg items-stretch">
        {tabs.map(({ to, label, icon: Icon, count, end }) => (
          <NavLink key={to} to={to} end={end} className={tabClass}>
            {({ isActive }) => (
              <>
                <span className="relative">
                  <Icon className="h-6 w-6" strokeWidth={isActive ? 2.4 : 1.8} />
                  <Badge count={count} />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
        <NavLink to={paths.perfil} className={tabClass}>
          {({ isActive }) => (
            <>
              <span className={cn("rounded-full", isActive ? "ring-2 ring-[var(--match-navy)] ring-offset-1" : "")}>
                <CompanyAvatar src={myAvatar} name={myName} size={24} />
              </span>
              Perfil
            </>
          )}
        </NavLink>
      </div>
    </nav>
  );
}
