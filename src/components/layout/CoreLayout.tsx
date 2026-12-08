import { useEffect, useState } from "react";
import { Outlet, Navigate, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCoreAccess } from "@/hooks/core/useCoreAccess";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { Menu } from "lucide-react";
// Versão transparente (letras brancas) — o header mobile é escuro e a
// core-product-logo.png tem fundo branco opaco.
import coreLogo from "@/assets/core-product-logo-sidebar.png";
import { CoreSidebar } from "./CoreSidebar";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { clientePodeAbrir } from "@/lib/core/escopo-do-cliente";
import { classesDoTema } from "@/lib/core/tema-do-cliente";
import {
  TemaDoClienteContext,
  useTemaPersistido,
} from "@/hooks/core/useTemaDoCliente";
import { ClienteSidebar } from "@/components/core/cliente/ClienteSidebar";
import { LogoCore } from "@/components/core/cliente/ds";
import { CoreCSChatWidget } from "@/components/core/CoreCSChatWidget";
import { CoreNewMessagesNotice } from "./CoreNewMessagesNotice";
import { CoreCommandProvider } from "@/components/core/CoreCommandPalette";
import { useProductVisibility } from "@/hooks/useProductVisibility";
import { useCoreUnreadCompanyChats } from "@/hooks/core/useCoreUnreadCompanyChats";
import { useUnreadTabBadge } from "@/hooks/useUnreadTabBadge";
import { cn } from "@/lib/utils";

/**
 * Layout shell for the CORE product.
 *
 * Wraps every nested route in a `.core-theme` scope so the Pineapple
 * Yellow + Heavy Grey palette only applies inside CORE — keeping
 * Vanguard, MaestroIA and the hub chrome unaffected.
 *
 * Dois shells:
 *   - CLIENTE (dono ou líder, não staff): `.core-cliente`, o design system da
 *     visão do cliente, claro ou escuro conforme o seletor da barra
 *     (`ClienteSidebar`).
 *   - Staff: o shell escuro de sempre, com o `CoreSidebar`.
 */
