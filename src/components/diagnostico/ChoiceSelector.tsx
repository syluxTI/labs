import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { OpcaoResposta } from "@/data/diagnosticos";
import { useState, useEffect } from "react";

// Interface para opções vindas do banco (formato inglês)
interface DbOption {
  value: string;
  label: string;
}

// Normalizar opções para sempre ter valor e label
// Suporta: string, { valor, label }, { value, label }
function normalizeOptions(options: (OpcaoResposta | DbOption | string)[]): OpcaoResposta[] {
  return options.map(opt => {
    if (typeof opt === 'string') {
      return { valor: opt, label: opt };
    }
    // Suportar formato do banco { value, label }
    if ('value' in opt && !('valor' in opt)) {
      return { valor: (opt as DbOption).value, label: opt.label };
    }
    return opt as OpcaoResposta;
  });
}

// Detecta se é uma opção "Outro"
function isOutroOption(valor: string): boolean {
  const normalized = valor.toLowerCase().trim();
  return normalized === 'outro' || normalized === 'outros' || normalized === 'other';
}

interface ChoiceSelectorProps {
  options: (OpcaoResposta | string)[];
  value?: string | string[];
  onChange: (value: string | string[]) => void;
  multiple?: boolean;
  disabled?: boolean;
}

// Normalize a stored value — DB may store {value, label} objects instead of plain strings
function normalizeValue(val: any): string | string[] | undefined {
  if (val == null) return undefined;
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(v => (typeof v === 'object' && v && 'value' in v) ? v.value : String(v));
  if (typeof val === 'object' && 'value' in val) return val.value;
  return String(val);
}

export function ChoiceSelector({ options, value: rawValue, onChange, multiple, disabled }: ChoiceSelectorProps) {
  const normalizedOptions = normalizeOptions(options);
  const value = normalizeValue(rawValue);

  // Extrair texto customizado de "Outro: texto"
  const extractOutroText = (val: string | string[] | undefined): string => {
    const values = Array.isArray(val) ? val : val ? [val] : [];
    for (const v of values) {
      if (typeof v === 'string' && v.startsWith('Outro:')) {
        return v.replace('Outro:', '').trim();
      }
    }
    return '';
  };

  const [outroText, setOutroText] = useState(() => extractOutroText(value));
  
  // Verifica se "Outro" está selecionado
  const isOutroSelected = (() => {
    const values = Array.isArray(value) ? value : value ? [value] : [];
    return values.some(v => typeof v === 'string' && (isOutroOption(v) || v.startsWith('Outro:')));
  })();

  // Atualiza outroText quando value muda externamente
  useEffect(() => {
    const extracted = extractOutroText(value);
    if (extracted !== outroText) {
      setOutroText(extracted);
    }
  }, [value]);

  const selectedValues = multiple 
    ? (Array.isArray(value) ? value : value ? [value] : [])
    : (typeof value === 'string' ? [value] : []);

  const handleSelect = (optionValue: string) => {
    if (disabled) return;

    const isOutro = isOutroOption(optionValue);

    if (multiple) {
      // Para múltipla escolha
      const hasOutro = selectedValues.some(v => isOutroOption(v) || v.startsWith('Outro:'));
      
      if (isOutro) {
        // Toggle Outro
        if (hasOutro) {
          const newValues = selectedValues.filter(v => !isOutroOption(v) && !v.startsWith('Outro:'));
          onChange(newValues);
          setOutroText('');
        } else {
          onChange([...selectedValues, optionValue]);
        }
      } else {
        // Toggle opção normal
        const newValues = selectedValues.includes(optionValue)
          ? selectedValues.filter(v => v !== optionValue)
          : [...selectedValues, optionValue];
        onChange(newValues);
      }
    } else {
      // Para escolha única
      if (isOutro) {
        onChange(optionValue);
      } else {
        onChange(optionValue);
        setOutroText('');
      }
    }
  };

  const handleOutroTextChange = (text: string) => {
    setOutroText(text);
    
    // Atualizar o valor com o texto
    const outroValue = text ? `Outro: ${text}` : 'Outro';
    
    if (multiple) {
      const withoutOutro = selectedValues.filter(v => !isOutroOption(v) && !v.startsWith('Outro:'));
      onChange([...withoutOutro, outroValue]);
    } else {
      onChange(outroValue);
    }
  };

  const isOptionSelected = (optionValue: string): boolean => {
    if (isOutroOption(optionValue)) {
      return isOutroSelected;
    }
    return selectedValues.includes(optionValue);
  };

  return (
    <div className="space-y-2">
      {normalizedOptions.map((option, index) => {
        const isSelected = isOptionSelected(option.valor);
        const isOutro = isOutroOption(option.valor);

        return (
          <div key={option.valor}>
            <motion.button
              type="button"
              disabled={disabled}
              onClick={() => handleSelect(option.valor)}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              className={cn(
                "w-full flex items-center gap-3 p-4 rounded-xl text-left transition-all duration-200",
                "border-2 focus:outline-none focus:ring-2 focus:ring-brl-primary/50 focus:ring-offset-2",
                isSelected
                  ? "bg-brl-primary/10 border-brl-primary text-foreground"
                  : "bg-secondary/30 border-border text-muted-foreground hover:border-brl-primary/30 hover:bg-secondary/50",
                disabled && "opacity-50 cursor-not-allowed"
              )}
            >
              <div className={cn(
                "w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all",
                multiple ? "rounded-md" : "rounded-full",
                isSelected
                  ? "bg-brl-primary border-brl-primary"
                  : "border-muted-foreground/30"
              )}>
                {isSelected && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
                  >
                    <Check className="w-4 h-4 text-primary-foreground" />
                  </motion.div>
                )}
              </div>
              <span className={cn(
                "font-medium transition-colors",
                isSelected && "text-foreground"
              )}>
                {option.label}
              </span>
            </motion.button>
            
            {/* Campo de texto para "Outro" */}
            {isOutro && isSelected && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 ml-9"
              >
                <Input
                  type="text"
                  value={outroText}
                  onChange={(e) => handleOutroTextChange(e.target.value)}
                  placeholder="Digite aqui..."
                  disabled={disabled}
                  className="h-10"
                  autoFocus
                />
              </motion.div>
            )}
          </div>
        );
      })}
    </div>
  );
}
