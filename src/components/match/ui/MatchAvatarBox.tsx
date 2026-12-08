import { cn } from "@/lib/utils";

// Quadrado com cantos arredondados pra iniciais de empresa.
// Fallback do avatar pra quando não há foto/logo. Usa navy como bg padrão.

interface MatchAvatarBoxProps {
  label: string;
  src?: string | null;
  className?: string;
  size?: number;
}

export function MatchAvatarBox({
  label,
  src,
  className,
  size = 40,
}: MatchAvatarBoxProps) {
  const initials = label
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("") || "?";

  if (src) {
    return (
      <img
        src={src}
        alt={label}
        className={cn("rounded-[14px] object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-[14px] font-sora font-bold tracking-tight",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: "var(--match-navy)",
        color: "var(--match-white)",
        fontSize: Math.round(size * 0.4),
        letterSpacing: "-0.02em",
      }}
    >
      {initials}
    </div>
  );
}
