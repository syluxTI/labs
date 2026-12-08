import { Outlet, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthContext } from '@/contexts/AuthContext';
import { useSalusRole } from '@/hooks/salus/useSalusRole';
import { useMustCompleteSalusSetup } from '@/hooks/salus/useMustCompleteSalusSetup';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, CalendarRange, LayoutGrid, LogOut, UserCog } from 'lucide-react';
import { cn } from '@/lib/utils';
import salusLogo1 from '@/assets/pulso-principal-dark-theme.png';
import { useProductVisibility } from '@/hooks/useProductVisibility';
import { safeSignOut } from "@/lib/safeSignOut";

export default function SalusLayout() {
  const { isAuthenticated, isLoading: authLoading, isStaff } = useAuthContext();
  const { hasSalusAccess, isSalusAdmin, isLoading: roleLoading } = useSalusRole();
  const { data: visibility, isLoading: visibilityLoading } = useProductVisibility();
  const { mustCompleteSetup, isResolving: setupResolving } = useMustCompleteSalusSetup();
  const navigate = useNavigate();
  const location = useLocation();

  const isLoading = authLoading || roleLoading;
  const isSalusHome =
    location.pathname === '/pulso' || location.pathname === '/pulso/';
  const isCadastroRoute =
    location.pathname === '/pulso/editar-dados' ||
    location.pathname === '/pulso/editar-dados/';
  const isAdminRoute = location.pathname.startsWith('/pulso/admin');
  // Bloco pages may eventually render a fixed side-nav rail (like Maestro).
  // For now there's no rail, so the header doesn't need extra left padding.
  const isBlocoPage = /^\/pulso\/dia\/[^/]+\/bloco\/[^/]+/.test(location.pathname);

  // Lock the side nav + global nav controls while the user hasn't filled in
  // the required cadastro fields. Same shape as Maestro's setup gate. Admins
  // never need cadastro to manage the program, so they're never locked.
  const lockNav = mustCompleteSetup && !isSalusAdmin;

  const handleLogout = async () => {
    await safeSignOut();
    navigate('/login');
  };

  if (isLoading) {
    return (
      <div className="salus-theme dark min-h-screen flex items-center justify-center bg-background">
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

  // Staff interno acessa o Pulso pelo BRL Hub para gerenciar o programa,
  // mesmo sem entitlement de aluno.
  if (!hasSalusAccess && !isStaff) {
    return <Navigate to="/produtos" replace />;
  }

  if (
    !isStaff &&
    !visibilityLoading &&
    visibility &&
    visibility.salus?.is_enabled === false
  ) {
    return <Navigate to="/produtos" replace />;
  }

  // Setup gate — first-time Pulso students need to fill the cadastro before
  // accessing program content. Admins manage the program (events, users) and
  // never need a business profile, so they're exempt.
  if (!setupResolving && mustCompleteSetup && !isCadastroRoute && !isSalusAdmin && !isStaff) {
    return <Navigate to="/pulso/editar-dados" replace />;
  }

  return (
    <div className="salus-theme dark min-h-screen flex flex-col bg-background text-foreground">
      <header
        className={cn(
          'sticky top-0 z-30 w-full border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 px-4 md:px-6 py-4 flex items-center',
          // On bloco pages the BlocoSideNav owns the top-left corner. Push the
          // top-bar content past the sidebar so the two don't collide.
          isBlocoPage && 'lg:pl-72 xl:pl-80',
        )}
      >
        <Link
          to="/pulso"
          aria-label="Voltar ao painel do Pulso"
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
            src={salusLogo1}
            alt="Pulso"
            className="h-10 md:h-8 w-auto"
            draggable={false}
          />
          <span className="sr-only">Pulso</span>
        </Link>

        <div className="flex-1" />

        <div className="flex items-center gap-2">
          {!lockNav && (
            <>
              {isSalusAdmin && (
                <Link
                  to="/pulso/admin/events"
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                  aria-label="Gerenciar eventos"
                >
                  <CalendarRange className="w-4 h-4" />
                  <span className="hidden sm:inline">Eventos</span>
                </Link>
              )}
              <Link
                to="/pulso/editar-dados"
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
        {!isSalusHome && (
          <div
            className={cn(
              'mb-4 max-w-[88rem] mx-auto',
              isBlocoPage && 'lg:pl-72 xl:pl-80',
            )}
          >
            <Link
              to="/pulso"
              className="inline-flex items-center gap-1.5 -ml-2 px-2 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar ao Pulso
            </Link>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
