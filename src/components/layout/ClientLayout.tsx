import { Suspense, useState } from "react";
import { Outlet, useLocation, Navigate } from "react-router-dom";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import { ClientSidebar } from "./ClientSidebar";
import { ClientHeader } from "./ClientHeader";
import { PageTransition } from "./PageTransition";
import { CSChatWidget } from "@/components/chat/CSChatWidget";
import { MatchInboundNotifier } from "@/components/match/MatchInboundNotifier";
import { MobileSidebar } from "./MobileSidebar";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuthContext } from "@/contexts/AuthContext";
import { useEffectiveProductAccess } from "@/hooks/useEffectiveProductAccess";
import { useProductVisibility } from "@/hooks/useProductVisibility";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";
import { GlossarioProvider } from "@/contexts/GlossarioContext";

export function ClientLayout() {
  const location = useLocation();
  const isMobile = useIsMobile();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const { isAuthenticated, isLoading, role } = useAuthContext();
  const { hasProductAccess, isLoading: accessLoading } = useEffectiveProductAccess();
  const { hasMaestroAccess } = useMaestroRole();
  const { data: visibility, isLoading: visibilityLoading } = useProductVisibility();

  // Loading state
  if (isLoading || accessLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-[300px]">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Staff roles also live under /vanguard — the dispatcher picks the right layout.
  // This guard runs only if ClientLayout is reached directly (legacy mount points).
  if (role === 'admin' || role === 'director' || role === 'consultant' || role === 'cs') {
    return <Navigate to="/vanguard" replace />;
  }

  // Maestro-only users — no Vanguard role, redirect to maestro
  if (hasMaestroAccess && !role) {
    return <Navigate to="/maestro" replace />;
  }

  // Block users without Vanguard product access (staff bypass). O acesso é o
  // efetivo: próprio OU herdado do dono da empresa ativa (sócio/membro entra
  // com o mesmo alcance do dono — ver useEffectiveProductAccess).
  if (role !== 'admin' && role !== 'director' && !hasProductAccess("vanguard")) {
    return <Navigate to="/produtos" replace />;
  }

  // Global visibility switch (admin desabilitou em /vanguard/configuracoes)
  if (
    role !== 'admin' &&
    role !== 'director' &&
    !visibilityLoading &&
    visibility &&
    visibility.vanguard?.is_enabled === false
  ) {
    return <Navigate to="/produtos" replace />;
  }
  
  return (
    <GlossarioProvider produto="vanguard">
      <div className="flex min-h-screen w-full bg-background">
        {/* Desktop Sidebar */}
        {!isMobile && desktopSidebarOpen && <ClientSidebar />}

        {/* Mobile Sidebar */}
        <MobileSidebar open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} />

        <div className="flex-1 flex flex-col min-w-0">
          <ClientHeader
            onMenuClick={() => setMobileMenuOpen(true)}
            onToggleSidebar={() => setDesktopSidebarOpen((v) => !v)}
            desktopSidebarOpen={desktopSidebarOpen}
          />
          <main className="flex-1 p-4 md:p-6 overflow-x-hidden">
            <PageTransition key={location.pathname}>
              <Suspense fallback={<PageChunkFallback />}>
                <Outlet />
              </Suspense>
            </PageTransition>
          </main>
        </div>
        <CSChatWidget />
        <MatchInboundNotifier />
      </div>
    </GlossarioProvider>
  );
}

// Fallback enquanto o chunk da página (lazy em VanguardDispatch) é baixado.
// Fica dentro do layout de propósito: sidebar e header continuam montados.
function PageChunkFallback() {
  return (
    <div className="space-y-4">
      <SkeletonLines lines={2} className="max-w-md" label="Carregando página" />
      <SkeletonRows rows={5} />
    </div>
  );
}
