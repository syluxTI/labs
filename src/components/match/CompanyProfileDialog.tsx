import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useMemo, useState } from "react";
import {
  Handshake,
  Globe,
  Instagram,
  Loader2,
  MessageCircle,
  CheckCircle2,
  XCircle,
  MapPin,
  ArrowUpRight,
  ImageIcon,
  Package,
} from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  buildMatchMessage,
  buildWhatsAppUrl,
} from "@/lib/match-messages";
import { formatBRL } from "@/lib/utils";
import { ProductDetailDialog } from "./ProductDetailDialog";
import { getMatchDisplayName } from "./display-name";
import type {
  BrlMatchProduct,
  MatchInterestStatus,
  BrlMatchProfileWithCompany,
} from "./types";

// ============================================================================
// Conteúdo do perfil — extraído pra ser reusado (Dialog real + preview do CS).
// ============================================================================

export interface CompanyProfileContentProps {
  profile: BrlMatchProfileWithCompany;
  interestStatus?: MatchInterestStatus | null;
  knownContact?: { whatsapp: string | null; email: string | null } | null;
  /** Dispara o match (estado pré-match). Quando undefined ou já matchado, oculta. */
  onMatch?: (opts?: { listingId?: string | null }) => void;
  isSending?: boolean;
  onCancelMatch?: () => void;
  isCancelling?: boolean;
  /** Quando true, desabilita o envio real do WhatsApp (modo preview). */
  previewMode?: boolean;
}

