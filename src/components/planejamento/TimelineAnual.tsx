import { cn } from "@/lib/utils";
import { Objetivo } from "@/contexts/ClientContext";
import { 
  Calendar, 
  Users, 
  Target,
  MapPin
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface TimelineAnualProps {
  objetivos: Objetivo[];
  mesAtual?: number; // 1-12
}

const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const trimestres = [
  { nome: "Q1", meses: [0, 1, 2] },
  { nome: "Q2", meses: [3, 4, 5] },
  { nome: "Q3", meses: [6, 7, 8] },
  { nome: "Q4", meses: [9, 10, 11] },
];

// Consultorias posicionadas nos meses
const consultorias = [
  { id: 1, nome: "Devolutiva", mes: 0, tipo: "consultoria" },
  { id: 2, nome: "Planejamento", mes: 0, tipo: "consultoria" },
  { id: 3, nome: "Processos", mes: 2, tipo: "consultoria" },
  { id: 4, nome: "Pessoas", mes: 4, tipo: "consultoria" },
  { id: 5, nome: "Marketing", mes: 6, tipo: "consultoria" },
  { id: 6, nome: "Receita", mes: 9, tipo: "consultoria" },
];

// Conselhos bimestrais
const conselhos = [
  { id: 1, mes: 1, nome: "Conselho 1" },
  { id: 2, mes: 3, nome: "Conselho 2" },
  { id: 3, mes: 5, nome: "Conselho 3" },
  { id: 4, mes: 7, nome: "Conselho 4" },
  { id: 5, mes: 9, nome: "Conselho 5" },
  { id: 6, mes: 11, nome: "Conselho 6" },
];

const trimestreParaMes = (trimestre: string): number => {
  switch (trimestre) {
    case "Q1": return 2; // Março
    case "Q2": return 5; // Junho
    case "Q3": return 8; // Setembro
    case "Q4": return 11; // Dezembro
    default: return 11;
  }
};

const getStatusColor = (mesIndex: number, mesAtual: number, status?: string) => {
  if (status === "concluido") return "bg-status-completed";
  if (mesIndex < mesAtual) return "bg-status-completed";
  if (mesIndex === mesAtual) return "bg-status-active";
  return "bg-muted";
};

export function TimelineAnual({ objetivos, mesAtual = 6 }: TimelineAnualProps) {
  // Ajustar para index 0-based
  const mesAtualIndex = mesAtual - 1;

  return (
    <TooltipProvider>
      <div className="w-full p-4 rounded-lg border border-border bg-card">
        {/* Trimestres */}
        <div className="flex mb-2">
          {trimestres.map((q, qi) => (
            <div 
              key={q.nome} 
              className={cn(
                "flex-1 text-center text-xs font-medium py-1 border-b-2",
                qi <= Math.floor(mesAtualIndex / 3) 
                  ? "text-primary border-primary/50" 
                  : "text-muted-foreground border-muted"
              )}
            >
              {q.nome}
            </div>
          ))}
        </div>

        {/* Meses */}
        <div className="flex mb-4">
          {meses.map((mes, index) => (
            <div 
              key={mes} 
              className={cn(
                "flex-1 text-center text-[10px] py-1",
                index === mesAtualIndex 
                  ? "text-primary font-semibold" 
                  : index < mesAtualIndex 
                    ? "text-muted-foreground" 
                    : "text-muted-foreground/60"
              )}
            >
              {mes}
            </div>
          ))}
        </div>

        {/* Linha principal */}
        <div className="relative h-3 mb-6">
          {/* Background line */}
          <div className="absolute inset-0 bg-muted rounded-full" />
          
          {/* Progress line */}
          <div 
            className="absolute left-0 top-0 h-full bg-gradient-to-r from-status-completed to-status-active rounded-full transition-all duration-500"
            style={{ width: `${((mesAtualIndex + 1) / 12) * 100}%` }}
          />

          {/* Você está aqui indicator */}
          <Tooltip>
            <TooltipTrigger asChild>
              <div 
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 bg-primary rounded-full border-2 border-background shadow-lg flex items-center justify-center cursor-pointer z-20"
                style={{ left: `${((mesAtualIndex + 0.5) / 12) * 100}%` }}
              >
                <MapPin className="w-3 h-3 text-primary-foreground" />
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs">Você está aqui: {meses[mesAtualIndex]} 2026</p>
            </TooltipContent>
          </Tooltip>

          {/* Divisórias de trimestre */}
          {[3, 6, 9].map((mesDiv) => (
            <div 
              key={mesDiv}
              className="absolute top-0 h-full w-px bg-border"
              style={{ left: `${(mesDiv / 12) * 100}%` }}
            />
          ))}
        </div>

        {/* Consultorias */}
        <div className="relative h-8 mb-3">
          <div className="absolute inset-x-0 top-3 h-px bg-border" />
          {consultorias.map((c) => (
            <Tooltip key={c.id}>
              <TooltipTrigger asChild>
                <div 
                  className={cn(
                    "absolute top-0 -translate-x-1/2 w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-all hover:scale-110",
                    c.mes < mesAtualIndex 
                      ? "bg-status-completed text-background" 
                      : c.mes === mesAtualIndex 
                        ? "bg-status-active text-background" 
                        : "bg-muted text-muted-foreground"
                  )}
                  style={{ left: `${((c.mes + 0.5) / 12) * 100}%` }}
                >
                  <Calendar className="w-3 h-3" />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs font-medium">Consultoria #{c.id}</p>
                <p className="text-xs text-muted-foreground">{c.nome}</p>
              </TooltipContent>
            </Tooltip>
          ))}
        </div>

        {/* Conselhos */}
        <div className="relative h-8 mb-3">
          <div className="absolute inset-x-0 top-3 h-px bg-border" />
          {conselhos.map((c) => (
            <Tooltip key={c.id}>
              <TooltipTrigger asChild>
                <div 
                  className={cn(
                    "absolute top-0 -translate-x-1/2 w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-all hover:scale-110",
                    c.mes < mesAtualIndex 
                      ? "bg-status-completed/20 text-status-completed border border-status-completed/30" 
                      : "bg-muted text-muted-foreground border border-border"
                  )}
                  style={{ left: `${((c.mes + 0.5) / 12) * 100}%` }}
                >
                  <Users className="w-3 h-3" />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs font-medium">{c.nome}</p>
                <p className="text-xs text-muted-foreground">{meses[c.mes]} 2026</p>
              </TooltipContent>
            </Tooltip>
          ))}
        </div>

        {/* Objetivos */}
        <div className="relative h-8">
          <div className="absolute inset-x-0 top-3 h-px bg-border" />
          {objetivos.map((obj, index) => {
            const mesDeadline = trimestreParaMes(obj.trimestre);
            return (
              <Tooltip key={obj.id}>
                <TooltipTrigger asChild>
                  <div 
                    className={cn(
                      "absolute top-0 -translate-x-1/2 w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-all hover:scale-110 text-xs font-medium",
                      obj.status === "concluido"
                        ? "bg-status-completed text-background"
                        : obj.status === "em_andamento"
                          ? "bg-status-active text-background"
                          : "bg-muted text-muted-foreground"
                    )}
                    style={{ left: `${((mesDeadline + 0.5) / 12) * 100}%` }}
                  >
                    {index + 1}
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-xs font-medium">Objetivo {index + 1}</p>
                  <p className="text-xs text-muted-foreground max-w-48">{obj.titulo}</p>
                  <p className="text-xs text-muted-foreground">Prazo: {obj.trimestre}</p>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>

        {/* Legenda */}
        <div className="flex items-center justify-center gap-6 mt-4 pt-4 border-t border-border">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="w-4 h-4 rounded-full bg-status-completed" />
            <span>Concluído</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="w-4 h-4 rounded-full bg-status-active" />
            <span>Atual</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="w-4 h-4 rounded-full bg-muted" />
            <span>Futuro</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Calendar className="w-4 h-4" />
            <span>Consultoria</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Users className="w-4 h-4" />
            <span>Conselho</span>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
