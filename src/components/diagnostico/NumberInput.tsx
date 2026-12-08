import { useState, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface NumberInputProps {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  suffix?: string;
  formatThousands?: boolean;
}

function formatNumber(value: number, formatThousands: boolean): string {
  if (formatThousands) {
    return new Intl.NumberFormat("pt-BR").format(value);
  }
  return value.toString();
}

export function NumberInput({
  value,
  onChange,
  placeholder = "0",
  className,
  disabled = false,
  suffix,
  formatThousands = true,
}: NumberInputProps) {
  const [displayValue, setDisplayValue] = useState<string>("");

  useEffect(() => {
    if (value !== undefined && value !== null) {
      const formatted = formatNumber(value, formatThousands);
      setDisplayValue(suffix ? `${formatted} ${suffix}` : formatted);
    } else {
      setDisplayValue("");
    }
  }, [value, suffix, formatThousands]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value.replace(/[^\d]/g, "");
    
    if (!inputValue) {
      setDisplayValue("");
      onChange(undefined);
      return;
    }
    
    const numericValue = parseInt(inputValue, 10);
    if (!isNaN(numericValue)) {
      setDisplayValue(formatNumber(numericValue, formatThousands));
      onChange(numericValue);
    }
  }, [onChange, formatThousands]);

  const handleFocus = useCallback(() => {
    if (value !== undefined) {
      setDisplayValue(value.toString());
    }
  }, [value]);

  const handleBlur = useCallback(() => {
    if (value !== undefined) {
      const formatted = formatNumber(value, formatThousands);
      setDisplayValue(suffix ? `${formatted} ${suffix}` : formatted);
    }
  }, [value, suffix, formatThousands]);

  return (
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
  );
}
