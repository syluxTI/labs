import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Glossário de termos por produto (tabela shared.glossario_termos).
// Dados de referência que mudam pouco → staleTime longo. Lookup feito por
// forma normalizada (sem acento, minúsculo) para casar o texto da UI mesmo
// com variações de caixa/acentuação.

export interface GlossarioTermo {
  termo: string;
  definicao: string;
  categoria: string | null;
}

export type GlossarioProduto = "vanguard" | "maestro" | "core" | "atlas" | "salus" | "match";

/** Normaliza um termo para chave de lookup: minúsculo, sem acentos, trim. */
export function normalizeTermo(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function useGlossario(produto: GlossarioProduto = "vanguard") {
  const query = useQuery({
    queryKey: ["glossario", produto],
    staleTime: 60 * 60_000, // 1h — termos mudam raramente
    gcTime: 24 * 60 * 60_000,
    queryFn: async (): Promise<GlossarioTermo[]> => {
      // shared não tem client dedicado; usa-se o client principal + .schema().
      // Cast `as any` segue o padrão de useProductVisibility.ts (tabela ainda
      // não está em shared-types.ts até regenerar via `npm run db:types:shared`).
      const { data, error } = await (supabase as any)
        .schema("shared")
        .from("glossario_termos")
        .select("termo, definicao, categoria")
        .eq("produto", produto);
      if (error) throw error;
      return (data as GlossarioTermo[]) ?? [];
    },
  });

  const lookup = new Map<string, GlossarioTermo>(
    (query.data ?? []).map((t) => [normalizeTermo(t.termo), t]),
  );

  return { ...query, lookup };
}
