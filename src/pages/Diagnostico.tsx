import { useNavigate, Navigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useOnboardingProgress } from "@/hooks/useOnboarding";
import { useUserDiagnosticSession, useBlockProgress } from "@/hooks/useDiagnosticFlow";
import {
  Users,
  Settings,
  Megaphone,
  Wallet,
  ArrowRight,
  Check,
  Lock,
  ShoppingCart,
  Loader2,
} from "lucide-react";

// 5 Pilares Vanguard (mapeados para os diagnósticos reais)
const pilares = [
  { id: "pessoas", title: "Gestão de Pessoas", icon: Users, color: "from-blue-500 to-cyan-600", bgColor: "bg-blue-500", textColor: "text-blue-400" },
  { id: "financeiro", title: "Financeiro", icon: Wallet, color: "from-emerald-500 to-teal-600", bgColor: "bg-emerald-500", textColor: "text-emerald-400" },
  { id: "vendas", title: "Vendas/Comercial", icon: ShoppingCart, color: "from-amber-500 to-orange-600", bgColor: "bg-amber-500", textColor: "text-amber-400" },
  { id: "processos", title: "Processos", icon: Settings, color: "from-pink-500 to-rose-600", bgColor: "bg-pink-500", textColor: "text-pink-400" },
  { id: "marketing", title: "Marketing", icon: Megaphone, color: "from-red-500 to-rose-600", bgColor: "bg-red-500", textColor: "text-red-400" },
];

const Diagnostico = () => {
  const navigate = useNavigate();
  const { isOnboardingComplete, isLoading: onboardingLoading } = useOnboardingProgress();
  const { session } = useUserDiagnosticSession();
  const { progress: blockProgress, overallProgress, completedBlocks, isLoading: progressLoading } = useBlockProgress(session?.id || null);

  if (onboardingLoading || progressLoading) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isOnboardingComplete) {
    return <Navigate to="/vanguard/onboarding" replace />;
  }

  const completedPilares = pilares.filter(p => (blockProgress[p.id] || 0) === 100).length;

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
            <Progress value={overallProgress} className="w-32 h-2" />
            <span className="text-lg font-semibold text-primary">{overallProgress}%</span>
          </div>
        </div>
      </div>

      {/* Progress Summary */}
      <Card className="border-primary/20">
        <CardContent className="py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center">
                <span className="text-lg font-bold text-primary-foreground">
                  {completedPilares}
                </span>
              </div>
              <div>
                <p className="font-semibold">de {pilares.length} pilares concluídos</p>
                <p className="text-sm text-muted-foreground">
                  {completedPilares === pilares.length 
                    ? "Parabéns! Insight 360° completo!"
                    : "Continue respondendo para completar o insight 360°"}
                </p>
              </div>
            </div>
            {completedPilares === pilares.length && (
              <Button 
                className="gap-2 bg-gradient-to-r from-primary to-amber-500"
                onClick={() => navigate("/vanguard/devolutiva")}
              >
                Enviar Insight 360°
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Pilares Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {pilares.map((pilar, index) => {
          const progress = blockProgress[pilar.id] || 0;
          const isCompleted = progress === 100;
          const isLocked = index > 0 && (blockProgress[pilares[index - 1].id] || 0) < 100;
          const isActive = !isLocked && !isCompleted && (index === 0 || (blockProgress[pilares[index - 1].id] || 0) === 100);

          return (
            <Card 
              key={pilar.id}
              className={cn(
                "cursor-pointer transition-all duration-200 hover:scale-[1.02]",
                isCompleted && "border-emerald-500/30 bg-emerald-950/20",
                isActive && "border-primary/30 ring-1 ring-primary/20",
                isLocked && "opacity-50 cursor-not-allowed hover:scale-100"
              )}
              onClick={() => !isLocked && navigate(`/vanguard/diagnostico/${pilar.id}`)}
            >
              <CardContent className="pt-6 pb-5">
                <div className="flex items-start justify-between mb-4">
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center",
                    isLocked 
                      ? "bg-muted" 
                      : `bg-gradient-to-br ${pilar.color}`
                  )}>
                    {isLocked ? (
                      <Lock className="w-5 h-5 text-muted-foreground" />
                    ) : (
                      <pilar.icon className="w-6 h-6 text-white" />
                    )}
                  </div>
                  {isCompleted && (
                    <div className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center">
                      <Check className="w-4 h-4 text-white" />
                    </div>
                  )}
                </div>
                
                <h3 className={cn(
                  "font-semibold mb-4",
                  isLocked ? "text-muted-foreground" : pilar.textColor
                )}>
                  {pilar.title}
                </h3>
                
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Progresso</span>
                    <span className="font-medium">{progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-secondary overflow-hidden">
                    <div 
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        isCompleted 
                          ? "bg-emerald-500" 
                          : `bg-gradient-to-r ${pilar.color}`
                      )}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
};

export default Diagnostico;
