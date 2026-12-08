import { useEffect } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { CalendarDays, Compass, Handshake, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import { useUnreadReceivedMatchesCount } from "@/hooks/match/useMatchInterests";
import { useUnreadDmTotal } from "@/hooks/match/useMatchDm";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { useEventosSemResposta } from "@/hooks/match/useMatchEvents";
import { getMatchDisplayName } from "@/components/match/display-name";
import { CompanyAvatar } from "./ui";
import { setAppBadge } from "../lib/pwa";
import { syncPushSubscription } from "../lib/push";

// Casca das telas principais: conteúdo + barra de abas embaixo (como Instagram
// e WhatsApp). Telas cheias (chat, empresa, edição) ficam fora dela.

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-[#e5304a] px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function AppShell() {
  const { company } = useAuthContext();
  const { data: unreadMatches = 0 } = useUnreadReceivedMatchesCount();
  const unreadDms = useUnreadDmTotal();
  const eventosSemResposta = useEventosSemResposta();
  const { data: myProfile } = useMyMatchProfile();

  // Número no ícone do app instalado (como o WhatsApp).
  useEffect(() => {
    setAppBadge(unreadMatches + unreadDms);
  }, [unreadMatches, unreadDms]);

  // Garante que o aparelho com push ligado está registrado para este usuário.
  useEffect(() => {
    syncPushSubscription();
  }, []);

  const tabs = [
    { to: "/descobrir", label: "Descobrir", icon: Compass, count: 0 },
    { to: "/matches", label: "Matches", icon: Handshake, count: unreadMatches },
    { to: "/conversas", label: "Conversas", icon: MessageCircle, count: unreadDms },
    { to: "/eventos", label: "Eventos", icon: CalendarDays, count: eventosSemResposta },
  ];
  const myName = getMatchDisplayName(myProfile ?? null, company ?? null);

  return (
    <div className="flex h-[100dvh] flex-col bg-[var(--match-page-bg)]">
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <Outlet />
      </main>
      <nav
        aria-label="Navegação principal"
        className="shrink-0 border-t border-[var(--match-border)] bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex h-[60px] max-w-lg items-stretch">
          {tabs.map(({ to, label, icon: Icon, count }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  isActive ? "text-[var(--match-navy)]" : "text-[#8a8f98]",
                )
              }
            >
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
          <NavLink
            to="/perfil"
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                isActive ? "text-[var(--match-navy)]" : "text-[#8a8f98]",
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    "rounded-full",
                    isActive ? "ring-2 ring-[var(--match-navy)] ring-offset-1" : "",
                  )}
                >
                  <CompanyAvatar src={myProfile?.featured_image_url ?? company?.logo_url} name={myName} size={24} />
                </span>
                Perfil
              </>
            )}
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
