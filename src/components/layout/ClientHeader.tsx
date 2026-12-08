import { useAuthContext } from "@/contexts/AuthContext";
import { useUserDiagnosticSession, useBlockProgress } from "@/hooks/useDiagnosticFlow";
import { useOnboardingProgress } from "@/hooks/useOnboarding";
import { isInsightCompleteByJourney } from "@/lib/journey-status";
import { cn } from "@/lib/utils";
import { Menu, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";

interface ClientHeaderProps {
  onMenuClick?: () => void;
  onToggleSidebar?: () => void;
  desktopSidebarOpen?: boolean;
}

export function ClientHeader({ onMenuClick, onToggleSidebar, desktopSidebarOpen }: ClientHeaderProps) {
  const { profile, company } = useAuthContext();
  const { session } = useUserDiagnosticSession();
  const { completedBlocks, totalBlocks } = useBlockProgress(session?.id || null);
  const { isOnboardingComplete, completedSteps, totalSteps } = useOnboardingProgress();
  const isMobile = useIsMobile();
  
  const userName = profile?.full_name?.split(' ')[0] || 'Usuário';
  const companyName = company?.trading_name || company?.name;
  // journey_status é autoritativo: um cliente já avançado (ex.: execução de KRs)
  // conta como Insight 360 concluído mesmo que blocos/materiais tenham sido reabertos.
  const diagnosticoCompleto =
    isInsightCompleteByJourney((company?.journey_status as string) ?? "") ||
    (completedBlocks === totalBlocks && totalBlocks > 0);

  // Determinar status atual da jornada
  const getJourneyStatus = () => {
    if (!isOnboardingComplete) {
      return {
        label: "Onboarding Pendente",
        shortLabel: "⏳",
        color: "text-amber-500",
        progress: `${completedSteps}/${totalSteps} etapas`,
      };
    }
    
    if (diagnosticoCompleto) {
      // Quando concluído (inclusive via journey_status), evita exibir algo como
      // "Concluído · 4/5 pilares" — mostra todos os pilares como concluídos.
      const pilares = totalBlocks > 0 ? totalBlocks : completedBlocks;
      return {
        label: "Insight 360° Concluído",
        shortLabel: "✓",
        color: "text-emerald-500",
        progress: `${pilares}/${pilares} pilares`,
      };
    }

    return {
      label: "Insight 360° Pendente",
      shortLabel: "⏳",
      color: "text-amber-500",
      progress: `${completedBlocks}/${totalBlocks} pilares`,
    };
  };

  const journeyStatus = getJourneyStatus();

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-border bg-background px-4 md:px-6 flex items-center justify-between gap-3">
      {/* Mobile menu button */}
      {isMobile && onMenuClick && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onMenuClick}
          className="shrink-0"
        >
          <Menu className="h-5 w-5" />
        </Button>
      )}

      {/* Desktop sidebar toggle */}
      {!isMobile && onToggleSidebar && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          className="shrink-0"
          aria-label={desktopSidebarOpen ? "Ocultar menu" : "Mostrar menu"}
        >
          <PanelLeft className="h-5 w-5" />
        </Button>
      )}

      {/* Status */}
      <div className="flex items-center gap-2 md:gap-3 flex-1 min-w-0">
        <p className="text-sm text-muted-foreground truncate">
          {isMobile ? (
            <span className="text-foreground font-medium">{userName}</span>
          ) : (
            <>
              Bem-vindo, <span className="text-foreground font-medium">{userName}</span>
            </>
          )}
        </p>
        {companyName && !isMobile && (
          <>
            <span className="text-muted-foreground">·</span>
            <span className="text-sm text-muted-foreground truncate">{companyName}</span>
          </>
        )}
        <span className="text-muted-foreground hidden md:inline">·</span>
        <span className={cn("text-xs shrink-0", journeyStatus.color)}>
          {isMobile ? journeyStatus.shortLabel : journeyStatus.label}
        </span>
      </div>

      {/* Progress indicator */}
      {!isMobile && (
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">
            Progresso: {journeyStatus.progress}
          </span>
        </div>
      )}
    </header>
  );
}
