import { motion } from "framer-motion";
import { Pergunta } from "@/data/diagnosticos";
import { ScaleSelector } from "./ScaleSelector";
import { ChoiceSelector } from "./ChoiceSelector";
import { CurrencyInput } from "./CurrencyInput";
import { PercentageInput } from "./PercentageInput";
import { NumberInput } from "./NumberInput";
import { ListInput } from "./ListInput";
import { FunnelStagesInput } from "./FunnelStagesInput";
import { JourneyStagesInput } from "./JourneyStagesInput";
import { ToolsByAreaInput, ToolsByArea } from "./ToolsByAreaInput";
import { YesNoExplainInput, YesNoExplainValue } from "./YesNoExplainInput";
import { AreaMappingInput, AreaMapping } from "./AreaMappingInput";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface QuestionCardProps {
  pergunta: Pergunta;
  numero: number;
  total: number;
  value: any;
  onChange: (value: any) => void;
  isActive?: boolean;
}

export function QuestionCard({ 
  pergunta, 
  numero, 
  total, 
  value, 
  onChange,
  isActive = true 
}: QuestionCardProps) {
  
  // Determinar se é uma pergunta de dados objetivos (não-likert)
  const isDadosObjetivos = pergunta.tipo !== "escala";
  
  const renderInput = () => {
    switch (pergunta.tipo) {
      case "escala":
        return (
          <ScaleSelector
            value={value as number}
            onChange={onChange}
            disabled={!isActive}
          />
        );

      case "funnel":
        return (
          <div className="max-w-lg mx-auto">
            <FunnelStagesInput
              value={value as string[] | undefined}
              onChange={onChange}
              maxItems={10}
              disabled={!isActive}
            />
          </div>
        );

      case "escolha_unica":
        return (
          <ChoiceSelector
            options={pergunta.opcoes || []}
            value={value as string}
            onChange={onChange}
            multiple={false}
            disabled={!isActive}
          />
        );

      case "escolha_multipla":
        return (
          <ChoiceSelector
            options={pergunta.opcoes || []}
            value={value as string[]}
            onChange={onChange}
            multiple={true}
            disabled={!isActive}
          />
        );

      case "moeda":
        return (
          <div className="max-w-sm mx-auto">
            <CurrencyInput
              value={value as number | undefined}
              onChange={onChange}
              placeholder={pergunta.placeholder || "R$ 0"}
              disabled={!isActive}
            />
          </div>
        );

      case "percentual":
        return (
          <div className="max-w-xs mx-auto">
            <PercentageInput
              value={value as number | undefined}
              onChange={onChange}
              placeholder={pergunta.placeholder || "0%"}
              disabled={!isActive}
            />
          </div>
        );

      case "numero":
        return (
          <div className="max-w-xs mx-auto">
            <NumberInput
              value={value as number | undefined}
              onChange={onChange}
              placeholder={pergunta.placeholder || "0"}
              suffix={pergunta.sufixo}
              disabled={!isActive}
            />
          </div>
        );

      case "lista":
        // Verificar se é uma pergunta de etapas do funil
        const isFunnelQuestion = pergunta.id?.includes("etapas_funil") || 
                                  pergunta.texto?.toLowerCase().includes("etapas do funil");
        
        if (isFunnelQuestion) {
          return (
            <div className="max-w-lg mx-auto">
              <FunnelStagesInput
                value={value as string[] | undefined}
                onChange={onChange}
                maxItems={10}
                disabled={!isActive}
              />
            </div>
          );
        }
        
        return (
          <div className="max-w-md mx-auto">
            <ListInput
              value={value as string[] | undefined}
              onChange={onChange}
              maxItems={5}
              placeholder={pergunta.placeholder || "Digite um item"}
              disabled={!isActive}
            />
          </div>
        );

      case "texto":
        // Usar textarea para textos longos
        const isLongText = pergunta.placeholder && pergunta.placeholder.length > 30;
        
        if (isLongText) {
          return (
            <div className="max-w-lg mx-auto">
              <Textarea
                value={value || ""}
                onChange={(e) => onChange(e.target.value)}
                placeholder={pergunta.placeholder || "Digite sua resposta..."}
                className="min-h-[100px] text-base resize-none"
                disabled={!isActive}
              />
            </div>
          );
        }
        
        return (
          <div className="max-w-md mx-auto">
            <Input
              type="text"
              value={value || ""}
              onChange={(e) => onChange(e.target.value)}
              placeholder={pergunta.placeholder || "Digite sua resposta..."}
              className="h-12 text-base"
              disabled={!isActive}
            />
          </div>
        );

      case "sim_nao":
        return (
          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => onChange(false)}
              disabled={!isActive}
              className={cn(
                "px-8 py-4 rounded-xl font-medium text-lg transition-all border-2",
                value === false
                  ? "bg-destructive/10 border-destructive text-destructive"
                  : "bg-secondary/50 border-border text-muted-foreground hover:border-destructive/50"
              )}
            >
              Não
            </button>
            <button
              type="button"
              onClick={() => onChange(true)}
              disabled={!isActive}
              className={cn(
                "px-8 py-4 rounded-xl font-medium text-lg transition-all border-2",
                value === true
                  ? "bg-brl-primary/10 border-brl-primary text-brl-primary"
                  : "bg-secondary/50 border-border text-muted-foreground hover:border-brl-primary/50"
              )}
            >
              Sim
            </button>
          </div>
        );

      case "mapeamento_areas":
        return (
          <div className="max-w-2xl mx-auto">
            <AreaMappingInput
              value={value as AreaMapping[] | undefined}
              onChange={onChange}
              disabled={!isActive}
            />
          </div>
        );

      case "jornada":
      case "journey_stages":
        return (
          <div className="max-w-lg mx-auto">
            <JourneyStagesInput
              value={value as string[] | undefined}
              onChange={onChange}
              maxItems={10}
              disabled={!isActive}
            />
          </div>
        );

      case "ferramentas_area":
      case "tools_by_area":
        return (
          <div className="max-w-2xl mx-auto">
            <ToolsByAreaInput
              value={value as ToolsByArea | undefined}
              onChange={onChange}
              disabled={!isActive}
            />
          </div>
        );

      case "sim_nao_explicar":
      case "yes_no_explain":
        return (
          <div className="max-w-md mx-auto">
            <YesNoExplainInput
              value={value as YesNoExplainValue | undefined}
              onChange={onChange}
              placeholder={pergunta.placeholder}
              disabled={!isActive}
            />
          </div>
        );

      default:
        return (
          <div className="text-sm text-muted-foreground text-center p-4 bg-muted/30 rounded-lg">
            <p>Tipo de pergunta não suportado:</p>
            <span className="font-mono text-xs">{String(pergunta.tipo)}</span>
          </div>
        );
    }
  };

  const isOptional = !pergunta.obrigatoria;

  // Ícone de tipo de pergunta
  const getTipoLabel = () => {
    // Verificar se é funil
    const isFunnelQuestion = pergunta.tipo === "lista" && 
      (pergunta.id?.includes("etapas_funil") || pergunta.texto?.toLowerCase().includes("etapas do funil"));
    
    if (isFunnelQuestion) return "Funil de Vendas";
    
    switch (pergunta.tipo) {
      case "escala": return "Avaliação";
      case "moeda": return "Valor em R$";
      case "percentual": return "Percentual";
      case "numero": return "Número";
      case "lista": return "Lista";
      case "funnel": return "Funil de Vendas";
      case "jornada":
      case "journey_stages": return "Jornada do Cliente";
      case "ferramentas_area":
      case "tools_by_area": return "Ferramentas por Área";
      case "sim_nao_explicar":
      case "yes_no_explain": return "Sim/Não";
      case "texto": return "Texto";
      case "sim_nao": return "Sim/Não";
      case "escolha_unica": return "Escolha única";
      case "escolha_multipla": return "Múltipla escolha";
      case "mapeamento_areas": return "Mapeamento de Áreas";
      default: return "";
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="w-full max-w-xl mx-auto"
    >
      {/* Número da pergunta e badges */}
      <div className="flex items-center justify-center gap-2 mb-6 flex-wrap">
        <span className="text-sm text-muted-foreground">
          Pergunta {numero} de {total}
        </span>
        {isDadosObjetivos && (
          <span
            className={cn(
              "text-xs px-2 py-0.5 rounded-full border",
              pergunta.tipo === "escolha_unica"
                ? "bg-brl-primary/10 text-brl-primary border-brl-primary/20"
                : "bg-amber-500/10 text-amber-500 border-amber-500/20",
            )}
          >
            📊 {getTipoLabel()}
          </span>
        )}
        {isOptional && (
          <span className="text-xs bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
            Opcional
          </span>
        )}
      </div>

      {/* Pergunta */}
      <motion.h2 
        className={cn(
          "font-medium text-center mb-6 leading-relaxed",
          isDadosObjetivos ? "text-lg md:text-xl" : "text-xl md:text-2xl"
        )}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
      >
        {pergunta.texto}
      </motion.h2>

      {/* Input */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2 }}
      >
        {renderInput()}
      </motion.div>

      {/* Indicador de tipo para dados objetivos */}
      {isDadosObjetivos && pergunta.tipo === "moeda" && value !== undefined && value > 0 && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center text-xs text-muted-foreground mt-4"
        >
          {value >= 1000000 
            ? `${(value / 1000000).toFixed(1).replace('.0', '')} milhão(ões)`
            : value >= 1000 
              ? `${(value / 1000).toFixed(0)} mil reais`
              : `${value} reais`
          }
        </motion.p>
      )}
    </motion.div>
  );
}
