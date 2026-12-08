import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { 
  ClipboardCheck, 
  ArrowRight, 
  Clock,
  Layers
} from "lucide-react";
import { DiagnosticoEmAndamento } from "@/contexts/ClientContext";
import { diagnosticosPorPilar } from "@/data/diagnosticos";
import { cn } from "@/lib/utils";

// Mapeamento de pilares
const pilaresInfo: Record<string, { titulo: string; color: string; bgColor: string }> = {
  compliance: { titulo: "Compliance 360º", color: "from-slate-500 to-zinc-600", bgColor: "bg-slate-500" },
  pessoas: { titulo: "Gestão de Pessoas", color: "from-blue-500 to-cyan-600", bgColor: "bg-blue-500" },
  financeiro: { titulo: "Financeiro", color: "from-emerald-500 to-teal-600", bgColor: "bg-emerald-500" },
  vendas: { titulo: "Vendas/Comercial", color: "from-amber-500 to-orange-600", bgColor: "bg-amber-500" },
  processos: { titulo: "Processos", color: "from-pink-500 to-rose-600", bgColor: "bg-pink-500" },
  marketing: { titulo: "Marketing", color: "from-red-500 to-rose-600", bgColor: "bg-red-500" },
};

interface ContinuarDiagnosticoCardProps {
  diagnosticoEmAndamento: DiagnosticoEmAndamento;
  progressoGeral: number;
}

export function ContinuarDiagnosticoCard({ 
  diagnosticoEmAndamento, 
  progressoGeral 
}: ContinuarDiagnosticoCardProps) {
  const navigate = useNavigate();
  
  const pilarInfo = pilaresInfo[diagnosticoEmAndamento.pilarId] || { 
    titulo: "Insight 360°", 
    color: "from-primary to-violet-500",
    bgColor: "bg-primary"
  };
  
  const diagnostico = diagnosticosPorPilar[diagnosticoEmAndamento.pilarId];
  const blocoAtual = diagnostico?.blocos[diagnosticoEmAndamento.blocoIndex];
  const totalBlocos = diagnostico?.blocos.length || 0;

  // Calcular pergunta atual global
  let perguntaAtual = diagnosticoEmAndamento.perguntaIndex + 1;
  for (let i = 0; i < diagnosticoEmAndamento.blocoIndex; i++) {
    perguntaAtual += diagnostico?.blocos[i].perguntas.length || 0;
  }
  let totalPerguntas = 0;
  diagnostico?.blocos.forEach(b => {
    totalPerguntas += b.perguntas.length;
  });

  return (
    <Card className="border-primary/30 bg-gradient-to-br from-primary/10 to-violet-500/5 ring-1 ring-primary/20 overflow-hidden">
      <CardContent className="p-0">
        <div className="flex items-stretch">
          {/* Indicador visual lateral */}
          <div className={cn(
            "w-2 shrink-0 bg-gradient-to-b",
            pilarInfo.color
          )} />
          
          <div className="flex-1 p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                {/* Badge de status */}
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/20 text-primary text-xs font-medium mb-3">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                  </span>
                  Insight 360° em andamento
                </div>

                {/* Título e detalhes */}
                <h3 className="text-lg font-semibold mb-1">
                  Continue seu Insight 360°
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Você parou em <span className="text-foreground font-medium">{pilarInfo.titulo}</span>
                  {blocoAtual && (
                    <> • Bloco "{blocoAtual.titulo}"</>
                  )}
                </p>

                {/* Métricas */}
                <div className="flex items-center gap-6 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Layers className="w-4 h-4" />
                    <span>Bloco {diagnosticoEmAndamento.blocoIndex + 1} de {totalBlocos}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <ClipboardCheck className="w-4 h-4" />
                    <span>Pergunta {perguntaAtual} de {totalPerguntas}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Clock className="w-4 h-4" />
                    <span>{diagnosticoEmAndamento.ultimaAtualizacao}</span>
                  </div>
                </div>
              </div>

              {/* Área direita: progresso + CTA */}
              <div className="flex flex-col items-end gap-4">
                <div className="text-right">
                  <p className="text-xs text-muted-foreground mb-1">Progresso do pilar</p>
                  <div className="flex items-center gap-2">
                    <Progress value={progressoGeral} className="w-24 h-2" />
                    <span className="text-sm font-semibold text-primary">{progressoGeral}%</span>
                  </div>
                </div>
                
                <Button 
                  onClick={() => navigate(`/vanguard/diagnostico/${diagnosticoEmAndamento.pilarId}`)}
                  className={cn(
                    "gap-2 bg-gradient-to-r shadow-lg",
                    pilarInfo.color
                  )}
                >
                  Continuar
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
