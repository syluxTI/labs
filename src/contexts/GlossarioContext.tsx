import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  useGlossario,
  normalizeTermo,
  type GlossarioProduto,
  type GlossarioTermo,
} from "@/hooks/useGlossario";

// Carrega o glossário do produto uma vez e expõe um lookup normalizado + uma
// regex única (memoizada) para o GlossaryText encontrar os termos em textos.

interface GlossarioContextValue {
  /** termo normalizado -> dados do termo */
  lookup: Map<string, GlossarioTermo>;
  /** regex global que casa qualquer termo conhecido (flags "giu"); null se vazio */
  regex: RegExp | null;
  isLoading: boolean;
}

const GlossarioContext = createContext<GlossarioContextValue | null>(null);

/** Escapa caracteres especiais de regex em um termo. */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function GlossarioProvider({
  produto = "vanguard",
  children,
}: {
  produto?: GlossarioProduto;
  children: ReactNode;
}) {
  const { lookup, isLoading } = useGlossario(produto);

  const regex = useMemo(() => {
    const termos = Array.from(lookup.values()).map((t) => t.termo);
    if (termos.length === 0) return null;
    // Ordena por comprimento decrescente para casar o termo mais longo primeiro
    // (ex.: "Plano de Ação" antes de "Ação"; "LTV" antes de eventuais subtermos).
    const alternation = termos
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join("|");
    // Fronteiras unicode: não casa dentro de palavras (cobre acentos PT-BR
    // melhor que \b). Flags: g (todas), i (case-insensitive), u (unicode).
    return new RegExp(
      `(?<![\\p{L}\\p{N}])(${alternation})(?![\\p{L}\\p{N}])`,
      "giu",
    );
  }, [lookup]);

  const value = useMemo<GlossarioContextValue>(
    () => ({ lookup, regex, isLoading }),
    [lookup, regex, isLoading],
  );

  return (
    <GlossarioContext.Provider value={value}>
      {children}
    </GlossarioContext.Provider>
  );
}

/**
 * Lookup do glossário. Fora de um GlossarioProvider retorna um contexto vazio
 * (degradação graciosa — o texto aparece cru, sem marcador).
 */
export function useGlossarioContext(): GlossarioContextValue {
  return (
    useContext(GlossarioContext) ?? {
      lookup: new Map(),
      regex: null,
      isLoading: false,
    }
  );
}

export { normalizeTermo };
