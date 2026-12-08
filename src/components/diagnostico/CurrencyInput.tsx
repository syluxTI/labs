import { useState, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface CurrencyInputProps {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

// Formata número para moeda brasileira
function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

// Remove formatação e retorna número
function parseCurrency(value: string): number | undefined {
  const cleaned = value.replace(/[^\d]/g, "");
  if (!cleaned) return undefined;
  return parseInt(cleaned, 10);
}

export function CurrencyInput({
  value,
  onChange,
  placeholder = "R$ 0",
  className,
  disabled = false,
}: CurrencyInputProps) {
  const [displayValue, setDisplayValue] = useState<string>("");

  // Sincroniza valor externo com display
  useEffect(() => {
    if (value !== undefined && value !== null) {
      setDisplayValue(formatCurrency(value));
    } else {
      setDisplayValue("");
    }
  }, [value]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value;
    const numericValue = parseCurrency(inputValue);
    
    if (numericValue !== undefined) {
      setDisplayValue(formatCurrency(numericValue));
      onChange(numericValue);
    } else {
      setDisplayValue("");
      onChange(undefined);
    }
  }, [onChange]);

  const handleFocus = useCallback(() => {
    // Ao focar, mostra só os números para facilitar edição
    if (value !== undefined) {
      setDisplayValue(value.toString());
    }
  }, [value]);

  const handleBlur = useCallback(() => {
    // Ao sair, formata novamente
    if (value !== undefined) {
      setDisplayValue(formatCurrency(value));
    }
  }, [value]);

  return (
    <div className="relative">
      <Input
        type="text"
        inputMode="numeric"
        value={displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          "text-lg font-medium",
          value && "text-primary",
          className
        )}
      />
      {value !== undefined && value > 0 && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          {value >= 1000000 
            ? `${(value / 1000000).toFixed(1).replace('.0', '')} milhões`
            : value >= 1000 
              ? `${(value / 1000).toFixed(0)} mil`
              : ""}
        </div>
      )}
    </div>
  );
}
