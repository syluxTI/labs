import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TuringEvent, TuringPersona } from "./types";

export interface LuckyParticipant {
  participant_id: string;
  client_user_id: string;
  joined_at: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  company_name: string | null;
  segment: string | null;
}

export function useLuckyParticipant(eventId: string | null | undefined) {
  return useQuery({
    queryKey: ["turing-lucky-participant", eventId],
    queryFn: async (): Promise<LuckyParticipant | null> => {
      if (!eventId) return null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;

      const { data: row } = await client
        .from("turing_participants")
        .select("id, client_user_id, joined_at")
        .eq("event_id", eventId)
        .eq("is_lucky", true)
        .maybeSingle();
      if (!row) return null;

      // public.profiles for name + email + phone (canonical auth profile —
      // BRL-223 Fase 2b: maestro.business_profiles foi quarentenada).
      const { data: profile } = await client
        .from("profiles")
        .select("full_name, email, phone, company_id")
        .eq("id", row.client_user_id)
        .maybeSingle();

      // public.companies (shared) for company name + segment, resolved via
      // profiles.company_id.
      let company: { name: string | null; segment: string | null } | null = null;
      if (profile?.company_id) {
        const { data: companyRow } = await client
          .from("companies")
          .select("name, segment")
          .eq("id", profile.company_id)
          .maybeSingle();
        company = companyRow ?? null;
      }

      return {
        participant_id: row.id,
        client_user_id: row.client_user_id,
        joined_at: row.joined_at,
        full_name: profile?.full_name ?? null,
        email: profile?.email ?? null,
        phone: profile?.phone ?? null,
        company_name: company?.name ?? null,
        segment: company?.segment ?? null,
      };
    },
    enabled: !!eventId,
    // 15s pra alinhar com os outros hooks do Turing (useTuringActiveEvent /
    // useTuringJoin). A 5s cada tick disparava 3 queries sequenciais
    // (participante + profile + company) no console aberto durante o evento.
    refetchInterval: 15_000,
  });
}

export function useTuringEvents() {
  return useQuery({
    queryKey: ["turing-events"],
    queryFn: async (): Promise<TuringEvent[]> => {
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data, error } = await client
        .from("turing_events")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as TuringEvent[];
    },
  });
}

export function useTuringEventWithPersonas(eventId: string | null | undefined) {
  return useQuery({
    queryKey: ["turing-event", eventId],
    queryFn: async (): Promise<
      { event: TuringEvent; personas: TuringPersona[] } | null
    > => {
      if (!eventId) return null;
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const [{ data: event }, { data: personas }] = await Promise.all([
        client.from("turing_events").select("*").eq("id", eventId).single(),
        client
          .from("turing_personas")
          .select("*")
          .eq("event_id", eventId)
          .order("created_at", { ascending: true }),
      ]);
      if (!event) return null;
      return {
        event: event as TuringEvent,
        personas: (personas ?? []) as TuringPersona[],
      };
    },
    enabled: !!eventId,
  });
}

export function useCreateTuringEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string }) => {
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data, error } = await client
        .from("turing_events")
        .insert({ name: input.name })
        .select()
        .single();
      if (error) throw error;
      return data as TuringEvent;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["turing-events"] });
    },
  });
}

export function useUpsertPersona() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: Partial<TuringPersona> & {
        event_id: string;
        display_name: string;
        system_prompt: string;
      },
    ) => {
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data, error } = await client
        .from("turing_personas")
        .upsert(input, { onConflict: "id" })
        .select()
        .single();
      if (error) throw error;
      return data as TuringPersona;
    },
    onSuccess: (persona) => {
      queryClient.invalidateQueries({ queryKey: ["turing-event", persona.event_id] });
    },
  });
}

export function useAssignParticipants() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { event_id: string; client_user_ids: string[] }) => {
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data, error } = await client.functions.invoke(
        "turing-assign-participants",
        { body: args },
      );
      if (error) throw error;
      return data as { inserted: number; skipped: number };
    },
    onSuccess: (_, args) => {
      queryClient.invalidateQueries({ queryKey: ["turing-event", args.event_id] });
    },
  });
}

export function useEventLifecycle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      event_id: string;
      action: "start" | "close" | "reveal";
    }) => {
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data, error } = await client.functions.invoke(
        "turing-event-lifecycle",
        { body: args },
      );
      if (error) throw error;
      return data as { event_id: string; status: string };
    },
    onSuccess: (_, args) => {
      queryClient.invalidateQueries({ queryKey: ["turing-events"] });
      queryClient.invalidateQueries({ queryKey: ["turing-event", args.event_id] });
    },
  });
}
