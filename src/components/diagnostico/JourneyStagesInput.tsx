import { useState, useCallback, useMemo, useId } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Plus, 
  X, 
  GripVertical, 
  ArrowRight,
  Sparkles,
  RotateCcw,
  User,
  Briefcase,
  Package,
  Truck,
  Heart
} from "lucide-react";
import { motion } from "framer-motion";

interface JourneyStagesInputProps {
  value: string[] | undefined;
  onChange: (value: string[]) => void;
  maxItems?: number;
  className?: string;
  disabled?: boolean;
  defaultStages?: string[];
}

// Template padrão de jornada do cliente
const DEFAULT_JOURNEY_TEMPLATE = [
  "Primeiro contato",
  "Qualificação", 
  "Proposta",
  "Venda",
  "Entrega",
  "Pós-venda"
];

// Ícones por etapa comum
const STAGE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "primeiro contato": User,
  "qualificação": Briefcase,
  "proposta": Package,
  "venda": Package,
  "entrega": Truck,
  "pós-venda": Heart,
};

function getStageIcon(stageName: string) {
  const lowerName = stageName.toLowerCase();
  for (const [key, Icon] of Object.entries(STAGE_ICONS)) {
    if (lowerName.includes(key)) return Icon;
  }
  return Briefcase;
}

// Cores progressivas da jornada (azul > verde > amarelo)
function getStageColor(idx: number, tot: number) {
  const ratio = idx / Math.max(tot - 1, 1);
  if (ratio < 0.25) return "from-brl-primary/20 to-brl-primary/10 border-brl-primary/30 text-brl-primary";
  if (ratio < 0.5) return "from-brl-primary/15 to-brl-primary/5 border-brl-primary/25 text-brl-primary";
  if (ratio < 0.75) return "from-[#686868]/15 to-[#686868]/5 border-[#686868]/25 text-muted-foreground";
  return "from-[#686868]/20 to-[#686868]/10 border-[#686868]/30 text-muted-foreground";
}

interface JourneyStageItemProps {
  stage: string;
  index: number;
  total: number;
  onRemove: () => void;
  onEdit: (newValue: string) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  disabled?: boolean;
}

function JourneyStageItem({ 
  stage, 
  index, 
  total, 
  onRemove, 
  onEdit,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  disabled 
}: JourneyStageItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(stage);
  
  const Icon = getStageIcon(stage);

  const handleSave = () => {
    if (editValue.trim()) {
      onEdit(editValue.trim());
    } else {
      setEditValue(stage);
    }
    setIsEditing(false);
  };

  return (
    <motion.div
      layout
      className="flex items-center gap-2"
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ type: "spring", stiffness: 300, damping: 25 }}
    >
      <div 
        className={cn(
          "flex-1 flex items-center gap-3 px-4 py-3 rounded-xl border transition-all",
          "bg-gradient-to-r",
          getStageColor(index, total),
          disabled && "opacity-50"
        )}
      >
        {/* Move buttons instead of drag */}
        {!disabled && (
          <div className="flex flex-col gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onMoveUp}
              disabled={!canMoveUp}
              className="h-4 w-4 p-0"
            >
              <GripVertical className="w-3 h-3 rotate-90" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onMoveDown}
              disabled={!canMoveDown}
              className="h-4 w-4 p-0"
            >
              <GripVertical className="w-3 h-3 -rotate-90" />
            </Button>
          </div>
        )}

        {/* Stage number */}
        <div className="w-8 h-8 rounded-full bg-background/50 flex items-center justify-center shrink-0">
          <span className="text-sm font-bold">{index + 1}</span>
        </div>

        {/* Icon */}
        <Icon className="w-4 h-4 shrink-0" />

        {/* Stage name */}
        {isEditing && !disabled ? (
          <Input
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={handleSave}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
              if (e.key === "Escape") {
                setEditValue(stage);
                setIsEditing(false);
              }
            }}
            className="flex-1 h-8 text-sm bg-background/50"
            autoFocus
          />
        ) : (
          <span 
            className={cn(
              "flex-1 text-sm font-medium truncate",
              !disabled && "cursor-text hover:opacity-70 transition-opacity"
            )}
            onClick={() => !disabled && setIsEditing(true)}
          >
            {stage}
          </span>
        )}

        {/* Remove button */}
        {!disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onRemove}
            className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0"
          >
            <X className="w-3 h-3" />
          </Button>
        )}
      </div>

      {/* Connector arrow */}
      {index < total - 1 && (
        <ArrowRight className="w-5 h-5 text-muted-foreground/50 shrink-0" />
      )}
    </motion.div>
  );
}

