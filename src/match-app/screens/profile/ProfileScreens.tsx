import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeftRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Circle,
  Contact,
  Download,
  ExternalLink,
  Gift,
  Images,
  LogOut,
  MapPin,
  Package,
  PencilLine,
  Rocket,
  Share2,
  Smartphone,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { useMyInterests } from "@/hooks/match/useMatchInterests";
import { useMyProfileViews } from "@/hooks/match/useMatchHome";
import { useMyReferralInfo } from "@/hooks/match/useMyReferralInfo";
import { getMatchDisplayName } from "@/components/match/display-name";
import { cn } from "@/lib/utils";
import { CompanyAvatar, MenuGroup, MenuItem, PrimaryButton, ScreenHeader, Spinner } from "../../components/ui";
import { useMatchGate } from "../../hooks/useMatchGate";
import { useInstallState } from "../../lib/pwa";
import { formatBRL } from "../../lib/format";
import { BasicsSection, ContactsSection, LocationSection, PhotosSection, PublishSection, SectorsSection } from "./sections";
import { useMyInterestSectors } from "../../hooks/useSetores";
import { useMatchNav } from "../../lib/nav";

/** Compartilha o link de convite (menu nativo do celular, ou copia). */
export async function shareInvite(url: string | null) {
  if (!url) return toast.error("Seu link de convite fica pronto quando o perfil é criado.");
  const text = "Venha fazer negócios com a minha empresa no BRL Match:";
  try {
    if (navigator.share) {
      await navigator.share({ title: "BRL Match", text, url });
      return;
    }
  } catch {
    return; // usuário cancelou
  }
  await navigator.clipboard?.writeText(url);
  toast.success("Link copiado");
}

