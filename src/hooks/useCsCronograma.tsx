import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export type CronogramaTeam = "cs" | "consultant";

export interface CronogramaAttendee {
  id: string;
  consultant_id: string;
  full_name: string | null;
  avatar_url: string | null;
}

export interface CsCronogramaEvent {
  id: string;
  owner_id: string;
  team: CronogramaTeam;
  title: string;
  description: string | null;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  color: string | null;
  created_at: string;
  updated_at: string;
  owner?: {
    full_name: string | null;
    avatar_url: string | null;
  } | null;
  attendees?: CronogramaAttendee[];
}

export interface CsCronogramaEventInput {
  title: string;
  event_date: string;
  start_time?: string | null;
  end_time?: string | null;
  description?: string | null;
  location?: string | null;
  color?: string | null;
  attendee_ids?: string[];
}

const TABLE = "cs_cronograma_events";
const ATTENDEES_TABLE = "cs_cronograma_event_attendees";
const QUERY_ROOT = "cs-cronograma";

const monthRange = (month: Date) => ({
  from: format(startOfMonth(month), "yyyy-MM-dd"),
  to: format(endOfMonth(month), "yyyy-MM-dd"),
  key: format(startOfMonth(month), "yyyy-MM"),
});

const todayKey = () => format(new Date(), "yyyy-MM-dd");

// Carrega attendees + owner para uma lista de eventos em poucas queries.
async function enrichEvents(
  events: CsCronogramaEvent[],
  client: any,
): Promise<CsCronogramaEvent[]> {
  if (events.length === 0) return events;

  const eventIds = events.map((e) => e.id);
  const ownerIds = Array.from(new Set(events.map((e) => e.owner_id)));

  const [attendeesRes, profilesRes] = await Promise.all([
    client
      .schema('vanguard')
      .from(ATTENDEES_TABLE)
      .select("id, event_id, consultant_id")
      .in("event_id", eventIds),
    client
      .from("profiles")
      .select("id, full_name, avatar_url")
      .in("id", ownerIds),
  ]);

  const attendeeRows = (attendeesRes.data || []) as Array<{
    id: string;
    event_id: string;
    consultant_id: string;
  }>;

  const attendeeConsultantIds = Array.from(
    new Set(attendeeRows.map((a) => a.consultant_id).filter((id) => !ownerIds.includes(id))),
  );

  let extraProfiles: any[] = [];
  if (attendeeConsultantIds.length > 0) {
    const { data } = await client
      .from("profiles")
      .select("id, full_name, avatar_url")
      .in("id", attendeeConsultantIds);
    extraProfiles = data || [];
  }

  const profileMap = new Map<string, { full_name: string | null; avatar_url: string | null }>(
    [...(profilesRes.data || []), ...extraProfiles].map((p: any) => [
      p.id,
      { full_name: p.full_name, avatar_url: p.avatar_url },
    ]),
  );

  const attendeesByEventId = new Map<string, CronogramaAttendee[]>();
  for (const a of attendeeRows) {
    const profile = profileMap.get(a.consultant_id);
    const list = attendeesByEventId.get(a.event_id) ?? [];
    list.push({
      id: a.id,
      consultant_id: a.consultant_id,
      full_name: profile?.full_name ?? null,
      avatar_url: profile?.avatar_url ?? null,
    });
    attendeesByEventId.set(a.event_id, list);
  }

  return events.map((e) => ({
    ...e,
    owner: profileMap.get(e.owner_id) ?? null,
    attendees: attendeesByEventId.get(e.id) ?? [],
  }));
}

async function fetchEventIdsWhereImAttendee(client: any, userId: string): Promise<string[]> {
  const { data, error } = await client
    .schema('vanguard')
    .from(ATTENDEES_TABLE)
    .select("event_id")
    .eq("consultant_id", userId);
  if (error) throw error;
  return ((data || []) as Array<{ event_id: string }>).map((r) => r.event_id);
}

export function useUserTeam(): CronogramaTeam | null {
  const { role } = useAuthContext();
  if (role === "cs") return "cs";
  if (role === "consultant") return "consultant";
  return null;
}

