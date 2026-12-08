import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ChatMessage } from "./useChatMessages";

export interface ActiveSuggestion {
  id: string;
  suggested_reply: string;
  is_technical: boolean;
  pillar: string | null;
  recommend_consultant: boolean;
  consultant_name: string | null;
  consultant_id: string | null;
  already_has_consultant: boolean;
}

export function useChatSuggestionAgent(
  companyId: string | undefined,
  messages: ChatMessage[],
) {
  const [activeSuggestion, setActiveSuggestion] = useState<ActiveSuggestion | null>(null);
  const [loading, setLoading] = useState(false);
  const lastAnalyzedIdRef = useRef<string | null>(null);

  // Reset when switching conversations
  useEffect(() => {
    lastAnalyzedIdRef.current = null;
    setActiveSuggestion(null);
  }, [companyId]);

  // Find the latest client message
  const lastClientMessage = [...messages]
    .reverse()
    .find((m) => m.sender_type === "client");

  useEffect(() => {
    if (!companyId || !lastClientMessage) return;

    // Already analyzed this message
    if (lastAnalyzedIdRef.current === lastClientMessage.id) return;

    lastAnalyzedIdRef.current = lastClientMessage.id;

    const analyze = async () => {
      setLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;

        const response = await supabase.functions.invoke("chat-triage-agent", {
          body: {
            message_id: lastClientMessage.id,
            company_id: companyId,
          },
        });

        if (response.error) {
          console.error("Chat triage error:", response.error);
          return;
        }

        const data = response.data;
        if (!data?.suggested_reply) return;

        // Only show technical banner if confidence >= 0.7
        const showTechnical =
          data.is_technical &&
          data.confidence >= 0.7 &&
          data.recommend_consultant &&
          !data.already_has_consultant;

        setActiveSuggestion({
          id: data.id,
          suggested_reply: data.suggested_reply,
          is_technical: data.is_technical && data.confidence >= 0.7,
          pillar: data.detected_pillar,
          recommend_consultant: showTechnical,
          consultant_name: data.consultant_name || null,
          consultant_id: data.recommended_consultant_id || null,
          already_has_consultant: data.already_has_consultant || false,
        });
      } catch (err) {
        console.error("Chat suggestion agent error:", err);
      } finally {
        setLoading(false);
      }
    };

    analyze();
  }, [companyId, lastClientMessage?.id]);

  const dismissSuggestion = useCallback(async () => {
    if (!activeSuggestion) return;

    const { data: { user } } = await supabase.auth.getUser();

    // Update dismiss in DB (fire and forget)
    supabase
      .from("chat_ai_suggestions")
      .update({
        dismissed_at: new Date().toISOString(),
        dismissed_by: user?.id || null,
      })
      .eq("id", activeSuggestion.id)
      .then();

    setActiveSuggestion(null);
  }, [activeSuggestion]);

  const applySuggestion = useCallback(() => {
    // Returns the suggested reply text — the caller fills the compose area
    return activeSuggestion?.suggested_reply || null;
  }, [activeSuggestion]);

  return {
    activeSuggestion,
    loading,
    dismissSuggestion,
    applySuggestion,
  };
}
