import { createContext, useCallback, useContext, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * Para onde cada tela do Match leva.
 *
 * As telas do PWA (src/match-app/screens) também rodam dentro do Match web
 * (/match, src/components/layout/MatchLayout.tsx) — é o que mantém os dois com
 * a mesma cara e as mesmas funções. As URLs, porém, são outras (o PWA tem
 * basename /m e rotas curtas; o web vive sob /match). Por isso as telas não
 * escrevem caminho fixo: pedem aqui. Sem provider, valem as rotas do PWA.
 */
export interface MatchNav {
  /** "pwa" = app instalável (/m); "web" = módulo no site (/match). */
  platform: "pwa" | "web";
  paths: {
    descobrir: string;
    buscar: string;
    matches: string;
    conversas: string;
    conversa: (threadId: string) => string;
    /** Eventos da BRL: confirmar ou recusar presença. */
    eventos: string;
    empresa: (companyId: string) => string;
    perfil: string;
    editarPerfil: string;
    editarSecao: (section: string) => string;
    produtos: string;
    /** `productId` = id do produto, ou "novo". */
    produto: (productId: string) => string;
    indicacoes: string;
    notificacoes: string;
    instalar: string;
    boasVindas: string;
  };
  /**
   * Abrir uma conversa sem sair da página — no Match web (computador), a mini
   * janela de chat (como LinkedIn/Facebook). Ausente: vai para a tela da conversa.
   */
  openThread?: (threadId: string) => void;
}

export const PWA_NAV: MatchNav = {
  platform: "pwa",
  paths: {
    descobrir: "/descobrir",
    buscar: "/buscar",
    matches: "/matches",
    conversas: "/conversas",
    conversa: (id) => `/conversas/${id}`,
    eventos: "/eventos",
    empresa: (id) => `/empresa/${id}`,
    perfil: "/perfil",
    editarPerfil: "/perfil/editar",
    editarSecao: (section) => `/perfil/editar/${section}`,
    produtos: "/perfil/produtos",
    produto: (id) => `/perfil/produtos/${id}`,
    indicacoes: "/perfil/indicacoes",
    notificacoes: "/perfil/notificacoes",
    instalar: "/perfil/instalar",
    boasVindas: "/bem-vindo",
  },
};

export const WEB_NAV: MatchNav = {
  platform: "web",
  paths: {
    descobrir: "/match",
    buscar: "/match/buscar",
    matches: "/match/matches",
    conversas: "/match/mensagens",
    conversa: (id) => `/match/mensagens/${id}`,
    eventos: "/match/eventos",
    empresa: (id) => `/match/empresa/${id}`,
    perfil: "/match/perfil",
    editarPerfil: "/match/perfil/editar",
    editarSecao: (section) => `/match/perfil/editar/${section}`,
    produtos: "/match/perfil/produtos",
    produto: (id) => `/match/perfil/produtos/${id}`,
    indicacoes: "/match/indicacoes",
    // Push e instalação são do app (/m): o web manda para lá.
    notificacoes: "/match/perfil/app",
    instalar: "/match/perfil/app",
    boasVindas: "/match/bem-vindo",
  },
};

const MatchNavContext = createContext<MatchNav>(PWA_NAV);

export function MatchNavProvider({ value, children }: { value: MatchNav; children: ReactNode }) {
  return <MatchNavContext.Provider value={value}>{children}</MatchNavContext.Provider>;
}

export function useMatchNav(): MatchNav {
  return useContext(MatchNavContext);
}

/**
 * Telas que no computador são destino do menu lateral (Buscar, Indicações) não
 * precisam da seta de voltar; no celular — PWA ou site — continuam com ela.
 */
export function useShowBack(): boolean {
  const { platform } = useMatchNav();
  const isMobile = useIsMobile();
  return platform === "pwa" || isMobile;
}

/**
 * Abre uma conversa: na mini janela, quando o Match web oferece uma (computador);
 * senão, navegando para a tela da conversa (app e celular).
 */
export function useGoToThread(): (threadId: string, options?: { replace?: boolean }) => void {
  const { paths, openThread } = useMatchNav();
  const navigate = useNavigate();
  return useCallback(
    (threadId, options) => {
      if (openThread) openThread(threadId);
      else navigate(paths.conversa(threadId), { replace: options?.replace });
    },
    [openThread, navigate, paths],
  );
}