export default function CoreLayout() {
  const { isAuthenticated, isLoading: authLoading, isStaff, role } = useAuthContext();
  const { hasCoreAccess, isLoading: accessLoading } = useCoreAccess();
  const { data: visibility, isLoading: visibilityLoading } = useProductVisibility();
  const {
    isOwner,
    isLeader,
    ownedEngagementId,
    leaderEngagementIds,
    isLoading: roleLoading,
  } = useCoreRole();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const isJourneyPage = /^\/core\/engagements\/[^/]+/.test(location.pathname);
  const clienteView = (isOwner || isLeader) && !isStaff;
  const tema = useTemaPersistido();
  const classesDoShell = clienteView
    ? classesDoTema(tema.tema)
    : ["core-theme", "dark"];
  const chaveDoShell = classesDoShell.join(" ");

  // BRL-348: badge de não-lidas na aba do navegador pro staff do CORE
  // (o dono usa o badge do FAB). Conta conversas de cliente não lidas.
  const { data: unreadCoreCompanies = [] } = useCoreUnreadCompanyChats();
  // BRL-349: admin não recebe o badge de não-lidas na aba (é uma notificação);
  // continua com acesso ao inbox pelo menu.
  useUnreadTabBadge(isStaff && role !== "admin" ? unreadCoreCompanies.length : 0);
  // A notificação ao vivo + permissão nativa agora são globais (montadas no
  // App root via CoreIncomingMessageToaster) pra funcionar fora do CORE também.

  // O papel entra no carregamento: sem ele o dono veria por um instante o
  // shell escuro do staff antes do dele.
  const isLoading = authLoading || accessLoading || roleLoading;

  // Mirror the shell theme onto <html> while CoreLayout is mounted so
  // Radix portals (Dialog, Popover, Sheet) — which mount to document.body
  // outside our React tree — inherit the same CSS variables. Cleaned up on
  // unmount (and on each theme switch) so the rest of the platform stays on
  // its own theme.
  useEffect(() => {
    const root = document.documentElement;
    const added: string[] = [];
    for (const cls of chaveDoShell.split(" ")) {
      if (!root.classList.contains(cls)) {
        root.classList.add(cls);
        added.push(cls);
      }
    }
    return () => {
      for (const cls of added) root.classList.remove(cls);
    };
  }, [chaveDoShell]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-64">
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

  if (!hasCoreAccess) {
    return <Navigate to="/produtos" replace />;
  }

  if (
    !isStaff &&
    !visibilityLoading &&
    visibility &&
    visibility.core?.is_enabled === false
  ) {
    return <Navigate to="/produtos" replace />;
  }

  // ESCOPO DO CLIENTE — dono e líder só abrem o Mapa do CORE e o Plano de
  // Execução (ver `escopo-do-cliente.ts`). Tirar as linhas da sidebar esconde
  // o caminho, não fecha a porta: a URL continua existindo (e as páginas
  // seguem no sistema, para o staff), e é aqui que ela é recusada para o
  // cliente. Quem volta é o próprio acompanhamento dele.
  //
  // `isOwner`/`isLeader` nascem false enquanto o papel não resolve, então o
  // redirect acontece no tick seguinte — mesmo comportamento do portão do
  // Termo de Alinhamento, que também decide depois de a query responder.
  if (
    clienteView &&
    !clientePodeAbrir(location.pathname, isOwner ? "dono" : "lider")
  ) {
    const acompanhamento = ownedEngagementId ?? leaderEngagementIds[0];
    return (
      <Navigate
        to={acompanhamento ? `/core/engagements/${acompanhamento}` : "/core"}
        replace
      />
    );
  }

  if (clienteView) {
    return (
      <CoreCommandProvider>
        <TemaDoClienteContext.Provider value={tema}>
          <div
            className={cn(
              chaveDoShell,
              "flex min-h-screen w-full bg-background text-foreground antialiased",
            )}
          >
            <div className="hidden md:block">
              <ClienteSidebar />
            </div>

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetContent side="left" className="w-[280px] border-r-0 p-0 md:hidden">
                <SheetTitle className="sr-only">Navegação CORE</SheetTitle>
                <ClienteSidebar onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="flex min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-background/85 px-3 py-2.5 backdrop-blur md:hidden">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Abrir navegação"
                >
                  <Menu className="h-5 w-5" />
                </Button>
                <LogoCore className="h-6" />
              </header>

              {/* O dono tem o chat flutuante no canto: o respiro extra no fim
                  da página evita que ele cubra o último botão. */}
              <main
                className={cn(
                  "flex-1 overflow-auto px-5 pt-8 md:px-10 md:pt-10 lg:px-12",
                  isOwner ? "pb-28" : "pb-12",
                )}
              >
                <div className="mx-auto w-full max-w-6xl">
                  <Outlet />
                </div>
              </main>
            </div>

            {/* Chat com a equipe — só para o dono, como no shell antigo. */}
            {isOwner ? <CoreCSChatWidget /> : null}
          </div>
        </TemaDoClienteContext.Provider>
      </CoreCommandProvider>
    );
  }

  return (
    <CoreCommandProvider>
    <div className="core-theme dark min-h-screen flex w-full bg-background text-foreground">
      {/* Desktop sidebar */}
      <div className="hidden md:block">
        <CoreSidebar />
      </div>

      {/* Mobile sheet — uses the same CoreSidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0 w-72 md:hidden border-r-0">
          <SheetTitle className="sr-only">Navegação CORE</SheetTitle>
          <CoreSidebar onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center gap-2 border-b border-sidebar-border bg-sidebar/95 backdrop-blur px-3 py-2.5 sticky top-0 z-30">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir navegação"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <img src={coreLogo} alt="CORE" className="h-6 w-auto" />
        </header>

        {/* Dono tem o chat flutuante no canto inferior: o respiro extra no
            fim da página evita que ele cubra o último botão. */}
        <main
          className={cn(
            "flex-1 overflow-auto px-4 py-6 md:px-8 md:py-8 lg:px-10",
            isOwner && "pb-28 md:pb-28",
          )}
        >
          {/* Páginas da jornada do cliente ganham largura de leitura — em
              monitor grande o conteúdo não se espalha de borda a borda. As
              telas operacionais do staff (agenda, pipeline…) seguem fluidas. */}
          <div
            className={cn(
              "w-full",
              isJourneyPage && "mx-auto max-w-7xl",
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>

      {/* Chat widget flutuante — só pro dono. Staff usa a aba Inbox dedicada. */}
      {isOwner && <CoreCSChatWidget />}

      {/* Resumo ao entrar no CORE. O aviso ao vivo de mensagem nova é global
          (montado no App root) pra funcionar fora do CORE também. */}
      <CoreNewMessagesNotice />
    </div>
    </CoreCommandProvider>
  );
}
