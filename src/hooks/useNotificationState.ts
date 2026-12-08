/**
 * BRL-349 — estado de leitura do feed de notificações da equipe interna.
 *
 * Uma linha por usuário POR PRODUTO em `vanguard.cs_notification_state`
 * (PK composta `user_id, product`): `last_seen_at` (cursor do badge de
 * não-lidas) e `dismissed_keys` (cards dispensados). Acessado via
 * `.schema('vanguard')`. O mesmo usuário tem cursores independentes para
 * Vanguard e CORE.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export type NotificationProduct = "vanguard" | "core";

export interface NotificationState {
  last_seen_at: string;
  dismissed_keys: string[];
}

const EPOCH = "1970-01-01T00:00:00Z";

export function useNotificationState(
  product: NotificationProduct,
  enabled = true,
) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const isEnabled = !!user?.id && enabled;

  const query = useQuery({
    queryKey: ["notification-state", product, user?.id],
    queryFn: async (): Promise<NotificationState> => {
      const { data } = await supabase
        .schema("vanguard")
        .from("cs_notification_state" as any)
        .select("last_seen_at, dismissed_keys")
        .eq("user_id", user!.id)
        .eq("product", product)
        .maybeSingle();
      const row = data as { last_seen_at?: string; dismissed_keys?: string[] } | null;
      return {
        last_seen_at: row?.last_seen_at ?? EPOCH,
        dismissed_keys: row?.dismissed_keys ?? [],
      };
    },
    enabled: isEnabled,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: ["notification-state", product, user?.id],
    });

  const markSeen = useMutation({
    mutationFn: async () => {
      if (!user?.id) return;
      await supabase
        .schema("vanguard")
        .from("cs_notification_state" as any)
        .upsert(
          {
            user_id: user.id,
            product,
            last_seen_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,product" },
        );
    },
    onSuccess: invalidate,
  });

  const dismiss = useMutation({
    mutationFn: async (key: string) => {
      if (!user?.id) return;
      const current = query.data?.dismissed_keys ?? [];
      const next = current.includes(key) ? current : [...current, key];
      await supabase
        .schema("vanguard")
        .from("cs_notification_state" as any)
        .upsert(
          {
            user_id: user.id,
            product,
            dismissed_keys: next,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,product" },
        );
    },
    onSuccess: invalidate,
  });

  return {
    state: query.data,
    isLoading: query.isLoading,
    markSeen: markSeen.mutateAsync,
    dismiss: dismiss.mutateAsync,
  };
}