export function JourneyStagesInput({
  value = [],
  onChange,
  maxItems = 10,
  className,
  disabled = false,
  defaultStages,
}: JourneyStagesInputProps) {
  const [newStage, setNewStage] = useState("");
  const [showTemplate, setShowTemplate] = useState(value.length === 0);
  const instanceId = useId();

  const template = defaultStages || DEFAULT_JOURNEY_TEMPLATE;

  const handleAdd = useCallback(() => {
    if (newStage.trim() && value.length < maxItems) {
      onChange([...value, newStage.trim()]);
      setNewStage("");
    }
  }, [newStage, value, maxItems, onChange]);

  const handleRemove = useCallback((index: number) => {
    const newValue = value.filter((_, i) => i !== index);
    onChange(newValue);
  }, [value, onChange]);

  const handleEdit = useCallback((index: number, newText: string) => {
    const newValue = [...value];
    newValue[index] = newText;
    onChange(newValue);
  }, [value, onChange]);

  const handleMoveUp = useCallback((index: number) => {
    if (index <= 0) return;
    const newValue = [...value];
    [newValue[index - 1], newValue[index]] = [newValue[index], newValue[index - 1]];
    onChange(newValue);
  }, [value, onChange]);

  const handleMoveDown = useCallback((index: number) => {
    if (index >= value.length - 1) return;
    const newValue = [...value];
    [newValue[index], newValue[index + 1]] = [newValue[index + 1], newValue[index]];
    onChange(newValue);
  }, [value, onChange]);

  const applyTemplate = useCallback(() => {
    onChange(template);
    setShowTemplate(false);
  }, [onChange, template]);

  const resetJourney = useCallback(() => {
    onChange([]);
    setShowTemplate(true);
  }, [onChange]);

  return (
    <div className={cn("space-y-4", className)}>
      {/* Template suggestion */}
      {showTemplate && value.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-xl border border-dashed border-primary/30 bg-primary/5"
        >
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium mb-1">Use um template sugerido</p>
              <p className="text-xs text-muted-foreground mb-3">
                Baseado em jornadas de cliente comuns. Você pode personalizar depois.
              </p>
              <div className="flex flex-wrap gap-2 mb-3">
                {template.map((stage, idx) => (
                  <span 
                    key={idx}
                    className="text-xs px-2 py-1 rounded-full bg-background border"
                  >
                    {idx + 1}. {stage}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <Button 
                  type="button" 
                  size="sm" 
                  onClick={applyTemplate}
                  className="gap-1"
                >
                  <Sparkles className="w-3 h-3" />
                  Usar template
                </Button>
                <Button 
                  type="button" 
                  variant="ghost" 
                  size="sm"
                  onClick={() => setShowTemplate(false)}
                >
                  Criar do zero
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Journey visualization */}
      {value.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">
              Use as setas para reordenar • Clique para editar
            </span>
            {!disabled && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetJourney}
                className="h-7 text-xs gap-1 text-muted-foreground hover:text-destructive"
              >
                <RotateCcw className="w-3 h-3" />
                Limpar
              </Button>
            )}
          </div>
          
          <div className="space-y-2">
            {value.map((stage, index) => (
              <JourneyStageItem
                key={`${instanceId}-${index}`}
                stage={stage}
                index={index}
                total={value.length}
                onRemove={() => handleRemove(index)}
                onEdit={(newValue) => handleEdit(index, newValue)}
                onMoveUp={() => handleMoveUp(index)}
                onMoveDown={() => handleMoveDown(index)}
                canMoveUp={index > 0}
                canMoveDown={index < value.length - 1}
                disabled={disabled}
              />
            ))}
          </div>
        </div>
      )}

      {/* Add new stage */}
      {value.length < maxItems && !disabled && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center gap-2"
        >
          <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">
            {value.length + 1}
          </div>
          <Input
            value={newStage}
            onChange={(e) => setNewStage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="Nova etapa da jornada..."
            className="flex-1 h-9"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleAdd}
            disabled={!newStage.trim()}
            className="h-9 w-9"
          >
            <Plus className="w-4 h-4" />
          </Button>
        </motion.div>
      )}

      {/* Counter */}
      <p className="text-xs text-muted-foreground text-center">
        {value.length} de {maxItems} etapas
      </p>
    </div>
  );
}
