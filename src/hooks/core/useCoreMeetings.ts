import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import {
  CORE_EXTRACTION_POLL_MS,
  isExtractionRunning,
} from "@/lib/core-extraction-status";
import type { CoreDatabase } from "@/integrations/supabase/core-types";

export type CoreMeeting =
  CoreDatabase["core"]["Tables"]["meetings"]["Row"];
export type CoreMeetingInsert =
  CoreDatabase["core"]["Tables"]["meetings"]["Insert"];

export type CoreMeetingKind =
  | "entrevista_dono"
  | "entrevista_lider"
  | "reuniao_quinzenal"
  | "devolutiva"
  | "consolidacao"
  | "other";

const meetingsKey = (cycleId: string, kind?: CoreMeetingKind) =>
  ["core", "meetings", cycleId, kind ?? "all"] as const;

/**
 * List all meetings for a cycle, optionally filtered by kind. Sorted
 * upcoming-first, then most-recent past.
 */
export function useCoreMeetings(
  cycleId: string | undefined,
  kind?: CoreMeetingKind,
) {
  return useQuery({
    queryKey: cycleId
      ? meetingsKey(cycleId, kind)
      : ["core", "meetings", "none"],
    queryFn: async (): Promise<CoreMeeting[]> => {
      if (!cycleId) return [];
      let q = coreClient
        .from("meetings")
        .select("*")
        .eq("cycle_id", cycleId)
        .order("session_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (kind) q = q.eq("kind", kind);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as CoreMeeting[];
    },
    enabled: !!cycleId,
  });
}

/**
 * Schedule a new meeting:
 *   1. Insert the row in core.meetings.
 *   2. Invoke the `core-create-meeting` edge function — it creates the
 *      Google Calendar event + Meet link and writes meeting_url back.
 *
 * Returns the row including the meeting_url once the edge call completes.
 */
export function useScheduleCoreMeeting() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (
      payload: Omit<CoreMeetingInsert, "scheduled_by">,
    ): Promise<CoreMeeting> => {
      if (!user) throw new Error("Não autenticado.");

      const insert: CoreMeetingInsert = {
        ...payload,
        scheduled_by: user.id,
      };

      const { data: created, error: insertErr } = await coreClient
        .from("meetings")
        .insert(insert)
        .select("*")
        .single();

      if (insertErr) throw insertErr;

      // Try to create the GMeet link. If the edge function fails the row
      // still exists — the consultor can retry from the UI.
      const { error: fnErr } = await supabase.functions.invoke(
        "core-create-meeting",
        { body: { meeting_id: created.id } },
      );
      if (fnErr) {
        console.warn("core-create-meeting failed", fnErr);
      }

      // Re-read so meeting_url is reflected
      const { data: refreshed } = await coreClient
        .from("meetings")
        .select("*")
        .eq("id", created.id)
        .single();

      return (refreshed ?? created) as CoreMeeting;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["core", "meetings", data.cycle_id] });
      toast({
        title: "Reunião agendada",
        description: data.meeting_url
          ? "Link do Google Meet criado."
          : "Salvo, mas o link do Meet não foi gerado. Tente reabrir o evento.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao agendar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Duração fixa da reunião quinzenal (team meeting da Execução Guiada). */
export const QUINZENAL_DURATION_MINUTES = 90;
/** Intervalo entre reuniões quinzenais — usado pra sugerir a próxima data. */
export const QUINZENAL_INTERVAL_DAYS = 14;

/**
 * Soma `minutes` a um horário "HH:MM" ou "HH:MM:SS" e devolve "HH:MM:SS",
 * truncando em 23:59:00 pra não estourar o dia (start tardio + 1h30).
 */
export function addMinutesToTime(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}:00`;
}

/**
 * Agenda UMA reunião quinzenal da Execução Guiada (1h30) e dispara o
 * `core-create-meeting` (best-effort — a linha já existe e o link pode ser
 * regerado depois via `useRetryCoreMeetingLink`). A próxima quinzenal só é
 * agendada depois que a anterior for concluída — o gate vive no console
 * (BRL-240: não pré-agendar a série inteira).
 */
export function useScheduleQuinzenalMeeting() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: {
      cycle_id: string;
      engagement_id: string;
      consultant_user_id: string;
      /** Dono do engagement — participante "principal" mostrado na agenda. */
      participant_user_id: string | null;
      session_date: string; // YYYY-MM-DD
      start_time: string; // "HH:MM" ou "HH:MM:SS"
      title?: string;
    }): Promise<{ created: CoreMeeting; withLink: boolean }> => {
      if (!user) throw new Error("Não autenticado.");
      const start =
        payload.start_time.length === 5
          ? `${payload.start_time}:00`
          : payload.start_time;
      const end = addMinutesToTime(payload.start_time, QUINZENAL_DURATION_MINUTES);

      const row: CoreMeetingInsert = {
        cycle_id: payload.cycle_id,
        engagement_id: payload.engagement_id,
        kind: "reuniao_quinzenal",
        pilar: null,
        title: payload.title?.trim() || "Reunião Quinzenal",
        consultant_user_id: payload.consultant_user_id,
        participant_user_id: payload.participant_user_id,
        leader_contact_id: null,
        session_date: payload.session_date,
        start_time: start,
        end_time: end,
        status: "scheduled",
        scheduled_by: user.id,
      };

      const { data: created, error: insertErr } = await coreClient
        .from("meetings")
        .insert(row)
        .select("*")
        .single();
      if (insertErr) throw insertErr;

      const { error: fnErr } = await supabase.functions.invoke(
        "core-create-meeting",
        { body: { meeting_id: created.id } },
      );
      if (fnErr) console.warn("core-create-meeting failed", created.id, fnErr);

      return { created: created as CoreMeeting, withLink: !fnErr };
    },
    onSuccess: ({ created, withLink }) => {
      qc.invalidateQueries({ queryKey: ["core", "meetings", created.cycle_id] });
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      toast({
        title: "Reunião quinzenal agendada",
        description: withLink
          ? "Link do Google Meet criado."
          : "Salva sem link do Meet — gere o link pelo botão da reunião.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao agendar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Marca uma reunião como concluída manualmente. Fallback pro caso em que a
 * transcrição não foi puxada (`not_available`) — sem isso a próxima quinzenal
 * ficaria travada, já que a conclusão automática depende da transcrição.
 */
export function useCompleteCoreMeeting() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { data, error } = await coreClient
        .from("meetings")
        .update({ status: "completed" })
        .eq("id", meetingId)
        .select()
        .single();
      if (error) throw error;
      return data as CoreMeeting;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      toast({ title: "Reunião marcada como concluída" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao concluir reunião",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Registra a resposta do staff à pergunta "o cliente compareceu?" de uma
 * entrevista (dono/líder) cuja transcrição não foi puxada. "Não" também
 * marca a reunião como no_show — o poller para de buscar transcrição e o
 * card entra em "Aguardando reagendamento". Reagendar via
 * core-reschedule-meeting reseta a resposta.
 */
export function useMarkMeetingAttendance() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async ({
      meetingId,
      attended,
    }: {
      meetingId: string;
      attended: boolean;
    }) => {
      const patch: CoreDatabase["core"]["Tables"]["meetings"]["Update"] = {
        attendance_answer: attended ? "attended" : "no_show",
        attendance_marked_by: user?.id ?? null,
        attendance_marked_at: new Date().toISOString(),
      };
      if (!attended) patch.status = "no_show";
      const { data, error } = await coreClient
        .from("meetings")
        .update(patch)
        .eq("id", meetingId)
        .select()
        .single();
      if (error) throw error;
      return data as CoreMeeting;
    },
    onSuccess: (_data, { attended }) => {
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      qc.invalidateQueries({ queryKey: ["core", "meeting"] });
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      if (attended) {
        toast({
          title: "Comparecimento registrado",
          description: "Seguimos aguardando a transcrição da reunião.",
        });
      } else {
        toast({
          title: "Registrado: cliente não compareceu",
          description: "A entrevista precisa ser reagendada.",
        });
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao registrar comparecimento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Cancel a meeting (deletes the GCal event, marks status='cancelled',
 * clears meeting_url).
 */
export function useCancelCoreMeeting() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { error } = await supabase.functions.invoke(
        "core-delete-meeting",
        { body: { meeting_id: meetingId } },
      );
      if (error) throw error;
      return meetingId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      toast({ title: "Reunião cancelada" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao cancelar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Retry calendar-event creation for an already-existing meeting row that
 * doesn't have a meeting_url (edge call previously failed).
 */
export function useRetryCoreMeetingLink() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { error } = await supabase.functions.invoke(
        "core-create-meeting",
        { body: { meeting_id: meetingId } },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      toast({ title: "Link do Meet gerado" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao gerar link",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Fetch a single meeting by id (used by the entrevista roteiro page).
 */
export function useCoreMeeting(meetingId: string | undefined) {
  return useQuery({
    queryKey: meetingId
      ? (["core", "meeting", meetingId] as const)
      : (["core", "meeting", "none"] as const),
    queryFn: async (): Promise<CoreMeeting | null> => {
      if (!meetingId) return null;
      const { data, error } = await coreClient
        .from("meetings")
        .select("*")
        .eq("id", meetingId)
        .maybeSingle();
      if (error) throw error;
      return (data as CoreMeeting) ?? null;
    },
    enabled: !!meetingId,
    // A extração roda em background na edge function e a invocação volta na
    // hora — ninguém avisa a UI quando termina. Enquanto houver corrida viva,
    // reconsulta; parado o `processing`, para de consultar.
    refetchInterval: (query) => {
      const m = query.state.data;
      return isExtractionRunning(m?.extraction_status, m?.extraction_started_at)
        ? CORE_EXTRACTION_POLL_MS
        : false;
    },
  });
}

/**
 * Trigger the AI extraction pipeline for a meeting that already has a
 * transcript saved. Calls `core-extract-interview`, which writes back
 * to `extraction` + `extraction_status`.
 *
 * A função ACEITA e roda em background (a chamada inteira dentro do request
 * estourava o teto do gateway em transcripts longos), então o retorno aqui é
 * "começou", não "terminou". Quem mostra o fim é o `extraction_status` — o
 * `useCoreMeeting` reconsulta sozinho enquanto a corrida está viva.
 */
export function useExtractInterview() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { data, error } = await supabase.functions.invoke(
        "core-extract-interview",
        { body: { meeting_id: meetingId } },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { meetingId, ...data } as {
        meetingId: string;
        skipped?: string;
      };
    },
    onSuccess: ({ meetingId, skipped }) => {
      qc.invalidateQueries({ queryKey: ["core", "meeting", meetingId] });
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      toast(
        skipped === "already_running"
          ? {
            title: "Extração já está rodando",
            description: "Aguarde o fim da corrida em andamento.",
          }
          : {
            title: "Extração iniciada",
            description:
              "Roda em segundo plano (pode levar alguns minutos). As respostas aparecem sozinhas quando terminar.",
          },
      );
    },
    onError: (err: Error) => {
      toast({
        title: "Erro na extração",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Manually re-pull a meeting's Google Meet transcript/recording — the
 * "Buscar transcrição" button. Invokes `core-fetch-meeting-artifacts` for a
 * single meeting and refreshes the meeting query. Useful when the cron marked
 * the meeting `not_available` before Google finished generating the
 * transcript, or to pull on demand instead of waiting for the 5-min poller.
 */
export function useFetchMeetingArtifacts() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { data, error } = await supabase.functions.invoke(
        "core-fetch-meeting-artifacts",
        { body: { meeting_id: meetingId } },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { meetingId, ...data } as {
        meetingId: string;
        results?: Array<{ transcript_status?: string }>;
      };
    },
    onSuccess: ({ meetingId, results }) => {
      qc.invalidateQueries({ queryKey: ["core", "meeting", meetingId] });
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      const status = results?.[0]?.transcript_status;
      toast({
        title: status === "ready" ? "Transcrição encontrada" : "Busca concluída",
        description:
          status === "ready"
            ? "A transcrição foi puxada do Google Meet."
            : status === "not_available"
              ? "O Google não tem transcrição para essa reunião — a transcrição não foi ativada durante a call."
              : status === "processing"
                ? "Reunião ainda em andamento ou transcrição sendo gerada. Tente novamente em alguns minutos."
                : "Nada novo para puxar.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao buscar transcrição",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
