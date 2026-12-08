import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import { useUserDiagnosticSession, useBlockProgress } from "@/hooks/useDiagnosticFlow";
import { useOnboardingProgress } from "@/hooks/useOnboarding";
import { isInsightCompleteByJourney } from "@/lib/journey-status";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { safeSignOut } from "@/lib/safeSignOut";
import {
  LayoutDashboard,
  PlayCircle,
  ClipboardCheck,
  BarChart3,
  Target,
  BookOpen,
  Video,
  Trophy,
  Users,
  Wallet,
  Lock,
  User,
  LogOut,
  CheckCircle2,
  Settings,
} from "lucide-react";

interface MobileSidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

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
    title: "Onboarding",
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
    isOneTime: true,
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
    title: "Comunidade",
    icon: Users,
    path: "/vanguard/comunidade",
    requiresOnboarding: true,
    requiresDiagnostico: false,
    isOneTime: false,
  },
  {
    title: "Financeiro",
    icon: Wallet,
    path: "/vanguard/financeiro",
    requiresOnboarding: true,
    requiresDiagnostico: false,
    isOneTime: false,
  },
  {
    title: "Avaliação",
    icon: Trophy,
    path: "/vanguard/avaliacao",
    requiresOnboarding: true,
    requiresDiagnostico: true,
    isOneTime: false,
  },
];

export function MobileSidebar({ open, onOpenChange }: MobileSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isStaff, profile, company } = useAuthContext();
  const { session } = useUserDiagnosticSession();
  const { completedBlocks, totalBlocks } = useBlockProgress(session?.id || null);
  const { isOnboardingComplete } = useOnboardingProgress();

  // journey_status é a fonte de verdade do diagnóstico (igual ao ClientSidebar):
  // se a jornada já passou do Insight 360, conta como concluído mesmo que blocos/
  // materiais tenham sido reabertos depois.
  const isDiagnosticoComplete =
    isInsightCompleteByJourney((company?.journey_status as string) ?? "") ||
    (completedBlocks === totalBlocks && totalBlocks > 0);
  const isInExecution = isDiagnosticoComplete;

  const handleLogout = async () => {
    await safeSignOut();
    toast.success("Logout realizado com sucesso");
    navigate("/login");
    onOpenChange(false);
  };

  const handleNavigation = (path: string, isLocked: boolean) => {
    if (!isLocked) {
      navigate(path);
      onOpenChange(false);
    }
  };

  const visibleItems = menuItems.filter(item => {
    if (isInExecution && item.isOneTime) {
      return false;
    }
    return true;
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-72 p-0 bg-sidebar border-sidebar-border">
        <SheetHeader className="p-4 border-b border-sidebar-border">
          <SheetTitle className="text-left">
            <img 
              src={brlLabsLogo} 
              alt="BRL Labs" 
              className="h-7 w-auto max-w-[140px] object-contain"
            />
          </SheetTitle>
        </SheetHeader>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto max-h-[calc(100vh-200px)]">
          {visibleItems.map((item) => {
            const isActive = location.pathname === item.path ||
              (item.path !== "/vanguard" && location.pathname.startsWith(item.path));
            const isLockedByOnboarding = item.requiresOnboarding && !isOnboardingComplete;
            const isLockedByDiagnostico = item.requiresDiagnostico && !isDiagnosticoComplete;
            const isLocked = isLockedByOnboarding || isLockedByDiagnostico;

            const isCompleted = !isInExecution && item.isOneTime && (
              (item.path === "/vanguard/onboarding" && isOnboardingComplete) ||
              (item.path === "/vanguard/diagnostico" && isDiagnosticoComplete) ||
              (item.path === "/vanguard/devolutiva" && isDiagnosticoComplete)
            );

            return (
              <button
                key={item.path}
                onClick={() => handleNavigation(item.path, false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors w-full text-left",
                  isActive
                    ? "bg-sidebar-accent text-foreground"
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
              </button>
            );
          })}
        </nav>

        {/* Admin Link (Staff only) */}
        {isStaff && (
          <div className="px-3 pb-2">
            <button
              onClick={() => {
                navigate("/vanguard");
                onOpenChange(false);
              }}
              className="flex items-center gap-3 px-3 py-2 rounded-md text-sm bg-primary/10 text-primary hover:bg-primary/20 transition-colors w-full"
            >
              <Settings className="w-4 h-4" />
              <span>Painel Admin</span>
            </button>
          </div>
        )}

        {/* User Profile */}
        <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-sidebar-border bg-sidebar">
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
      </SheetContent>
    </Sheet>
  );
}
