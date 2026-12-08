import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import type {
  BrlMatchProduct,
  BrlMatchProductImage,
  MatchProductFormData,
} from "@/components/match/types";
import { syncProductImages } from "./match-helpers";

/**
 * Upsert de um único produto. Quando o produto tem `id`, faz UPDATE; sem id,
 * INSERT. Retorna a linha resultante (com o id, novo ou existente).
 *
 * Usado pelo botão "Salvar produto" no editor — deixa o cliente persistir um
 * item sem precisar scrollar até o fim e clicar no Salvar geral.
 */
export function useUpsertMatchProduct() {
  return useMutation({
    mutationFn: async (params: {
      profileId: string;
      product: MatchProductFormData;
      sort_order: number;
    }): Promise<BrlMatchProduct> => {
      const { profileId, product, sort_order } = params;
      const row = {
        profile_id: profileId,
        name: product.name.trim(),
        description: product.description?.trim() || null,
        category: product.category?.trim() || null,
        status: product.status ?? "active",
        price: product.price ?? null,
        external_url: product.external_url?.trim() || null,
        sort_order,
      };

      let productId: string;
      let upserted: Omit<BrlMatchProduct, "images">;
      const selectCols =
        "id, profile_id, name, description, category, status, price, external_url, sort_order";

      if (product.id) {
        const { data, error } = await (matchClient as any)
          .from("profile_products")
          .update(row)
          .eq("id", product.id)
          .select(selectCols)
          .single();
        if (error) throw error;
        upserted = data as Omit<BrlMatchProduct, "images">;
        productId = upserted.id;
      } else {
        const { data, error } = await (matchClient as any)
          .from("profile_products")
          .insert(row)
          .select(selectCols)
          .single();
        if (error) throw error;
        upserted = data as Omit<BrlMatchProduct, "images">;
        productId = upserted.id;
      }

      // Sincroniza imagens e relê pra retornar com ids corretos pra o form.
      await syncProductImages(productId, product.images);
      const { data: imagesData, error: imgErr } = await (matchClient as any)
        .from("product_images")
        .select("id, product_id, url, sort_order")
        .eq("product_id", productId)
        .order("sort_order", { ascending: true });
      if (imgErr) throw imgErr;

      return {
        ...upserted,
        images: (imagesData ?? []) as BrlMatchProductImage[],
      };
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao salvar produto");
    },
    // NÃO invalida queries — invalidar dispararia refetch do `initial` do
    // editor e a hidratação do form sobrescreveria edits em andamento. O
    // bulk save (Salvar perfil) já invalida quando o user fecha o editor.
  });
}

/**
 * Delete imediato de um produto pelo id. Usado pelo botão "Remover" do editor
 * quando o produto já foi salvo no banco (tem id). Mantém o comportamento
 * espelhado com useUpsertMatchProduct — ambos aplicam a ação na hora, sem
 * esperar o bulk save.
 *
 * Não invalida queries (mesma justificativa do upsert).
 */
export function useDeleteMatchProduct() {
  return useMutation({
    mutationFn: async (productId: string) => {
      const { error } = await (matchClient as any)
        .from("profile_products")
        .delete()
        .eq("id", productId);
      if (error) throw error;
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao remover produto");
    },
  });
}
