import { useMemo } from "react";
import { useParams, useNavigate, Navigate, useSearchParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { ArrowLeft, ArrowRight, Check, Lock, Loader2 } from "lucide-react";
import { usePilarBlocks, useUserDiagnosticSession, useDiagnosticAnswers } from "@/hooks/useDiagnosticFlow";
import { useAuthContext } from "@/contexts/AuthContext";

// Ícones para cada bloco de Marketing (por ordem)
const BLOCK_ICONS: Record<string, string> = {
  mkt_direcao: "🎯",
  mkt_posicionamento: "💎",
  mkt_canais: "📢",
  mkt_demanda: "🧲",
  mkt_conteudo: "✍️",
  mkt_performance: "📊",
  mkt_integracao: "🤝",
  mkt_time: "👥",
  mkt_escala: "📈",
  mkt_maturidade: "🏆",
};

const DiagnosticoMultiBloco = () => {
  const { pilar } = useParams<{ pilar: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isViewOnly = searchParams.get('modo') === 'visualizar';
  const { isAuthenticated, isLoading: authLoading } = useAuthContext();
  
  const { blocks, isLoading: blocksLoading } = usePilarBlocks(pilar || '');
  const { session } = useUserDiagnosticSession();
  const { answersMap } = useDiagnosticAnswers(session?.id || null);

  // Calcular progresso por bloco
  const blockProgress = useMemo(() => {
    if (!blocks) return {};
    
    const progress: Record<string, number> = {};
    blocks.forEach(block => {
      const totalQuestions = block.questions.length;
      if (totalQuestions === 0) {
        progress[block.id] = 0;
        return;
      }
      const answered = block.questions.filter(q => answersMap[q.id] !== undefined).length;
      progress[block.id] = Math.round((answered / totalQuestions) * 100);
    });
    return progress;
  }, [blocks, answersMap]);

  // Progresso geral do pilar
  const overallProgress = useMemo(() => {
    if (!blocks || blocks.length === 0) return 0;
    const totalQuestions = blocks.reduce((sum, b) => sum + b.questions.length, 0);
    const answeredQuestions = blocks.reduce((sum, b) => 
      sum + b.questions.filter(q => answersMap[q.id] !== undefined).length, 0);
    return totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0;
  }, [blocks, answersMap]);

  const completedBlocks = useMemo(() => {
    return Object.values(blockProgress).filter(p => p === 100).length;
  }, [blockProgress]);

  if (authLoading || blocksLoading) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!pilar || blocks.length === 0) {
    return <Navigate to="/vanguard/diagnostico" replace />;
  }

  // Todos os pilares devem ir direto para as perguntas do primeiro bloco
  // (para manter consistência visual entre todos os pilares)
  if (blocks.length >= 1) {
    const viewParam = isViewOnly ? '?modo=visualizar' : '';
    return <Navigate to={`/vanguard/diagnostico/${pilar}/${blocks[0].slug}${viewParam}`} replace />;
  }

  const pilarName = pilar === 'marketing' ? 'Marketing' : pilar;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate("/vanguard/diagnostico")}
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Insight 360° de {pilarName}
          </h1>
          <p className="text-muted-foreground mt-1">
            Complete os {blocks.length} blocos estratégicos para uma análise completa.
          </p>
        </div>
      </div>

      {/* Progress Summary */}
      <Card className="border-primary/20">
        <CardContent className="py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center">
                <span className="text-lg font-bold text-primary-foreground">
                  {completedBlocks}
                </span>
              </div>
              <div>
                <p className="font-semibold">de {blocks.length} blocos concluídos</p>
                <p className="text-sm text-muted-foreground">
                  {overallProgress}% do insight 360° completo
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Progress value={overallProgress} className="w-32 h-2" />
              <span className="text-lg font-semibold text-primary">{overallProgress}%</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Blocos Grid */}
      <div className="grid md:grid-cols-2 gap-4">
        {blocks.map((block, index) => {
          const progress = blockProgress[block.id] || 0;
          const isCompleted = progress === 100;
          const isLocked = index > 0 && blockProgress[blocks[index - 1].id] < 100;
          const isActive = !isLocked && !isCompleted;
          const icon = BLOCK_ICONS[block.slug] || "📋";

          return (
            <Card
              key={block.id}
              className={cn(
                "cursor-pointer transition-all duration-200 hover:scale-[1.02]",
                isCompleted && "border-emerald-500/30 bg-emerald-950/20",
                isActive && "border-primary/30 ring-1 ring-primary/20",
                isLocked && "opacity-50 cursor-not-allowed hover:scale-100"
              )}
              onClick={() => !isLocked && navigate(`/vanguard/diagnostico/${pilar}/${block.slug}`)}
            >
              <CardContent className="pt-6 pb-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center text-xl",
                      isLocked ? "bg-muted" : "bg-primary/10"
                    )}>
                      {isLocked ? <Lock className="w-4 h-4 text-muted-foreground" /> : icon}
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">
                        Bloco {index + 1}
                      </p>
                      <h3 className={cn(
                        "font-semibold text-sm",
                        isLocked && "text-muted-foreground"
                      )}>
                        {block.name}
                      </h3>
                    </div>
                  </div>
                  {isCompleted && (
                    <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center">
                      <Check className="w-3 h-3 text-white" />
                    </div>
                  )}
                </div>

                {block.description && (
                  <p className="text-xs text-muted-foreground mb-3 line-clamp-2">
                    {block.description}
                  </p>
                )}

                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-muted-foreground">
                    {block.questions.length} perguntas
                  </span>
                  <span className="font-medium">{progress}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      isCompleted ? "bg-emerald-500" : "bg-primary"
                    )}
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Call to action */}
      {completedBlocks === blocks.length && (
        <Card className="border-emerald-500/30 bg-emerald-950/20">
          <CardContent className="py-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-emerald-400">
                  🎉 Insight 360° de {pilarName} completo!
                </p>
                <p className="text-sm text-muted-foreground">
                  Você completou todos os blocos estratégicos.
                </p>
              </div>
              <Button
                onClick={() => navigate("/vanguard/diagnostico")}
                className="gap-2"
              >
                Voltar ao Insight 360°
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DiagnosticoMultiBloco;
