import { Acao } from "@/contexts/ClientContext";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { 
  User, 
  Calendar, 
  MapPin, 
  HelpCircle,
  DollarSign,
  ChevronDown,
  CheckCircle2
} from "lucide-react";
import { useState } from "react";

// Estrutura 5W2H estendida (para dados mockados futuramente)
export interface Acao5W2HData extends Acao {
  oque?: string;      // What - já temos como titulo
  porque?: string;    // Why - justificativa
  quem?: string;      // Who - já temos como responsavel
  quando?: string;    // When - já temos como prazo
  onde?: string;      // Where - local/contexto
  como?: string;      // How - método
  quanto?: string;    // How much - custo/investimento
}

interface Acao5W2HProps {
  acao: Acao;
  onToggle: (acaoId: string) => void;
  expanded?: boolean;
}

// Dados 5W2H mockados para demonstração
const dados5W2H: Record<string, Partial<Acao5W2HData>> = {
  "ac-1-1": {
    porque: "Identificar onde estão os maiores desperdícios e gargalos operacionais",
    onde: "Reunião presencial com líderes de área",
    como: "Workshop de mapeamento com matriz de priorização",
    quanto: "4h de trabalho + facilitação do consultor",
  },
  "ac-1-2": {
    porque: "Visualizar o fluxo atual para identificar pontos de melhoria",
    onde: "Software de diagramação (Miro/Lucidchart)",
    como: "Entrevistas com executores + observação in loco",
    quanto: "2h por processo mapeado",
  },
  "ac-1-3": {
    porque: "Padronizar execução e reduzir variabilidade",
    onde: "Documento digital acessível a todos",
    como: "Template padrão Vanguard + revisão técnica",
    quanto: "Incluso na consultoria",
  },
  "ac-2-1": {
    porque: "Entender taxas de conversão e gargalos comerciais",
    onde: "CRM atual ou planilha de controle",
    como: "Análise dos últimos 6 meses de vendas",
    quanto: "8h de análise + reunião de validação",
  },
  "ac-2-4": {
    porque: "Ter visibilidade e previsibilidade de receita",
    onde: "Sistema CRM (HubSpot/Pipedrive recomendado)",
    como: "Configuração de etapas + treinamento da equipe",
    quanto: "R$ 500-2.000/mês dependendo da ferramenta",
  },
};

const responsavelColors: Record<string, string> = {
  "Cliente": "bg-blue-500/10 text-blue-400 border-blue-500/30",
  "Consultor": "bg-purple-500/10 text-purple-400 border-purple-500/30",
  "Equipe": "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
};

export function Acao5W2H({ acao, onToggle, expanded = false }: Acao5W2HProps) {
  const [isOpen, setIsOpen] = useState(expanded);
  const dados = dados5W2H[acao.id] || {};
  const temDetalhes = dados.porque || dados.onde || dados.como || dados.quanto;

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <div className={cn(
        "rounded-lg border transition-all",
        acao.concluida 
          ? "bg-status-completed/5 border-status-completed/20" 
          : "bg-card border-border hover:border-primary/30"
      )}>
        {/* Linha principal */}
        <div className="flex items-center gap-3 p-3">
          <Checkbox
            checked={acao.concluida}
            onCheckedChange={() => onToggle(acao.id)}
            className={cn(
              "transition-colors",
              acao.concluida && "border-status-completed bg-status-completed"
            )}
          />
          
          <div className="flex-1 min-w-0">
            <p className={cn(
              "text-sm font-medium",
              acao.concluida && "line-through text-muted-foreground"
            )}>
              {acao.titulo}
            </p>
            {acao.concluida && acao.dataConclusao && (
              <p className="text-xs text-status-completed flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3 h-3" />
                Concluída em {acao.dataConclusao}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="outline" className={cn("text-[10px]", responsavelColors[acao.responsavel])}>
              <User className="w-2.5 h-2.5 mr-1" />
              {acao.responsavel}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              <Calendar className="w-2.5 h-2.5 mr-1" />
              {acao.prazo}
            </Badge>
            
            {temDetalhes && (
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="icon" className="h-6 w-6">
                  <ChevronDown className={cn(
                    "w-3 h-3 transition-transform",
                    isOpen && "rotate-180"
                  )} />
                </Button>
              </CollapsibleTrigger>
            )}
          </div>
        </div>

        {/* Detalhes 5W2H */}
        {temDetalhes && (
          <CollapsibleContent>
            <div className="px-3 pb-3 pt-0">
              <div className="grid grid-cols-2 gap-2 p-3 rounded-md bg-muted/50 text-xs">
                {dados.porque && (
                  <div className="col-span-2">
                    <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                      <HelpCircle className="w-3 h-3" />
                      <span className="font-medium">Por quê?</span>
                    </div>
                    <p>{dados.porque}</p>
                  </div>
                )}
                
                {dados.onde && (
                  <div>
                    <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                      <MapPin className="w-3 h-3" />
                      <span className="font-medium">Onde?</span>
                    </div>
                    <p>{dados.onde}</p>
                  </div>
                )}
                
                {dados.como && (
                  <div>
                    <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                      <span className="font-medium">📋 Como?</span>
                    </div>
                    <p>{dados.como}</p>
                  </div>
                )}
                
                {dados.quanto && (
                  <div className="col-span-2">
                    <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                      <DollarSign className="w-3 h-3" />
                      <span className="font-medium">Quanto?</span>
                    </div>
                    <p>{dados.quanto}</p>
                  </div>
                )}
              </div>
            </div>
          </CollapsibleContent>
        )}
      </div>
    </Collapsible>
  );
}
