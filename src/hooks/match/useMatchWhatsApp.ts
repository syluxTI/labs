import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";

// Match › Configurações › WhatsApp: a instância uazapi por onde saem todos os
// avisos do Match. Tudo passa pela edge function match-whatsapp-settings (o
// token das instâncias nunca vem para o navegador).

export interface MatchWhatsAppInstance {
  id: string;
  name: string;
  status: string;
  api_url: string;
}

export interface MatchWhatsAppConnection {
  connected: boolean;
  state: string;
  number: string | null;
  profileName: string | null;
  error: string | null;
}

export interface MatchWhatsAppWebhook {
  url: string;
  registered: boolean;
  ok: boolean;
  problems: string[];
}

export interface MatchWhatsAppOverview {
  instance_id: string | null;
  updated_at: string | null;
  instances: MatchWhatsAppInstance[];
  connection: MatchWhatsAppConnection | null;
  webhook: MatchWhatsAppWebhook | null;
  templates: { key: string; enabled: boolean }[];
}

const KEY = ["match-whatsapp-settings"] as const;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await invokeEdgeFunction<T>("match-whatsapp-settings", body);
  if (error) throw error;
  return data as T;
}

export function useMatchWhatsAppSettings(enabled = true) {
  return useQuery({
    enabled,
    queryKey: KEY,
    queryFn: () => call<MatchWhatsAppOverview>({ action: "get" }),
    // A situação da conexão vem da uazapi a cada leitura: não precisa refazer a todo foco.
    staleTime: 30_000,
  });
}

/** Ações que devolvem a visão atualizada (escolher, cadastrar, ativar webhook). */
export function useUpdateMatchWhatsApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      body:
        | { action: "select"; instance_id: string | null }
        | { action: "create_instance"; name: string; api_url: string; api_key: string }
        | { action: "register_webhook" },
    ) => call<MatchWhatsAppOverview>(body),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });
}

export function useSendMatchWhatsAppTest() {
  return useMutation({
    mutationFn: (phone: string) => call<{ ok: boolean }>({ action: "test", phone }),
  });
}
