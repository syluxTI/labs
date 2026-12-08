import { useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface ChipInputProps {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  emptyPlaceholder?: string;
  disabled?: boolean;
  maxItems?: number;
  maxItemLength?: number;
  minItemLength?: number;
  className?: string;
}

export function ChipInput({
  values,
  onChange,
  placeholder = 'Adicionar outro…',
  emptyPlaceholder,
  disabled,
  maxItems = 20,
  maxItemLength = 200,
  minItemLength = 1,
  className = '',
}: ChipInputProps) {
  const [draft, setDraft] = useState('');

  const add = (raw: string) => {
    const v = raw.trim().replace(/,$/, '').trim();
    if (!v) return;
    if (v.length < minItemLength) return;
    if (v.length > maxItemLength) return;
    if (values.length >= maxItems) return;
    if (values.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    onChange([...values, v]);
    setDraft('');
  };

  const remove = (v: string) => onChange(values.filter((x) => x !== v));

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && draft === '' && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div
      className={`flex flex-wrap gap-2 items-center rounded-lg border border-border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-primary ${className}`}
    >
      {values.map((v) => (
        <span
          key={v}
          className="inline-flex items-center gap-1 rounded-full bg-muted text-foreground text-sm font-medium px-2.5 py-1"
        >
          <span className="whitespace-pre-wrap break-words">{v}</span>
          <button
            type="button"
            onClick={() => remove(v)}
            className="hover:text-destructive"
            aria-label={`Remover ${v}`}
            disabled={disabled}
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => draft && add(draft)}
        placeholder={values.length ? placeholder : emptyPlaceholder ?? placeholder}
        disabled={disabled}
        className="flex-1 min-w-[180px] border-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0 h-auto py-0.5 text-sm"
      />
    </div>
  );
}
