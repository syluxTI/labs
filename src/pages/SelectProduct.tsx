import { useEffect, useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Lock, ArrowUpRight, ArrowLeftRight, Sparkles, LogOut, Handshake, Wrench, Building2, UserRound } from "lucide-react";
import { useActiveCompany } from "@/hooks/useActiveCompany";
import { hasConfirmedCompanyThisSession } from "@/lib/activeCompany";
import { useCompanyProducts } from "@/hooks/useCompanyProducts";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import vanguardLogo from "@/assets/vanguard-product-logo.png";
import coreLogo from "@/assets/core-product-logo.png";
import maestroLogo from "@/assets/Maestro - pricipal logo preta.png";
import atlasLogo from "@/assets/atlas-logo-2.svg";
import academiaLogo from "@/assets/academia/academia-vertical.png";
import salusLogo from "@/assets/pulso-principal-white-theme.png";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMatchBranding } from "@/hooks/match";
import { useProductVisibility } from "@/hooks/useProductVisibility";
import { useImpersonation } from "@/hooks/useImpersonation";
import { safeSignOut } from "@/lib/safeSignOut";
import brlLabsLogoBranca from "@/assets/brl-labs-logo-branca.png";
import { useNatalAtivo } from "@/components/natal/useNatalAtivo";
import { CeuNoturno } from "@/components/natal/CeuNoturno";
import { EnfeitesProduto } from "@/components/natal/EnfeitesProdutos";
import { BARRA_NATAL, BOTAO_NATAL, CHIP_NATAL, VIDRO_NATAL } from "@/components/natal/tema";
import maestroLogoBranca from "@/assets/maestro-product-logo.png";
import coreLogoBranca from "@/assets/CORE - principal_2.png";
import atlasLogoBranca from "@/assets/atlas-logo-1.png";
import salusLogoBranca from "@/assets/pulso-principal-dark-theme.png";
import academiaLogoBranca from "@/assets/academia/academia-vertical-branca-colorida.png";
import matchLogoBranca from "@/assets/match-logo-white.png";

type ProductAccent = {
  ring: string;
  glow: string;
  bar: string;
  chip: string;
};

type ProductSlug =
  | "vanguard"
  | "maestro"
  | "core"
  | "atlas"
  | "salus"
  | "match"
  | "academia";

const accents: Record<ProductSlug, ProductAccent> = {
  vanguard: {
    ring: "hover:ring-[#93000E]/40 focus-visible:ring-[#93000E]/50",
    glow: "bg-[radial-gradient(circle_at_top,#93000E22,transparent_60%)]",
    bar: "bg-gradient-to-r from-[#93000E] via-[#b8001a] to-[#93000E]",
    chip: "bg-[#93000E]/10 text-[#93000E] border-[#93000E]/20",
  },
  maestro: {
    ring: "hover:ring-[#E63534]/40 focus-visible:ring-[#E63534]/50",
    glow: "bg-[radial-gradient(circle_at_top,#E6353422,transparent_60%)]",
    bar: "bg-[#E63534]",
    chip: "bg-[#E63534]/10 text-[#E63534] border-[#E63534]/20",
  },
  core: {
    ring: "hover:ring-[#E6BE29]/40 focus-visible:ring-[#E6BE29]/50",
    glow: "bg-[radial-gradient(circle_at_top,#E6BE2922,transparent_60%)]",
    bar: "bg-gradient-to-r from-[#E6BE29] via-[#C9A61F] to-[#E6BE29]",
    chip: "bg-[#E6BE29]/15 text-[#8a6f10] border-[#E6BE29]/30",
  },
  atlas: {
    ring: "hover:ring-[#8BBF4A]/40 focus-visible:ring-[#8BBF4A]/50",
    glow: "bg-[radial-gradient(circle_at_top,#8BBF4A22,transparent_60%)]",
    bar: "bg-gradient-to-r from-[#8BBF4A] via-[#75A53A] to-[#8BBF4A]",
    chip: "bg-[#8BBF4A]/15 text-[#4a6b25] border-[#8BBF4A]/30",
  },
  salus: {
    ring: "hover:ring-[#5EC3E6]/40 focus-visible:ring-[#5EC3E6]/50",
    glow: "bg-[radial-gradient(circle_at_top,#5EC3E622,transparent_60%)]",
    bar: "bg-gradient-to-r from-[#5EC3E6] via-[#3BA8CE] to-[#5EC3E6]",
    chip: "bg-[#5EC3E6]/15 text-[#1f6b85] border-[#5EC3E6]/30",
  },
  match: {
    ring: "hover:ring-[#7a000c]/40 focus-visible:ring-[#7a000c]/50",
    glow: "bg-[radial-gradient(circle_at_top,#7a000c22,transparent_60%)]",
    bar: "bg-gradient-to-r from-[#7a000c] via-[#93000E] to-[#7a000c]",
    chip: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400",
  },
  // Verde da marca (#233f26). A parada do meio do gradiente é o mesmo tom mais
  // claro — o verde é escuro demais para a barra ter relevo sem isso.
  academia: {
    ring: "hover:ring-[#233f26]/40 focus-visible:ring-[#233f26]/50",
    glow: "bg-[radial-gradient(circle_at_top,#233f2622,transparent_60%)]",
    bar: "bg-gradient-to-r from-[#233f26] via-[#3d6b43] to-[#233f26]",
    chip: "bg-[#233f26]/10 text-[#233f26] border-[#233f26]/20",
  },
};


