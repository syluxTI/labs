import { Sparkle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMatchBranding } from "@/hooks/match";
import matchLogoWhite from "@/assets/match-logo-white.png";

// Logo do Match com 3 variantes:
//   - light: usado sobre fundo CLARO (texto cinza)
//   - dark:  usado sobre fundo ESCURO (texto branco)
//   - icon:  ícone-asterisco standalone (favicon, avatares, usos compactos)
//
// Fallback: quando o admin ainda não fez upload de nenhum logo customizado,
// renderiza um placeholder com ícone Sparkle (lucide) + texto "MATCH" na cor
// adequada da variante.

export type MatchLogoVariant = "light" | "dark" | "icon";

interface MatchLogoProps {
  variant?: MatchLogoVariant;
  className?: string;
  /** Tamanho fixo em px (altura). Default: 32. Pra icon, vira lado do quadrado. */
  size?: number;
}

export function MatchLogo({ variant = "light", className, size = 32 }: MatchLogoProps) {
  const { data } = useMatchBranding();

  // Pro variant="dark" (barra navy), o asset bundlado é o default da marca.
  // Só um override explícito em `logo_dark_url` substitui — `logo_url` genérico
  // (light) NÃO é usado em fundo escuro pra não vazar logo cinza em barra navy.
  const src =
    variant === "icon"
      ? data?.icon_url
      : variant === "dark"
        ? data?.logo_dark_url ?? matchLogoWhite
        : data?.logo_light_url ?? data?.logo_url;

  if (src) {
    return (
      <img
        src={src}
        alt="Match"
        className={cn("object-contain", className)}
        style={
          variant === "icon"
            ? { width: size, height: size }
            : { height: size, width: "auto" }
        }
      />
    );
  }

  // Fallback: placeholder visual quando não há upload ainda
  if (variant === "icon") {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-md",
          className,
        )}
        style={{
          width: size,
          height: size,
          background: "var(--match-navy)",
          color: "var(--match-white)",
        }}
      >
        <Sparkle className="w-2/3 h-2/3" strokeWidth={2} />
      </div>
    );
  }

  const textColor =
    variant === "dark" ? "var(--match-white)" : "var(--match-grey-medium)";
  return (
    <div className={cn("flex items-center gap-2", className)} style={{ height: size }}>
      <div
        className="flex items-center justify-center rounded-md shrink-0"
        style={{
          width: size,
          height: size,
          background: "var(--match-navy)",
        }}
      >
        <Sparkle className="w-2/3 h-2/3 text-white" strokeWidth={2} />
      </div>
      <span
        className="font-sora font-bold tracking-tight"
        style={{
          fontSize: Math.round(size * 0.6),
          color: textColor,
          letterSpacing: "-0.04em",
        }}
      >
        MATCH
      </span>
    </div>
  );
}
