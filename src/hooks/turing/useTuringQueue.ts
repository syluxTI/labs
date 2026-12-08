import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { TuringMessage, TuringParticipant } from "./types";

export interface TuringQueueEntry {
  participant: TuringParticipant;
  client_name: string | null;
  client_email: string | null;
  last_message: TuringMessage | null;
  unread_count: number;
}

export function useTuringQueue(eventId: string | null | undefined) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const queryKey = ["turing-queue", eventId, user?.id];

  const query = useQuery({
    queryKey,
    queryFn: async (): Promise<TuringQueueEntry[]> => {
      if (!eventId || !user?.id) return [];
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data: participants, error } = await client
        .from("turing_participants")
        .select("*")
        .eq("event_id", eventId)
        .eq("routed_human_user_id", user.id)
        .eq("mode", "human");
      if (error) throw error;
      if (!participants || participants.length === 0) return [];

      const clientIds = [
        ...new Set(participants.map((p: TuringParticipant) => p.client_user_id)),
      ];
      const { data: profiles } = await client
        .from("profiles")
        .select("id, full_name, email")
        .in("id", clientIds);

      const participantIds = participants.map((p: TuringParticipant) => p.id);
      const { data: messages } = await client
        .from("turing_messages")
        .select("*")
        .in("participant_id", participantIds)
        .order("created_at", { ascending: false });

      const lastByParticipant = new Map<string, TuringMessage>();
      const unreadByParticipant = new Map<string, number>();
      for (const m of (messages ?? []) as TuringMessage[]) {
        if (!lastByParticipant.has(m.participant_id)) {
          lastByParticipant.set(m.participant_id, m);
        }
        if (m.sender_type === "client") {
          unreadByParticipant.set(
            m.participant_id,
            (unreadByParticipant.get(m.participant_id) ?? 0) + 1,
          );
        }
      }

      return (participants as TuringParticipant[]).map((p) => {
        const profile = (profiles ?? []).find(
          (pr: { id: string }) => pr.id === p.client_user_id,
        );
        return {
          participant: p,
          client_name: profile?.full_name ?? null,
          client_email: profile?.email ?? null,
          last_message: lastByParticipant.get(p.id) ?? null,
          unread_count: unreadByParticipant.get(p.id) ?? 0,
        };
      });
    },
    enabled: !!eventId && !!user?.id,
  });

  useEffect(() => {
    if (!eventId || !user?.id) return;
    // deno-lint-ignore no-explicit-any
    const client = supabase as any;
    const channel = client
      .channel(`turing-queue-${user.id}-${eventId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "turing_messages" },
        () => queryClient.invalidateQueries({ queryKey }),
      )
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [eventId, user?.id, queryClient]);

  return query;
}