export function useMyCronogramaEvents(month: Date) {
  const { user } = useAuthContext();
  const team = useUserTeam();
  const { from, to, key } = monthRange(month);

  return useQuery({
    queryKey: [QUERY_ROOT, "mine", user?.id, team, key],
    enabled: !!user?.id && !!team,
    staleTime: 60_000,
    queryFn: async (): Promise<CsCronogramaEvent[]> => {
      if (!user?.id || !team) return [];
      const client = supabase as any;

      const [ownRes, attendedIds] = await Promise.all([
        client
          .schema('vanguard')
          .from(TABLE)
          .select("*")
          .eq("owner_id", user.id)
          .eq("team", team)
          .gte("event_date", from)
          .lte("event_date", to),
        fetchEventIdsWhereImAttendee(client, user.id),
      ]);
      if (ownRes.error) throw ownRes.error;

      const own = (ownRes.data || []) as CsCronogramaEvent[];

      let attended: CsCronogramaEvent[] = [];
      if (attendedIds.length > 0) {
        const { data, error } = await client
          .schema('vanguard')
          .from(TABLE)
          .select("*")
          .in("id", attendedIds)
          .eq("team", team)
          .gte("event_date", from)
          .lte("event_date", to);
        if (error) throw error;
        attended = (data || []) as CsCronogramaEvent[];
      }

      const byId = new Map<string, CsCronogramaEvent>();
      for (const e of own) byId.set(e.id, e);
      for (const e of attended) byId.set(e.id, e);

      const merged = Array.from(byId.values()).sort((a, b) => {
        if (a.event_date !== b.event_date) return a.event_date.localeCompare(b.event_date);
        return (a.start_time ?? "").localeCompare(b.start_time ?? "");
      });

      return enrichEvents(merged, client);
    },
  });
}

export function useTeamCronogramaEvents(month: Date) {
  const { user } = useAuthContext();
  const team = useUserTeam();
  const { from, to, key } = monthRange(month);

  return useQuery({
    queryKey: [QUERY_ROOT, "team", user?.id, team, key],
    enabled: !!user?.id && !!team,
    staleTime: 60_000,
    queryFn: async (): Promise<CsCronogramaEvent[]> => {
      if (!team) return [];
      const client = supabase as any;
      const { data: events, error } = await client
        .schema('vanguard')
        .from(TABLE)
        .select("*")
        .eq("team", team)
        .gte("event_date", from)
        .lte("event_date", to)
        .order("event_date", { ascending: true })
        .order("start_time", { ascending: true, nullsFirst: true });
      if (error) throw error;
      return enrichEvents((events || []) as CsCronogramaEvent[], client);
    },
  });
}

// Eventos do time consultor no mês — usado na agenda do consultor para mostrar
// reuniões internas que bloqueiam a disponibilidade do consultor.
export function useConsultantTeamEventsInMonth(month: Date) {
  const { user } = useAuthContext();
  const { from, to, key } = monthRange(month);

  return useQuery({
    queryKey: [QUERY_ROOT, "consultant-team-month", key],
    enabled: !!user?.id,
    staleTime: 60_000,
    queryFn: async (): Promise<CsCronogramaEvent[]> => {
      const client = supabase as any;
      const { data, error } = await client
        .schema('vanguard')
        .from(TABLE)
        .select("*")
        .eq("team", "consultant")
        .gte("event_date", from)
        .lte("event_date", to)
        .order("event_date", { ascending: true })
        .order("start_time", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return enrichEvents((data || []) as CsCronogramaEvent[], client);
    },
  });
}

export function useTodayCronogramaEvents() {
  const { user } = useAuthContext();
  const team = useUserTeam();
  const today = todayKey();

  return useQuery({
    queryKey: [QUERY_ROOT, "today", user?.id, team, today],
    enabled: !!user?.id && !!team,
    staleTime: 60_000,
    queryFn: async (): Promise<CsCronogramaEvent[]> => {
      if (!user?.id || !team) return [];
      const client = supabase as any;

      const [ownRes, attendedIds] = await Promise.all([
        client
          .schema('vanguard')
          .from(TABLE)
          .select("*")
          .eq("owner_id", user.id)
          .eq("team", team)
          .eq("event_date", today),
        fetchEventIdsWhereImAttendee(client, user.id),
      ]);
      if (ownRes.error) throw ownRes.error;

      const own = (ownRes.data || []) as CsCronogramaEvent[];

      let attended: CsCronogramaEvent[] = [];
      if (attendedIds.length > 0) {
        const { data, error } = await client
          .schema('vanguard')
          .from(TABLE)
          .select("*")
          .in("id", attendedIds)
          .eq("team", team)
          .eq("event_date", today);
        if (error) throw error;
        attended = (data || []) as CsCronogramaEvent[];
      }

      const byId = new Map<string, CsCronogramaEvent>();
      for (const e of own) byId.set(e.id, e);
      for (const e of attended) byId.set(e.id, e);

      const merged = Array.from(byId.values()).sort((a, b) =>
        (a.start_time ?? "").localeCompare(b.start_time ?? ""),
      );

      return enrichEvents(merged, client);
    },
  });
}

async function syncAttendees(
  client: any,
  eventId: string,
  addedBy: string,
  attendeeIds: string[],
) {
  // Substitui o conjunto de attendees do evento pelos ids passados.
  // Apaga quem saiu e insere os novos. ON CONFLICT é evitado removendo antes os
  // que ficaram (ou seja, só inserimos quem realmente é novo).
  const { data: currentRows, error: readErr } = await client
    .schema('vanguard')
    .from(ATTENDEES_TABLE)
    .select("id, consultant_id")
    .eq("event_id", eventId);
  if (readErr) throw readErr;

  const current = (currentRows || []) as Array<{ id: string; consultant_id: string }>;
  const currentIds = new Set(current.map((r) => r.consultant_id));
  const desired = new Set(attendeeIds);

  const toRemove = current
    .filter((r) => !desired.has(r.consultant_id))
    .map((r) => r.id);
  const toAdd = attendeeIds.filter((id) => !currentIds.has(id));

  if (toRemove.length > 0) {
    const { error } = await client.schema('vanguard').from(ATTENDEES_TABLE).delete().in("id", toRemove);
    if (error) throw error;
  }

  if (toAdd.length > 0) {
    const rows = toAdd.map((cid) => ({
      event_id: eventId,
      consultant_id: cid,
      added_by: addedBy,
    }));
    const { error } = await client.schema('vanguard').from(ATTENDEES_TABLE).insert(rows);
    if (error) throw error;
  }
}

function invalidateAll(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: [QUERY_ROOT] });
  queryClient.invalidateQueries({ queryKey: ["all-consultant-internal-events"] });
}

