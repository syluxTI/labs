import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Plus, 
  X, 
  GripVertical, 
  ChevronDown,
  Sparkles,
  RotateCcw
} from "lucide-react";
import { motion, Reorder, useDragControls } from "framer-motion";

interface FunnelStagesInputProps {
  value: string[] | undefined;
  onChange: (value: string[]) => void;
  maxItems?: number;
  className?: string;
  disabled?: boolean;
}

// Template padrão de funil de vendas
const DEFAULT_FUNNEL_TEMPLATE = [
  "Lead",
  "Qualificação", 
  "Proposta",
  "Negociação",
  "Fechamento"
];

interface FunnelStageItemProps {
  stage: string;
  index: number;
  total: number;
  onRemove: () => void;
  onEdit: (newValue: string) => void;
  disabled?: boolean;
}

function FunnelStageItem({ 
  stage, 
  index, 
  total, 
  onRemove, 
  onEdit,
  disabled 
}: FunnelStageItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(stage);
  const dragControls = useDragControls();

  // Calcular largura progressiva para efeito de funil
  const widthPercent = 100 - (index * (40 / Math.max(total - 1, 1)));
  
  // Cores progressivas do funil (do mais frio ao mais quente)
  const getStageColor = (idx: number, tot: number) => {
    const ratio = idx / Math.max(tot - 1, 1);
    if (ratio < 0.25) return "from-brl-primary/20 to-brl-primary/10 border-brl-primary/30";
    if (ratio < 0.5) return "from-brl-primary/15 to-brl-primary/5 border-brl-primary/25";
    if (ratio < 0.75) return "from-[#686868]/15 to-[#686868]/5 border-[#686868]/25";
    return "from-[#686868]/20 to-[#686868]/10 border-[#686868]/30";
  };

  const handleSave = () => {
    if (editValue.trim()) {
      onEdit(editValue.trim());
    } else {
      setEditValue(stage);
    }
    setIsEditing(false);
  };

  return (
    <Reorder.Item
      value={stage}
      dragListener={false}
      dragControls={dragControls}
      className="relative"
    >
      <motion.div
        layout
        className="flex items-center justify-center"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.8 }}
        transition={{ type: "spring", stiffness: 300, damping: 25 }}
      >
        <div 
          className={cn(
            "relative flex items-center gap-2 px-4 py-3 rounded-lg border transition-all",
            "bg-gradient-to-r",
            getStageColor(index, total),
            disabled && "opacity-50"
          )}
          style={{ width: `${widthPercent}%`, minWidth: "200px" }}
        >
          {/* Drag handle */}
          {!disabled && (
            <div 
              className="cursor-grab active:cursor-grabbing touch-none"
              onPointerDown={(e) => dragControls.start(e)}
            >
              <GripVertical className="w-4 h-4 text-muted-foreground" />
            </div>
          )}

          {/* Stage number */}
          <div className="w-6 h-6 rounded-full bg-background/50 flex items-center justify-center text-xs font-bold shrink-0">
            {index + 1}
          </div>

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
              className="flex-1 h-7 text-sm bg-background/50"
              autoFocus
            />
          ) : (
            <span 
              className={cn(
                "flex-1 text-sm font-medium truncate",
                !disabled && "cursor-text hover:text-primary transition-colors"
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

          {/* Connector arrow */}
          {index < total - 1 && (
            <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 z-10">
              <ChevronDown className="w-4 h-4 text-muted-foreground/50" />
            </div>
          )}
        </div>
      </motion.div>
    </Reorder.Item>
  );
}

export function FunnelStagesInput({
  value = [],
  onChange,
  maxItems = 10,
  className,
  disabled = false,
}: FunnelStagesInputProps) {
  const [newStage, setNewStage] = useState("");
  const [showTemplate, setShowTemplate] = useState(value.length === 0);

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

  const handleReorder = useCallback((newOrder: string[]) => {
    onChange(newOrder);
  }, [onChange]);

  const applyTemplate = useCallback(() => {
    onChange(DEFAULT_FUNNEL_TEMPLATE);
    setShowTemplate(false);
  }, [onChange]);

  const resetFunnel = useCallback(() => {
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
                Baseado em funis de vendas comuns. Você pode personalizar depois.
              </p>
              <div className="flex flex-wrap gap-2 mb-3">
                {DEFAULT_FUNNEL_TEMPLATE.map((stage, idx) => (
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

      {/* Funnel visualization */}
      {value.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">
              Arraste para reordenar • Clique para editar
            </span>
            {!disabled && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFunnel}
                className="h-7 text-xs gap-1 text-muted-foreground hover:text-destructive"
              >
                <RotateCcw className="w-3 h-3" />
                Limpar
              </Button>
            )}
          </div>
          
          <Reorder.Group
            axis="y"
            values={value}
            onReorder={handleReorder}
            className="space-y-2"
          >
            {value.map((stage, index) => (
              <FunnelStageItem
                key={stage}
                stage={stage}
                index={index}
                total={value.length}
                onRemove={() => handleRemove(index)}
                onEdit={(newValue) => handleEdit(index, newValue)}
                disabled={disabled}
              />
            ))}
          </Reorder.Group>
        </div>
      )}

      {/* Add new stage */}
      {value.length < maxItems && !disabled && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center gap-2"
        >
          <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">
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
            placeholder="Nova etapa do funil..."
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
