import { Outlet, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthContext } from '@/contexts/AuthContext';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';
import { useMustCompleteAtlasSetup } from '@/hooks/atlas/useMustCompleteAtlasSetup';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, CalendarRange, LayoutGrid, LogOut, UserCog } from 'lucide-react';
import { cn } from '@/lib/utils';
import atlasLogo1 from '@/assets/atlas-logo-1.svg';
import { useProductVisibility } from '@/hooks/useProductVisibility';
import { safeSignOut } from "@/lib/safeSignOut";

export default function AtlasLayout() {
  const { isAuthenticated, isLoading: authLoading, isStaff } = useAuthContext();
  const { hasAtlasAccess, isAtlasAdmin, isLoading: roleLoading } = useAtlasRole();
  const { data: visibility, isLoading: visibilityLoading } = useProductVisibility();
  const { mustCompleteSetup, isResolving: setupResolving } = useMustCompleteAtlasSetup();
  const navigate = useNavigate();
  const location = useLocation();

  const isLoading = authLoading || roleLoading;
  const isAtlasHome =
    location.pathname === '/atlas' || location.pathname === '/atlas/';
  const isCadastroRoute =
    location.pathname === '/atlas/editar-dados' ||
    location.pathname === '/atlas/editar-dados/';
  const isAdminRoute = location.pathname.startsWith('/atlas/admin');
  // Bloco pages may eventually render a fixed side-nav rail (like Maestro).
  // For now there's no rail, so the header doesn't need extra left padding.
  const isBlocoPage = /^\/atlas\/dia\/[^/]+\/bloco\/[^/]+/.test(location.pathname);

  // Lock the side nav + global nav controls while the user hasn't filled in
  // the required cadastro fields. Same shape as Maestro's setup gate. Admins
  // never need cadastro to manage the program, so they're never locked.
  const lockNav = mustCompleteSetup && !isAtlasAdmin;

  const handleLogout = async () => {
    await safeSignOut();
    navigate('/login');
  };

  if (isLoading) {
    return (
      <div className="atlas-theme dark min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-64">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Staff interno (admin/diretor/consultor/cs) acessa o Atlas pelo BRL Hub para
  // gerenciar o programa, mesmo sem entitlement de aluno.
  if (!hasAtlasAccess && !isStaff) {
    return <Navigate to="/produtos" replace />;
  }

  if (
    !isStaff &&
    !visibilityLoading &&
    visibility &&
    visibility.atlas?.is_enabled === false
  ) {
    return <Navigate to="/produtos" replace />;
  }

  // Setup gate — first-time Atlas students need to fill the cadastro before
  // accessing program content. Admins manage the program (events, users) and
  // never need a business profile, so they're exempt.
  if (!setupResolving && mustCompleteSetup && !isCadastroRoute && !isAtlasAdmin && !isStaff) {
    return <Navigate to="/atlas/editar-dados" replace />;
  }

  return (
    <div className="atlas-theme dark min-h-screen flex flex-col bg-background text-foreground">
      <header
        className={cn(
          'sticky top-0 z-30 w-full border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 px-4 md:px-6 py-4 flex items-center',
          // On bloco pages the BlocoSideNav owns the top-left corner. Push the
          // top-bar content past the sidebar so the two don't collide.
          isBlocoPage && 'lg:pl-72 xl:pl-80',
        )}
      >
        <Link
          to="/atlas"
          aria-label="Voltar ao painel do Atlas"
          className={cn(
            // shrink-0: sem isto o flex espreme a logo quando os links da
            // direita disputam a largura no mobile.
            'shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary transition-opacity hover:opacity-80',
            // The sidebar carries its own brand header on bloco pages — hide the
            // duplicate wordmark in the top-bar at lg+.
            isBlocoPage && 'lg:hidden',
          )}
        >
          <img
            src={atlasLogo1}
            alt="Atlas"
            className="h-10 md:h-8 w-auto"
            draggable={false}
          />
          <span className="sr-only">Atlas</span>
        </Link>

        <div className="flex-1" />

        <div className="flex items-center gap-2">
          {!lockNav && (
            <>
              {isAtlasAdmin && (
                <Link
                  to="/atlas/admin/events"
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                  aria-label="Gerenciar eventos"
                >
                  <CalendarRange className="w-4 h-4" />
                  <span className="hidden sm:inline">Eventos</span>
                </Link>
              )}
              <Link
                to="/atlas/editar-dados"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                aria-label="Editar meus dados"
              >
                <UserCog className="w-4 h-4" />
                <span className="hidden sm:inline">Cadastro</span>
              </Link>
              <Link
                to="/produtos"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                aria-label="Trocar produto"
              >
                <LayoutGrid className="w-4 h-4" />
                <span className="hidden sm:inline">Trocar produto</span>
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            aria-label="Sair"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </header>

      <main className="flex-1 p-6 overflow-auto">
        {!isAtlasHome && (
          <div
            className={cn(
              'mb-4 max-w-[88rem] mx-auto',
              isBlocoPage && 'lg:pl-72 xl:pl-80',
            )}
          >
            <Link
              to="/atlas"
              className="inline-flex items-center gap-1.5 -ml-2 px-2 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar ao Atlas
            </Link>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
