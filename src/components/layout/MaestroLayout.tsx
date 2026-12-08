import { Outlet, Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import { useMaestroOwnership } from "@/hooks/maestro/useMaestroOwnership";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Briefcase, LayoutGrid, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import maestroLogo from "@/assets/maestro-product-logo.png";
import { useMySubscription } from "@/hooks/maestro/useMySubscription";
import { useMustCompleteSetup } from "@/hooks/maestro/useMustCompleteSetup";
import {
  MaestroActiveScopeProvider,
  useMaestroActiveScope,
} from "@/contexts/MaestroActiveScopeContext";
import { useProductVisibility } from "@/hooks/useProductVisibility";
import { useEffectiveProductAccess } from "@/hooks/useEffectiveProductAccess";
import { useCompanyProducts } from "@/hooks/useCompanyProducts";
import { useActiveCompany } from "@/hooks/useActiveCompany";
import { safeSignOut } from "@/lib/safeSignOut";

export default function MaestroLayout() {
  // Wrap everything in the active-scope provider so any nested page (PersonaPanel,
  // bloco/activity routes, PlaybookPanel) reads the same business + product
  // selection — dirigida pela empresa ativa global de /produtos.
  return (
    <MaestroActiveScopeProvider>
      <MaestroLayoutInner />
    </MaestroActiveScopeProvider>
  );
}

function MaestroLayoutInner() {
  const { isAuthenticated, isLoading: authLoading, isStaff } = useAuthContext();
  const { hasMaestroAccess, isLoading: maestroRoleLoading } = useMaestroRole();
  // Herança dinâmica pela empresa ativa (BRL-223 Fase 2b): sócio entra no
  // Maestro se a empresa selecionada em /produtos tem maestro (produtos do
  // dono via get_company_products) — mesmo padrão de useCoreAccess.
  const { hasProductAccess, isLoading: effectiveLoading } = useEffectiveProductAccess();
  const { data: visibility, isLoading: visibilityLoading } = useProductVisibility();
  // O link "Meu negócio" aparece para assinantes E para clientes cuja
  // EMPRESA ATIVA tem o entitlement maestro (Fase 2 TI-390 —
  // get_company_products) — estes veem a página em modo leitura. Usuários de
  // evento/demo (attendee_profiles, sem vínculo de empresa) continuam sem o
  // link.
  const { data: subscription } = useMySubscription();
  const isPaid = !!subscription;
  const { activeCompanyId } = useActiveCompany();
  const { data: activeCompanyProducts = [] } = useCompanyProducts(activeCompanyId);
  const showMeuNegocio =
    isPaid || (!!activeCompanyId && activeCompanyProducts.includes("maestro"));
  // Setup gate: paid users with zero empresas are forced to /maestro/setup
  // until they save their first empresa + first produto.
  const { mustCompleteSetup, isResolving: setupResolving } = useMustCompleteSetup();

  const navigate = useNavigate();
  const handleLogout = async () => {
    await safeSignOut();
    // Send logged-out users to the BRL Labs hub login. /maestro/login is
    // event-only — it gates on an active event and shows "Acesso de
    // demonstração expirado" outside event windows, which is wrong for
    // paid users.
    navigate("/login");
  };
  const location = useLocation();

  const isLoading = authLoading || maestroRoleLoading || effectiveLoading;
  const isOnboardingRoute =
    location.pathname === '/maestro/onboarding' ||
    location.pathname === '/maestro/onboarding/';
  // Show the "Voltar ao Maestro" button on every Maestro sub-route (tools,
  // bloco content, etc.) but not on the dashboard itself.
  const isMaestroHome = location.pathname === '/maestro' || location.pathname === '/maestro/';
  // Bloco pages render BlocoSideNav as a fixed left rail (w-72 / xl:w-80).
  // The back button needs the same left padding to avoid being covered by it.
  const isBlocoPage = /^\/maestro\/dia\/[^/]+\/bloco\/[^/]+/.test(location.pathname);

  if (isLoading) {
    return (
      <div className="maestro-theme min-h-screen flex items-center justify-center bg-background">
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

  if (!hasMaestroAccess && !hasProductAccess("maestro")) {
    return <Navigate to="/produtos" replace />;
  }

  if (
    !isStaff &&
    !visibilityLoading &&
    visibility &&
    visibility.maestro?.is_enabled === false
  ) {
    return <Navigate to="/produtos" replace />;
  }

  // Hold the redirect until subscription/onboarding queries land — bouncing
  // a paid user to the onboarding while their data is loading would flash
  // the form for nothing.
  if (mustCompleteSetup && !isOnboardingRoute && !setupResolving) {
    return <Navigate to="/maestro/onboarding" replace />;
  }
  // While the setup gate is on, hide every nav link except logout — we
  // don't want the user clicking around without finishing the onboarding.
  const lockNav = mustCompleteSetup;

  return (
    <div className="maestro-theme dark min-h-screen flex flex-col bg-background text-foreground">
      <header
        className={cn(
          "sticky top-0 z-30 w-full border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 px-4 md:px-6 py-4 flex items-center",
          // On bloco pages the left rail (BlocoSideNav, fixed w-72/xl-w-80)
          // owns the top-left corner. Push the top-bar content past the
          // sidebar so the two don't collide.
          isBlocoPage && "lg:pl-72 xl:pl-80",
        )}
      >
        <Link
          to="/maestro"
          aria-label="Voltar ao painel do Maestro"
          className={cn(
            // shrink-0: sem isto o flex espreme a logo até ficar minúscula
            // quando os links da direita disputam a largura no mobile.
            "shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary transition-opacity hover:opacity-80",
            // The sidebar carries its own brand header on bloco pages —
            // hide the duplicate logo at lg+ so we don't show two of them.
            isBlocoPage && "lg:hidden",
          )}
        >
          <img src={maestroLogo} alt="MaestroIA" className="h-10 md:h-8 w-auto object-contain" />
        </Link>

        {/* Active scope: empresa + produto. Centered between logo and nav,
            styled as an inline status indicator (eyebrow + names) — not a
            form control. Clickable to switch when the user has more than one
            empresa / produto. Only paid users see this; event users have no
            businesses or products. */}
        <div className="flex-1 flex justify-center px-4 min-w-0">
          {/* Display puro (a troca de empresa vive em /produtos) — vale
              também para usuários de evento, que têm o business sintético
              com o nome da empresa do cadastro. */}
          {!lockNav && <ActiveScopeSelectors />}
        </div>

        <div className="flex items-center gap-2">
          {!lockNav && showMeuNegocio && (
            <Link
              to="/maestro/meus-negocios"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              aria-label="Meu negócio"
            >
              <Briefcase className="w-4 h-4" />
              <span className="hidden sm:inline">Meu negócio</span>
            </Link>
          )}
          {!lockNav && (
            <Link
              to="/produtos"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              aria-label="Trocar produto"
            >
              <LayoutGrid className="w-4 h-4" />
              <span className="hidden sm:inline">Trocar produto</span>
            </Link>
          )}
          {/* (removido 13/07) O link "Cadastro" apontava para
              /maestro/editar-dados, página aposentada — empresa/produtos são
              editados em Meus negócios; expectativas/dores no onboarding. */}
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
        {!isMaestroHome && (
          <div className={`mb-4 max-w-[88rem] mx-auto ${isBlocoPage ? 'lg:pl-72 xl:pl-80' : ''}`}>
            <Link
              to={isOnboardingRoute ? '/produtos' : '/maestro'}
              className="inline-flex items-center gap-1.5 -ml-2 px-2 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {isOnboardingRoute ? 'Voltar aos Produtos' : 'Voltar ao Maestro'}
            </Link>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}

// Top-bar empresa indicator. Lives centered between the logo and the nav
// links. Desde 13/07 (BRL-223) é um display PURO — pequena eyebrow
// "Trabalhando em" + o nome da empresa ativa. A troca de empresa acontece
// exclusivamente no switcher de /produtos; o MaestroActiveScopeContext casa
// a empresa ativa global com o business (businesses.company_id) e dirige
// todas as superfícies scope-aware.
function ActiveScopeSelectors() {
  const { data: ownership } = useMaestroOwnership();
  const { businessId } = useMaestroActiveScope();

  const businesses = ownership?.businesses ?? [];
  if (businesses.length === 0) return null;

  const activeBusiness = businesses.find((b) => b.id === businessId) ?? businesses[0];

  return (
    <div className="hidden md:flex flex-col items-center min-w-0 leading-tight">
      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/70">
        Trabalhando em
      </span>
      <span className="inline-flex items-center gap-1.5 truncate text-sm font-semibold text-foreground max-w-[18rem]">
        <Briefcase className="h-3.5 w-3.5 text-muted-foreground/80 shrink-0" />
        <span className="truncate">{activeBusiness.name}</span>
      </span>
    </div>
  );
}
