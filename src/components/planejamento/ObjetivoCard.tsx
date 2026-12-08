import { Objetivo } from "@/contexts/ClientContext";
import { 
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { KeyResultItem } from "./KeyResultItem";
import { Acao5W2H } from "./Acao5W2H";
import { NotasSection } from "./NotasSection";
import { cn } from "@/lib/utils";
import {
  Target,
  Calendar,
  BookOpen,
  ChevronRight,
  CheckCircle2,
  Clock,
  CircleDashed
} from "lucide-react";
import { Link } from "react-router-dom";

interface ObjetivoCardProps {
  objetivo: Objetivo;
  index: number;
  onToggleAcao: (objetivoId: string, acaoId: string) => void;
  onUpdateKR: (objetivoId: string, krId: string, valor: number) => void;
  onAddNota: (objetivoId: string, texto: string) => void;
}

// Cores e labels atualizados para os 5 pilares Vanguard
const pilarColors: Record<string, string> = {
  pessoas: "bg-pilar-pessoas/20 text-pilar-pessoas border-pilar-pessoas/30",
  financeiro: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  vendas: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  processos: "bg-pilar-processos/20 text-pilar-processos border-pilar-processos/30",
  marketing: "bg-pilar-marketing/20 text-pilar-marketing border-pilar-marketing/30",
};

const pilarLabels: Record<string, string> = {
  pessoas: "Pessoas",
  financeiro: "Financeiro",
  vendas: "Vendas",
  processos: "Processos",
  marketing: "Marketing",
};

export function ObjetivoCard({ objetivo, index, onToggleAcao, onUpdateKR, onAddNota }: ObjetivoCardProps) {
  // Calcular progresso geral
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
    
    return progressos.reduce((a, b) => a + b, 0) / progressos.length;
  };

  const calcularProgressoAcoes = () => {
    if (objetivo.acoes.length === 0) return 0;
    return (objetivo.acoes.filter(a => a.concluida).length / objetivo.acoes.length) * 100;
  };

  const progressoKRs = calcularProgressoKRs();
  const progressoAcoes = calcularProgressoAcoes();
  const progressoGeral = Math.min(100, Math.max(0, progressoKRs * 0.6 + progressoAcoes * 0.4));

  const getStatusIcon = () => {
    switch (objetivo.status) {
      case "concluido":
        return <CheckCircle2 className="w-4 h-4 text-status-completed" />;
      case "em_andamento":
        return <Clock className="w-4 h-4 text-status-active" />;
      default:
        return <CircleDashed className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getStatusLabel = () => {
    switch (objetivo.status) {
      case "concluido":
        return "Concluído";
      case "em_andamento":
        return "Em andamento";
      default:
        return "Não iniciado";
    }
  };

  const getStatusColor = () => {
    switch (objetivo.status) {
      case "concluido":
        return "bg-status-completed/10 text-status-completed border-status-completed/30";
      case "em_andamento":
        return "bg-status-active/10 text-status-active border-status-active/30";
      default:
        return "bg-muted text-muted-foreground border-border";
    }
  };

  const acoesConcluidas = objetivo.acoes.filter(a => a.concluida).length;

  return (
    <Card className="overflow-hidden">
      <Accordion type="single" collapsible>
        <AccordionItem value={objetivo.id} className="border-0">
          <AccordionTrigger className="px-4 py-4 hover:no-underline hover:bg-muted/30">
            <div className="flex items-start gap-4 w-full pr-4">
              {/* Number */}
              <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center shrink-0">
                <span className="text-sm font-semibold text-muted-foreground">{index + 1}</span>
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0 text-left">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <h3 className="font-medium text-sm">{objetivo.titulo}</h3>
                </div>

                <div className="flex items-center gap-2 flex-wrap mb-3">
                  {/* Pilar badge */}
                  <Badge 
                    variant="outline" 
                    className={cn("text-[10px]", pilarColors[objetivo.pilarVinculado])}
                  >
                    {pilarLabels[objetivo.pilarVinculado]}
                  </Badge>

                  {/* Status badge */}
                  <Badge variant="outline" className={cn("text-[10px] gap-1", getStatusColor())}>
                    {getStatusIcon()}
                    {getStatusLabel()}
                  </Badge>

                  {/* Trimestre */}
                  <Badge variant="outline" className="text-[10px]">
                    {objetivo.trimestre}
                  </Badge>
                </div>

                {/* Progress */}
                <div className="flex items-center gap-3">
                  <Progress value={progressoGeral} className="h-1.5 flex-1" />
                  <span className="text-xs font-medium text-muted-foreground shrink-0">
                    {Math.round(progressoGeral)}%
                  </span>
                </div>
              </div>

              {/* Stats */}
              <div className="hidden sm:flex items-center gap-4 shrink-0 text-xs text-muted-foreground">
                <div className="text-center">
                  <p className="font-semibold text-foreground">{objetivo.keyResults.length}</p>
                  <p>KRs</p>
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground">{acoesConcluidas}/{objetivo.acoes.length}</p>
                  <p>Ações</p>
                </div>
              </div>
            </div>
          </AccordionTrigger>

          <AccordionContent>
            <div className="px-4 pb-4 space-y-6">
              {/* Description */}
              <p className="text-sm text-muted-foreground">
                {objetivo.descricao}
              </p>

              {/* Key Results */}
              <div className="space-y-3">
                <h4 className="text-sm font-medium flex items-center gap-2">
                  <Target className="w-4 h-4 text-primary" />
                  Key Results
                </h4>
                <div className="space-y-2">
                  {objetivo.keyResults.map((kr) => (
                    <KeyResultItem 
                      key={kr.id} 
                      kr={kr} 
                      onUpdateValue={(krId, valor) => onUpdateKR(objetivo.id, krId, valor)}
                    />
                  ))}
                </div>
              </div>

              {/* Ações com 5W2H */}
              <div className="space-y-3">
                <h4 className="text-sm font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-status-completed" />
                  Iniciativas 5W2H ({acoesConcluidas}/{objetivo.acoes.length})
                </h4>
                <p className="text-xs text-muted-foreground -mt-1">
                  Clique em cada ação para ver detalhes: O quê, Por quê, Quem, Quando, Onde, Como, Quanto
                </p>
                <div className="space-y-2">
                  {objetivo.acoes.map((acao) => (
                    <Acao5W2H 
                      key={acao.id} 
                      acao={acao}
                      onToggle={(acaoId) => onToggleAcao(objetivo.id, acaoId)}
                    />
                  ))}
                </div>
              </div>

              {/* Trilha vinculada */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center">
                    <BookOpen className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Trilha recomendada</p>
                    <p className="text-sm font-medium">{objetivo.trilhaVinculada}</p>
                  </div>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/vanguard/trilhas">
                    Acessar
                    <ChevronRight className="w-3 h-3 ml-1" />
                  </Link>
                </Button>
              </div>

              {/* Consultoria vinculada */}
              {objetivo.consultoriaVinculada && (
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-md bg-secondary flex items-center justify-center">
                      <Calendar className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Consultoria relacionada</p>
                      <p className="text-sm font-medium">{objetivo.consultoriaVinculada}</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/vanguard/consultorias">
                      Ver agenda
                      <ChevronRight className="w-3 h-3 ml-1" />
                    </Link>
                  </Button>
                </div>
              )}

              {/* Notas */}
              <NotasSection 
                notas={objetivo.notas}
                onAddNota={(texto) => onAddNota(objetivo.id, texto)}
              />
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Card>
  );
}
