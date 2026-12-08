/**
 * BRL-348 — dropdown de autocomplete de @menção. Presentacional: recebe os
 * membros já filtrados e chama onSelect. Posiciona-se acima do input (o pai
 * usa `relative`). Suporta navegação por teclado via `activeIndex`.
 */
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export interface MentionOption {
  id: string;
  name: string;
  avatar_url?: string | null;
}

interface MentionAutocompleteProps {
  options: MentionOption[];
  activeIndex: number;
  onSelect: (option: MentionOption) => void;
  onHover: (index: number) => void;
}

export function MentionAutocomplete({
  options,
  activeIndex,
  onSelect,
  onHover,
}: MentionAutocompleteProps) {
  if (options.length === 0) return null;

  return (
    <div className="absolute bottom-full left-0 mb-2 w-64 max-h-56 overflow-y-auto rounded-xl border border-border bg-popover shadow-lg z-50 py-1">
      {options.map((opt, i) => (
        <button
          key={opt.id}
          type="button"
          // onMouseDown (não onClick) pra não roubar o foco do textarea antes
          // do handler rodar.
          onMouseDown={(e) => {
            e.preventDefault();
            onSelect(opt);
          }}
          onMouseEnter={() => onHover(i)}
          className={cn(
            "w-full flex items-center gap-2 px-2.5 py-1.5 text-left transition-colors",
            i === activeIndex ? "bg-accent" : "hover:bg-accent/60",
          )}
        >
          <Avatar className="h-6 w-6 shrink-0">
            <AvatarImage src={opt.avatar_url || undefined} />
            <AvatarFallback className="text-[10px]">
              {opt.name.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="text-sm truncate">{opt.name}</span>
        </button>
      ))}
    </div>
  );
}
