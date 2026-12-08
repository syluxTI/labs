import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MeetingAta } from "@/lib/meeting-ata";

/**
 * ATAs (meeting minutes) per consulting session. One ATA per meeting, generated
 * from the session transcript by the `generate-meeting-ata` edge function and
 * then reviewed/approved by the consultant. Once `ata_status === 'approved'` the
 * client can download the ATA PDF in the matching card on /vanguard/consultorias.
 */
export interface SessionAtaRow {
  id: string;
  session_type: string | null;
  kr_number: number | null;
  session_date: string;
  status: string | null;
  transcript_status: string | null;
  ata: MeetingAta | null;
  ata_status: string | null;
  ata_generated_at: string | null;
  ata_approved_at: string | null;
}

const SELECT_COLS =
  "id, session_type, kr_number, session_date, status, transcript_status, ata, ata_status, ata_generated_at, ata_approved_at";

export const sessionAtasKey = (companyId: string | null | undefined) =>
  ["session-atas", companyId] as const;

/**
 * Lists the company's meetings (devolutiva + KR follow-ups + final) with their
 * ATA state, ordered chronologically. Polls every 3s while any ATA is still
 * generating so the row flips to "draft" automatically.
 */
export function useSessionAtas(companyId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: sessionAtasKey(companyId),
    queryFn: async (): Promise<SessionAtaRow[]> => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select(SELECT_COLS)
        .eq("company_id", companyId!)
        .in("session_type", ["devolutiva", "followup"])
        .order("session_date", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as SessionAtaRow[];
    },
    enabled: enabled && !!companyId,
    refetchInterval: (query) => {
      const rows = query.state.data as SessionAtaRow[] | undefined;
      if (!rows) return false;
      return rows.some((r) => r.ata_status === "generating") ? 3000 : false;
    },
  });
}

/** Invokes the edge function that generates an ATA from the session transcript. */
export function useGenerateAta() {
  return useMutation({
    mutationFn: async (sessionId: string): Promise<{ ok: boolean }> => {
      const { data, error } = await supabase.functions.invoke("generate-meeting-ata", {
        body: { session_id: sessionId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = data?.results?.[0];
      if (result && result.ok === false) {
        throw new Error(result.error || "Falha ao gerar ATA");
      }
      return { ok: true };
    },
  });
}