export function useCreateCronogramaEvent() {
  const { user } = useAuthContext();
  const team = useUserTeam();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CsCronogramaEventInput): Promise<CsCronogramaEvent> => {
      if (!user?.id) throw new Error("Voce precisa estar autenticado");
      if (!team) throw new Error("Apenas CS ou consultoria podem criar eventos");
      const client = supabase as any;
      const payload = {
        owner_id: user.id,
        team,
        title: input.title,
        event_date: input.event_date,
        start_time: input.start_time ?? null,
        end_time: input.end_time ?? null,
        description: input.description ?? null,
        location: input.location ?? null,
        color: input.color ?? null,
      };
      const { data, error } = await client
        .schema('vanguard')
        .from(TABLE)
        .insert(payload)
        .select("*")
        .single();
      if (error) throw error;

      const event = data as CsCronogramaEvent;
      const attendeeIds = (input.attendee_ids ?? []).filter((id) => id && id !== user.id);
      if (attendeeIds.length > 0 && team === "consultant") {
        await syncAttendees(client, event.id, user.id, attendeeIds);
      }
      return event;
    },
    onSuccess: () => {
      invalidateAll(queryClient);
      toast.success("Evento criado");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Nao foi possivel criar o evento");
    },
  });
}

export function useUpdateCronogramaEvent() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<CsCronogramaEventInput>;
    }): Promise<CsCronogramaEvent> => {
      if (!user?.id) throw new Error("Voce precisa estar autenticado");
      const client = supabase as any;
      const {
        owner_id: _owner,
        team: _team,
        attendee_ids,
        ...safe
      } = patch as any;
      const { data, error } = await client
        .schema('vanguard')
        .from(TABLE)
        .update(safe)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;

      const event = data as CsCronogramaEvent;
      if (attendee_ids !== undefined && event.team === "consultant") {
        const cleaned = (attendee_ids as string[]).filter((aid) => aid && aid !== event.owner_id);
        await syncAttendees(client, id, user.id, cleaned);
      }
      return event;
    },
    onSuccess: () => {
      invalidateAll(queryClient);
      toast.success("Evento atualizado");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Nao foi possivel atualizar o evento");
    },
  });
}

export function useDeleteCronogramaEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<string> => {
      const client = supabase as any;
      const { error } = await client.schema('vanguard').from(TABLE).delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      invalidateAll(queryClient);
      toast.success("Evento removido");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Nao foi possivel remover o evento");
    },
  });
}

// O próprio convidado sai de um evento (não apaga o evento, só a participação).
export function useLeaveCronogramaEvent() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (eventId: string): Promise<string> => {
      if (!user?.id) throw new Error("Voce precisa estar autenticado");
      const client = supabase as any;
      const { error } = await client
        .schema('vanguard')
        .from(ATTENDEES_TABLE)
        .delete()
        .eq("event_id", eventId)
        .eq("consultant_id", user.id);
      if (error) throw error;
      return eventId;
    },
    onSuccess: () => {
      invalidateAll(queryClient);
      toast.success("Voce saiu do evento");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Nao foi possivel sair do evento");
    },
  });
}