export function CompanyProfileContent({
  profile,
  interestStatus,
  knownContact,
  onMatch,
  isSending,
  onCancelMatch,
  isCancelling,
  previewMode,
}: CompanyProfileContentProps) {
  const { profile: authProfile, company: senderCompany } = useAuthContext();
  const [productDetailOpen, setProductDetailOpen] =
    useState<BrlMatchProduct | null>(null);

  const company = profile.company ?? null;
  const displayName = getMatchDisplayName(profile);
  const website = profile.website || company?.website;
  const instagram = profile.instagram || company?.instagram_handle;

  const hasMatched =
    interestStatus === "pending" ||
    interestStatus === "contacted" ||
    interestStatus === "mutual";
  const isMutual = interestStatus === "mutual";

  const contact = knownContact ?? {
    whatsapp: profile.whatsapp_contact ?? null,
    email: profile.email_contact ?? null,
  };

  // Produto âncora pra mensagem pré-pronta: o primeiro da lista. Se vazio, null.
  const anchorProductName = profile.products[0]?.name ?? null;

  const template = useMemo(() => {
    return buildMatchMessage({
      senderName: authProfile?.full_name ?? null,
      senderCompany: senderCompany?.trading_name || senderCompany?.name || null,
      targetCompany: displayName,
      targetProduct: anchorProductName,
    });
  }, [anchorProductName, authProfile?.full_name, senderCompany, displayName]);

  const sendWhatsApp = () => {
    if (!contact.whatsapp || previewMode) return;
    window.open(
      buildWhatsAppUrl(contact.whatsapp, template.whatsappText),
      "_blank",
      "noopener,noreferrer",
    );
  };

  const hasWhatsApp = !!contact.whatsapp;
  const showTopMatchButton = !hasMatched && !!onMatch;

  return (
    <div className="space-y-5">
      {/* Header: banner full + logo sobreposta à direita + linha nome/CTA */}
      <div id="match-preview-identidade" className="scroll-mt-4">
        <div className="relative -mx-6 -mt-6">
          <div className="aspect-[3/1] w-full overflow-hidden">
            {profile.banner_image_url ? (
              <img
                src={profile.banner_image_url}
                alt={`Banner de ${displayName}`}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brl-primary/10 via-brl-primary/5 to-brl-primary/10">
                <ImageIcon className="w-12 h-12 text-brl-primary/30" strokeWidth={1.5} />
              </div>
            )}
          </div>
          <div className="absolute right-6 -bottom-10 w-24 h-24 rounded-xl overflow-hidden ring-4 ring-background shadow-lg bg-background">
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
                <Handshake className="w-10 h-10 text-white/80" />
              </div>
            )}
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 pt-3 pr-28">
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold leading-tight">{displayName}</h2>
            {company?.segment && (
              <p className="text-sm text-muted-foreground mt-1">{company.segment}</p>
            )}
            {profile.industry && (
              <p className="text-xs text-muted-foreground mt-1">
                Indústria:{" "}
                <span className="font-medium text-foreground/80">
                  {profile.industry.name}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Botão Match imediatamente abaixo do header — mais discoverable que
            ficar no fim. Mostra estados (enviado/mútuo/pré-match) consistente. */}
        <div className="mt-4">
          {showTopMatchButton ? (
            <Button
              type="button"
              onClick={onMatch}
              disabled={isSending || previewMode}
              size="lg"
              className="w-full gap-3 bg-brl-primary hover:bg-brl-primary-hover text-white py-6 text-base font-semibold"
            >
              {isSending ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Handshake className="w-5 h-5" />
              )}
              Dar Match
            </Button>
          ) : hasMatched ? (
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-500 px-1">
              <CheckCircle2 className="w-5 h-5" />
              <p className="font-semibold">
                {isMutual ? "Match Mútuo!" : "Match enviado"}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Anchor pra deep-link "Visualizar perfil" do editor → "Apresentação" */}
      <div id="match-preview-apresentacao" className="scroll-mt-4" />

      {profile.pitch && (
        <p className="text-base text-foreground/90 leading-relaxed border-l-2 border-brl-primary pl-3">
          {profile.pitch}
        </p>
      )}

      {/* Anchor "Produtos / serviços" */}
      <div id="match-preview-produtos" className="scroll-mt-4" />

      {/* Wireframe de produtos — grid 3 colunas dentro de container com borda.
          Cada tile: imagem principal + nome + preço + 2 botões (Saiba mais + Match). */}
      {profile.products.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Produtos / serviços
          </h3>
          <div className="rounded-md border border-border p-3 bg-accent/10">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 max-h-[620px] overflow-y-auto pr-1">
              {profile.products.map((p) => (
                <ProductTile
                  key={p.id}
                  product={p}
                  interestStatus={interestStatus ?? null}
                  isSending={!!isSending}
                  previewMode={previewMode}
                  onDetail={() => setProductDetailOpen(p)}
                  onMatch={onMatch}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {profile.tags.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Categorias
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {profile.tags.map((tag) => (
              <Badge key={tag.id} variant="secondary" className="text-xs">
                {tag.name}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* Anchor "Contato e links" */}
      <div id="match-preview-contato" className="scroll-mt-4" />

      {profile.google_place_url && (
        // Card com mini-mapa embedado + linha de endereço clicável. Todo o
        // bloco abre o Google Maps em nova aba (pointer-events-none no iframe
        // garante que o clique passe pro <a> envolvente em vez de ser
        // capturado pelo iframe).
        <a
          href={previewMode ? undefined : profile.google_place_url}
          target={previewMode ? undefined : "_blank"}
          rel="noreferrer"
          onClick={previewMode ? (e) => e.preventDefault() : undefined}
          className="block rounded-md overflow-hidden border border-border hover:border-brl-primary/50 hover:shadow-sm transition-all group"
          aria-label={`Abrir ${profile.google_place_name || "localização"} no Google Maps`}
        >
          <div className="relative bg-muted h-48">
            <iframe
              src={`https://maps.google.com/maps?q=${encodeURIComponent(
                profile.google_place_address || profile.google_place_name || "",
              )}&output=embed&hl=pt-BR&z=15`}
              title={`Mapa de ${profile.google_place_name || "localização"}`}
              loading="lazy"
              className="w-full h-full border-0 pointer-events-none"
            />
            <div className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded bg-white/95 text-xs font-medium text-brl-primary opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
              Abrir no Google Maps
              <ArrowUpRight className="w-3 h-3" />
            </div>
          </div>
          <div className="flex items-center gap-2 px-3 py-2.5 border-t border-border group-hover:bg-accent/50 transition-colors">
            <MapPin className="w-4 h-4 text-brl-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {profile.google_place_name || "Ver no Google Maps"}
              </p>
              {profile.google_place_address && (
                <p className="text-xs text-muted-foreground truncate">
                  {profile.google_place_address}
                </p>
              )}
            </div>
            <ArrowUpRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </div>
        </a>
      )}

      {(website || instagram) && (
        <div className="flex flex-wrap gap-3 text-sm">
          {website && (
            <a
              href={previewMode ? undefined : (website.startsWith("http") ? website : `https://${website}`)}
              target={previewMode ? undefined : "_blank"}
              rel="noreferrer"
              onClick={previewMode ? (e) => e.preventDefault() : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border hover:bg-accent transition-colors"
            >
              <Globe className="w-4 h-4" />
              {website.replace(/^https?:\/\//, "")}
            </a>
          )}
          {instagram && (
            <a
              href={previewMode ? undefined : `https://instagram.com/${instagram.replace("@", "")}`}
              target={previewMode ? undefined : "_blank"}
              rel="noreferrer"
              onClick={previewMode ? (e) => e.preventDefault() : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border hover:bg-accent transition-colors"
            >
              <Instagram className="w-4 h-4" />
              @{instagram.replace("@", "")}
            </a>
          )}
        </div>
      )}

      {/* Pós-match: CTA WhatsApp + cancelar */}
      {hasMatched && (
        <div className="pt-2 border-t border-border space-y-3">
          <p className="text-sm text-muted-foreground">
            {hasWhatsApp
              ? "Sua mensagem já vai pré-escrita — só clicar enviar:"
              : "Esta empresa ainda não publicou WhatsApp para mensagem direta."}
          </p>
          {hasWhatsApp && (
            <div className="space-y-2">
              <Button
                type="button"
                onClick={sendWhatsApp}
                size="lg"
                className="w-full gap-3 bg-[#25D366] hover:bg-[#1ebe5d] text-white py-7 text-base font-semibold shadow-md shadow-[#25D366]/30 hover:shadow-lg hover:shadow-[#25D366]/40 transition-shadow"
              >
                <MessageCircle className="w-6 h-6" />
                Enviar mensagem no WhatsApp
              </Button>
              <p className="text-[11px] text-muted-foreground text-center pt-1">
                {previewMode
                  ? "Em produção, este botão abre o WhatsApp do cliente com a mensagem pronta."
                  : "Você vai confirmar o envio dentro do seu WhatsApp."}
              </p>
            </div>
          )}
          {onCancelMatch && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancelMatch}
              disabled={isCancelling}
              className="w-full text-muted-foreground hover:text-destructive hover:border-destructive gap-2"
            >
              {isCancelling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              Cancelar match
            </Button>
          )}
        </div>
      )}

      <ProductDetailDialog
        product={productDetailOpen}
        companyName={displayName}
        open={!!productDetailOpen}
        onOpenChange={(next) => {
          if (!next) setProductDetailOpen(null);
        }}
        onMatch={onMatch && !previewMode ? onMatch : undefined}
        matchStatus={interestStatus ?? null}
        isSending={isSending}
      />
    </div>
  );
}

// ============================================================================
// Sub-componente: tile compacto de produto (grid 3 cols) com Saiba mais + Match
// ============================================================================

interface ProductTileProps {
  product: BrlMatchProduct;
  interestStatus: MatchInterestStatus | null;
  isSending: boolean;
  previewMode?: boolean;
  onDetail: () => void;
  onMatch?: (opts?: { listingId?: string | null }) => void;
}

function ProductTile({
  product,
  interestStatus,
  isSending,
  previewMode,
  onDetail,
  onMatch,
}: ProductTileProps) {
  const primaryImage = product.images[0]?.url;
  const hasMatched =
    interestStatus === "pending" ||
    interestStatus === "contacted" ||
    interestStatus === "mutual";
  const isMutual = interestStatus === "mutual";

  return (
    <div className="rounded-md border border-border bg-background overflow-hidden flex flex-col">
      <button
        type="button"
        onClick={onDetail}
        className="block w-full aspect-square bg-muted overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-brl-primary"
        aria-label={`Ver detalhes de ${product.name}`}
      >
        {primaryImage ? (
          <img
            src={primaryImage}
            alt={product.name}
            className="w-full h-full object-cover transition-transform hover:scale-105"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brl-primary/10 to-brl-primary/5">
            <Package
              className="w-6 h-6 text-brl-primary/40"
              strokeWidth={1.5}
            />
          </div>
        )}
      </button>

      <div className="p-2 flex-1 flex flex-col gap-1">
        <p className="text-xs font-medium leading-tight line-clamp-2">
          {product.name}
        </p>
        {product.price != null && (
          <p className="text-[11px] text-brl-primary font-semibold">
            {formatBRL(product.price)}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1 p-2 pt-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onDetail}
          className="h-7 px-1.5 text-[10px] gap-1 border-brl-primary/30 text-brl-primary hover:bg-brl-primary/5 hover:text-brl-primary"
        >
          <ArrowUpRight className="w-3 h-3" />
          Saiba mais
        </Button>
        {onMatch &&
          (hasMatched ? (
            <Button
              type="button"
              disabled
              size="sm"
              className={
                isMutual
                  ? "h-7 px-1.5 text-[10px] gap-1 bg-emerald-600 hover:bg-emerald-600 text-white"
                  : "h-7 px-1.5 text-[10px] gap-1 bg-muted text-muted-foreground"
              }
            >
              <CheckCircle2 className="w-3 h-3" />
              {isMutual ? "Mútuo" : "Enviado"}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={onMatch}
              disabled={isSending || previewMode}
              className="h-7 px-1.5 text-[10px] gap-1 bg-brl-primary hover:bg-brl-primary-hover text-white"
            >
              {isSending ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Handshake className="w-3 h-3" />
              )}
              Match
            </Button>
          ))}
      </div>
    </div>
  );
}

// ============================================================================
// Dialog wrapper — usado no fluxo real (cliente clica "Ver perfil").
// ============================================================================

export interface CompanyProfileDialogProps {
  profile: BrlMatchProfileWithCompany | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Status do interest atual pra essa empresa (null = nunca matchou). */
  interestStatus?: MatchInterestStatus | null;
  /** Contato visível inline quando o user já matchou (e quando acabou de matchar). */
  knownContact?: { whatsapp: string | null; email: string | null } | null;
  /** Dispara o match a partir do dialog (estado pré-match). */
  onMatch?: (opts?: { listingId?: string | null }) => void;
  isSending?: boolean;
  /** Quando user é o remetente de um match já enviado, oferece a opção de cancelar. */
  onCancelMatch?: () => void;
  isCancelling?: boolean;
}

export function CompanyProfileDialog({
  profile,
  open,
  onOpenChange,
  interestStatus,
  knownContact,
  onMatch,
  isSending,
  onCancelMatch,
  isCancelling,
}: CompanyProfileDialogProps) {
  const displayName = getMatchDisplayName(profile);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="sr-only">Perfil de {displayName}</DialogTitle>
        </DialogHeader>

        {profile && (
          <CompanyProfileContent
            profile={profile}
            interestStatus={interestStatus}
            knownContact={knownContact}
            onMatch={onMatch}
            isSending={isSending}
            onCancelMatch={onCancelMatch}
            isCancelling={isCancelling}
          />
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