interface ProductCardProps {
  slug: ProductSlug;
  logo?: string;
  logoNode?: React.ReactNode;
  name: string;
  tagline: string;
  description: string;
  available: boolean;
  comingSoon?: boolean;
  inDevelopment?: boolean;
  onClick?: () => void;
  delay?: number;
  natal?: boolean;
  logoClassName?: string;
}

function ProductCard({
  slug,
  logo,
  logoNode,
  name,
  tagline,
  description,
  available,
  comingSoon,
  inDevelopment,
  onClick,
  delay = 0,
  natal = false,
  logoClassName,
}: ProductCardProps) {
  const accent = accents[slug];

  return (
    <div className="relative h-full">
    {natal && <EnfeitesProduto slug={slug} />}
    <button
      type="button"
      onClick={available ? onClick : undefined}
      disabled={!available}
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        "group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border text-left",
        natal ? VIDRO_NATAL : "border-border bg-card shadow-[0_1px_0_rgba(0,0,0,0.02),0_8px_24px_-12px_rgba(20,20,30,0.08)]",
        "ring-1 ring-transparent transition-all duration-300 ease-out",
        "animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both",
        available
          ? cn(
              "cursor-pointer hover:-translate-y-0.5",
              natal ? "hover:border-white/30" : "hover:shadow-[0_20px_60px_-20px_rgba(20,20,30,0.25)]",
              accent.ring,
            )
          : "cursor-not-allowed",
      )}
    >
      {/* Top accent bar */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 h-[3px] transition-opacity duration-300",
          accent.bar,
          natal && "hidden",
          available ? "opacity-100" : "opacity-40",
        )}
      />

      {/* Ambient glow */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500",
          accent.glow,
          available && "group-hover:opacity-100",
        )}
      />

      {/* Coming soon badge */}
      {comingSoon && !inDevelopment && (
        <Badge
          variant="outline"
          className={cn(
            "absolute right-4 top-5 z-10 gap-1 border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
            natal ? CHIP_NATAL : accent.chip,
          )}
        >
          <Sparkles className="h-3 w-3" />
          Em breve
        </Badge>
      )}

      {/* In-development badge */}
      {inDevelopment && (
        <Badge
          variant="outline"
          className={cn(
            "absolute right-4 top-5 z-10 gap-1 border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
            natal ? CHIP_NATAL : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
          )}
        >
          <Wrench className="h-3 w-3" />
          Em breve
        </Badge>
      )}

      {/* Locked overlay */}
      {!available && (
        <div className={cn("absolute inset-0 z-[5] flex items-center justify-center", natal ? "bg-[#060d1f]/50 backdrop-blur-md" : "bg-background/60 backdrop-blur-[2px]")}>
          <div className={cn("flex h-12 w-12 items-center justify-center rounded-full border shadow-sm", natal ? "border-white/20 bg-white/10" : "border-border bg-card/90")}>
            <Lock className={cn("h-5 w-5", natal ? "text-white/80" : "text-muted-foreground")} />
          </div>
        </div>
      )}

      {/* Content */}
      <div className="relative flex flex-1 flex-col items-center gap-5 px-6 pb-6 pt-10 text-center md:px-8 md:pb-8 md:pt-12">
        <div className="flex h-20 w-full items-center justify-center md:h-24">
          {logoNode ?? (
            <img
              src={logo}
              alt={name}
              className={cn("h-full w-auto max-w-[180px] object-contain md:max-w-[220px]", logoClassName)}
            />
          )}
        </div>

        <div className="space-y-1.5">
          <h3 className={cn("text-xl font-semibold tracking-tight md:text-2xl", natal ? "text-white" : "text-foreground")}>
            {name}
          </h3>
          <p className={cn("text-[13px] font-medium uppercase tracking-wider", natal ? "text-white/60" : "text-muted-foreground/80")}>
            {tagline}
          </p>
        </div>

        <p className={cn("max-w-[260px] text-sm leading-relaxed", natal ? "text-white/75" : "text-muted-foreground")}>
          {description}
        </p>

        {/* Mantém o rodapé "Acessar plataforma" em todos os cards pra o layout
            não encolher quando um produto fica bloqueado (ex.: produto que a
            empresa ativa não carrega). Em card indisponível ele é só visual: o
            botão está `disabled` e o overlay de cadeado fica por cima — sem
            clique e sem os realces de hover. */}
        <div
          className={cn(
            "mt-auto flex w-full items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors duration-300",
            natal ? "border-white/10 bg-white/10 text-white" : "border-transparent bg-muted/40 text-foreground",
            available && (natal ? "group-hover:border-white/25 group-hover:bg-white/20" : "group-hover:border-border group-hover:bg-muted/70"),
          )}
        >
          <span>Acessar plataforma</span>
          <ArrowUpRight
            className={cn(
              "h-4 w-4 transition-transform duration-300",
              available && "group-hover:-translate-y-0.5 group-hover:translate-x-0.5",
            )}
          />
        </div>
      </div>
    </button>
    </div>
  );
}

