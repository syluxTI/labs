import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { TuringEvent, TuringParticipant } from "./types";

export function useTuringActiveEvent() {
  const { user, isClient } = useAuthContext();

  return useQuery({
    queryKey: ["turing-active-event", user?.id],
    queryFn: async (): Promise<
      | { event: TuringEvent; participant: TuringParticipant }
      | null
    > => {
      if (!user?.id) return null;
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data: participant } = await client
        .from("turing_participants")
        .select("*, turing_events!inner(*)")
        .eq("client_user_id", user.id)
        .in("turing_events.status", ["open", "revealed"])
        .order("joined_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!participant) return null;

      const { turing_events: event, ...rest } = participant;
      return {
        event: event as TuringEvent,
        participant: rest as TuringParticipant,
      };
    },
    enabled: !!user?.id && isClient,
    refetchInterval: 15000,
  });
}
