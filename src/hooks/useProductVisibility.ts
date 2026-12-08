import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

// Tabela shared.product_visibility — switch master por produto.
// Quando is_enabled=false: produto some de /produtos pra cliente, e a URL
// direta redireciona pra /produtos. Staff bypassa.

export type ProductSlug =
  | "vanguard"
  | "maestro"
  | "core"
  | "atlas"
  | "salus"
  | "match"
  | "academia";

const ALL_PRODUCTS: ProductSlug[] = [
  "vanguard",
  "maestro",
  "core",
  "atlas",
  "salus",
  "match",
  "academia",
];

export interface ProductVisibilityRow {
  product_name: ProductSlug;
  is_enabled: boolean;
  updated_at: string | null;
  updated_by: string | null;
}

const KEY = ["product-visibility"] as const;

export function useProductVisibility() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<Record<ProductSlug, ProductVisibilityRow>> => {
      const { data, error } = await (supabase as any)
        .schema("shared")
        .from("product_visibility")
        .select("*");
      if (error) throw error;
      const map = {} as Record<ProductSlug, ProductVisibilityRow>;
      for (const p of ALL_PRODUCTS) {
        map[p] = {
          product_name: p,
          is_enabled: true,
          updated_at: null,
          updated_by: null,
        };
      }
      for (const row of (data ?? []) as ProductVisibilityRow[]) {
        if (ALL_PRODUCTS.includes(row.product_name as ProductSlug)) {
          map[row.product_name as ProductSlug] = row;
        }
      }
      return map;
    },
    staleTime: 5 * 60_000,
  });
}

// Helper: produto está liberado pro caller. Staff bypassa o switch global.
export function useIsProductVisible(product: ProductSlug): boolean {
  const { data } = useProductVisibility();
  const { isStaff } = useAuthContext();
  if (isStaff) return true;
  if (!data) return true; // enquanto carrega, não esconde
  return data[product]?.is_enabled ?? true;
}

export function useToggleProductVisibility() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async (params: { product: ProductSlug; enabled: boolean }) => {
      const { error } = await (supabase as any)
        .schema("shared")
        .from("product_visibility")
        .upsert(
          {
            product_name: params.product,
            is_enabled: params.enabled,
            updated_by: user?.id ?? null,
          },
          { onConflict: "product_name" },
        );
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.enabled ? `${vars.product} habilitado` : `${vars.product} desabilitado`,
      );
      qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao atualizar visibilidade");
    },
  });
}
