import { useState } from "react";
import { Nota } from "@/contexts/ClientContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { 
  Collapsible, 
  CollapsibleContent, 
  CollapsibleTrigger 
} from "@/components/ui/collapsible";
import { 
  MessageSquare, 
  Plus, 
  ChevronDown,
  Send,
  X
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NotasSectionProps {
  notas: Nota[];
  onAddNota: (texto: string) => void;
}

export function NotasSection({ notas, onAddNota }: NotasSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [newNota, setNewNota] = useState("");

  const handleAdd = () => {
    if (newNota.trim()) {
      onAddNota(newNota.trim());
      setNewNota("");
      setIsAdding(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Add note button */}
      {!isAdding ? (
        <Button 
          variant="outline" 
          size="sm" 
          className="w-full justify-start"
          onClick={() => setIsAdding(true)}
        >
          <Plus className="w-3 h-3 mr-2" />
          Adicionar nota ou aprendizado
        </Button>
      ) : (
        <div className="space-y-2 p-3 rounded-lg border border-primary/30 bg-primary/5">
          <Textarea 
            placeholder="Registre um insight, aprendizado ou observação importante..."
            value={newNota}
            onChange={(e) => setNewNota(e.target.value)}
            className="min-h-[80px] text-sm resize-none"
            maxLength={500}
            autoFocus
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {newNota.length}/500 caracteres
            </span>
            <div className="flex gap-2">
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => {
                  setIsAdding(false);
                  setNewNota("");
                }}
              >
                <X className="w-3 h-3 mr-1" />
                Cancelar
              </Button>
              <Button 
                size="sm"
                onClick={handleAdd}
                disabled={!newNota.trim()}
              >
                <Send className="w-3 h-3 mr-1" />
                Salvar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Notes history */}
      {notas.length > 0 && (
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CollapsibleTrigger asChild>
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full justify-start text-muted-foreground"
            >
              <MessageSquare className="w-3 h-3 mr-2" />
              {notas.length} {notas.length === 1 ? "nota registrada" : "notas registradas"}
              <ChevronDown className={cn(
                "w-3 h-3 ml-auto transition-transform",
                isOpen && "rotate-180"
              )} />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="space-y-2 mt-2">
              {notas.slice().reverse().map((nota, index) => (
                <div 
                  key={index}
                  className="p-3 rounded-lg bg-muted/50 space-y-1"
                >
                  <p className="text-xs text-muted-foreground">{nota.data}</p>
                  <p className="text-sm">{nota.texto}</p>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}
