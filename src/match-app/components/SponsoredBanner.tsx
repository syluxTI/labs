import { useEffect, useState } from "react";
import { ExternalLink, Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useActiveBanners } from "@/hooks/match/useMatchHome";

/**
 * Espaço patrocinado do Match — banners agendados pelo admin em
 * Configurações › Home cliente (match.banners). Com mais de um, troca sozinho
 * a cada 8 s (e pelos pontinhos). Sem banner ativo, não ocupa espaço.
 */
export function SponsoredBanner({ className }: { className?: string }) {
  const { data: banners = [] } = useActiveBanners();
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (banners.length < 2) return;
    const id = window.setInterval(() => setIdx((i) => (i + 1) % banners.length), 8000);
    return () => window.clearInterval(id);
  }, [banners.length]);

  if (banners.length === 0) return null;
  const banner = banners[idx % banners.length];

  return (
    <section
      aria-label="Espaço patrocinado"
      className={cn(
        "overflow-hidden rounded-[26px] border border-[var(--match-border)] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.05)]",
        className,
      )}
    >
      <div className="flex flex-col sm:flex-row">
        <div className="relative h-40 shrink-0 sm:h-auto sm:w-[38%]">
          {banner.image_url ? (
            <img src={banner.image_url} alt={banner.title} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ background: "linear-gradient(135deg, var(--match-navy) 0%, #3f74c9 100%)" }}
            >
              <Megaphone className="h-10 w-10 text-white/85" strokeWidth={1.6} />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 p-5 sm:p-6">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--match-grey-medium)]">
            Patrocinado
          </span>
          <p className="text-lg font-bold leading-snug text-[var(--match-grey-shadow)]">{banner.title}</p>
          {banner.description ? (
            <p className="line-clamp-2 text-sm text-[var(--match-grey-medium)]">{banner.description}</p>
          ) : null}
          <div className="mt-1 flex items-center justify-between gap-3">
            {banner.cta_url ? (
              <a
                href={banner.cta_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--match-navy)] px-5 text-sm font-semibold text-white hover:opacity-90"
              >
                {banner.cta_label || "Saiba mais"} <ExternalLink className="h-4 w-4" />
              </a>
            ) : banner.cta_label ? (
              <span className="text-sm font-semibold text-[var(--match-navy)]">{banner.cta_label}</span>
            ) : (
              <span />
            )}
            {banners.length > 1 ? (
              <div className="flex gap-1.5">
                {banners.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setIdx(i)}
                    aria-label={`Banner ${i + 1} de ${banners.length}`}
                    aria-current={i === idx % banners.length ? "true" : undefined}
                    className={cn(
                      "h-1.5 rounded-full transition-all",
                      i === idx % banners.length ? "w-5 bg-[var(--match-navy)]" : "w-1.5 bg-[var(--match-border)]",
                    )}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
