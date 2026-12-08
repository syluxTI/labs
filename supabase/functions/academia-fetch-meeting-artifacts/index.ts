/**
 * academia-fetch-meeting-artifacts
 *
 * Busca a transcrição de uma reunião da Academia no Google Meet e grava em
 * `academia.meetings`.
 *
 * Adaptação de `core-fetch-meeting-artifacts`, bem mais curta porque a Academia
 * não tem entrevista de líder, quinzenal nem extração de roteiro — só a
 * devolutiva. O que foi mantido inteiro são as três coisas que aquele arquivo
 * aprendeu na marca:
 *
 *   1. Uma reunião pode ter VÁRIOS conference records (alguém cai e volta).
 *      `selectRelevantConferenceRecords` junta os pedaços em vez de pegar só o
 *      último — pegar o último perde a maior parte da conversa.
 *   2. Um transcript pode vir `FILE_GENERATED` com ZERO falas (visto em
 *      produção). Marcar como pronto uma transcrição vazia manda o gerador de
 *      ata para um loop de erro; aqui isso conta como "não disponível".
 *   3. Sem transcrição nativa, ainda há o Doc de anotações do Gemini anexado ao
 *      evento — reunião que aconteceu de verdade continua recuperável.
 */
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

// O client tipado por default não aceita `.schema("academia")` quando o
// parâmetro é anotado — os tipos gerados cobrem só o schema public. Genérico
// solto aqui, como as demais funções da Academia fazem.
// deno-lint-ignore no-explicit-any
type Admin = SupabaseClient<any, any, any>;
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  getWorkspaceAccessToken,
  selectRelevantConferenceRecords,
  conferenceRecordWindow,
  filterConferenceRecordsToWindow,
  fetchAllTranscriptEntries,
  fetchParticipantNameMap,
  sortTranscriptEntries,
  extractDriveFileId,
  pickGeminiNotesAttachment,
} from "../_shared/google-workspace.ts";

const FN = "academia-fetch-meeting-artifacts";
const log = createLogger(FN);

