import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { matchClient } from "@/integrations/supabase/match-client";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";

// Produtos que a empresa procura: categorias (a mesma lista do cadastro de
// produto) e palavras-chave livres. Quando outra empresa cadastra um produto
// que casa, a empresa é avisada (push e WhatsApp) e a outra sobe no Descobrir
// — edge function match-interest-alerts, função match.claim_product_interest_alerts.

export const MAX_INTEREST_PRODUCT_CATEGORIES = 10;
export const MAX_INTEREST_KEYWORDS = 15;
export const KEYWORD_MIN = 2;
export const KEYWORD_MAX = 40;

const KEY = ["match-my-product-interests"] as const;

export interface ProductInterests {
  categories: string[];
  keywords: string[];
}

/** Mesma regra de match.normalizar_termo: minúsculas e sem acento. */
export function normalizarTermo(termo: string): string {
  return termo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Palavra-chave como vai para o banco: sem espaço sobrando. */
export function limparPalavraChave(termo: string): string {
  return termo.trim().replace(/\s+/g, " ");
}

/** Categorias e palavras-chave de produto da empresa. */
export function useMyProductInterests() {
  const { data: profile, isLoading } = useMyMatchProfile();
  const query = useQuery({
    enabled: !!profile?.id,
    queryKey: [...KEY, profile?.id],
    queryFn: async (): Promise<ProductInterests> => {
      const [cats, kws] = await Promise.all([
        (matchClient as any)
          .from("profile_interest_product_categories")
          .select("category")
          .eq("profile_id", profile!.id),
        (matchClient as any)
          .from("profile_interest_keywords")
          .select("keyword")
          .eq("profile_id", profile!.id)
          .order("created_at", { ascending: true }),
      ]);
      if (cats.error) throw cats.error;
      if (kws.error) throw kws.error;
      return {
        categories: ((cats.data ?? []) as { category: string }[]).map((r) => r.category),
        keywords: ((kws.data ?? []) as { keyword: string }[]).map((r) => r.keyword),
      };
    },
  });
  // Sem perfil ainda (primeiro acesso), não há o que carregar.
  return { ...query, isLoading: isLoading || (!!profile?.id && query.isLoading) };
}

/** Troca as categorias e as palavras-chave da empresa pelas listas novas. */
export function useSaveProductInterests() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ profileId, categories, keywords }: ProductInterests & { profileId: string }) => {
      await substituir(
        "profile_interest_product_categories",
        "category",
        profileId,
        categories.slice(0, MAX_INTEREST_PRODUCT_CATEGORIES),
      );
      await substituir("profile_interest_keywords", "keyword", profileId, keywords.slice(0, MAX_INTEREST_KEYWORDS));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
    },
  });
}

async function substituir(
  tabela: "profile_interest_product_categories" | "profile_interest_keywords",
  coluna: "category" | "keyword",
  profileId: string,
  desejados: string[],
) {
  const { data: atuais, error: readErr } = await (matchClient as any)
    .from(tabela)
    .select(coluna)
    .eq("profile_id", profileId);
  if (readErr) throw readErr;
  const tinha = new Set(((atuais ?? []) as Record<string, string>[]).map((r) => r[coluna]));
  const quer = new Set(desejados);
  const remover = [...tinha].filter((v) => !quer.has(v));
  const incluir = [...quer].filter((v) => !tinha.has(v));
  // Remove antes de incluir: "Páprica" trocada por "páprica" é a mesma
  // palavra para o índice único do banco.
  if (remover.length > 0) {
    const { error } = await (matchClient as any)
      .from(tabela)
      .delete()
      .eq("profile_id", profileId)
      .in(coluna, remover);
    if (error) throw error;
  }
  if (incluir.length > 0) {
    const { error } = await (matchClient as any)
      .from(tabela)
      .insert(incluir.map((v) => ({ profile_id: profileId, [coluna]: v })));
    if (error) throw error;
  }
}
