import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  disablePush,
  enablePush,
  getPushSupport,
  hasPushSubscription,
  type PushSupport,
} from "../lib/push";

const PREFS_KEY = ["match-pwa-notification-prefs"] as const;

export interface NotificationPrefs {
  push_matches: boolean;
  push_messages: boolean;
}

const DEFAULT_PREFS: NotificationPrefs = { push_matches: true, push_messages: true };

export function useNotificationPrefs() {
  const { user } = useAuthContext();
  return useQuery({
    enabled: !!user?.id,
    queryKey: [...PREFS_KEY, user?.id],
    queryFn: async (): Promise<NotificationPrefs> => {
      const { data, error } = await (matchClient as any)
        .from("notification_prefs")
        .select("push_matches, push_messages")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data as NotificationPrefs | null) ?? DEFAULT_PREFS;
    },
  });
}

export function useSaveNotificationPrefs() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async (prefs: NotificationPrefs) => {
      if (!user?.id) throw new Error("Sessão expirada");
      const { error } = await (matchClient as any)
        .from("notification_prefs")
        .upsert({ user_id: user.id, ...prefs, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onMutate: (prefs) => qc.setQueryData([...PREFS_KEY, user?.id], prefs),
    onError: (err: Error) => {
      toast.error(err.message || "Não foi possível salvar");
      qc.invalidateQueries({ queryKey: PREFS_KEY });
    },
  });
}

export type DevicePushState =
  | { kind: "checking" }
  | { kind: "unsupported" }
  | { kind: "ios-needs-install" }
  | { kind: "denied" }
  | { kind: "off" }
  | { kind: "on" };

/** Estado do push NESTE aparelho + ações para ligar/desligar. */
export function useDevicePush() {
  const [state, setState] = useState<DevicePushState>({ kind: "checking" });
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const support: PushSupport = getPushSupport();
    if (support === "unsupported") return setState({ kind: "unsupported" });
    if (support === "ios-needs-install") return setState({ kind: "ios-needs-install" });
    if (Notification.permission === "denied") return setState({ kind: "denied" });
    setState({ kind: (await hasPushSubscription()) ? "on" : "off" });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const result = await enablePush();
      if (result === "denied") {
        toast.error("Permissão negada. Libere as notificações nas configurações do navegador.");
      } else {
        toast.success("Notificações ativadas neste aparelho");
      }
    } catch (err) {
      toast.error((err as Error).message || "Não foi possível ativar as notificações");
    } finally {
      setBusy(false);
      refresh();
    }
  }, [refresh]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      await disablePush();
      toast.success("Notificações desativadas neste aparelho");
    } catch (err) {
      toast.error((err as Error).message || "Não foi possível desativar");
    } finally {
      setBusy(false);
      refresh();
    }
  }, [refresh]);

  return { state, busy, enable, disable };
}
