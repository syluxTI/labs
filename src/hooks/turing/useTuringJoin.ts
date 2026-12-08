import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface JoinablePersona {
  id: string;
  display_name: string;
  avatar_url: string | null;
  has_human: boolean;
}

export interface JoinableEvent {
  event: { id: string; name: string; status: string };
  personas: JoinablePersona[];
}

export function useJoinableTuringEvent() {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: ["turing-joinable-event", user?.id],
    queryFn: async (): Promise<JoinableEvent | null> => {
      if (!user?.id) return null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;
      const { data, error } = await client.rpc("turing_joinable_event_for_me");
      if (error) throw error;
      return data as JoinableEvent | null;
    },
    enabled: !!user?.id,
    refetchInterval: 15000,
  });
}

export function useJoinTuringPersona() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { event_id: string; persona_id: string }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;
      const { data, error } = await client.rpc("turing_join_with_persona", {
        p_event_id: args.event_id,
        p_persona_id: args.persona_id,
      });
      if (error) throw error;
      return data as string; // participant_id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["turing-active-event"] });
      queryClient.invalidateQueries({ queryKey: ["turing-joinable-event"] });
    },
  });
}
