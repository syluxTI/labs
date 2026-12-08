import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  TuringEvent,
  TuringParticipant,
  TuringPersona,
  TuringParticipantState,
} from "./types";

export interface ParticipantView {
  event: TuringEvent;
  participant: TuringParticipant;
  persona: TuringPersona;
  state: TuringParticipantState | null;
}

export function useTuringParticipant(participantId: string | null | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ["turing-participant", participantId];

  const query = useQuery({
    queryKey,
    queryFn: async (): Promise<ParticipantView | null> => {
      if (!participantId) return null;
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;

      const { data: participant, error: pErr } = await client
        .from("turing_participants")
        .select("*")
        .eq("id", participantId)
        .single();
      if (pErr || !participant) return null;

      const [{ data: event }, { data: persona }, { data: state }] = await Promise.all([
        client.from("turing_events").select("*").eq("id", participant.event_id).single(),
        client.from("turing_personas").select("*").eq("id", participant.persona_id).single(),
        client
          .from("turing_participant_state")
          .select("*")
          .eq("participant_id", participantId)
          .maybeSingle(),
      ]);

      if (!event || !persona) return null;

      return {
        event: event as TuringEvent,
        participant: participant as TuringParticipant,
        persona: persona as TuringPersona,
        state: (state as TuringParticipantState | null) ?? null,
      };
    },
    enabled: !!participantId,
  });

  useEffect(() => {
    if (!participantId || !query.data) return;
    const { event, persona } = query.data;

    // deno-lint-ignore no-explicit-any
    const client = supabase as any;
    const channel = client
      .channel(`turing-participant-${participantId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "turing_events", filter: `id=eq.${event.id}` },
        () => queryClient.invalidateQueries({ queryKey }),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "turing_personas", filter: `id=eq.${persona.id}` },
        () => queryClient.invalidateQueries({ queryKey }),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "turing_participant_state",
          filter: `participant_id=eq.${participantId}`,
        },
        () => queryClient.invalidateQueries({ queryKey }),
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [participantId, query.data?.event.id, query.data?.persona.id, queryClient]);

  return query;
}
