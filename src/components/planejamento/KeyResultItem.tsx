import { useState } from "react";
import { KeyResult } from "@/contexts/ClientContext";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Collapsible, 
  CollapsibleContent, 
  CollapsibleTrigger 
} from "@/components/ui/collapsible";
import { 
  TrendingUp, 
  TrendingDown, 
  Minus,
  ChevronDown,
  History,
  Edit3,
  Check,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";

interface KeyResultItemProps {
  kr: KeyResult;
  onUpdateValue: (krId: string, valor: number) => void;
}

export function KeyResultItem({ kr, onUpdateValue }: KeyResultItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(kr.valorAtual.toString());
  const [showHistory, setShowHistory] = useState(false);

  // Calcular progresso
  const range = kr.metaFinal - kr.metaInicial;
  const current = kr.valorAtual - kr.metaInicial;
  
  // Para métricas que devem diminuir (como churn, custo), inverter o cálculo
  const isDecreasing = kr.metaFinal < kr.metaInicial;
  let progress: number;
  
  if (isDecreasing) {
    progress = ((kr.metaInicial - kr.valorAtual) / (kr.metaInicial - kr.metaFinal)) * 100;
  } else {
    progress = (current / range) * 100;
  }
  
  progress = Math.max(0, Math.min(100, progress));

  // Tendência
  const getTrend = () => {
    if (kr.historico.length < 2) return null;
    const last = kr.historico[kr.historico.length - 1].valor;
    const prev = kr.historico[kr.historico.length - 2].valor;
    
    if (isDecreasing) {
      // Para métricas decrescentes, menor é melhor
      if (last < prev) return "up";
      if (last > prev) return "down";
    } else {
      if (last > prev) return "up";
      if (last < prev) return "down";
    }
    return "stable";
  };

  const trend = getTrend();

  const handleSave = () => {
    const valor = parseFloat(editValue);
    if (!isNaN(valor)) {
      onUpdateValue(kr.id, valor);
      setIsEditing(false);
    }
  };

  const handleCancel = () => {
    setEditValue(kr.valorAtual.toString());
    setIsEditing(false);
  };

  const formatValue = (valor: number) => {
    if (kr.unidade === "R$") {
      return `R$ ${valor.toLocaleString("pt-BR")}`;
    }
    if (kr.unidade === "%") {
      return `${valor}%`;
    }
    return `${valor} ${kr.unidade}`;
  };

  return (
    <div className="p-3 rounded-lg bg-muted/50 space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{kr.nome}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Meta: {formatValue(kr.metaInicial)} → {formatValue(kr.metaFinal)}
          </p>
        </div>

        {/* Trend indicator */}
        {trend && (
          <div className={cn(
            "flex items-center gap-1 text-xs px-2 py-0.5 rounded-full",
            trend === "up" ? "bg-status-completed/20 text-status-completed" :
            trend === "down" ? "bg-destructive/20 text-destructive" :
            "bg-muted text-muted-foreground"
          )}>
            {trend === "up" && <TrendingUp className="w-3 h-3" />}
            {trend === "down" && <TrendingDown className="w-3 h-3" />}
            {trend === "stable" && <Minus className="w-3 h-3" />}
          </div>
        )}
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          {isEditing ? (
            <div className="flex items-center gap-2">
              <Input 
                type="number"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="w-24 h-7 text-xs"
                autoFocus
              />
              <span className="text-xs text-muted-foreground">{kr.unidade}</span>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={handleSave}>
                <Check className="w-3 h-3 text-status-completed" />
              </Button>
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={handleCancel}>
                <X className="w-3 h-3 text-destructive" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">{formatValue(kr.valorAtual)}</span>
              <Button 
                size="icon" 
                variant="ghost" 
                className="h-6 w-6"
                onClick={() => setIsEditing(true)}
              >
                <Edit3 className="w-3 h-3 text-muted-foreground" />
              </Button>
            </div>
          )}
          <span className="text-xs font-medium">{Math.round(progress)}%</span>
        </div>
        <Progress value={progress} className="h-2" />
      </div>

      {/* History collapsible */}
      {kr.historico.length > 0 && (
        <Collapsible open={showHistory} onOpenChange={setShowHistory}>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="w-full justify-start h-7 text-xs text-muted-foreground">
              <History className="w-3 h-3 mr-1" />
              Histórico ({kr.historico.length})
              <ChevronDown className={cn(
                "w-3 h-3 ml-auto transition-transform",
                showHistory && "rotate-180"
              )} />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-2 space-y-1 max-h-32 overflow-y-auto">
              {kr.historico.slice().reverse().map((h, i) => (
                <div key={i} className="flex items-center justify-between text-xs text-muted-foreground py-1 px-2 rounded bg-background/50">
                  <span>{h.data}</span>
                  <span className="font-medium">{formatValue(h.valor)}</span>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}
