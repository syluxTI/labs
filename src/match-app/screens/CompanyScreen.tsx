import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ChevronLeft,
  Clock,
  Globe,
  Handshake,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMatchProfileByCompany, useMatchProfiles } from "@/hooks/match/useMatchProfiles";
import { useCancelMatch, useMyInterests } from "@/hooks/match/useMatchInterests";
import { useLogProfileView } from "@/hooks/match/useMatchHome";
import { fetchMatchCompanyCards } from "@/hooks/match/match-helpers";
import { getMatchDisplayName } from "@/components/match/display-name";
import type { BrlMatchProduct, BrlMatchProfileWithCompany } from "@/components/match/types";
import { buildMatchMessage, buildWhatsAppUrl } from "@/lib/match-messages";
import { formatBrPhoneDisplay } from "@/lib/br-phone";
import { CompanyAvatar, EmptyState, PrimaryButton, Spinner } from "../components/ui";
import { ProductSheet } from "../components/ProductSheet";
import { useGiveMatch, useOpenChat } from "../hooks/useMatchActions";
import { formatBRL } from "../lib/format";

type Relation = "none" | "sent" | "received" | "mutual";

/** Perfil completo de uma empresa (do deck, busca, matches ou conversa). */
export function CompanyScreen() {
  const { companyId } = useParams<{ companyId: string }>();
  const navigate = useNavigate();
  const { company: myCompany, profile: me } = useAuthContext();
  const published = useMatchProfiles();
  const fromList = published.data?.find((p) => p.company_id === companyId) ?? null;
  // Fora da lista (ex.: perfil em rascunho de quem tem match com a gente).
  const direct = useMatchProfileByCompany(fromList ? null : companyId);
  const companyRow = useQuery({
    enabled: !fromList && !!companyId,
    queryKey: ["match-pwa-company", companyId],
    queryFn: async () => {
      const [card] = await fetchMatchCompanyCards([companyId!]);
      return card ?? null;
    },
  });
  const profile: BrlMatchProfileWithCompany | null =
    fromList ?? (direct.data ? { ...direct.data, company: companyRow.data ?? null } : null);

  const interests = useMyInterests();
  const relation: Relation = useMemo(() => {
    const sent = interests.data?.sent.find((i) => i.to_company_id === companyId);
    const received = interests.data?.received.find((i) => i.from_company_id === companyId);
    if (sent?.status === "mutual" || received?.status === "mutual") return "mutual";
    if (sent) return "sent";
    if (received) return "received";
    return "none";
  }, [interests.data, companyId]);

  const { give, isPending } = useGiveMatch();
  const { openChat, isPending: opening } = useOpenChat();
  const cancel = useCancelMatch();
  const logView = useLogProfileView();
  const [product, setProduct] = useState<BrlMatchProduct | null>(null);

  useEffect(() => {
    if (profile?.id && companyId !== myCompany?.id) logView.mutate({ profileId: profile.id, source: "pwa" });
    // Uma visualização por abertura do perfil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  if (published.isLoading || (!fromList && (direct.isLoading || companyRow.isLoading))) {
    return <Spinner className="h-[var(--match-screen-full,100dvh)] items-center" />;
  }
  if (!profile) {
    return (
      <div className="min-h-[var(--match-screen-min,100dvh)] bg-white pt-[env(safe-area-inset-top)]">
        <button type="button" onClick={() => navigate(-1)} className="p-3" aria-label="Voltar">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <EmptyState icon={<Sparkles className="h-7 w-7" />} title="Empresa não encontrada">
          Este perfil não está mais disponível no BRL Match.
        </EmptyState>
      </div>
    );
  }

  const name = getMatchDisplayName(profile);
  const isMine = profile.company_id === myCompany?.id;
  const target = { companyId: profile.company_id, name, avatar: profile.featured_image_url ?? profile.company?.logo_url ?? null };
  const products = profile.products.filter((p) => p.status === "active" || isMine);
  const meta = [profile.industry?.name ?? profile.company?.segment, profile.place_ra].filter(Boolean).join(" · ");
  const website = profile.website ?? profile.company?.website ?? null;
  const instagram = profile.instagram ?? profile.company?.instagram_handle ?? null;
  const whatsappUrl = profile.whatsapp_contact
    ? buildWhatsAppUrl(
        profile.whatsapp_contact,
        buildMatchMessage({
          senderName: me?.full_name ?? null,
          senderCompany: myCompany?.trading_name || myCompany?.name || null,
          targetCompany: name,
          targetProduct: products[0]?.name ?? null,
        }).whatsappText,
      )
    : null;

  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-white pb-[max(24px,env(safe-area-inset-bottom))]">
      <div className="relative">
        <div className="h-48 w-full">
          {profile.banner_image_url ? (
            <img src={profile.banner_image_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full" style={{ background: "linear-gradient(135deg, var(--match-navy), #3f74c9)" }} />
          )}
        </div>
        <button
          type="button"
          aria-label="Voltar"
          onClick={() => navigate(-1)}
          className="absolute left-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur"
          style={{ top: "max(12px, env(safe-area-inset-top))" }}
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <div className="absolute -bottom-12 left-5">
          <CompanyAvatar src={target.avatar} name={name} size={96} className="border-4 border-white shadow-md" />
        </div>
      </div>

      <div className="px-5 pt-14">
        <h1 className="text-2xl font-bold text-[var(--match-grey-shadow)]">{name}</h1>
        {meta ? (
          <p className="mt-0.5 flex items-center gap-1 text-sm text-[var(--match-grey-medium)]">
            {profile.place_ra ? <MapPin className="h-4 w-4" /> : null}
            {meta}
          </p>
        ) : null}
        {profile.pitch ? <p className="mt-3 text-[15px] leading-snug text-[var(--match-grey-shadow)]">{profile.pitch}</p> : null}
        {profile.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {profile.tags.map((t) => (
              <span key={t.id} className="rounded-full bg-[var(--match-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--match-navy)]">
                {t.name}
              </span>
            ))}
          </div>
        ) : null}

        {!isMine ? (
          <div className="mt-5 space-y-2">
            {relation === "mutual" ? (
              <PrimaryButton onClick={() => openChat(profile.company_id)} loading={opening}>
                <MessageCircle className="h-5 w-5" /> Conversar
              </PrimaryButton>
            ) : relation === "sent" ? (
              <>
                <PrimaryButton variant="outline" disabled>
                  <Clock className="h-5 w-5" /> Match enviado — aguardando resposta
                </PrimaryButton>
                <PrimaryButton
                  variant="ghost"
                  className="h-10 text-sm"
                  loading={cancel.isPending}
                  onClick={() => {
                    if (window.confirm(`Cancelar o match enviado para ${name}?`)) cancel.mutate(profile.company_id);
                  }}
                >
                  Cancelar match
                </PrimaryButton>
              </>
            ) : (
              <PrimaryButton onClick={() => give(target).catch(() => {})} loading={isPending}>
                <Handshake className="h-5 w-5" />
                {relation === "received" ? "Responder com Match" : "Dar Match"}
              </PrimaryButton>
            )}
            {relation === "received" ? (
              <p className="text-center text-xs font-medium text-[#2e9e5e]">Esta empresa já deu match em você!</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-2 gap-2">
          {whatsappUrl && !isMine ? (
            <ContactButton href={whatsappUrl} icon={<Phone className="h-4 w-4" />} label="WhatsApp" detail={formatBrPhoneDisplay(profile.whatsapp_contact)} />
          ) : null}
          {profile.email_contact && !isMine ? (
            <ContactButton href={`mailto:${profile.email_contact}`} icon={<Mail className="h-4 w-4" />} label="E-mail" detail={profile.email_contact} />
          ) : null}
          {website ? (
            <ContactButton
              href={/^https?:\/\//i.test(website) ? website : `https://${website}`}
              icon={<Globe className="h-4 w-4" />}
              label="Site"
              detail={website.replace(/^https?:\/\//, "")}
            />
          ) : null}
          {instagram ? (
            <ContactButton
              href={`https://instagram.com/${instagram.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "")}`}
              icon={<Instagram className="h-4 w-4" />}
              label="Instagram"
              detail={instagram.startsWith("@") ? instagram : `@${instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, "")}`}
            />
          ) : null}
          {profile.google_place_url ? (
            <ContactButton href={profile.google_place_url} icon={<MapPin className="h-4 w-4" />} label="Como chegar" detail={profile.google_place_address ?? "Google Maps"} />
          ) : null}
        </div>
      </div>

      <section className="mt-7">
        <h2 className="px-5 text-[13px] font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">
          Produtos e serviços
        </h2>
        {products.length === 0 ? (
          <p className="px-5 pt-3 text-sm text-[var(--match-grey-medium)]">Nenhum produto cadastrado ainda.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 px-5">
            {products.map((pr) => (
              <button key={pr.id} type="button" onClick={() => setProduct(pr)} className="text-left">
                <div className="aspect-square overflow-hidden rounded-2xl bg-[var(--match-page-bg)]">
                  {pr.images[0] ? <img src={pr.images[0].url} alt="" className="h-full w-full object-cover" loading="lazy" /> : null}
                </div>
                <p className="mt-1.5 truncate text-sm font-semibold text-[var(--match-grey-shadow)]">{pr.name}</p>
                <p className="truncate text-xs text-[var(--match-grey-medium)]">
                  {pr.price != null ? formatBRL(pr.price) : pr.category ?? ""}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      <ProductSheet
        product={product}
        onClose={() => setProduct(null)}
        onMatch={
          isMine
            ? undefined
            : (pr) => {
                give(target, pr.id)
                  .then(() => setProduct(null))
                  .catch(() => {});
              }
        }
        matchDisabledLabel={relation === "sent" ? "Match já enviado" : relation === "mutual" ? "Vocês já deram match" : null}
        matchPending={isPending}
      />
    </div>
  );
}

function ContactButton({ href, icon, label, detail }: { href: string; icon: React.ReactNode; label: string; detail?: string | null }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-[var(--match-border)] px-3 py-2.5 active:bg-black/5"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--match-accent-soft)] text-[var(--match-navy)]">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-[var(--match-grey-shadow)]">{label}</span>
        {detail ? <span className="block truncate text-[11px] text-[var(--match-grey-medium)]">{detail}</span> : null}
      </span>
    </a>
  );
}
