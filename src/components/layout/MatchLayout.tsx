import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMatchAccess } from "@/hooks/match/useMatchAccess";
import { useMustCreateMatchProfile } from "@/hooks/match/useMustCreateMatchProfile";
import { Skeleton } from "@/components/ui/skeleton";
import { MatchSidebar } from "@/components/match/layout/MatchSidebar";
import { MatchBottomNav } from "@/components/match/layout/MatchBottomNav";
import { MatchBrandingApplier } from "@/components/match/layout/MatchBrandingApplier";
import {
  isLockedMatchPath,
  useMatchSectionsLock,
} from "@/hooks/match/useMatchSectionsLock";
import { useMatchBranding } from "@/hooks/match";
import { useProductVisibility } from "@/hooks/useProductVisibility";
import { CelebrationProvider } from "@/match-app/components/Celebration";
import { WEB_NAV } from "@/match-app/lib/nav";
import { isMobileDevice, matchWebToPwaPath } from "@/match-app/lib/web-to-pwa";
import { SectorsPrompt } from "@/match-app/components/SectorsPrompt";
import { ChatDockProvider } from "@/components/match/chat-dock/ChatDockProvider";
import {
  MatchChatDock,
  MatchWebNavProvider,
} from "@/components/match/chat-dock/MatchChatDock";

// Layout do BRL Match web (/match) — mesma identidade do PWA (/m): as telas
// são as do app (src/match-app/screens), com as URLs do site (WEB_NAV).
// Computador: menu lateral (MatchSidebar) e chat em mini janelas
// (MatchChatDock). Celular: barra de abas embaixo (MatchBottomNav), igual ao app.

export default function MatchLayout() {
  const { isAuthenticated, isLoading: authLoading, isStaff } = useAuthContext();
  const { hasMatchAccess, isLoading: accessLoading } = useMatchAccess();
  const { data: visibility, isLoading: visibilityLoading } =
    useProductVisibility();
  const { mustCreate, isResolving: profileResolving } =
    useMustCreateMatchProfile();
  const { data: branding } = useMatchBranding();
  const { locked: sectionsLocked } = useMatchSectionsLock();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // Celular → app (/m): o Match web é para computador. O endereço equivalente
  // em /m (https://brllabs.com.br/m em produção) é calculado por rota; admin
  // não tem versão no app e fica aqui. Enquanto o navegador troca de página,
  // mostramos o skeleton (abaixo) em vez de montar o layout.
  const pwaUrl = useMemo(
    () => (isMobileDevice() ? matchWebToPwaPath(location.pathname, location.search) : null),
    [location.pathname, location.search],
  );
  useEffect(() => {
    if (pwaUrl) window.location.replace(pwaUrl);
  }, [pwaUrl]);

  // Mirror the Match theme onto <html> while MatchLayout is mounted so Radix
  // portals (Dialog, Popover, Sheet) — which mount to document.body outside
  // our React tree — inherit the same CSS variables. Cleaned up on unmount.
  useEffect(() => {
    const root = document.documentElement;
    const added: string[] = [];
    if (!root.classList.contains("match-theme")) {
      root.classList.add("match-theme");
      added.push("match-theme");
    }
    return () => {
      for (const cls of added) root.classList.remove(cls);
    };
  }, []);

  // As telas do app foram feitas para ocupar a tela do celular inteira; aqui
  // elas ocupam a área de conteúdo (sem o menu, a barra de abas e, para a
  // equipe, a topbar da BRL). A altura medida vira --match-main-h, que as
  // telas leem em --match-screen-min / --match-screen-full.
  const isLoading = authLoading || accessLoading || profileResolving || pwaUrl !== null;
  useLayoutEffect(() => {
    const el = mainRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const apply = () =>
      el.style.setProperty("--match-main-h", `${el.clientHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isLoading]);

  if (isLoading) {
    return (
      <div className="match-theme flex min-h-screen items-center justify-center bg-[var(--match-page-bg)]">
        <div className="w-64 space-y-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }

  if (!hasMatchAccess) {
    return <Navigate to="/produtos" replace />;
  }

  // Switch global do admin (shared.product_visibility) — quando off, cliente
  // é redirecionado pra /produtos; staff bypassa pra não trancar admin fora.
  if (
    !isStaff &&
    !visibilityLoading &&
    visibility &&
    visibility.match?.is_enabled === false
  ) {
    return <Navigate to="/produtos" replace />;
  }

  // Primeiro acesso: cliente sem perfil Match → cadastro guiado do app
  // (/match/bem-vindo). Staff não passa por aqui (useMustCreate já é false).
  if (mustCreate && location.pathname !== WEB_NAV.paths.boasVindas) {
    return <Navigate to={WEB_NAV.paths.boasVindas} replace />;
  }

  // Lock temporário das seções sociais pra clientes — sobra o Perfil.
  if (sectionsLocked && isLockedMatchPath(location.pathname)) {
    return <Navigate to={WEB_NAV.paths.perfil} replace />;
  }

  return (
    <ChatDockProvider>
      <MatchWebNavProvider>
        <CelebrationProvider>
          <div
            className="match-theme flex h-dvh w-full overflow-hidden text-[var(--match-grey-shadow)]"
            style={{
              background: branding?.canvas_bg ?? "var(--match-page-bg)",
            }}
          >
            <MatchBrandingApplier />
            <MatchSidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <main
                ref={mainRef}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain [--match-screen-full:var(--match-main-h,100dvh)] [--match-screen-min:var(--match-main-h,100dvh)]"
              >
                <Outlet />
              </main>
              <MatchBottomNav />
            </div>
            <MatchChatDock />
            {/* Perfis de antes dos setores: pede setor e interesses uma vez. */}
            <SectorsPrompt />
          </div>
        </CelebrationProvider>
      </MatchWebNavProvider>
    </ChatDockProvider>
  );
}