interface MeetingRow {
  id: string;
  meeting_code: string | null;
  google_calendar_event_id: string | null;
  session_date: string;
  start_time: string | null;
  end_time: string | null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function formatTimestamp(iso: string): string {
  if (!iso) return "00:00";
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** Doc "Anotações do Gemini" anexado ao evento, exportado como texto. */
async function buscarNotasGemini(
  meeting: MeetingRow,
  accessToken: string,
): Promise<string | null> {
  if (!meeting.google_calendar_event_id) return null;
  try {
    const evResp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${meeting.google_calendar_event_id}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!evResp.ok) return null;
    const ev = await evResp.json();
    const anexo = pickGeminiNotesAttachment(ev.attachments ?? []);
    if (!anexo) return null;

    const fileId = extractDriveFileId(anexo.fileUrl ?? "");
    if (!fileId) return null;

    const exp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/plain`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!exp.ok) return null;
    const texto = await exp.text();
    return texto.trim() || null;
  } catch (e) {
    log.warn("gemini_fallback_falhou", { meetingId: meeting.id, error: String(e) });
    return null;
  }
}

async function buscarTranscricao(
  admin: Admin,
  meeting: MeetingRow,
  accessToken: string,
): Promise<{ status: string; motivo?: string }> {
  if (!meeting.meeting_code) {
    return { status: "not_available", motivo: "sem_meeting_code" };
  }

  const confResp = await fetch(
    `https://meet.googleapis.com/v2/conferenceRecords?filter=space.meeting_code="${meeting.meeting_code}"`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );

  if (!confResp.ok) {
    const erro = await confResp.text();
    log.error("conference_records_falhou", {
      meetingId: meeting.id,
      httpStatus: confResp.status,
      error: erro.slice(0, 300),
    });
    await admin.schema("academia").from("meetings")
      .update({ transcript_status: "failed", transcript_pulled_at: new Date().toISOString() })
      .eq("id", meeting.id);
    return { status: "failed", motivo: erro.slice(0, 200) };
  }

  const confData = await confResp.json();
  const records = (confData.conferenceRecords ?? []) as Array<{
    name: string;
    startTime?: string;
    endTime?: string;
  }>;

  let texto: string | null = null;
  let entries: unknown[] | null = null;
  let status = "not_available";

  // Só as sessões que caem na janela da reunião agendada. Sem isto, um link
  // do Meet usado em duas reuniões diferentes faz a sessão mais longa do espaço
  // virar a transcrição de quem não estava nela.
  const janela = conferenceRecordWindow(
    meeting.session_date,
    meeting.start_time,
    meeting.end_time,
  );
  const naJanela = filterConferenceRecordsToWindow(records, janela);
  if (naJanela.length < records.length) {
    log.warn("conference_records_fora_da_janela", {
      meetingId: meeting.id,
      total: records.length,
      mantidos: naJanela.length,
    });
  }

  if (naJanela.length > 0) {
    // Segundo parâmetro é a folga entre sessões (default 10 min), não a data.
    const relevantes = selectRelevantConferenceRecords(naJanela);
    const brutas: Array<{ participant?: string; text?: string; startTime?: string }> = [];
    const nomes = new Map<string, string>();
    let algumPronto = false;
    let algumProcessando = false;

    for (const rec of relevantes) {
      const tResp = await fetch(
        `https://meet.googleapis.com/v2/${rec.name}/transcripts`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (!tResp.ok) continue;
      const tData = await tResp.json();
      for (const t of (tData.transcripts ?? []) as Array<{ name: string; state?: string }>) {
        if (t.state === "FILE_GENERATED") {
          algumPronto = true;
          brutas.push(...(await fetchAllTranscriptEntries(t.name, accessToken)));
        } else if (t.state === "STARTED" || t.state === "ENDED") {
          algumProcessando = true;
        }
      }
      const mapa = await fetchParticipantNameMap(rec.name, accessToken);
      for (const [k, v] of mapa) nomes.set(k, v);
    }

    // Arquivo gerado com zero falas conta como sem transcrição — ver o
    // cabeçalho. É o caso que faz o gerador de ata rodar em cima do nada.
    if (algumPronto && brutas.length === 0) {
      log.warn("transcricao_gerada_mas_vazia", { meetingId: meeting.id });
      algumPronto = false;
    }

    if (algumPronto) {
      const ordenadas = sortTranscriptEntries(brutas).map((e) => ({
        participant: (e.participant && nomes.get(e.participant)) || "Desconhecido",
        text: e.text ?? "",
        startTime: e.startTime ?? "",
      }));
      entries = ordenadas;
      texto = ordenadas
        .map((e) => `[${formatTimestamp(e.startTime)}] ${e.participant}: ${e.text}`)
        .join("\n");
      status = "ready";
    } else if (algumProcessando) {
      status = "processing";
    }
  }

  if (status === "not_available") {
    const notas = await buscarNotasGemini(meeting, accessToken);
    if (notas) {
      texto = notas;
      entries = null;
      status = "ready";
    }
  }

  const update: Record<string, unknown> = {
    transcript_status: status,
    transcript_pulled_at: new Date().toISOString(),
  };
  if (texto) update.transcript = texto;
  if (entries) update.transcript_entries = entries;
  // Transcrição puxada = a reunião aconteceu. É o que permite o gate da
  // conclusão saber que a devolutiva foi realizada.
  if (status === "ready") update.status = "completed";

  const { error } = await admin.schema("academia").from("meetings")
    .update(update).eq("id", meeting.id);
  if (error) throw error;

  return { status };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if (auth !== `Bearer ${serviceKey}`) {
      const admin0 = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: u } = await admin0.auth.getUser(auth.replace("Bearer ", ""));
      if (!u?.user) return json({ error: "Unauthorized" }, 401);
      const { data: staff } = await admin0.rpc("is_internal_staff", { _user_id: u.user.id });
      if (staff !== true) return json({ error: "Apenas a equipe" }, 403);
    }

    const { meeting_id } = await req.json().catch(() => ({}));
    if (!meeting_id) return json({ error: "meeting_id é obrigatório" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: meeting, error } = await admin
      .schema("academia").from("meetings")
      .select("id, meeting_code, google_calendar_event_id, session_date, start_time, end_time")
      .eq("id", meeting_id)
      .single<MeetingRow>();
    if (error || !meeting) return json({ error: "Reunião não encontrada" }, 404);

    const accessToken = await getWorkspaceAccessToken();
    const r = await buscarTranscricao(admin, meeting, accessToken);
    return json(r);
  } catch (err) {
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  }
});
