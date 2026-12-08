import React, { useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Users,
  Settings,
  Megaphone,
  Wallet,
  ArrowRight,
  Check,
  Lock,
  TrendingUp,
  AlertCircle,
  Upload,
  FileText
} from "lucide-react";
import { getMateriaisPorPilar } from "@/data/materiais-validacao";
import { useDiagnosticBlocks, useUserDiagnosticSession, useDiagnosticAnswers } from "@/hooks/useDiagnosticFlow";
import { useMaterialStatuses } from "@/hooks/useMaterialStatuses";
import { useAuthContext } from "@/contexts/AuthContext";
import { useOnboardingProgress } from "@/hooks/useOnboarding";
import { DevQuickFill } from "@/components/diagnostico/DevQuickFill";

// Definição fixa dos 5 pilares (sem Compliance)
const PILARES = [
  {
    id: "pessoas",
    slug: "pessoas",
    name: "Gestão de Pessoas",
    description: "Avaliação da estrutura de RH, cultura e desenvolvimento",
    icon: Users,
    blockSlugs: ["pessoas"]
  },
  {
    id: "financeiro",
    slug: "financeiro",
    name: "Financeiro",
    description: "Avaliação da saúde financeira e controles",
    icon: Wallet,
    blockSlugs: ["financeiro"]
  },
  {
    id: "vendas",
    slug: "vendas",
    name: "Vendas e Comercial",
    description: "Avaliação da operação comercial e pipeline",
    icon: TrendingUp,
    blockSlugs: ["vendas"]
  },
  {
    id: "processos",
    slug: "processos",
    name: "Processos",
    description: "Avaliação da maturidade operacional e automação",
    icon: Settings,
    blockSlugs: ["processos"]
  },
  {
    id: "marketing",
    slug: "marketing",
    name: "Marketing",
    description: "Estratégia, canais, geração de demanda e performance",
    icon: Megaphone,
    blockSlugs: ["marketing"]
  },
];

