import { useState, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Plus, X, GripVertical } from "lucide-react";

interface ListInputProps {
  value: string[] | undefined;
  onChange: (value: string[]) => void;
  maxItems?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  itemLabels?: string[]; // Ex: ["1º", "2º", "3º"]
}

export function ListInput({
  value = [],
  onChange,
  maxItems = 5,
  placeholder = "Digite um item",
  className,
  disabled = false,
  itemLabels,
}: ListInputProps) {
  const [newItem, setNewItem] = useState("");

  const handleAdd = useCallback(() => {
    if (newItem.trim() && value.length < maxItems) {
      onChange([...value, newItem.trim()]);
      setNewItem("");
    }
  }, [newItem, value, maxItems, onChange]);

  const handleRemove = useCallback((index: number) => {
    const newValue = value.filter((_, i) => i !== index);
    onChange(newValue);
  }, [value, onChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAdd();
    }
  }, [handleAdd]);

  const handleItemChange = useCallback((index: number, newText: string) => {
    const newValue = [...value];
    newValue[index] = newText;
    onChange(newValue);
  }, [value, onChange]);

  return (
    <div className={cn("space-y-2", className)}>
      {/* Items existentes */}
      {value.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center text-xs font-medium text-muted-foreground shrink-0">
            {itemLabels?.[index] || `${index + 1}º`}
          </div>
          <Input
            value={item}
            onChange={(e) => handleItemChange(index, e.target.value)}
            disabled={disabled}
            className="flex-1"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => handleRemove(index)}
            disabled={disabled}
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      ))}

      {/* Input para novo item */}
      {value.length < maxItems && (
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-muted/50 border border-dashed border-muted-foreground/30 flex items-center justify-center text-xs font-medium text-muted-foreground shrink-0">
            {itemLabels?.[value.length] || `${value.length + 1}º`}
          </div>
          <Input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            className="flex-1"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleAdd}
            disabled={disabled || !newItem.trim()}
            className="h-8 w-8"
          >
            <Plus className="w-4 h-4" />
          </Button>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {value.length} de {maxItems} itens • Pressione Enter para adicionar
      </p>
    </div>
  );
}
