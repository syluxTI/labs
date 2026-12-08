import { useEffect, useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { useTuringParticipant } from "@/hooks/turing/useTuringParticipant";
import { TuringChatPanel } from "@/components/turing/TuringChatPanel";
import { TuringRevealModal } from "@/components/turing/TuringRevealModal";

export default function TuringTest() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuthContext();
  const [revealAck, setRevealAck] = useState(false);

  const participantQuery = useQuery({
    queryKey: ["turing-participant-lookup", eventId, user?.id],
    queryFn: async (): Promise<string | null> => {
      if (!eventId || !user?.id) return null;
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data } = await client
        .from("turing_participants")
        .select("id")
        .eq("event_id", eventId)
        .eq("client_user_id", user.id)
        .maybeSingle();
      return (data?.id as string | undefined) ?? null;
    },
    enabled: !!eventId && !!user?.id,
  });

  const participantId = participantQuery.data;
  const view = useTuringParticipant(participantId);

  const humanNameQuery = useQuery({
    queryKey: ["turing-human-name", view.data?.participant.routed_human_user_id],
    queryFn: async (): Promise<string | null> => {
      const id = view.data?.participant.routed_human_user_id;
      if (!id) return null;
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data } = await client
        .from("profiles")
        .select("full_name")
        .eq("id", id)
        .maybeSingle();
      return (data?.full_name as string | undefined) ?? null;
    },
    enabled:
      view.data?.event.status === "revealed" &&
      view.data?.participant.mode === "human",
  });

  useEffect(() => {
    if (view.data?.event.status === "revealed") {
      setRevealAck(false);
    }
  }, [view.data?.event.status]);

  if (participantQuery.isLoading || view.isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (!participantId || !view.data) {
    return <Navigate to="/" replace />;
  }

  const { event, participant, persona, state } = view.data;
  const eventClosed = event.status === "closed" || event.status === "revealed";

  return (
    <div className="h-[calc(100vh-4rem)] md:h-[calc(100vh-5rem)] -mx-4 md:-mx-6 -my-4 md:-my-6 overflow-hidden">
      <TuringChatPanel
        participant={participant}
        persona={persona}
        state={state}
        role="client"
        disabled={eventClosed}
      />
      <TuringRevealModal
        open={event.status === "revealed" && !revealAck}
        participant={participant}
        persona={persona}
        humanName={humanNameQuery.data ?? undefined}
        onClose={() => setRevealAck(true)}
      />
    </div>
  );
}
