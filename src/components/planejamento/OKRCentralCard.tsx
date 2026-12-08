import { Objetivo } from "@/contexts/ClientContext";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { 
  AlertTriangle, 
  Target, 
  TrendingUp,
  ArrowRight,
  Sparkles
} from "lucide-react";

interface OKRCentralCardProps {
  objetivo: Objetivo;
  gargalo: {
    pilar: string;
    nota: number;
    impacto: "Alto" | "Médio" | "Baixo";
    indicePrioridade: number;
  };
}

const pilarLabels: Record<string, string> = {
  compliance: "Compliance 360º",
  pessoas: "Gestão de Pessoas",
  financeiro: "Financeiro",
  vendas: "Vendas/Comercial",
  processos: "Processos",
  marketing: "Marketing",
};

const pilarColors: Record<string, string> = {
  compliance: "from-slate-500 to-zinc-600",
  pessoas: "from-blue-500 to-cyan-600",
  financeiro: "from-emerald-500 to-teal-600",
  vendas: "from-amber-500 to-orange-600",
  processos: "from-pink-500 to-rose-600",
  marketing: "from-red-500 to-rose-600",
};

export function OKRCentralCard({ objetivo, gargalo }: OKRCentralCardProps) {
  // Calcular progresso dos KRs
  const calcularProgressoKRs = () => {
    if (objetivo.keyResults.length === 0) return 0;
    
    const progressos = objetivo.keyResults.map(kr => {
      const isDecreasing = kr.metaFinal < kr.metaInicial;
      if (isDecreasing) {
        return ((kr.metaInicial - kr.valorAtual) / (kr.metaInicial - kr.metaFinal)) * 100;
      } else {
        const range = kr.metaFinal - kr.metaInicial;
        if (range === 0) return 100;
        return ((kr.valorAtual - kr.metaInicial) / range) * 100;
      }
    });
    
    return Math.min(100, Math.max(0, progressos.reduce((a, b) => a + b, 0) / progressos.length));
  };

  const progresso = calcularProgressoKRs();

  return (
    <Card className="relative overflow-hidden border-2 border-primary/30 bg-gradient-to-br from-primary/5 to-transparent">
      {/* Gradient overlay */}
      <div className={cn(
        "absolute inset-0 opacity-10 bg-gradient-to-br",
        pilarColors[gargalo.pilar]
      )} />
      
      <CardContent className="relative pt-6 pb-6">
        {/* Header com badge de gargalo */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-amber-500 flex items-center justify-center">
              <Target className="w-6 h-6 text-primary-foreground" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="outline" className="bg-amber-500/10 text-amber-500 border-amber-500/30 gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  KR Central
                </Badge>
                <Badge variant="outline" className="bg-red-500/10 text-red-400 border-red-500/30 text-[10px]">
                  Gargalo Principal
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Identificado via análise Pareto na Devolutiva
              </p>
            </div>
          </div>
          
          <div className="text-right">
            <div className="flex items-center gap-2">
              <span className="text-3xl font-bold text-primary">{Math.round(progresso)}%</span>
            </div>
            <p className="text-xs text-muted-foreground">progresso</p>
          </div>
        </div>

        {/* Título do objetivo */}
        <h2 className="text-xl font-semibold mb-2">{objetivo.titulo}</h2>
        <p className="text-sm text-muted-foreground mb-4">{objetivo.descricao}</p>

        {/* Barra de progresso */}
        <div className="mb-6">
          <Progress value={progresso} className="h-3" />
        </div>

        {/* Info do gargalo */}
        <div className="grid grid-cols-3 gap-4 p-4 rounded-lg bg-muted/50 border border-border">
          <div className="text-center">
            <p className="text-xs text-muted-foreground mb-1">Pilar Gargalo</p>
            <p className="text-sm font-semibold">{pilarLabels[gargalo.pilar]}</p>
          </div>
          <div className="text-center border-x border-border">
            <p className="text-xs text-muted-foreground mb-1">Maturidade</p>
            <p className="text-sm font-semibold text-red-400">{gargalo.nota}%</p>
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground mb-1">Índice Prioridade</p>
            <p className="text-sm font-semibold text-amber-500">{gargalo.indicePrioridade.toFixed(1)}</p>
          </div>
        </div>

        {/* KRs resumidos */}
        <div className="mt-4 space-y-2">
          <p className="text-xs font-medium text-muted-foreground flex items-center gap-2">
            <Sparkles className="w-3 h-3" />
            Key Results
          </p>
          {objetivo.keyResults.slice(0, 3).map((kr, i) => {
            const isDecreasing = kr.metaFinal < kr.metaInicial;
            const krProgress = isDecreasing 
              ? ((kr.metaInicial - kr.valorAtual) / (kr.metaInicial - kr.metaFinal)) * 100
              : kr.metaFinal === kr.metaInicial ? 100 : ((kr.valorAtual - kr.metaInicial) / (kr.metaFinal - kr.metaInicial)) * 100;
            const clampedProgress = Math.min(100, Math.max(0, krProgress));
            
            return (
              <div key={kr.id} className="flex items-center gap-3 text-sm">
                <div className={cn(
                  "w-5 h-5 rounded-full flex items-center justify-center text-xs font-medium",
                  clampedProgress >= 100 
                    ? "bg-status-completed text-background" 
                    : "bg-muted text-muted-foreground"
                )}>
                  {i + 1}
                </div>
                <span className="flex-1 truncate">{kr.nome}</span>
                <span className="text-xs font-medium">
                  {kr.valorAtual}{kr.unidade === "%" || kr.unidade === "R$" ? kr.unidade : ""} 
                  <ArrowRight className="w-3 h-3 inline mx-1" />
                  {kr.metaFinal}{kr.unidade === "%" || kr.unidade === "R$" ? kr.unidade : ""}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
