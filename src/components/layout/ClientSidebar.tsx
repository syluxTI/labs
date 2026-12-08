import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import { useAuthContext } from "@/contexts/AuthContext";
import { useUserDiagnosticSession, useBlockProgress } from "@/hooks/useDiagnosticFlow";
import { useOnboardingProgress } from "@/hooks/useOnboarding";
import { isInsightCompleteByJourney } from "@/lib/journey-status";
import { useImpersonation } from "@/hooks/useImpersonation";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { safeSignOut } from "@/lib/safeSignOut";
import {
  LayoutDashboard,
  PlayCircle,
  ClipboardCheck,
  BarChart3,
  Target,
  BookOpen,
  Video,
  Lock,
  User,
  LogOut,
  CheckCircle2,
  Settings,
  LayoutGrid,
  ShieldCheck,
  GraduationCap,
  ArrowLeftFromLine,
} from "lucide-react";

// Itens que são "one-time" (só aparecem no fluxo inicial)
const oneTimeItems = ["/vanguard/onboarding", "/vanguard/diagnostico", "/vanguard/devolutiva"];

const menuItems = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    path: "/vanguard",
    requiresOnboarding: false,
    requiresDiagnostico: false,
    isOneTime: false,
  },
  {
    title: "Boas Vindas",
    icon: PlayCircle,
    path: "/vanguard/onboarding",
    requiresOnboarding: false,
    requiresDiagnostico: false,
    isOneTime: false,
  },
  {
    title: "Insight 360º",
    icon: ClipboardCheck,
    path: "/vanguard/diagnostico",
    requiresOnboarding: true,
    requiresDiagnostico: false,
    isOneTime: false,
  },
  {
    title: "Devolutiva",
    icon: BarChart3,
    path: "/vanguard/devolutiva",
    requiresOnboarding: true,
    requiresDiagnostico: true,
    isOneTime: false,
  },
  {
    title: "Planejamento",
    icon: Target,
    path: "/vanguard/planejamento",
    requiresOnboarding: true,
    requiresDiagnostico: true,
    isOneTime: false,
  },
  {
    title: "Trilhas",
    icon: BookOpen,
    path: "/vanguard/trilhas",
    // Trilhas ficam sempre liberadas desde o início — não dependem nem do
    // onboarding nem da conclusão do Insight 360.
    requiresOnboarding: false,
    requiresDiagnostico: false,
    isOneTime: false,
  },
  {
    title: "Consultorias",
    icon: Video,
    path: "/vanguard/consultorias",
    requiresOnboarding: true,
    requiresDiagnostico: true,
    isOneTime: false,
  },
  {
    title: "Monitorias Semanais",
    icon: GraduationCap,
    path: "/vanguard/monitorias",
    requiresOnboarding: true,
    requiresDiagnostico: true,
    isOneTime: false,
  },
  // {
  //   title: "Auditoria de Marca",
  //   icon: ShieldCheck,
  //   path: "/brand-audit",
  //   requiresOnboarding: false,
  //   requiresDiagnostico: false,
  //   isOneTime: false,
  // },
  // {
  //   title: "Planej. Marketing",
  //   icon: Target,
  //   path: "/planejamento-marketing",
  //   requiresOnboarding: false,
  //   requiresDiagnostico: false,
  //   isOneTime: false,
  // },
];

