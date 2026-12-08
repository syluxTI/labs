import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { 
  ChevronDown, 
  ChevronUp,
  Users,
  FileText,
  Wrench,
  BarChart3,
  Building2,
  Check,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// Tipos para o mapeamento de áreas
export interface AreaMapping {
  area: string;
  numPessoas: number | undefined;
  processoDocumentado: boolean | undefined;
  temPOP: boolean | undefined;
  ferramentas: string;
  indicadores: string;
}

interface AreaMappingInputProps {
  value: AreaMapping[] | undefined;
  onChange: (value: AreaMapping[]) => void;
  selectedAreas?: string[]; // Áreas selecionadas na pergunta anterior
  className?: string;
  disabled?: boolean;
}

const AREA_ICONS: Record<string, typeof Building2> = {
  "Comercial": BarChart3,
  "Atendimento": Users,
  "Operação/Produção": Wrench,
  "Financeiro": Building2,
  "Administrativo": FileText,
  "Marketing": BarChart3,
  "Logística": Wrench,
  "RH/Pessoas": Users,
  "TI/Tecnologia": Wrench,
};

const AREA_COLORS: Record<string, string> = {
  "Comercial": "from-brl-primary/20 to-brl-primary/10 border-brl-primary/30",
  "Atendimento": "from-brl-primary/15 to-brl-primary/5 border-brl-primary/20",
  "Operação/Produção": "from-[#686868]/20 to-[#686868]/10 border-[#686868]/30",
  "Financeiro": "from-[#686868]/15 to-[#686868]/5 border-[#686868]/25",
  "Administrativo": "from-brl-primary/10 to-brl-primary/5 border-brl-primary/15",
  "Marketing": "from-brl-primary/20 to-brl-primary/10 border-brl-primary/25",
  "Logística": "from-[#686868]/15 to-[#686868]/5 border-[#686868]/20",
  "RH/Pessoas": "from-brl-primary/15 to-brl-primary/5 border-brl-primary/20",
  "TI/Tecnologia": "from-[#686868]/20 to-[#686868]/10 border-[#686868]/25",
};

// Áreas padrão caso não venham da pergunta anterior
const DEFAULT_AREAS = [
  "Comercial",
  "Atendimento", 
  "Operação/Produção",
  "Financeiro",
  "Administrativo",
  "Marketing",
  "Logística"
];

interface AreaCardProps {
  area: string;
  data: AreaMapping;
  onChange: (data: AreaMapping) => void;
  disabled?: boolean;
  isComplete: boolean;
}

function AreaCard({ area, data, onChange, disabled, isComplete }: AreaCardProps) {
  const [isExpanded, setIsExpanded] = useState(!isComplete);
  const Icon = AREA_ICONS[area] || Building2;
  const colorClass = AREA_COLORS[area] || "from-gray-500/20 to-slate-500/10 border-gray-500/30";

  const updateField = <K extends keyof AreaMapping>(field: K, value: AreaMapping[K]) => {
    onChange({ ...data, [field]: value });
  };

  const completedFields = [
    data.numPessoas !== undefined,
    data.processoDocumentado !== undefined,
    data.temPOP !== undefined,
    data.ferramentas?.trim().length > 0,
  ].filter(Boolean).length;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "rounded-xl border overflow-hidden transition-all",
        "bg-gradient-to-r",
        colorClass,
        isComplete && "ring-1 ring-[#686868]/30"
      )}
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        disabled={disabled}
        className="w-full flex items-center gap-3 p-4 text-left hover:bg-background/5 transition-colors"
      >
        <div className="w-10 h-10 rounded-lg bg-background/30 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-medium truncate">{area}</h4>
          <p className="text-xs text-muted-foreground">
            {completedFields}/4 campos preenchidos
          </p>
        </div>
        {isComplete && (
          <div className="w-6 h-6 rounded-full bg-[#686868]/20 flex items-center justify-center shrink-0">
            <Check className="w-3 h-3 text-muted-foreground" />
          </div>
        )}
        {isExpanded ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {/* Content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="p-4 pt-0 space-y-4">
              {/* Número de pessoas */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Users className="w-3 h-3" />
                  Nº de pessoas na área
                </label>
                <Input
                  type="number"
                  min={0}
                  value={data.numPessoas ?? ""}
                  onChange={(e) => updateField("numPessoas", e.target.value ? parseInt(e.target.value) : undefined)}
                  placeholder="0"
                  disabled={disabled}
                  className="h-9 bg-background/50"
                />
              </div>

              {/* Processo documentado */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <FileText className="w-3 h-3" />
                  Processo documentado?
                </label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={data.processoDocumentado === true ? "default" : "outline"}
                    size="sm"
                    onClick={() => updateField("processoDocumentado", true)}
                    disabled={disabled}
                    className="flex-1 h-9"
                  >
                    <Check className="w-3 h-3 mr-1" />
                    Sim
                  </Button>
                  <Button
                    type="button"
                    variant={data.processoDocumentado === false ? "destructive" : "outline"}
                    size="sm"
                    onClick={() => updateField("processoDocumentado", false)}
                    disabled={disabled}
                    className="flex-1 h-9"
                  >
                    <X className="w-3 h-3 mr-1" />
                    Não
                  </Button>
                </div>
              </div>

              {/* POP */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <FileText className="w-3 h-3" />
                  Tem POP (Procedimento Operacional Padrão)?
                </label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={data.temPOP === true ? "default" : "outline"}
                    size="sm"
                    onClick={() => updateField("temPOP", true)}
                    disabled={disabled}
                    className="flex-1 h-9"
                  >
                    <Check className="w-3 h-3 mr-1" />
                    Sim
                  </Button>
                  <Button
                    type="button"
                    variant={data.temPOP === false ? "destructive" : "outline"}
                    size="sm"
                    onClick={() => updateField("temPOP", false)}
                    disabled={disabled}
                    className="flex-1 h-9"
                  >
                    <X className="w-3 h-3 mr-1" />
                    Não
                  </Button>
                </div>
              </div>

              {/* Ferramentas */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Wrench className="w-3 h-3" />
                  Ferramentas principais
                </label>
                <Input
                  value={data.ferramentas ?? ""}
                  onChange={(e) => updateField("ferramentas", e.target.value)}
                  placeholder="Ex: HubSpot, Trello, Notion..."
                  disabled={disabled}
                  className="h-9 bg-background/50"
                />
              </div>

              {/* Indicadores */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <BarChart3 className="w-3 h-3" />
                  Indicadores (KPIs)
                </label>
                <Input
                  value={data.indicadores ?? ""}
                  onChange={(e) => updateField("indicadores", e.target.value)}
                  placeholder="Ex: Taxa de conversão, NPS..."
                  disabled={disabled}
                  className="h-9 bg-background/50"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function AreaMappingInput({
  value = [],
  onChange,
  selectedAreas,
  className,
  disabled = false,
}: AreaMappingInputProps) {
  // Usar áreas selecionadas ou padrão
  const areas = selectedAreas && selectedAreas.length > 0 ? selectedAreas : DEFAULT_AREAS;

  // Inicializar mapeamento para áreas que ainda não existem
  useEffect(() => {
    const existingAreas = value.map(v => v.area);
    const missingAreas = areas.filter(a => !existingAreas.includes(a));
    
    if (missingAreas.length > 0) {
      const newMappings: AreaMapping[] = missingAreas.map(area => ({
        area,
        numPessoas: undefined,
        processoDocumentado: undefined,
        temPOP: undefined,
        ferramentas: "",
        indicadores: "",
      }));
      onChange([...value, ...newMappings]);
    }
  }, [areas, value, onChange]);

  const handleAreaChange = useCallback((area: string, data: AreaMapping) => {
    const newValue = value.map(v => v.area === area ? data : v);
    onChange(newValue);
  }, [value, onChange]);

  const isAreaComplete = (mapping: AreaMapping) => {
    return (
      mapping.numPessoas !== undefined &&
      mapping.processoDocumentado !== undefined &&
      mapping.temPOP !== undefined &&
      mapping.ferramentas?.trim().length > 0
    );
  };

  const completedCount = value.filter(isAreaComplete).length;
  const totalAreas = areas.length;

  return (
    <div className={cn("space-y-4", className)}>
      {/* Progress */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          Mapeamento das áreas da empresa
        </span>
        <span className={cn(
          "font-medium",
          completedCount === totalAreas ? "text-muted-foreground" : "text-muted-foreground"
        )}>
          {completedCount}/{totalAreas} completas
        </span>
      </div>

      {/* Area cards */}
      <div className="space-y-3">
        {areas.map(area => {
          const mapping = value.find(v => v.area === area) || {
            area,
            numPessoas: undefined,
            processoDocumentado: undefined,
            temPOP: undefined,
            ferramentas: "",
            indicadores: "",
          };

          return (
            <AreaCard
              key={area}
              area={area}
              data={mapping}
              onChange={(data) => handleAreaChange(area, data)}
              disabled={disabled}
              isComplete={isAreaComplete(mapping)}
            />
          );
        })}
      </div>

      {/* Helper text */}
      <p className="text-xs text-muted-foreground text-center">
        Clique em cada área para expandir e preencher os detalhes
      </p>
    </div>
  );
}