export function ProfileScreen() {
  const { paths, platform } = useMatchNav();
  const navigate = useNavigate();
  const { company } = useAuthContext();
  const { data: profile, isLoading } = useMyMatchProfile();
  const interests = useMyInterests();
  const views = useMyProfileViews();
  const referral = useMyReferralInfo();
  const { installed } = useInstallState();
  const { matchCompanies, activeCompanyId, selectCompany } = useMatchGate();
  const [switching, setSwitching] = useState(false);

  if (isLoading || !profile) return <Spinner className="h-full items-center" />;

  const name = getMatchDisplayName(profile, company ?? null);
  const received = interests.data?.received.length ?? 0;
  const mutualPartners = new Set(
    [...(interests.data?.received ?? []), ...(interests.data?.sent ?? [])]
      .filter((i) => i.status === "mutual")
      .map((i) => (i.from_company_id === company?.id ? i.to_company_id : i.from_company_id)),
  ).size;
  const closed = [...(interests.data?.received ?? []), ...(interests.data?.sent ?? [])].filter((i) => i.deal_status === "closed");
  const meta = [profile.industry?.name ?? company?.segment, profile.place_ra].filter(Boolean).join(" · ");

  async function signOut() {
    await supabase.auth.signOut().catch(() => {});
    window.location.assign(platform === "web" ? "/login" : "/m/entrar");
  }

  return (
    <div className="min-h-[var(--match-screen-min,100%)] bg-[var(--match-page-bg)] pb-8">
      <div className="bg-white pb-5">
        <div className="relative h-36">
          {profile.banner_image_url ? (
            <img src={profile.banner_image_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full" style={{ background: "linear-gradient(135deg, var(--match-navy), #3f74c9)" }} />
          )}
          <div className="absolute -bottom-11 left-5">
            <CompanyAvatar src={profile.featured_image_url ?? company?.logo_url} name={name} size={88} className="border-4 border-white shadow-md" />
          </div>
          <span
            className={cn(
              "absolute right-3 rounded-full px-2.5 py-1 text-[11px] font-bold shadow",
              profile.is_published ? "bg-emerald-500 text-white" : "bg-amber-400 text-amber-950",
            )}
            style={{ top: "max(12px, env(safe-area-inset-top))" }}
          >
            {profile.is_published ? "Publicado" : "Rascunho"}
          </span>
        </div>
        <div className="px-5 pt-14">
          <h1 className="text-[22px] font-bold text-[var(--match-grey-shadow)]">{name}</h1>
          {meta ? (
            <p className="flex items-center gap-1 text-sm text-[var(--match-grey-medium)]">
              {profile.place_ra ? <MapPin className="h-4 w-4" /> : null}
              {meta}
            </p>
          ) : null}
          {profile.pitch ? <p className="mt-2 text-[15px] leading-snug text-[var(--match-grey-shadow)]">{profile.pitch}</p> : null}

          <div className="mt-4 grid grid-cols-3 rounded-2xl border border-[var(--match-border)] py-3 text-center">
            <Stat value={views.data?.total ?? 0} label="Visualizações" />
            <Stat value={received} label="Matches recebidos" />
            <Stat value={mutualPartners} label="Mútuos" />
          </div>
          {closed.length > 0 ? (
            <p className="mt-2 text-center text-xs font-medium text-emerald-700">
              {closed.length} {closed.length === 1 ? "negócio fechado" : "negócios fechados"} ·{" "}
              {formatBRL(closed.reduce((s, i) => s + (i.deal_amount ?? 0), 0))}
            </p>
          ) : null}

          <div className="mt-4 grid grid-cols-2 gap-2">
            <PrimaryButton variant="outline" onClick={() => navigate(paths.editarPerfil)} className="h-11 text-sm">
              <PencilLine className="h-4 w-4" /> Editar perfil
            </PrimaryButton>
            <PrimaryButton variant="outline" onClick={() => shareInvite(referral.data?.shareUrl ?? null)} className="h-11 text-sm">
              <Share2 className="h-4 w-4" /> Convidar
            </PrimaryButton>
          </div>
        </div>
      </div>

      {!profile.is_published ? (
        <button
          type="button"
          onClick={() => navigate(paths.editarSecao("publicacao"))}
          className="mx-4 mt-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left"
        >
          <Rocket className="h-6 w-6 shrink-0 text-amber-700" />
          <span className="text-[13px] text-amber-900">
            <strong>Seu perfil está em rascunho.</strong> Publique para aparecer no Descobrir das outras empresas.
          </span>
        </button>
      ) : null}

      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between px-5">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">Seus produtos</h2>
          <button type="button" onClick={() => navigate(paths.produtos)} className="text-[13px] font-semibold text-[var(--match-navy)]">
            Gerenciar
          </button>
        </div>
        {profile.products.length === 0 ? (
          <button
            type="button"
            onClick={() => navigate(paths.produto("novo"))}
            className="mx-4 flex w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--match-border)] bg-white py-6 text-sm font-semibold text-[var(--match-navy)]"
          >
            <Package className="h-5 w-5" /> Adicionar o primeiro produto
          </button>
        ) : (
          <div className="grid grid-cols-3 gap-0.5 px-4">
            {profile.products.slice(0, 9).map((p) => (
              <button key={p.id} type="button" onClick={() => navigate(paths.produto(p.id))} className="relative aspect-square overflow-hidden bg-white">
                {p.images[0] ? (
                  <img src={p.images[0].url} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center p-2 text-center text-[11px] font-medium text-[var(--match-grey-medium)]">{p.name}</span>
                )}
                {p.status !== "active" ? <span className="absolute inset-0 bg-white/60" /> : null}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="mt-6 space-y-4">
        <MenuGroup>
          <MenuItem icon={<Gift className="h-5 w-5" />} label="Indicações" hint="Convide empresas e indique parceiros" onClick={() => navigate(paths.indicacoes)} right={<ChevronRight className="h-4 w-4 text-[#b0b4bb]" />} />
          {platform === "web" ? (
            // Push e instalação são do app (/m): no site, um item só leva até ele.
            <MenuItem icon={<Smartphone className="h-5 w-5" />} label="Match no celular" hint="Instale o app e receba avisos de matches e mensagens" onClick={() => navigate(paths.instalar)} right={<ChevronRight className="h-4 w-4 text-[#b0b4bb]" />} />
          ) : (
            <MenuItem icon={<Bell className="h-5 w-5" />} label="Notificações" hint="Avisos de matches e mensagens" onClick={() => navigate(paths.notificacoes)} right={<ChevronRight className="h-4 w-4 text-[#b0b4bb]" />} />
          )}
          {!installed && platform === "pwa" ? (
            <MenuItem icon={<Download className="h-5 w-5" />} label="Instalar o app" hint="Abra o Match direto da tela inicial" onClick={() => navigate(paths.instalar)} right={<ChevronRight className="h-4 w-4 text-[#b0b4bb]" />} />
          ) : null}
          {matchCompanies.length > 1 ? (
            <MenuItem icon={<ArrowLeftRight className="h-5 w-5" />} label="Trocar de empresa" hint={company?.trading_name || company?.name} onClick={() => setSwitching(true)} right={<ChevronRight className="h-4 w-4 text-[#b0b4bb]" />} />
          ) : null}
        </MenuGroup>
        <MenuGroup>
          {platform === "pwa" ? (
            <MenuItem icon={<ExternalLink className="h-5 w-5" />} label="Abrir o Match no computador" hint="Mesma conta, versão completa" onClick={() => window.open("/match", "_blank")} />
          ) : null}
          <MenuItem icon={<LogOut className="h-5 w-5" />} label="Sair" danger onClick={signOut} />
        </MenuGroup>
      </div>

      <Drawer open={switching} onOpenChange={setSwitching} shouldScaleBackground={false}>
        <DrawerContent className="match-theme">
          <div className="px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">
            <DrawerTitle className="mb-3 px-1 text-lg font-bold">Trocar de empresa</DrawerTitle>
            {matchCompanies.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  selectCompany(c.id);
                  setSwitching(false);
                  navigate(paths.descobrir);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left active:bg-black/5"
              >
                <CompanyAvatar src={c.logo_url} name={c.trading_name || c.name} size={40} />
                <span className="flex-1 text-[15px] font-medium">{c.trading_name || c.name}</span>
                {c.id === activeCompanyId ? <CheckCircle2 className="h-5 w-5 text-[var(--match-navy)]" /> : null}
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <p className="text-lg font-bold text-[var(--match-grey-shadow)]">{value}</p>
      <p className="text-[11px] text-[var(--match-grey-medium)]">{label}</p>
    </div>
  );
}

// ── Edição: menu de partes + cada parte ─────────────────────────────────────

const SECTIONS = {
  fotos: { title: "Logo e capa", icon: Images },
  apresentacao: { title: "Nome e apresentação", icon: PencilLine },
  interesses: { title: "Setor e interesses", icon: Target },
  contatos: { title: "Contatos", icon: Contact },
  localizacao: { title: "Localização", icon: MapPin },
  publicacao: { title: "Publicação", icon: Rocket },
} as const;
type SectionKey = keyof typeof SECTIONS;

export function EditProfileScreen() {
  const { paths } = useMatchNav();
  const navigate = useNavigate();
  const { data: profile } = useMyMatchProfile();
  const { data: interestSectors } = useMyInterestSectors();
  if (!profile) return <Spinner className="h-[var(--match-screen-full,100dvh)] items-center" />;

  const done: Record<SectionKey | "produtos", boolean> = {
    fotos: !!profile.featured_image_url,
    apresentacao: !!profile.pitch,
    interesses: !!profile.industry_id && (interestSectors?.length ?? 0) > 0,
    contatos: !!(profile.whatsapp_contact || profile.email_contact),
    localizacao: !!profile.google_place_url,
    produtos: profile.products.length > 0,
    publicacao: profile.is_published,
  };

  const row = (key: SectionKey | "produtos", label: string, Icon: typeof Images, to: string, hint?: string) => (
    <MenuItem
      key={key}
      icon={<Icon className="h-5 w-5" />}
      label={label}
      hint={hint}
      onClick={() => navigate(to)}
      right={done[key] ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5 text-[#c8ccd2]" />}
    />
  );

  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-[var(--match-page-bg)] pb-[max(24px,env(safe-area-inset-bottom))]">
      <ScreenHeader back={paths.perfil} title="Editar perfil" />
      <p className="px-5 pb-3 pt-4 text-sm text-[var(--match-grey-medium)]">
        Perfis completos recebem mais matches. Toque numa parte para editar.
      </p>
      <MenuGroup>
        {row("fotos", SECTIONS.fotos.title, SECTIONS.fotos.icon, paths.editarSecao("fotos"))}
        {row("apresentacao", SECTIONS.apresentacao.title, SECTIONS.apresentacao.icon, paths.editarSecao("apresentacao"))}
        {row("interesses", SECTIONS.interesses.title, SECTIONS.interesses.icon, paths.editarSecao("interesses"))}
        {row("contatos", SECTIONS.contatos.title, SECTIONS.contatos.icon, paths.editarSecao("contatos"))}
        {row("localizacao", SECTIONS.localizacao.title, SECTIONS.localizacao.icon, paths.editarSecao("localizacao"))}
        {row("produtos", "Produtos e serviços", Package, paths.produtos, `${profile.products.length} cadastrado(s)`)}
        {row("publicacao", SECTIONS.publicacao.title, SECTIONS.publicacao.icon, paths.editarSecao("publicacao"), profile.is_published ? "Publicado" : "Rascunho")}
      </MenuGroup>
      <p className="px-6 pt-4 text-xs text-[var(--match-grey-medium)]">
        Categorias e programa são definidos pelo seu consultor BRL.
      </p>
    </div>
  );
}

export function EditSectionScreen() {
  const { paths } = useMatchNav();
  const { section } = useParams<{ section: SectionKey }>();
  const navigate = useNavigate();
  const meta = section ? SECTIONS[section] : null;
  const back = () => {
    toast.success("Perfil atualizado");
    navigate(paths.editarPerfil);
  };
  if (!meta) return null;
  const props = { onDone: back };
  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-white pb-[max(24px,env(safe-area-inset-bottom))]">
      <ScreenHeader back={paths.editarPerfil} title={meta.title} />
      <div className="px-4 pt-4">
        {section === "fotos" ? <PhotosSection {...props} /> : null}
        {section === "apresentacao" ? <BasicsSection {...props} /> : null}
        {section === "interesses" ? <SectorsSection {...props} /> : null}
        {section === "contatos" ? <ContactsSection {...props} /> : null}
        {section === "localizacao" ? <LocationSection {...props} /> : null}
        {section === "publicacao" ? <PublishSection {...props} /> : null}
      </div>
    </div>
  );
}
