import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { 
  ChevronDown, 
  ChevronUp,
  Wrench,
  Check,
  BarChart3,
  Users,
  DollarSign,
  Settings,
  Megaphone,
  Truck,
  Building2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface ToolsByArea {
  [area: string]: string;
}

interface ToolsByAreaInputProps {
  value: ToolsByArea | undefined;
  onChange: (value: ToolsByArea) => void;
  areas?: string[];
  className?: string;
  disabled?: boolean;
}

const AREA_ICONS: Record<string, any> = {
  "Comercial": BarChart3,
  "Atendimento": Users,
  "Operação/Produção": Settings,
  "Financeiro": DollarSign,
  "Administrativo": Building2,
  "Marketing": Megaphone,
  "Logística": Truck,
};

const AREA_COLORS: Record<string, string> = {
  "Comercial": "border-brl-primary/30 bg-brl-primary/5",
  "Atendimento": "border-brl-primary/20 bg-brl-primary/[0.03]",
  "Operação/Produção": "border-[#686868]/30 bg-[#686868]/5",
  "Financeiro": "border-[#686868]/20 bg-[#686868]/[0.03]",
  "Administrativo": "border-brl-primary/15 bg-brl-primary/[0.02]",
  "Marketing": "border-brl-primary/25 bg-brl-primary/5",
  "Logística": "border-[#686868]/25 bg-[#686868]/[0.03]",
};

const DEFAULT_AREAS = [
  "Comercial",
  "Atendimento", 
  "Operação/Produção",
  "Financeiro",
  "Administrativo",
  "Marketing",
  "Logística"
];

const TOOL_SUGGESTIONS: Record<string, string[]> = {
  "Comercial": ["HubSpot", "Pipedrive", "RD Station CRM", "Salesforce", "Ploomes"],
  "Atendimento": ["Zendesk", "Freshdesk", "Intercom", "WhatsApp Business", "Movidesk"],
  "Operação/Produção": ["Monday.com", "Asana", "Trello", "ClickUp", "Notion"],
  "Financeiro": ["Conta Azul", "Omie", "Nibo", "QuickBooks", "Bling"],
  "Administrativo": ["Google Workspace", "Microsoft 365", "Notion", "Slack", "Discord"],
  "Marketing": ["RD Station", "Mailchimp", "HubSpot", "Meta Business Suite", "Google Analytics"],
  "Logística": ["Melhor Envio", "Bling", "Tiny ERP", "Frenet", "Loggi"],
};

interface AreaToolCardProps {
  area: string;
  tools: string;
  onChange: (tools: string) => void;
  disabled?: boolean;
}

function AreaToolCard({ area, tools, onChange, disabled }: AreaToolCardProps) {
  const [isExpanded, setIsExpanded] = useState(!tools);
  const Icon = AREA_ICONS[area] || Wrench;
  const colorClass = AREA_COLORS[area] || "border-gray-500/30 bg-gray-500/5";
  const suggestions = TOOL_SUGGESTIONS[area] || [];

  const isFilled = tools.trim().length > 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "rounded-xl border overflow-hidden transition-all",
        colorClass,
        isFilled && "ring-1 ring-[#686868]/30"
      )}
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        disabled={disabled}
        className="w-full flex items-center gap-3 p-3 text-left hover:bg-background/5 transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-background/30 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-sm">{area}</h4>
          {isFilled && !isExpanded && (
            <p className="text-xs text-muted-foreground truncate">{tools}</p>
          )}
        </div>
        {isFilled && (
          <div className="w-5 h-5 rounded-full bg-[#686868]/20 flex items-center justify-center shrink-0">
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
            <div className="p-3 pt-0 space-y-2">
              <Input
                value={tools}
                onChange={(e) => onChange(e.target.value)}
                placeholder={`Ex: ${suggestions.slice(0, 2).join(", ")}...`}
                disabled={disabled}
                className="h-9 bg-background/50 text-sm"
              />
              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {suggestions.slice(0, 4).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        const current = tools.trim();
                        if (current) {
                          onChange(`${current}, ${suggestion}`);
                        } else {
                          onChange(suggestion);
                        }
                      }}
                      disabled={disabled}
                      className="text-xs px-2 py-0.5 rounded-full bg-background/50 border border-border hover:bg-primary/10 hover:border-primary/30 transition-colors"
                    >
                      + {suggestion}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function ToolsByAreaInput({
  value = {},
  onChange,
  areas,
  className,
  disabled = false,
}: ToolsByAreaInputProps) {
  const areaList = areas || DEFAULT_AREAS;

  // Inicializar com áreas vazias
  useEffect(() => {
    const initialValue: ToolsByArea = {};
    let hasChanges = false;
    
    areaList.forEach(area => {
      if (value[area] === undefined) {
        initialValue[area] = "";
        hasChanges = true;
      } else {
        initialValue[area] = value[area];
      }
    });
    
    if (hasChanges) {
      onChange({ ...value, ...initialValue });
    }
  }, [areaList, value, onChange]);

  const handleAreaChange = useCallback((area: string, tools: string) => {
    onChange({ ...value, [area]: tools });
  }, [value, onChange]);

  const filledCount = areaList.filter(area => value[area]?.trim()).length;

  return (
    <div className={cn("space-y-3", className)}>
      {/* Progress */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          Ferramentas principais por área
        </span>
        <span className={cn(
          "font-medium text-xs",
          filledCount === areaList.length ? "text-muted-foreground" : "text-muted-foreground"
        )}>
          {filledCount}/{areaList.length} preenchidas
        </span>
      </div>

      {/* Area cards */}
      <div className="grid gap-2">
        {areaList.map(area => (
          <AreaToolCard
            key={area}
            area={area}
            tools={value[area] || ""}
            onChange={(tools) => handleAreaChange(area, tools)}
            disabled={disabled}
          />
        ))}
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Clique em cada área para informar as ferramentas utilizadas
      </p>
    </div>
  );
}
