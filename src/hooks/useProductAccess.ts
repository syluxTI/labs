import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { addBreadcrumb } from "@/lib/sentry";

export type ProductName =
  | 'vanguard'
  | 'maestro'
  | 'core'
  | 'atlas'
  | 'salus'
  | 'match'
  | 'academia';

export function useProductAccess(user: User | null) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['product-access', user?.id],
    queryFn: async (): Promise<ProductName[]> => {
      if (!user) return [];

      const { data, error } = await supabase.rpc('get_my_products');

      if (error) throw error;

      const products = (data || []) as ProductName[];

      // Authenticated user with zero products is anomalous (every client gets at
      // least one entitlement at signup). Breadcrumb so we can detect cases like
      // the Letycia incident — first fetch raced the JWT, returned [], cached.
      if (products.length === 0) {
        addBreadcrumb('product-access', 'Empty product list for authenticated user', {
          userId: user.id,
        });
      }

      return products;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  return {
    products: data || [],
    data,
    isLoading,
    error,
    hasProduct: (name: ProductName) => (data || []).includes(name),
  };
}
