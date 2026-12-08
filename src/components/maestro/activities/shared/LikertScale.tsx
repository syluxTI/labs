const LABELS = [
  { value: 1, label: 'Não existe', short: '1' },
  { value: 2, label: 'Muito fraco', short: '2' },
  { value: 3, label: 'Parcial', short: '3' },
  { value: 4, label: 'Bom', short: '4' },
  { value: 5, label: 'Excelente', short: '5' },
] as const;

const TONE: Record<number, { bg: string; bar: string }> = {
  1: { bg: 'bg-rose-500 text-white', bar: 'bg-rose-500' },
  2: { bg: 'bg-orange-500 text-white', bar: 'bg-orange-500' },
  3: { bg: 'bg-amber-500 text-white', bar: 'bg-amber-500' },
  4: { bg: 'bg-sky-500 text-white', bar: 'bg-sky-500' },
  5: { bg: 'bg-emerald-500 text-white', bar: 'bg-emerald-500' },
};

interface LikertScaleProps {
  value: number | null;
  onChange: (value: number) => void;
  /** Compact mode: only numeric pills, no labels, no track bar. Fits on the
      right side of an inline question row. */
  compact?: boolean;
}

export function LikertScale({ value, onChange, compact = false }: LikertScaleProps) {
  if (compact) {
    return (
      <div className="flex gap-1">
        {LABELS.map((item) => {
          const selected = value === item.value;
          const tone = TONE[item.value];
          return (
            <button
              key={item.value}
              type="button"
              title={item.label}
              onClick={() => onChange(item.value)}
              className={`w-9 h-9 rounded-md text-sm font-bold transition-all ${
                selected
                  ? `${tone.bg} shadow-sm scale-[1.06]`
                  : 'bg-muted text-foreground/70 hover:bg-muted/70'
              }`}
            >
              {item.short}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex gap-1.5">
        {LABELS.map((item) => {
          const selected = value === item.value;
          const tone = TONE[item.value];
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => onChange(item.value)}
              className={`flex-1 h-9 rounded-md text-xs font-bold transition-all ${
                selected
                  ? `${tone.bg} shadow-sm scale-[1.03]`
                  : 'bg-muted text-foreground/60 hover:bg-muted/70'
              }`}
            >
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>
      {/* Track bar */}
      <div className="relative h-1 rounded-full bg-muted overflow-hidden">
        {value && (
          <div
            className={`absolute inset-y-0 left-0 rounded-full transition-all duration-200 ${TONE[value].bar}`}
            style={{ width: `${(value / 5) * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}
