import { useState } from "react";
import { Star } from "lucide-react";

interface StarRatingProps {
  /** Nota atual (0 = sem avaliação). */
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
}

/**
 * Componente puro: quem monta decide onde a nota é lida e gravada. O Vanguard
 * usa `useAulaRating`/`useSetAulaRating` (schema vanguard); outros produtos têm
 * o próprio backend.
 */
export function StarRating({ value, onChange, disabled }: StarRatingProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  const displayRating = hovered ?? value;

  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-card px-5 py-4">
      <p className="text-sm font-medium">Você gostou do conteúdo desta aula?</p>
      <div className="flex gap-1" onMouseLeave={() => setHovered(null)}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            className="p-0.5 transition-colors"
            onMouseEnter={() => setHovered(star)}
            onClick={() => onChange(star)}
            disabled={disabled}
          >
            <Star
              className={`w-6 h-6 ${
                star <= displayRating
                  ? "text-yellow-400 fill-yellow-400"
                  : "text-muted-foreground"
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
