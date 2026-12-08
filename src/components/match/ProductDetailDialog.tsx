import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Button } from "@/components/ui/button";
import {
  Handshake,
  CheckCircle2,
  Loader2,
  Package,
  Tag,
  ExternalLink,
} from "lucide-react";
import { formatBRL } from "@/lib/utils";
import type { BrlMatchProduct, MatchInterestStatus } from "./types";

export interface ProductDetailDialogProps {
  product: BrlMatchProduct | null;
  /** Nome da empresa dona — exibido no botão Match e no título. */
  companyName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Dispara o match (pré-match). Omitido em "Meu Perfil" (sem match).
   * O dialog passa `listingId` igual ao `product.id` pra o caller rastrear
   * que esse match veio de um produto específico.
   */
  onMatch?: (opts?: { listingId?: string | null }) => void;
  matchStatus?: MatchInterestStatus | null;
  isSending?: boolean;
}

/**
 * Pop-up de detalhe do produto. Abre por cima do profile dialog quando o user
 * clica "Saiba mais" num tile. Mostra carrossel das imagens, nome, preço,
 * descrição, link de compra (se houver) e CTA de Match com a empresa dona.
 */
export function ProductDetailDialog({
  product,
  companyName,
  open,
  onOpenChange,
  onMatch,
  matchStatus,
  isSending,
}: ProductDetailDialogProps) {
  const hasMatched =
    matchStatus === "pending" ||
    matchStatus === "contacted" ||
    matchStatus === "mutual";
  const isMutual = matchStatus === "mutual";

  // Normaliza URL externa: aceita só http/https; senão ignora.
  const externalUrl = product?.external_url?.trim();
  const safeExternalUrl =
    externalUrl && /^https?:\/\//i.test(externalUrl) ? externalUrl : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="sr-only">
            {product?.name ?? "Produto"}
          </DialogTitle>
        </DialogHeader>

        {product && (
          <div className="space-y-5">
            {/* Carrossel de imagens (sem botões de nav quando só 1 imagem) */}
            {product.images.length > 0 ? (
              <Carousel className="w-full">
                <CarouselContent>
                  {product.images.map((img) => (
                    <CarouselItem key={img.id}>
                      <div className="aspect-square w-full overflow-hidden rounded-md bg-muted">
                        <img
                          src={img.url}
                          alt={product.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display =
                              "none";
                          }}
                        />
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                {product.images.length > 1 && (
                  <>
                    <CarouselPrevious className="left-2" />
                    <CarouselNext className="right-2" />
                  </>
                )}
              </Carousel>
            ) : (
              <div className="aspect-square w-full rounded-md bg-gradient-to-br from-brl-primary/10 to-brl-primary/5 flex items-center justify-center">
                <Package
                  className="w-16 h-16 text-brl-primary/30"
                  strokeWidth={1.5}
                />
              </div>
            )}

            {/* Info principal */}
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-foreground leading-tight">
                {product.name}
              </h2>
              {product.price != null && (
                <div className="flex items-center gap-1.5 text-base text-brl-primary font-semibold">
                  <Tag className="w-4 h-4" />
                  <span>{formatBRL(product.price)}</span>
                </div>
              )}
              {product.description && (
                <p className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed pt-1">
                  {product.description}
                </p>
              )}
            </div>

            {/* CTAs: comprar + match (quando aplicável) */}
            <div className="space-y-2 pt-2 border-t border-border">
              {safeExternalUrl && (
                <Button
                  asChild
                  size="lg"
                  className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  <a
                    href={safeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Comprar produto
                  </a>
                </Button>
              )}

              {onMatch &&
                (hasMatched ? (
                  <Button
                    type="button"
                    disabled
                    size="lg"
                    className={
                      isMutual
                        ? "w-full gap-2 bg-emerald-600 hover:bg-emerald-600 text-white"
                        : "w-full gap-2 bg-muted text-muted-foreground"
                    }
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isMutual ? "Match Mútuo" : "Match enviado"}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() =>
                      onMatch?.({ listingId: product?.id ?? null })
                    }
                    disabled={isSending}
                    size="lg"
                    className="w-full gap-2 bg-brl-primary hover:bg-brl-primary-hover text-white font-semibold"
                  >
                    {isSending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Handshake className="w-4 h-4" />
                    )}
                    Dar Match com {companyName}
                  </Button>
                ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
