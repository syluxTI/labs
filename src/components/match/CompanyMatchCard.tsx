import { Handshake, CheckCircle2, Loader2, MapPin, MessageCircle, Mail, ImageIcon, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatBRL } from "@/lib/utils";
import { getMatchDisplayName } from "./display-name";
import type { BrlMatchProfileWithCompany, MatchInterestStatus } from "./types";

const MAX_PRODUCTS_IN_CARD = 3;

export interface CompanyMatchCardProps {
  profile: BrlMatchProfileWithCompany;
  /** Status of the interest the current user has already sent to this company, if any. */
  interestStatus?: MatchInterestStatus | null;
  /** True if the current user belongs to this company (their own card — no action button). */
  isOwn?: boolean;
  /** Dispara o match direto ao clicar no botão "Match". */
  onMatch?: () => void;
  /** Abre o dialog com detalhes completos + ações pós-match. */
  onOpenProfile?: () => void;
  /** Loading do botão de match. */
  isSending?: boolean;
}

export function CompanyMatchCard({
  profile,
  interestStatus,
  isOwn,
  onMatch,
  onOpenProfile,
  isSending,
}: CompanyMatchCardProps) {
  const company = profile.company;
  const displayName = getMatchDisplayName(profile);

  const hasMatched =
    interestStatus === "pending" ||
    interestStatus === "contacted" ||
    interestStatus === "mutual";
  const isMutual = interestStatus === "mutual";

  const regionLabel = profile.place_ra;
  const visibleProducts = profile.products.slice(0, MAX_PRODUCTS_IN_CARD);
  const remainingProducts = Math.max(
    profile.products.length - MAX_PRODUCTS_IN_CARD,
    0,
  );

  return (
    <Card className="h-full flex flex-col overflow-hidden group shadow-sm hover:shadow-lg transition-all duration-200 border-border relative animate-fade-in">
      {/* Banner clicável (área inteira do card pro user explorar) — ocupa ~1/3
          do card. Fallback é um gradient suave. */}
      <button
        type="button"
        onClick={isOwn ? undefined : onOpenProfile}
        disabled={isOwn || !onOpenProfile}
        aria-label={isOwn ? displayName : `Ver perfil de ${displayName}`}
        className="relative w-full block focus:outline-none focus-visible:ring-2 focus-visible:ring-brl-primary focus-visible:ring-offset-2 disabled:cursor-default cursor-pointer"
      >
        <div className="aspect-[3/1] w-full overflow-hidden">
          {profile.banner_image_url ? (
            <img
              src={profile.banner_image_url}
              alt={`Banner de ${displayName}`}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brl-primary/10 via-brl-primary/5 to-brl-primary/10">
              <ImageIcon className="w-10 h-10 text-brl-primary/30" strokeWidth={1.5} />
            </div>
          )}
        </div>

        {/* Chip "Sua empresa" no canto sup. esquerdo do banner */}
        {isOwn && (
          <div className="absolute top-3 left-3">
            <Badge className="bg-white text-brl-primary border border-brl-primary/30 hover:bg-white shadow-sm">
              Sua empresa
            </Badge>
          </div>
        )}

        {/* Logo: quadrado pequeno sobreposto ao banner no canto direito, com
            ring de destaque pra separar visualmente do banner. */}
        <div className="absolute right-3 -bottom-7 w-16 h-16 rounded-lg overflow-hidden ring-4 ring-background shadow-md bg-background">
          {profile.featured_image_url ? (
            <img
              src={profile.featured_image_url}
              alt={`Logo de ${displayName}`}
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-brl-primary to-brl-primary-hover">
              <Handshake className="w-6 h-6 text-white/80" strokeWidth={2} />
            </div>
          )}
        </div>
      </button>

      {/* pt-9 reserva espaço pra metade da logo que sobe pra dentro do corpo */}
      <CardContent className="p-5 pt-9 flex flex-col flex-1 gap-3">
        <div>
          <h3 className="text-lg font-semibold text-foreground leading-tight line-clamp-1">
            {displayName}
          </h3>
          {profile.industry && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">
              {profile.industry.name}
            </p>
          )}
          {regionLabel && (
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground truncate mt-0.5">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{regionLabel}</span>
            </p>
          )}
        </div>

        {profile.pitch && (
          <p className="text-sm text-foreground/90 line-clamp-2 leading-snug">
            {profile.pitch}
          </p>
        )}

        {profile.looking_for && (
          <div className="rounded-md bg-accent/30 border border-accent/40 px-2.5 py-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Procura
            </p>
            <p className="text-xs text-foreground/85 line-clamp-2 leading-snug mt-0.5">
              {profile.looking_for}
            </p>
          </div>
        )}

        {visibleProducts.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="grid grid-cols-3 gap-1.5">
              {visibleProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={onOpenProfile}
                  className="text-left rounded-md border border-border overflow-hidden hover:border-brl-primary/50 hover:shadow-sm transition-all"
                >
                  <div className="aspect-square bg-muted overflow-hidden">
                    {p.images[0]?.url ? (
                      <img
                        src={p.images[0].url}
                        alt={p.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brl-primary/10 to-brl-primary/5">
                        <Package className="w-5 h-5 text-brl-primary/40" strokeWidth={1.5} />
                      </div>
                    )}
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <p className="text-[11px] font-medium leading-tight line-clamp-1">
                      {p.name}
                    </p>
                    {p.price != null && (
                      <p className="text-[10px] text-brl-primary font-semibold leading-tight line-clamp-1">
                        {formatBRL(p.price)}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
            {remainingProducts > 0 && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="text-xs text-brl-primary hover:underline"
              >
                +{remainingProducts} {remainingProducts === 1 ? "produto" : "produtos"}
              </button>
            )}
          </div>
        )}

        {(profile.whatsapp_contact || profile.email_contact) && (
          <div className="flex flex-col gap-1.5 text-xs text-muted-foreground border-t border-border pt-3">
            {profile.whatsapp_contact && (
              <a
                href={`https://wa.me/${profile.whatsapp_contact.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 hover:text-foreground transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0 text-brl-primary" />
                <span className="truncate">{profile.whatsapp_contact}</span>
              </a>
            )}
            {profile.email_contact && (
              <a
                href={`mailto:${profile.email_contact}`}
                className="flex items-center gap-1.5 hover:text-foreground transition-colors"
              >
                <Mail className="w-3.5 h-3.5 shrink-0 text-brl-primary" />
                <span className="truncate">{profile.email_contact}</span>
              </a>
            )}
          </div>
        )}

        {/* Rodapé com 2 botões — pré e pós match, sem rodapé se for própria empresa */}
        {!isOwn && (
          <div className="mt-auto pt-3 border-t border-border flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onOpenProfile}
              className="flex-1 text-sm"
            >
              Ver perfil
            </Button>
            {hasMatched ? (
              <Button
                type="button"
                disabled
                className={cn(
                  "flex-1 gap-1.5 text-sm",
                  isMutual
                    ? "bg-emerald-600 hover:bg-emerald-600 text-white"
                    : "bg-muted text-muted-foreground hover:bg-muted",
                )}
              >
                <CheckCircle2 className="w-4 h-4" />
                {isMutual ? "Mútuo" : "Match enviado"}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={onMatch}
                disabled={isSending}
                className="flex-1 gap-1.5 text-sm bg-brl-primary hover:bg-brl-primary-hover text-white"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Handshake className="w-4 h-4" />
                )}
                Match
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
