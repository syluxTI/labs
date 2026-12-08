import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

/**
 * Dispara o fluxo OAuth pra conectar a conta Google do usuário ao CORE/Vanguard.
 *
 * Fluxo:
 *   1. POST em `google-calendar-auth` retorna `auth_url`.
 *   2. Abre popup com a auth_url; o GET callback de `google-calendar-auth`
 *      salva o refresh_token em `staff_profiles.google_refresh_token`.
 *   3. Polling do popup detecta fechamento → invalida caches relacionados.
 *
 * Reusado por `ConsultorConfiguracoes` (já existente) e `CoreAgenda`.
 */
export function useConnectGoogleCalendar(options?: {
  /** Query keys a invalidar após popup fechar. */
  invalidateOnClose?: ReadonlyArray<ReadonlyArray<string | number | undefined>>;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [isConnecting, setIsConnecting] = useState(false);

  const connect = useCallback(async () => {
    setIsConnecting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast({
          title: "Sessão expirada",
          description: "Faça login novamente.",
          variant: "destructive",
        });
        setIsConnecting(false);
        return;
      }

      // Passa o origin do SPA pra que o GET callback redirecione de volta
      // pra cá (a função do Supabase força text/plain em HTML, então a UI
      // de "conectado" precisa rodar no frontend).
      const resp = await supabase.functions.invoke("google-calendar-auth", {
        method: "POST",
        body: { origin: window.location.origin },
      });
      if (resp.error) throw resp.error;
      const authUrl = (resp.data as { auth_url?: string } | null)?.auth_url;
      if (!authUrl) throw new Error("URL de autorização não recebida.");

      const popup = window.open(
        authUrl,
        "google-auth",
        "width=500,height=600,scrollbars=yes",
      );

      const pollTimer = setInterval(() => {
        if (popup?.closed) {
          clearInterval(pollTimer);
          for (const key of options?.invalidateOnClose ?? []) {
            qc.invalidateQueries({ queryKey: key as readonly unknown[] });
          }
          toast({
            title: "Verifique se a conexão foi bem-sucedida",
            description: "Recarregue a agenda se necessário.",
          });
          setIsConnecting(false);
        }
      }, 1000);

      // safety timeout — 2 minutos
      setTimeout(() => {
        clearInterval(pollTimer);
        setIsConnecting(false);
      }, 120000);
    } catch (err) {
      toast({
        title: "Erro ao conectar Google",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
      setIsConnecting(false);
    }
  }, [qc, toast, options]);

  return { connect, isConnecting };
}
