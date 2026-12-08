import { ExternalLink, Handshake } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import type { BrlMatchProduct } from "@/components/match/types";
import { formatBRL } from "../lib/format";
import { PrimaryButton } from "./ui";

/** Detalhe de um produto: fotos (arrasta para o lado), preço, descrição e ações. */
export function ProductSheet({
  product,
  onClose,
  onMatch,
  matchDisabledLabel,
  matchPending,
}: {
  product: BrlMatchProduct | null;
  onClose: () => void;
  /** Ausente = a própria empresa (sem botão de match). */
  onMatch?: (product: BrlMatchProduct) => void;
  /** Quando o match não está disponível (ex.: "Match já enviado"). */
  matchDisabledLabel?: string | null;
  matchPending?: boolean;
}) {
  return (
    <Drawer open={!!product} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent className="match-theme max-h-[92dvh]">
        {product ? (
          <div className="overflow-y-auto pb-[max(16px,env(safe-area-inset-bottom))]">
            {product.images.length > 0 ? (
              <div className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pt-2">
                {product.images.map((img) => (
                  <img
                    key={img.id}
                    src={img.url}
                    alt=""
                    className="aspect-square w-[85%] shrink-0 snap-center rounded-2xl object-cover"
                  />
                ))}
              </div>
            ) : null}
            <div className="space-y-3 px-5 pt-4">
              <div>
                <DrawerTitle className="text-xl font-bold text-[var(--match-grey-shadow)]">{product.name}</DrawerTitle>
                <DrawerDescription className="mt-0.5 text-[13px] text-[var(--match-grey-medium)]">
                  {[product.category, product.price != null ? formatBRL(product.price) : null]
                    .filter(Boolean)
                    .join(" · ") || "Produto ou serviço"}
                </DrawerDescription>
              </div>
              {product.description ? (
                <p className="whitespace-pre-line text-[15px] leading-snug text-[var(--match-grey-shadow)]">
                  {product.description}
                </p>
              ) : null}
              <div className="space-y-2 pt-2">
                {onMatch ? (
                  <PrimaryButton
                    onClick={() => onMatch(product)}
                    disabled={!!matchDisabledLabel}
                    loading={matchPending}
                  >
                    <Handshake className="h-5 w-5" />
                    {matchDisabledLabel ?? "Dar Match neste produto"}
                  </PrimaryButton>
                ) : null}
                {product.external_url && /^https?:\/\//i.test(product.external_url) ? (
                  <a href={product.external_url} target="_blank" rel="noopener noreferrer" className="block">
                    <PrimaryButton variant="outline">
                      <ExternalLink className="h-4 w-4" /> Ver na loja / site
                    </PrimaryButton>
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
