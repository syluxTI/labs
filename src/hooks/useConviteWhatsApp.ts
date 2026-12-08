import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";

export type ConviteWhatsAppUso = "convite" | "match";

export interface ConviteWhatsAppInstance {
  id: string;
  name: string;
  status: string;
  api_url: string;
  key_hint?: string;
  created_at?: string | null;
  updated_at?: string | null;
  used_by?: ConviteWhatsAppUso[];
}

export interface ConviteWhatsAppConnection {
  connected: boolean;
  state: string;
  number: string | null;
  profileName: string | null;
  error: string | null;
}

export interface ConviteWhatsAppOverview {
  enabled: boolean;
  instance_id: string | null;
  template: string;
  default_template: string;
  updated_at: string | null;
  instances: ConviteWhatsAppInstance[];
  connection: ConviteWhatsAppConnection | null;
}

const KEY = ["convite-whatsapp-settings"] as const;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await invokeEdgeFunction<T>("convite-whatsapp-settings", body);
  if (error) throw error;
  return data as T;
}

export function useConviteWhatsAppSettings(enabled = true) {
  return useQuery({
    enabled,
    queryKey: KEY,
    queryFn: () => call<ConviteWhatsAppOverview>({ action: "get" }),
    staleTime: 30_000,
    retry: false,
  });
}

export function useUpdateConviteWhatsApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      body:
        | { action: "save"; enabled?: boolean; instance_id?: string | null; template?: string }
        | { action: "create_instance"; name: string; api_url: string; api_key: string }
        | { action: "update_instance"; id: string; name?: string; api_url?: string; api_key?: string }
        | { action: "delete_instance"; id: string; confirm?: boolean },
    ) => call<ConviteWhatsAppOverview>(body),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
}

export function useCheckConviteWhatsAppInstance() {
  return useMutation({
    mutationFn: (id: string) =>
      call<{ id: string; connection: ConviteWhatsAppConnection }>({ action: "check_instance", id }),
  });
}

export function useSendConviteWhatsAppTest() {
  return useMutation({
    mutationFn: (phone: string) => call<{ ok: boolean }>({ action: "test", phone }),
  });
}
