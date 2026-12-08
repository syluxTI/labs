import { useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Target } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { useMatchIndustriesCatalog } from "@/hooks/match/useMatchCatalog";
import { SectorsSection } from "../screens/profile/sections";
import { useMyInterestSectors } from "../hooks/useSetores";
import { useMyProductInterests } from "../hooks/useProdutosDeInteresse";
import { useMatchNav } from "../lib/nav";

// Quem já tinha perfil antes dos setores: no próximo acesso, este aviso pede o
// setor da empresa e os setores de interesse (no app e no Match web). Novos
// usuários respondem isso no cadastro guiado. "Agora não" adia por alguns dias
// neste aparelho; sem storage, só fecha até recarregar.
//
// Quem já tem setores mas nenhum produto de interesse vê o aviso UMA vez, com a
// novidade dos produtos. Produto de interesse é opcional: fechar ou "Agora não"
// encerra a novidade neste aparelho, sem voltar a pedir.

export const SECTORS_PROMPT_SNOOZE_KEY = "brl.match.setoresPrompt.adiadoAte";
export const PRODUCTS_PROMPT_SEEN_KEY = "brl.match.produtosPrompt.visto";
const SNOOZE_DAYS = 3;

function productsNoveltySeen(): boolean {
  try {
    return window.localStorage.getItem(PRODUCTS_PROMPT_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markProductsNoveltySeen() {
  try {
    window.localStorage.setItem(PRODUCTS_PROMPT_SEEN_KEY, "1");
  } catch {
    // sem storage: o aviso só fecha
  }
}

function snoozedNow(): boolean {
  try {
    const until = Number(window.localStorage.getItem(SECTORS_PROMPT_SNOOZE_KEY));
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function snooze() {
  try {
    window.localStorage.setItem(SECTORS_PROMPT_SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000));
  } catch {
    // sem storage: o aviso só fecha
  }
}

const TITLE = "Com quem sua empresa quer fazer negócio?";
const DESCRIPTION =
  "Escolha o setor da sua empresa e os setores que interessam a vocês. Quando entrar no BRL Match uma empresa desses setores, avisamos no app e no WhatsApp — e dá para dar Match ou recomendar a empresa direto pela mensagem.";
const PRODUCTS_TITLE = "Que produtos sua empresa procura?";
const PRODUCTS_DESCRIPTION =
  "Novidade: além dos setores, marque categorias de produto e palavras-chave. Quando uma empresa cadastrar um produto assim no BRL Match, avisamos no app e no WhatsApp.";

export function SectorsPrompt() {
  const { pathname } = useLocation();
  const { paths } = useMatchNav();
  const isMobile = useIsMobile();
  const { data: profile } = useMyMatchProfile();
  const sectors = useMyInterestSectors();
  const products = useMyProductInterests();
  // Abre já com a lista de setores carregada (o foco cai no primeiro campo).
  const catalog = useMatchIndustriesCatalog();
  const [closed, setClosed] = useState(snoozedNow);
  const [productsSeen, setProductsSeen] = useState(productsNoveltySeen);

  const missing =
    !!profile && !!catalog.data && sectors.data !== undefined && (!profile.industry_id || sectors.data.length === 0);
  const productsNovelty =
    !missing &&
    !productsSeen &&
    !!profile &&
    !!catalog.data &&
    products.data !== undefined &&
    products.data.categories.length === 0 &&
    products.data.keywords.length === 0;
  // No cadastro guiado e na própria tela de setores, o aviso só atrapalharia.
  const elsewhere = pathname.startsWith(paths.boasVindas) || pathname === paths.editarSecao("interesses");
  if (elsewhere) return null;
  if (!(missing && !closed) && !productsNovelty) return null;

  const later = () => {
    if (productsNovelty) {
      markProductsNoveltySeen();
      setProductsSeen(true);
      return;
    }
    snooze();
    setClosed(true);
  };
  const saved = () => {
    markProductsNoveltySeen();
    setProductsSeen(true);
    setClosed(true);
    toast.success("Pronto! Vamos avisar quando entrar uma empresa ou um produto do seu interesse.");
  };
  const title = productsNovelty ? PRODUCTS_TITLE : TITLE;
  const description = productsNovelty ? PRODUCTS_DESCRIPTION : DESCRIPTION;

  const body = (title: ReactNode, description: ReactNode) => (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--match-navy)]"
          style={{ background: "var(--match-accent-soft)" }}
        >
          <Target className="h-6 w-6" />
        </span>
        <div className="min-w-0 space-y-1">
          {title}
          {description}
        </div>
      </div>
      <SectorsSection onDone={saved} doneLabel="Salvar" onSkip={later} />
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open onOpenChange={(o) => !o && later()} shouldScaleBackground={false}>
        <DrawerContent className="match-theme max-h-[92dvh]">
          <div className="overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">
            {body(
              <DrawerTitle className="text-lg font-bold leading-snug text-[var(--match-grey-shadow)]">{title}</DrawerTitle>,
              <DrawerDescription className="text-sm text-[var(--match-grey-medium)]">{description}</DrawerDescription>,
            )}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && later()}>
      <DialogContent className="match-theme max-h-[90dvh] overflow-y-auto rounded-[26px] bg-white sm:max-w-[600px] sm:rounded-[26px]">
        {body(
          <DialogTitle className="text-xl font-bold leading-snug text-[var(--match-grey-shadow)]">{title}</DialogTitle>,
          <DialogDescription className="text-sm text-[var(--match-grey-medium)]">{description}</DialogDescription>,
        )}
      </DialogContent>
    </Dialog>
  );
}