// Colunas do grid acompanham a quantidade de cards visíveis — sem isso, um
// produto escondido (ex.: Match desabilitado) deixava uma coluna fantasma
// vazia num grid fixo de 5, parecendo um card invisível. Centralizado via
// mx-auto + max-width proporcional pra nunca sobrar slot.
function gridColsClass(count: number): string {
  switch (Math.min(count, 7)) {
    case 1:
      return "grid-cols-1 max-w-sm";
    case 2:
      return "grid-cols-1 sm:grid-cols-2 max-w-2xl";
    case 3:
      return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-4xl";
    case 4:
      return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 max-w-6xl";
    case 5:
      return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 max-w-7xl";
    // A partir de 6 cards, uma única fileira fica ilegível: quebramos em duas
    // linhas cheias (3+3 e 4+3) em vez de deixar sobra numa fileira de 5.
    case 6:
      return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-6xl";
    default:
      return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 max-w-7xl";
  }
}

export default function SelectProduct() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading, profile, role, user, productAccess: products, hasProduct } = useAuthContext();
  const { hasMaestroAccess, isLoading: maestroLoading } = useMaestroRole();
  const { isImpersonating, exit: exitImpersonation } = useImpersonation();
  const {
    companies: myCompanies,
    activeCompanyId,
    activeCompany,
    isLoading: companiesLoading,
  } = useActiveCompany();
  const { data: companyProducts = [] } = useCompanyProducts(activeCompanyId);
  const [autoRefetched, setAutoRefetched] = useState(false);
  const natal = useNatalAtivo();

  // If a `client` lands here with zero products, the entitlement query likely
  // raced the JWT and cached an empty/anon response. Force one refetch before
  // showing the recovery screen — most cases self-heal silently.
  useEffect(() => {
    if (
      !isLoading &&
      !maestroLoading &&
      role === 'client' &&
      products.length === 0 &&
      !autoRefetched &&
      user?.id
    ) {
      setAutoRefetched(true);
      queryClient.invalidateQueries({ queryKey: ['product-access', user.id] });
    }
  }, [isLoading, maestroLoading, role, products.length, autoRefetched, queryClient, user?.id]);

  // Match branding fetched no top do component (hooks rule). Não bloqueia render
  // — `data` é undefined até carregar; logo custom só aparece quando chegar.
  const { data: matchBranding } = useMatchBranding();
  const { data: visibility } = useProductVisibility();

  // companiesLoading entra aqui por causa do gate de seleção de empresa
  // (BRL-296) logo abaixo: decidir com a lista ainda vazia deixaria o grid
  // piscar antes do redirect pra /selecionar-empresa.
  if (isLoading || maestroLoading || companiesLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="w-[320px] space-y-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const isStaff = role === 'admin' || role === 'director';
  const isConsultorPortal = role === 'consultant' || role === 'cs';

  // Equipe interna (admin/director/consultor/cs) NÃO usa a tela de produtos: o
  // BRL Hub é o home deles e a troca de produto acontece pela topbar do hub.
  // /produtos nunca fica disponível para staff — sempre redireciona ao Hub.
  if (isStaff || isConsultorPortal) {
    return <Navigate to="/hub" replace />;
  }

  // Seleção de empresa obrigatória (BRL-296): quem tem empresa escolhe UMA
  // numa tela dedicada antes de ver o grid — mesmo com uma única empresa. A
  // confirmação vale pela sessão da aba; um novo login limpa (ver Login.tsx).
  if (user?.id && myCompanies.length > 0 && !hasConfirmedCompanyThisSession(user.id)) {
    return <Navigate to="/selecionar-empresa" replace />;
  }

  // O grid é a landing canônica para TODO usuário autenticado com produto —
  // inclusive CORE-only (líderes promovidos), que antes eram redirecionados
  // direto para /core e ficavam sem conseguir abrir /produtos (BRL: bug do
  // usuário core-only sem role vanguard).
  //
  // Zero produtos é um estado LEGÍTIMO (BRL-379): o cliente entra direto no
  // BRLabs sem acesso a produto nenhum. Nesse caso o grid mostra todos os
  // cards bloqueados (cadeado) em vez de uma tela de "sessão expirada" — a
  // ausência de produtos não é mais tratada como erro. O refetch silencioso
  // do effect acima ainda cobre a corrida real do JWT sem trocar de tela.

  const firstName = (profile?.full_name || "").split(" ")[0] || "por aqui";
  // Switch global por produto (admin gerencia em /vanguard/configuracoes).
  // Staff bypassa pra não se trancar fora; cliente fica sem o card.
  const vis = (slug: ProductSlug) =>
    isStaff || (visibility?.[slug]?.is_enabled ?? true);

  const hasVanguard = vis("vanguard") && (isStaff || isConsultorPortal || hasProduct("vanguard"));
  const hasMaestro = vis("maestro") && (isStaff || hasMaestroAccess || hasProduct("maestro"));
  const hasCore = vis("core") && (isStaff || hasProduct("core"));
  const hasAtlas = vis("atlas") && (isStaff || hasProduct("atlas"));
  const hasSalus = vis("salus") && (isStaff || hasProduct("salus"));
  // Equipe interna completa (admin/director/consultant/cs) acessa o Match —
  // espelha o bypass de staff do MatchLayout/useMatchAccess, que usa o
  // isStaff do AuthContext (qualquer role não-client).
  const hasMatch = isStaff || isConsultorPortal || (vis("match") && hasProduct("match"));
  const hasAcademia = vis("academia") && (isStaff || hasProduct("academia"));

  const showVanguard = isStaff || vis("vanguard");
  const showMaestro = isStaff || vis("maestro");
  const showCore = isStaff || vis("core");
  const showAtlas = isStaff || vis("atlas");
  const showSalus = isStaff || vis("salus");
  const showMatch = isStaff || isConsultorPortal || vis("match");
  const showAcademia = isStaff || vis("academia");

  const goToVanguard = () => {
    navigate("/vanguard");
  };

  // Monta apenas os cards visíveis; o grid se ajusta à quantidade real.
  const cards: (ProductCardProps & { key: string })[] = [];

  if (showVanguard) {
    cards.push({
      key: "vanguard",
      slug: "vanguard",
      logo: vanguardLogo,
      logoClassName: natal ? "brightness-[1.75]" : undefined,
      name: "Vanguard",
      tagline: "Consultoria 360°",
      description:
        "Diagnóstico completo e execução assistida para destravar o crescimento da sua empresa.",
      available: hasVanguard,
      onClick: hasVanguard ? goToVanguard : undefined,
    });
  }

  if (showMaestro) {
    cards.push({
      key: "maestro",
      slug: "maestro",
      logo: natal ? maestroLogoBranca : maestroLogo,
      name: "MaestroIA",
      tagline: "Marketing e Vendas com Inteligência",
      description: "Marketing e vendas potencializados por IA aplicada ao seu contexto.",
      available: hasMaestro,
      onClick: hasMaestro ? () => navigate("/maestro") : undefined,
    });
  }

  if (showCore) {
    cards.push({
      key: "core",
      slug: "core",
      logo: natal ? coreLogoBranca : coreLogo,
      name: "Core",
      tagline: "Jornada do Gestor",
      description:
        "Diagnóstico de maturidade que avalia Receita, Operação, Pessoas e Gestão para revelar gargalos e guiar o gestor do travamento à escala.",
      available: hasCore,
      onClick: hasCore ? () => navigate("/core") : undefined,
    });
  }

  if (showAtlas) {
    cards.push({
      key: "atlas",
      slug: "atlas",
      logo: natal ? atlasLogoBranca : atlasLogo,
      name: "Atlas",
      tagline: "Programa de aceleração",
      description:
        "Trilha guiada de aceleração com conteúdo liberado conforme o programa avança.",
      available: hasAtlas,
      comingSoon: !hasAtlas,
      onClick: hasAtlas ? () => navigate("/atlas") : undefined,
    });
  }

  if (showSalus) {
    cards.push({
      key: "salus",
      slug: "salus",
      logo: natal ? salusLogoBranca : salusLogo,
      name: "Pulso",
      tagline: "Programa de aceleração",
      description:
        "Trilha guiada de aceleração com conteúdo liberado conforme o programa avança.",
      available: hasSalus,
      comingSoon: !hasSalus,
      onClick: hasSalus ? () => navigate("/pulso") : undefined,
    });
  }

  if (showMatch) {
    cards.push({
      key: "match",
      slug: "match",
      name: matchBranding?.tagline ? "Match" : "BRL Match",
      tagline: matchBranding?.tagline ?? "Conecta · Impulsiona · Fatura",
      description:
        "Networking, vitrine e indicações entre empresas-membro da comunidade BRL.",
      available: hasMatch,
      logo: natal
        ? matchBranding?.logo_dark_url ?? matchLogoBranca
        : matchBranding?.logo_light_url ?? matchBranding?.logo_url ?? undefined,
      logoNode:
        natal || matchBranding?.logo_light_url || matchBranding?.logo_url ? undefined : (
          <div
            className="flex h-20 w-20 items-center justify-center rounded-2xl shadow-sm md:h-24 md:w-24"
            style={{ background: "#183870" }}
          >
            <Handshake className="h-10 w-10 text-white md:h-12 md:w-12" strokeWidth={2.25} />
          </div>
        ),
      onClick: hasMatch ? () => navigate(isStaff ? "/match/admin" : "/match") : undefined,
    });
  }

  if (showAcademia) {
    cards.push({
      key: "academia",
      slug: "academia",
      name: "Academia Empresarial do Gestor",
      tagline: "Formação em gestão e vendas",
      description:
        "Trilha estruturada de capacitação para quem ainda está montando os processos comerciais e de gestão.",
      available: hasAcademia,
      logo: natal ? academiaLogoBranca : academiaLogo,
      onClick: hasAcademia
        ? () => navigate(isStaff ? "/academia/admin/conteudo" : "/academia")
        : undefined,
    });
  }

  // Exibição escopada por empresa: quando há empresa ativa e o usuário é
  // cliente, a disponibilidade dos cards vem SOMENTE dos produtos da empresa
  // ativa (company_products, via get_company_products). O entitlement per-user
  // (product_access) deixa de pesar na exibição — ele só vale como fallback
  // quando o usuário NÃO tem empresa (cai no caminho sem escopo abaixo, onde
  // available = hasX baseado em product_access). Staff/consultor não escopam
  // (veem tudo por papel). Os guards globais de acesso continuam por usuário
  // (ver migration 20260619140000).
  const scopeToCompany = !!activeCompanyId && !isStaff && !isConsultorPortal;
  // Rota de cada produto (caminho cliente). Necessário porque, escopado por
  // empresa, o available passa a vir de company_products — então o onClick não
  // pode mais depender do hasX (product_access).
  const routeFor: Record<ProductSlug, string> = {
    vanguard: "/vanguard",
    maestro: "/maestro",
    core: "/core",
    atlas: "/atlas",
    salus: "/pulso",
    match: "/match",
    academia: "/academia",
  };
  const displayCards = scopeToCompany
    ? cards.map((c) => {
        // Fase 2 TI-390: get_company_products responde pelos entitlements DA
        // empresa ativa — sem complemento por vínculo do usuário (que vazava
        // o card maestro para empresas sem o produto).
        const avail = companyProducts.includes(c.slug);
        return {
          ...c,
          available: avail,
          comingSoon: avail ? false : c.comingSoon,
          onClick: avail ? () => navigate(routeFor[c.slug]) : undefined,
        };
      })
    : cards;

  const handleSignOut = async () => {
    // While impersonating, "Sair" must return the staff member to their own
    // portal — a raw signOut would clear the client session but leave the
    // impersonation stash behind, stranding the staff session.
    if (isImpersonating) {
      await exitImpersonation();
      return;
    }
    await safeSignOut();
    navigate("/login");
  };

  return (
    <div className={cn("relative flex min-h-screen flex-col overflow-hidden", !natal && "bg-background")}>
      {natal && <CeuNoturno />}
      {/* Ambient background */}
      <div
        aria-hidden
        className={cn("pointer-events-none absolute inset-0 z-0", natal && "hidden")}
      >
        <div className="absolute -top-40 left-1/2 h-[560px] w-[960px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(230,190,41,0.14),transparent_60%)] blur-2xl" />
        <div className="absolute -bottom-32 right-[-10%] h-[420px] w-[620px] rounded-full bg-[radial-gradient(circle,rgba(147,0,14,0.08),transparent_60%)] blur-2xl" />
        <div className="absolute bottom-[-10%] left-[-8%] h-[360px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(230,53,52,0.08),transparent_60%)] blur-2xl" />
      </div>

      {/* Header */}
      <header className={cn("relative z-10 w-full border-b backdrop-blur", natal ? BARRA_NATAL : "border-border/60 bg-background/70")}>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 md:px-8 md:py-5">
          <img
            src={natal ? brlLabsLogoBranca : brlLabsLogo}
            alt="BRL Labs"
            className="h-8 w-auto object-contain md:h-10"
          />
          <div className="flex items-center gap-3 text-sm">
            <div className="hidden items-center gap-3 sm:flex">
              <span className={natal ? "text-white/60" : "text-muted-foreground"}>Logado como</span>
              <span className={cn("font-medium", natal ? "text-white" : "text-foreground")}>
                {profile?.full_name || "Usuário"}
              </span>
            </div>
            {/* Empresa ativa + volta pra seleção (BRL-296): a troca de
                empresa agora acontece na tela dedicada /selecionar-empresa —
                este botão substitui o antigo dropdown inline. */}
            {myCompanies.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/selecionar-empresa")}
                className={cn("gap-1.5", natal && BOTAO_NATAL)}
                aria-label="Trocar de empresa"
              >
                <Building2 className={cn("h-4 w-4 shrink-0", natal ? "text-white/70" : "text-muted-foreground")} />
                <span className="max-w-[160px] truncate md:max-w-[220px]">
                  {activeCompany?.trading_name || activeCompany?.name || "Selecionar empresa"}
                </span>
                <ArrowLeftRight className={cn("h-3.5 w-3.5", natal ? "text-white/70" : "text-muted-foreground")} />
              </Button>
            )}
            {/* Conta global (BRL-202): edita dados pessoais e da empresa do
                dono sem precisar entrar em um produto */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/conta")}
              className={cn("gap-1.5", natal && BOTAO_NATAL)}
            >
              <UserRound className="h-4 w-4" />
              Minha conta
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              className={cn("gap-1.5", natal && BOTAO_NATAL)}
            >
              <LogOut className="h-4 w-4" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 md:px-8 md:py-16">
        <div className="w-full max-w-7xl space-y-10">
          {/* Hero */}
          <div className="space-y-4 text-center">
            <h1 className={cn("text-balance text-3xl font-bold tracking-tight md:text-5xl", natal ? "text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]" : "text-foreground")}>
              Bem-vindo, {firstName}
            </h1>
            <p className={cn("mx-auto max-w-xl text-balance text-base md:text-lg", natal ? "text-white/70" : "text-muted-foreground")}>
               Sua jornada de alta performance começa aqui. <br/> <b>Feliz Natal!🎄</b>
            </p>
          </div>

          {/* Cards — grid dinâmico: colunas acompanham os cards visíveis */}
          <div className={cn("mx-auto grid gap-5 md:gap-6", natal && "gap-y-16 pt-16 md:gap-x-8", gridColsClass(displayCards.length))}>
            {displayCards.map(({ key, ...card }, index) => (
              <ProductCard key={key} {...card} delay={index * 80} natal={natal} />
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className={cn("relative z-10 w-full border-t backdrop-blur", natal ? BARRA_NATAL : "border-border/60 bg-background/70")}>
        <div className={cn("mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-1 px-4 py-4 text-xs md:flex-row md:px-8", natal ? "text-white/60" : "text-muted-foreground")}>
          <span>© {new Date().getFullYear()} BRL Labs. Todos os direitos reservados.</span>
          <span className="hidden md:inline-flex">Feito com cuidado para líderes de verdade.</span>
        </div>
      </footer>
    </div>
  );
}
