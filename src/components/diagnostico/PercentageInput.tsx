import { useState, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface PercentageInputProps {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  max?: number;
}

export function PercentageInput({
  value,
  onChange,
  placeholder = "0%",
  className,
  disabled = false,
  max = 100,
}: PercentageInputProps) {
  const [displayValue, setDisplayValue] = useState<string>("");

  useEffect(() => {
    if (value !== undefined && value !== null) {
      setDisplayValue(`${value}%`);
    } else {
      setDisplayValue("");
    }
  }, [value]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value.replace(/[^\d.,]/g, "").replace(",", ".");
    
    if (!inputValue) {
      setDisplayValue("");
      onChange(undefined);
      return;
    }
    
    const numericValue = parseFloat(inputValue);
    if (!isNaN(numericValue)) {
      const clampedValue = Math.min(max, Math.max(0, numericValue));
      setDisplayValue(`${clampedValue}%`);
      onChange(clampedValue);
    }
  }, [onChange, max]);

  const handleFocus = useCallback(() => {
    if (value !== undefined) {
      setDisplayValue(value.toString());
    }
  }, [value]);

  const handleBlur = useCallback(() => {
    if (value !== undefined) {
      setDisplayValue(`${value}%`);
    }
  }, [value]);

  return (
    <Input
      type="text"
      inputMode="decimal"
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
