import { useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ArrowLeft, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { AulaDetail } from "./AulaDetail";
import {
  useMarkAulaComplete,
  useCompletedAulas,
  useAulaQuestionsCompleted,
} from "@/hooks/useTrilhas";
import { useToast } from "@/hooks/use-toast";
import type { TrilhaModulo, TrilhaAula } from "@/hooks/useTrilhas";

interface FlatAula extends TrilhaAula {
  moduloId: string;
}

interface AulaDetailViewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  programName: string;
  modulos: TrilhaModulo[];
  moduloId: string;
  aula: TrilhaAula;
  isUnlocked: (aulaId: string) => boolean;
  onBack: () => void;
  onNavigateAula: (moduloId: string, aulaId: string) => void;
  referenceMode?: boolean;
}

export function AulaDetailView({
  open,
  onOpenChange,
  modulos,
  aula,
  isUnlocked,
  onNavigateAula,
  referenceMode,
}: AulaDetailViewProps) {
  const { toast } = useToast();

  const markComplete = useMarkAulaComplete();
  const { data: completedAulaIds } = useCompletedAulas();
  const { hasQuestions, isLoading: questionsLoading } = useAulaQuestionsCompleted(aula.id);

  const completedSet = referenceMode ? new Set<string>() : (completedAulaIds ?? new Set<string>());
  const currentLocked = !isUnlocked(aula.id);

  // Auto-complete aulas without questions on visit (so the cursor advances)
  useEffect(() => {
    if (referenceMode) return;
    if (!questionsLoading && !hasQuestions && !completedSet.has(aula.id) && !currentLocked) {
      markComplete.mutate(aula.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aula.id, questionsLoading, hasQuestions, completedAulaIds, currentLocked, referenceMode]);

  // Flatten all aulas across sub-modules for prev/next navigation
  const flatAulas = useMemo<FlatAula[]>(
    () => modulos.flatMap((m) => m.aulas.map((a) => ({ ...a, moduloId: m.id }))),
    [modulos],
  );

  const currentIndex = flatAulas.findIndex((a) => a.id === aula.id);
  const prevAula = currentIndex > 0 ? flatAulas[currentIndex - 1] : null;
  const nextAula = currentIndex < flatAulas.length - 1 ? flatAulas[currentIndex + 1] : null;
  const nextLocked = nextAula ? !isUnlocked(nextAula.id) : false;

  const guardedNavigate = (targetModuloId: string, targetAulaId: string) => {
    if (!isUnlocked(targetAulaId)) {
      toast({
        title: "Aula bloqueada",
        description: "Conclua as Atividades da aula anterior para desbloquear esta.",
        variant: "destructive",
      });
      return;
    }
    onNavigateAula(targetModuloId, targetAulaId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 flex flex-col overflow-hidden">
        {/* ── Top Bar ── */}
        <div className="shrink-0 bg-background border-b border-border">
          {/* Row 1: Back */}
          <div className="flex items-center justify-between px-4 py-2 pr-12">
            <button
              onClick={() => onOpenChange(false)}
              className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Todos os conteúdos
            </button>
          </div>

          {/* Row 2: Prev/Next + Title */}
          <div className="flex items-center justify-between px-4 py-2 border-t border-border gap-2">
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!prevAula}
                onClick={() => prevAula && onNavigateAula(prevAula.moduloId, prevAula.id)}
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Aula anterior</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className={`gap-1.5 ${nextLocked ? "opacity-60" : ""}`}
                disabled={!nextAula}
                onClick={() => nextAula && guardedNavigate(nextAula.moduloId, nextAula.id)}
              >
                {nextLocked && <Lock className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">Próxima aula</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            <h1 className="text-sm font-semibold truncate flex-1 text-center px-2">
              {aula.title}
            </h1>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-4xl mx-auto">
            <AulaDetail
              key={aula.id}
              aula={aula}
              isLocked={currentLocked}
              onAulaComplete={() => markComplete.mutate(aula.id)}
              hasNextAula={!!nextAula}
              onNextAula={() => nextAula && guardedNavigate(nextAula.moduloId, nextAula.id)}
              referenceMode={referenceMode}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
