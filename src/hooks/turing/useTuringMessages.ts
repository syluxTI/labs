import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { uploadTuringAudio } from "@/lib/storage-turing";
import { useAuthContext } from "@/contexts/AuthContext";
import type { TuringMessage } from "./types";

interface SendArgs {
  content?: string;
  audio?: {
    file: File;
    eventId: string;
  };
}

export function useTuringMessages(
  participantId: string | null | undefined,
  role: "client" | "responder" = "client",
) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const queryKey = ["turing-messages", participantId];

  const query = useQuery({
    queryKey,
    queryFn: async (): Promise<TuringMessage[]> => {
      if (!participantId) return [];
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data, error } = await client
        .from("turing_messages")
        .select("*")
        .eq("participant_id", participantId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as TuringMessage[];
    },
    enabled: !!participantId,
  });

  useEffect(() => {
    if (!participantId) return;
    // deno-lint-ignore no-explicit-any
    const client = supabase as any;
    const channel = client
      .channel(`turing-messages-${participantId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "turing_messages",
          filter: `participant_id=eq.${participantId}`,
        },
        () => queryClient.invalidateQueries({ queryKey }),
      )
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [participantId, queryClient]);

  const send = useMutation({
    mutationFn: async (args: SendArgs) => {
      if (!participantId) throw new Error("No participant");
      if (!user?.id) throw new Error("Not authenticated");

      let audioPath: string | null = null;
      const finalContent = args.content ?? null;

      if (args.audio) {
        const uploaded = await uploadTuringAudio(
          args.audio.eventId,
          participantId,
          args.audio.file,
          role === "client" ? "client" : "human",
        );
        audioPath = uploaded.path;
      }

      if (!finalContent && !audioPath) {
        throw new Error("Message must have content or audio");
      }

      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data, error } = await client
        .from("turing_messages")
        .insert({
          participant_id: participantId,
          sender_type: role,
          content: finalContent,
          audio_path: audioPath,
        })
        .select()
        .single();
      if (error) throw error;

      if (role === "client") {
        await client.functions.invoke("turing-ai-reply", {
          body: { participant_id: participantId },
        });
      }

      return data as TuringMessage;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  return {
    messages: query.data ?? [],
    isLoading: query.isLoading,
    send: send.mutateAsync,
    isSending: send.isPending,
  };
}
