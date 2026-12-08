/**
 * Resolve o "destinatário" do chat CORE pra mostrar nome + avatar no widget
 * do cliente. Diferença do `useChatRecipient` do Vanguard:
 *
 *   - Vanguard usa `companies.chat_recipient_user_id` → fallback
 *     `company_team_members` (conceito que CORE não tem).
 *   - CORE usa `companies.chat_recipient_user_id` → fallback
 *     `core.engagements.cs_user_id` (o CS responsável do engagement).
 *
 * O campo `chat_recipient_user_id` é per-empresa (não per-produto), então
 * se ele já estiver setado, vale também pra CORE. Caso contrário, o
 * fallback CORE pega o CS atual do engagement ativo da empresa.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { coreClient } from "@/integrations/supabase/core-client";

interface RecipientProfile {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
}

export function useCoreChatRecipient(companyId: string | undefined) {
  return useQuery({
    queryKey: ["core-chat-recipient", companyId],
    queryFn: async (): Promise<RecipientProfile | null> => {
      if (!companyId) return null;

      // 1. Recipient configurado explicitamente na company
      const { data: company } = await supabase
        .from("companies")
        .select("chat_recipient_user_id")
        .eq("id", companyId)
        .maybeSingle();

      if (company?.chat_recipient_user_id) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, full_name, email, avatar_url")
          .eq("id", company.chat_recipient_user_id)
          .maybeSingle<RecipientProfile>();
        if (profile) return profile;
      }

      // 2. Fallback CORE: CS do engagement ativo dessa empresa
      const { data: eng } = await coreClient
        .from("engagements")
        .select("cs_user_id")
        .eq("company_id", companyId)
        .not("cs_user_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<{ cs_user_id: string | null }>();

      if (eng?.cs_user_id) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, full_name, email, avatar_url")
          .eq("id", eng.cs_user_id)
          .maybeSingle<RecipientProfile>();
        if (profile) return profile;
      }

      return null;
    },
    enabled: !!companyId,
  });
}