export function ClientSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isStaff, profile, company } = useAuthContext();
  const { isImpersonating, returnLabel, exit } = useImpersonation();
  const { session } = useUserDiagnosticSession();
  const { completedBlocks, totalBlocks } = useBlockProgress(session?.id || null);
  const { isOnboardingComplete } = useOnboardingProgress();
  const [showProductsDialog, setShowProductsDialog] = useState(false);

  // Usar dados reais do banco. journey_status é a fonte de verdade: se o cliente
  // já passou do Insight 360 (ex.: em execução de KRs), o diagnóstico conta como
  // concluído mesmo que os blocos/materiais tenham sido reabertos depois (perguntas
  // ou materiais adicionados ao template), evitando travar a navegação dele.
  const isDiagnosticoComplete =
    isInsightCompleteByJourney((company?.journey_status as string) ?? "") ||
    (completedBlocks === totalBlocks && totalBlocks > 0);

  // Esconde itens one-time quando diagnóstico já foi concluído
  const isInExecution = isDiagnosticoComplete;

  const handleLogout = async () => {
    await safeSignOut();
    toast.success("Logout realizado com sucesso");
    navigate("/login");
  };
  
  // Filtra itens baseado no modo de simulação
  const visibleItems = menuItems.filter(item => {
    // Se está em execução (dia a dia), esconde itens one-time
    if (isInExecution && item.isOneTime) {
      return false;
    }
    return true;
  });

  return (
    <aside className="w-64 h-screen bg-sidebar border-r border-sidebar-border flex flex-col sticky top-0">
      {/* Logo */}
      <div className="p-4 border-b border-sidebar-border">
        <img 
          src={brlLabsLogo} 
          alt="BRL Labs" 
          className="h-8 md:h-9 lg:h-10 w-auto max-w-[180px] object-contain"
        />
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {/* Produtos - Brl Labs - primeira opção */}
        <button
          onClick={() => setShowProductsDialog(true)}
          className="flex items-center gap-3 px-3 py-2 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/50 transition-colors mb-2 w-full text-left"
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Produtos - Brl Labs</span>
        </button>
        
        <div className="border-b border-sidebar-border mb-2" />
        
        {visibleItems.map((item) => {
          const isActive = location.pathname === item.path ||
            (item.path !== "/vanguard" && location.pathname.startsWith(item.path));
          const isLockedByOnboarding = item.requiresOnboarding && !isOnboardingComplete;
          const isLockedByDiagnostico = item.requiresDiagnostico && !isDiagnosticoComplete;
          const isLocked = isLockedByOnboarding || isLockedByDiagnostico;

          // No modo entrada, itens one-time concluídos ganham check
          const isCompleted = !isInExecution && item.isOneTime && (
            (item.path === "/vanguard/onboarding" && isOnboardingComplete) ||
            (item.path === "/vanguard/diagnostico" && isDiagnosticoComplete) ||
            (item.path === "/vanguard/devolutiva" && isDiagnosticoComplete)
          );

          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                isActive
                  ? "bg-sidebar-accent text-foreground font-semibold"
                  : "text-sidebar-foreground hover:text-foreground hover:bg-sidebar-accent/50",
                isCompleted && "text-emerald-500"
              )}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <item.icon className={cn(
                  "w-4 h-4",
                  isActive ? "text-[#93000E]" : "text-black dark:text-white"
                )} />
              )}
              <span className="flex-1">{item.title}</span>
              {isCompleted && (
                <span className="text-[10px] text-emerald-500 font-medium">✓</span>
              )}
              {isLocked && (
                <Lock className="w-3.5 h-3.5 text-muted-foreground ml-auto" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Return to Admin (while impersonating a client) */}
      {isImpersonating && (
        <div className="px-3 pb-2">
          <button
            onClick={() => void exit()}
            className="flex w-full items-center gap-3 px-3 py-2 rounded-md text-sm bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 transition-colors"
          >
            <ArrowLeftFromLine className="w-4 h-4" />
            <span>{returnLabel}</span>
          </button>
        </div>
      )}

      {/* Admin Link (Staff only) */}
      {isStaff && (
        <div className="px-3 pb-2">
          <Link
            to="/vanguard"
            className="flex items-center gap-3 px-3 py-2 rounded-md text-sm bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span>Painel Admin</span>
          </Link>
        </div>
      )}

      {/* User Profile */}
      <div className="p-3 border-t border-sidebar-border space-y-2">
        <div className="flex items-center gap-3 px-3 py-2 rounded-md bg-sidebar-accent/50">
          <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center">
            <User className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">
              {profile?.full_name || "Cliente"}
            </p>
            <p className="text-xs text-muted-foreground">
              {isStaff ? "Staff" : "Cliente"}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Dialog de confirmação para Produtos */}
      <AlertDialog open={showProductsDialog} onOpenChange={setShowProductsDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Voltar para Produtos?</AlertDialogTitle>
            <AlertDialogDescription>
              Você será redirecionado para a tela de seleção de produtos da BRL Labs, 
              onde poderá escolher entre os produtos disponíveis.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => navigate("/produtos")}>
              Ir para Produtos
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}
