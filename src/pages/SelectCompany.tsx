import { Navigate, useNavigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { useActiveCompany } from "@/hooks/useActiveCompany";
import { useProductsByCompany } from "@/hooks/useProductsByCompany";
import { useProductVisibility } from "@/hooks/useProductVisibility";
import { markCompanyConfirmed } from "@/lib/activeCompany";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { AddCompanyDialog } from "@/components/shared/AddCompanyDialog";
import { NoCompanyDialog } from "@/components/shared/NoCompanyDialog";
import { ArrowUpRight, Building2, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useImpersonation } from "@/hooks/useImpersonation";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import type { UserCompany } from "@/hooks/useUserCompanies";
import { safeSignOut } from "@/lib/safeSignOut";
import brlLabsLogoBranca from "@/assets/brl-labs-logo-branca.png";
import { useNatalAtivo } from "@/components/natal/useNatalAtivo";
import { CeuNoturno } from "@/components/natal/CeuNoturno";
import { CenarioNatal } from "@/components/natal/CenarioNatal";
import { BARRA_NATAL, BOTAO_NATAL, CHIP_NATAL, VIDRO_NATAL } from "@/components/natal/tema";

// ── Tela de seleção de empresa (BRL-296) ────────────────────────────────────
// Landing obrigatória entre o login e /produtos: o usuário escolhe em qual
// empresa vai trabalhar ANTES de ver o grid de produtos — mesmo quando só tem
// uma empresa (clique de confirmação). A escolha alimenta a empresa ativa
// global (useActiveCompany, localStorage) e a confirmação vale pela sessão da
// aba (sessionStorage) — ver gate em SelectProduct e helpers em
// src/lib/activeCompany.ts.

function formatCNPJ(cnpj: string): string {
  const n = cnpj.replace(/\D/g, "");
  if (n.length !== 14) return cnpj;
  return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

// Nome de exibição por slug — mesma nomenclatura dos cards de /produtos.
// Slug desconhecido cai no próprio slug capitalizado, pra um produto novo no
// backend nunca sumir do card.
const PRODUCT_LABELS: Record<string, string> = {
  vanguard: "Vanguard",
  maestro: "MaestroIA",
  core: "Core",
  atlas: "Atlas",
  salus: "Pulso",
  match: "BRL Match",
};

const PRODUCT_ORDER = ["vanguard", "maestro", "core", "atlas", "salus", "match"];

// Chip com a cor de marca de cada produto — mesma paleta dos accents dos
// cards de /produtos (Match usa o azul-marinho da marca, não o chip âmbar de
// "Em breve"). Slug desconhecido cai no cinza neutro.
const PRODUCT_CHIP_CLASSES: Record<string, string> = {
  vanguard: "border-[#93000E]/20 bg-[#93000E]/10 text-[#93000E]",
  maestro: "border-[#E63534]/20 bg-[#E63534]/10 text-[#E63534]",
  core: "border-[#E6BE29]/30 bg-[#E6BE29]/15 text-[#8a6f10]",
  atlas: "border-[#8BBF4A]/30 bg-[#8BBF4A]/15 text-[#4a6b25]",
  salus: "border-[#5EC3E6]/30 bg-[#5EC3E6]/15 text-[#1f6b85]",
  match: "border-[#183870]/25 bg-[#183870]/10 text-[#183870]",
};

const FALLBACK_CHIP_CLASSES = "border-border bg-muted/50 text-muted-foreground";

function productLabel(slug: string): string {
  return PRODUCT_LABELS[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1);
}

function CompanyCard({
  company,
  products,
  onPick,
  delay = 0,
  natal = false,
}: {
  company: UserCompany;
  products: string[];
  onPick: () => void;
  delay?: number;
  natal?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-2xl border text-left",
        natal ? VIDRO_NATAL : "border-border bg-card shadow-[0_1px_0_rgba(0,0,0,0.02),0_8px_24px_-12px_rgba(20,20,30,0.08)]",
        "ring-1 ring-transparent transition-all duration-300 ease-out cursor-pointer",
        natal ? "hover:-translate-y-0.5 hover:border-white/30" : "hover:-translate-y-0.5 hover:shadow-[0_20px_60px_-20px_rgba(20,20,30,0.25)]",
        "hover:ring-[#E6BE29]/40 focus-visible:ring-[#E6BE29]/50 outline-none",
        "animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both",
      )}
    >
      <div className={cn("absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#E6BE29] via-[#C9A61F] to-[#E6BE29]", natal && "hidden")} />
      <div className="flex items-center gap-4 px-6 py-6">
        <div className={cn("flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border", natal ? "border-white/20 bg-white/90" : "border-border bg-muted/50")}>
          {company.logo_url ? (
            <img
              src={company.logo_url}
              alt={company.trading_name || company.name}
              className="h-full w-full object-contain"
            />
          ) : (
            <Building2 className={cn("h-6 w-6", natal ? "text-[#1c3263]" : "text-muted-foreground")} />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className={cn("truncate text-base font-semibold", natal ? "text-white" : "text-foreground")}>
            {company.trading_name || company.name}
          </p>
          {company.cnpj && (
            <p className={cn("text-xs", natal ? "text-white/65" : "text-muted-foreground")}>CNPJ {formatCNPJ(company.cnpj)}</p>
          )}
          {products.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {products.map((slug) => (
                <Badge
                  key={slug}
                  variant="outline"
                  className={cn(
                    "px-2 py-0.5 text-[10px] font-semibold",
                    natal ? CHIP_NATAL : PRODUCT_CHIP_CLASSES[slug] ?? FALLBACK_CHIP_CLASSES,
                  )}
                >
                  {productLabel(slug)}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors duration-300",
            natal
              ? "border-white/10 bg-white/10 text-white group-hover:border-white/25 group-hover:bg-white/20"
              : "border-transparent bg-muted/40 text-foreground group-hover:border-border group-hover:bg-muted/70",
          )}
        >
          <span className="hidden sm:inline">Entrar</span>
          <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
      </div>
    </button>
  );
}

export default function SelectCompany() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, profile, role, user, hasProduct } = useAuthContext();
  const { companies, select, isLoading: companiesLoading } = useActiveCompany();
  const { isImpersonating, exit: exitImpersonation } = useImpersonation();
  const natal = useNatalAtivo();

  // Produtos por empresa — mesmas regras de disponibilidade do grid de
  // /produtos: get_company_products (entitlements DA empresa, Fase 2
  // TI-390), filtrado pelo switch global de visibilidade.
  const { productsByCompany } = useProductsByCompany(companies.map((c) => c.id));
  const { data: visibility } = useProductVisibility();

  const productsFor = (companyId: string): string[] => {
    const slugs = new Set(productsByCompany[companyId] ?? []);
    return PRODUCT_ORDER.filter(
      (slug) => slugs.has(slug) && (visibility?.[slug]?.is_enabled ?? true),
    ).concat([...slugs].filter((s) => !PRODUCT_ORDER.includes(s)).sort());
  };

  if (isLoading || companiesLoading) {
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

  // Equipe interna nunca passa pela seleção de empresa — o home dela é o Hub
  // (mesma regra de SelectProduct).
  const isStaff = role === "admin" || role === "director";
  const isConsultorPortal = role === "consultant" || role === "cs";
  if (isStaff || isConsultorPortal) {
    return <Navigate to="/hub" replace />;
  }

  // Sem empresa MAS com produto próprio (ex.: usuário de evento Maestro, que
  // opera sem empresa): segue direto pra /produtos, como antes do BRL-310.
  const hasAnyOwnProduct = PRODUCT_ORDER.some((slug) => hasProduct(slug as never));
  if (companies.length === 0 && hasAnyOwnProduct) {
    return <Navigate to="/produtos" replace />;
  }

  // Sem empresa e sem produto = conta recém-criada no /cadastro (BRL-310, que
  // cria só o perfil): a empresa nasce aqui, num dos dois caminhos.
  const hasNoCompany = companies.length === 0;

  const firstName = (profile?.full_name || "").split(" ")[0] || "por aqui";

  const pick = (companyId: string) => {
    select(companyId);
    if (user?.id) markCompanyConfirmed(user.id);
    navigate("/produtos");
  };

  const handleSignOut = async () => {
    if (isImpersonating) {
      await exitImpersonation();
      return;
    }
    await safeSignOut();
    navigate("/login");
  };

  return (
    <div className={cn("relative flex min-h-screen flex-col overflow-hidden", !natal && "bg-background")}>
      {natal && (
        <>
          <CeuNoturno />
          <CenarioNatal />
        </>
      )}
      {/* Ambient background — mesma linguagem visual de /produtos */}
      <div aria-hidden className={cn("pointer-events-none absolute inset-0 z-0", natal && "hidden")}>
        <div className="absolute -top-40 left-1/2 h-[560px] w-[960px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(230,190,41,0.14),transparent_60%)] blur-2xl" />
        <div className="absolute -bottom-32 right-[-10%] h-[420px] w-[620px] rounded-full bg-[radial-gradient(circle,rgba(147,0,14,0.08),transparent_60%)] blur-2xl" />
      </div>

      {/* Header */}
      <header className={cn("relative z-10 w-full", natal ? "border-0 bg-transparent" : "border-b border-border/60 bg-background/70 backdrop-blur")}>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 md:px-8 md:py-5">
          <img src={natal ? brlLabsLogoBranca : brlLabsLogo} alt="BRL Labs" className="h-8 w-auto object-contain md:h-10" />
          <div className="flex items-center gap-3 text-sm">
            <div className="hidden items-center gap-3 sm:flex">
              <span className={natal ? "text-white/60" : "text-muted-foreground"}>Logado como</span>
              <span className={cn("font-medium", natal ? "text-white" : "text-foreground")}>{profile?.full_name || "Usuário"}</span>
            </div>
            <Button variant="outline" size="sm" onClick={handleSignOut} className={cn("gap-1.5", natal && BOTAO_NATAL)}>
              <LogOut className="h-4 w-4" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 md:px-8 md:py-16">
        <div className="w-full max-w-xl space-y-8">
          <div className="space-y-3 text-center">
            <h1 className={cn("text-balance text-3xl font-bold tracking-tight md:text-4xl", natal ? "text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]" : "text-foreground")}>
              Bem-vindo, {firstName}
            </h1>
            <p className={cn("mx-auto max-w-md text-balance text-base", natal ? "text-white/75" : "text-muted-foreground")}>
              {hasNoCompany
                ? "Você ainda não tem uma empresa vinculada à sua conta. Cadastre a sua para começar."
                : companies.length > 1
                  ? "Escolha a empresa em que você vai trabalhar agora."
                  : "Confirme a empresa para acessar seus produtos."}
            </p>
          </div>

          {hasNoCompany ? (
            <div className={cn("flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center", natal ? "border-white/30 bg-[#1c3263]/45 text-white backdrop-blur-2xl" : "border-border bg-card/60")}>
              <div className={cn("flex h-16 w-16 items-center justify-center rounded-xl border", natal ? "border-white/20 bg-white/10" : "border-border bg-muted/50")}>
                <Building2 className={cn("h-8 w-8", natal ? "text-white/85" : "text-muted-foreground")} />
              </div>
              <p className={cn("max-w-sm text-lg font-medium", natal ? "text-white" : "text-foreground")}>
                Tem uma empresa constituída?
              </p>
              <div className="flex flex-col items-center gap-3 pt-2 sm:flex-row">
                <AddCompanyDialog />
                <NoCompanyDialog />
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {companies.map((company, index) => (
                  <CompanyCard
                    key={company.id}
                    company={company}
                    products={productsFor(company.id)}
                    onPick={() => pick(company.id)}
                    delay={index * 80}
                    natal={natal}
                  />
                ))}
              </div>
              {/* "Adicionar empresa" mudou de /conta para cá (BRL-310). */}
              <div className="flex justify-center">
                <AddCompanyDialog />
              </div>
            </>
          )}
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