const DiagnosticoIntegrado = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading, company } = useAuthContext();
  const { isOnboardingComplete, isLoading: onboardingLoading } = useOnboardingProgress();

  const { data: blocks, isLoading: blocksLoading } = useDiagnosticBlocks();
  const { session, getOrCreateSession } = useUserDiagnosticSession();
  const { answersMap } = useDiagnosticAnswers(session?.id || null);
  const { statusMap: materialStatusMap } = useMaterialStatuses(session?.id || null);

  const isLoading = authLoading || blocksLoading || onboardingLoading;

  // Redirect se não autenticado
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [isLoading, isAuthenticated, navigate]);

  // Redirect se onboarding não foi completado
  useEffect(() => {
    if (!isLoading && isAuthenticated && !isOnboardingComplete) {
      navigate('/vanguard/onboarding', { replace: true });
    }
  }, [isLoading, isAuthenticated, isOnboardingComplete, navigate]);

  // Calcular progresso por pilar (agregando blocos)
  const pilarProgress = useMemo(() => {
    if (!blocks) return {};
    
    const progress: Record<string, { answered: number; total: number; percentage: number }> = {};
    
    PILARES.forEach(pilar => {
      const pilarBlocks = blocks.filter(b => pilar.blockSlugs.includes(b.slug));
      const totalQuestions = pilarBlocks.reduce((sum, b) => sum + (b.questions?.length || 0), 0);
      const answeredQuestions = pilarBlocks.reduce((sum, b) => {
        return sum + (b.questions?.filter(q => answersMap[q.id] !== undefined).length || 0);
      }, 0);
      
      // For pilars with materials, add them to the total count
      const materiais = getMateriaisPorPilar(pilar.slug);
      const materiaisTotal = materiais.length;
      const materiaisResolved = materiais.filter(m => {
        const status = materialStatusMap.get(m.id);
        return status && status.type !== "pending";
      }).length;

      const total = totalQuestions + materiaisTotal;
      const answered = answeredQuestions + materiaisResolved;
      
      progress[pilar.id] = {
        answered,
        total,
        percentage: total > 0 ? Math.round((answered / total) * 100) : 0
      };
    });
    
    return progress;
  }, [blocks, answersMap, materialStatusMap]);

  // Progresso geral
  const overallProgress = useMemo(() => {
    const totals = Object.values(pilarProgress);
    const totalQuestions = totals.reduce((sum, p) => sum + p.total, 0);
    const answeredQuestions = totals.reduce((sum, p) => sum + p.answered, 0);
    return totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0;
  }, [pilarProgress]);

  const completedPilares = useMemo(() => {
    return Object.values(pilarProgress).filter(p => p.percentage === 100).length;
  }, [pilarProgress]);

  // Loading state ou aguardando redirect
  if (isLoading || !isAuthenticated || !isOnboardingComplete) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-8 w-64 mb-2" />
            <Skeleton className="h-4 w-96" />
          </div>
          <div className="text-right">
            <Skeleton className="h-4 w-24 mb-2" />
            <Skeleton className="h-8 w-32" />
          </div>
        </div>
        <Skeleton className="h-20 w-full" />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      </div>
    );
  }

  // Se não tem empresa vinculada
  if (!company) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
        <AlertCircle className="w-16 h-16 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold mb-2">Empresa não vinculada</h2>
        <p className="text-muted-foreground max-w-md">
          Seu perfil ainda não está vinculado a uma empresa. Entre em contato com o suporte.
        </p>
      </div>
    );
  }

  const handleStartPilar = async (pilarSlug: string, isCompleted: boolean) => {
    // Garantir que existe sessão
    if (!session) {
      await getOrCreateSession.mutateAsync();
    }
    // Pilares concluídos abrem em modo visualização (somente leitura)
    const url = isCompleted
      ? `/vanguard/diagnostico/${pilarSlug}?modo=visualizar`
      : `/vanguard/diagnostico/${pilarSlug}`;
    navigate(url);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Insight 360º</h1>
          <p className="text-muted-foreground mt-1">
            Responda as perguntas de cada pilar para um insight 360° completo da sua empresa.
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground mb-1.5">Progresso Geral</p>
          <div className="flex items-center gap-3">
            <Progress value={overallProgress} className="w-32 h-2 [&>div]:bg-[#93000E]" />
            <span className="text-lg font-semibold text-[#93000E]">{overallProgress}%</span>
          </div>
        </div>
      </div>

      {/* Progress Summary */}
      <Card className="border-[#93000E]/20 bg-[#93000E]/[0.03]">
        <CardContent className="py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[#93000E] flex items-center justify-center">
                <span className="text-lg font-bold text-white">
                  {completedPilares}
                </span>
              </div>
              <div>
                <p className="font-semibold">de {PILARES.length} pilares concluídos</p>
                <p className="text-sm text-muted-foreground">
                  {completedPilares === PILARES.length
                    ? "Parabéns! Insight 360° completo!"
                    : "Continue respondendo para completar o insight 360°"}
                </p>
              </div>
            </div>
            {completedPilares === PILARES.length && (
              <Button
                className="gap-2 bg-[#93000E] hover:bg-[#7a000b] text-white"
                onClick={() => navigate("/vanguard/devolutiva")}
              >
                Ver Devolutiva
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Pilares Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {PILARES.map((pilar, index) => {
          const progress = pilarProgress[pilar.id]?.percentage || 0;
          const totalItems = pilarProgress[pilar.id]?.total || 0;
          const isCompleted = progress === 100;
          const previousProgress = index > 0 ? (pilarProgress[PILARES[index - 1].id]?.percentage || 0) : 100;
          const isLocked = index > 0 && previousProgress < 100;
          const isActive = !isLocked && !isCompleted && (index === 0 || previousProgress === 100);
          const isViewOnly = isCompleted;
          const hasMateriais = getMateriaisPorPilar(pilar.slug).length > 0;
          
          // Check if all questions are answered but materials are pending
          const pilarBlocks = blocks?.filter(b => pilar.blockSlugs.includes(b.slug)) || [];
          const totalQuestions = pilarBlocks.reduce((sum, b) => sum + (b.questions?.length || 0), 0);
          const answeredQuestions = pilarBlocks.reduce((sum, b) => {
            return sum + (b.questions?.filter(q => answersMap[q.id] !== undefined).length || 0);
          }, 0);
          const allQuestionsAnswered = totalQuestions > 0 && answeredQuestions === totalQuestions;
          const materialsPending = hasMateriais && allQuestionsAnswered && !isCompleted;

          const Icon = pilar.icon;

          return (
            <Card
              key={pilar.id}
              className={cn(
                "cursor-pointer transition-all duration-200 hover:scale-[1.02]",
                isCompleted && "border-[#686868]/30 bg-[#686868]/5",
                materialsPending && "border-amber-500/30 ring-1 ring-amber-500/20",
                isActive && !materialsPending && "border-[#93000E]/30 ring-1 ring-[#93000E]/20",
                isLocked && "opacity-50 cursor-not-allowed hover:scale-100"
              )}
              onClick={() => !isLocked && (materialsPending
                ? navigate(`/vanguard/diagnostico/${pilar.slug}/materiais`)
                : handleStartPilar(pilar.slug, isCompleted)
              )}
            >
              <CardContent className="pt-6 pb-5">
                <div className="flex items-center justify-between mb-4 min-h-[3rem]">
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center",
                    isLocked
                      ? "bg-muted"
                      : "bg-[#93000E]"
                  )}>
                    {isLocked ? (
                      <Lock className="w-5 h-5 text-muted-foreground" />
                    ) : (
                      <Icon className="w-6 h-6 text-white" />
                    )}
                  </div>
                  {isCompleted ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#93000E] font-medium">Visualizar</span>
                      <div className="w-7 h-7 rounded-full bg-[#93000E] flex items-center justify-center">
                        <Check className="w-4 h-4 text-white" />
                      </div>
                    </div>
                  ) : materialsPending ? (
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-amber-500" />
                      <span className="text-xs text-amber-500 font-medium">Materiais pendentes</span>
                    </div>
                  ) : null}
                </div>

                <h3 className={cn(
                  "font-semibold mb-1",
                  isLocked ? "text-muted-foreground" : "text-[#93000E]"
                )}>
                  {pilar.name}
                </h3>

                <p className="text-xs text-muted-foreground mb-4 line-clamp-2">
                  {pilar.description}
                </p>

                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Progresso</span>
                    <span className="font-medium">{progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-secondary overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        "bg-[#93000E]"
                      )}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {pilarProgress[pilar.id]?.answered || 0}/{totalItems} itens respondidos
                  </p>
                </div>

              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Dev Quick Fill - apenas em desenvolvimento */}
      <DevQuickFill sessionId={session?.id} />
    </div>
  );
};

export default DiagnosticoIntegrado;
