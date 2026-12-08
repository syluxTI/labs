import { Acao } from "@/contexts/ClientContext";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { 
  User, 
  Users, 
  Briefcase,
  Calendar,
  CheckCircle2
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface AcaoCheckboxProps {
  acao: Acao;
  onToggle: (acaoId: string) => void;
}

export function AcaoCheckbox({ acao, onToggle }: AcaoCheckboxProps) {
  const getResponsavelIcon = () => {
    switch (acao.responsavel) {
      case "Cliente":
        return <User className="w-3 h-3" />;
      case "Consultor":
        return <Briefcase className="w-3 h-3" />;
      case "Equipe":
        return <Users className="w-3 h-3" />;
    }
  };

  const getResponsavelColor = () => {
    switch (acao.responsavel) {
      case "Cliente":
        return "bg-primary/20 text-primary border-primary/30";
      case "Consultor":
        return "bg-pilar-estrategia/20 text-pilar-estrategia border-pilar-estrategia/30";
      case "Equipe":
        return "bg-pilar-pessoas/20 text-pilar-pessoas border-pilar-pessoas/30";
    }
  };

  return (
    <TooltipProvider>
      <div 
        className={cn(
          "flex items-start gap-3 p-3 rounded-lg border transition-all",
          acao.concluida 
            ? "bg-status-completed/5 border-status-completed/20" 
            : "bg-background border-border hover:border-muted-foreground/30"
        )}
      >
        <Checkbox 
          checked={acao.concluida} 
          onCheckedChange={() => onToggle(acao.id)}
          className="mt-0.5"
        />
        
        <div className="flex-1 min-w-0">
          <p className={cn(
            "text-sm",
            acao.concluida && "line-through text-muted-foreground"
          )}>
            {acao.titulo}
          </p>
          
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {/* Responsável */}
            <Badge 
              variant="outline" 
              className={cn("text-[10px] gap-1", getResponsavelColor())}
            >
              {getResponsavelIcon()}
              {acao.responsavel}
            </Badge>

            {/* Prazo */}
            <Badge variant="outline" className="text-[10px] gap-1">
              <Calendar className="w-2.5 h-2.5" />
              {acao.prazo}
            </Badge>

            {/* Data de conclusão */}
            {acao.concluida && acao.dataConclusao && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge 
                    variant="outline" 
                    className="text-[10px] gap-1 bg-status-completed/10 text-status-completed border-status-completed/30"
                  >
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    {acao.dataConclusao}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-xs">Concluído em {acao.dataConclusao}</p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
