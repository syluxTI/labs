import { cn } from "@/lib/utils";

// Banner editorial pro topo de páginas de perfil/dashboard do Match.
// Gradiente navy → navy-light, texto branco. Usado pra criar identidade
// visual forte sem encher a página inteira de azul.

interface MatchProfileBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  /** Conteúdo opcional à direita do banner (ações, avatar, etc.) */
  trailing?: React.ReactNode;
}

export function MatchProfileBanner({
  title,
  subtitle,
  trailing,
  className,
  ...rest
}: MatchProfileBannerProps) {
  return (
    <div
      className={cn(
        "rounded-2xl px-6 py-5 sm:px-8 sm:py-6 flex items-center justify-between gap-4 flex-wrap",
        className,
      )}
      style={{
        background: "linear-gradient(135deg, var(--match-navy) 0%, var(--match-navy-light) 100%)",
        color: "var(--match-white)",
      }}
      {...rest}
    >
      <div className="flex-1 min-w-0">
        <h1
          className="font-sora font-extrabold leading-tight"
          style={{
            fontSize: "clamp(1.6rem, 3vw, 2.25rem)",
            letterSpacing: "-0.03em",
          }}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="font-sora text-sm sm:text-base mt-1 opacity-90">{subtitle}</p>
        )}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </div>
  );
}
