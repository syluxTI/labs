/**
 * academia-create-meeting
 *
 * Cria o evento no Google Calendar com link do Meet para uma linha de
 * `academia.meetings` e grava de volta `meeting_url`, `meeting_code` e
 * `google_calendar_event_id`.
 *
 * Adaptação de `core-create-meeting`, mais curta porque a Academia não tem
 * ciclo, engagement, pilar nem contato de líder: os participantes são o
 * professor e o aluno, e ponto.
 *
 * Dois detalhes herdados que NÃO são preferência de estilo:
 *
 *   - Quem cria o evento é a conta de serviço do Workspace, não o professor. O
 *     host real do Meet é ela; o professor entra como convidado.
 *   - O space do Meet é PRÉ-CRIADO com transcrição ligada e depois anexado ao
 *     evento. Um Meet nascido do `createRequest` do Calendar vem com transcrição
 *     desligada e nunca produziria transcrição para buscarmos depois.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  getWorkspaceAccessToken,
  createMeetSpaceWithTranscription,
} from "../_shared/google-workspace.ts";

const FN = "academia-create-meeting";
const log = createLogger(FN);

interface MeetingRow {
  id: string;
  matricula_id: string;
  company_id: string;
  kind: string;
  title: string;
  consultant_user_id: string;
  /** O professor que o CS convidou. Só existe em reunião avulsa. */
  guest_user_id: string | null;
  user_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const token = authHeader.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const isServiceRole = token === serviceRoleKey;

    if (!isServiceRole) {
      const comoUsuario = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user }, error } = await comoUsuario.auth.getUser();
      if (error || !user) return json({ error: "Unauthorized" }, 401);
    }

    const { meeting_id } = await req.json().catch(() => ({}));
    if (!meeting_id) return json({ error: "meeting_id é obrigatório" }, 400);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      serviceRoleKey,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const { data: meeting, error: meetingErr } = await admin
      .schema("academia")
      .from("meetings")
      .select(
        "id, matricula_id, company_id, kind, title, consultant_user_id, guest_user_id, user_id, session_date, start_time, end_time",
      )
      .eq("id", meeting_id)
      .single<MeetingRow>();

    if (meetingErr || !meeting) {
      log.error("meeting_not_found", { meeting_id, error: meetingErr?.message });
      return json({ error: "Reunião não encontrada" }, 404);
    }

    let empresa = "Cliente";
    if (meeting.company_id) {
      const { data: c } = await admin
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", meeting.company_id)
        .maybeSingle();
      if (c?.name) empresa = c.name;
    }

    // O convidado entra na mesma busca — uma consulta, não duas.
    const idsDasPessoas = [meeting.consultant_user_id, meeting.user_id];
    if (meeting.guest_user_id) idsDasPessoas.push(meeting.guest_user_id);

    const { data: pessoas } = await admin
      .schema("public")
      .from("profiles")
      .select("id, full_name, email")
      .in("id", idsDasPessoas);

    const professor = (pessoas ?? []).find((p) => p.id === meeting.consultant_user_id);
    const aluno = (pessoas ?? []).find((p) => p.id === meeting.user_id);
    const convidado = meeting.guest_user_id
      ? (pessoas ?? []).find((p) => p.id === meeting.guest_user_id)
      : undefined;

    // Dedup por e-mail: o banco já impede convidado == anfitrião, mas duas
    // contas com o mesmo e-mail existem neste repositório, e o Google recusa o
    // evento inteiro quando o mesmo endereço aparece duas vezes na lista.
    const attendees: { email: string; displayName?: string }[] = [];
    const vistos = new Set<string>();
    for (const p of [professor, aluno, convidado]) {
      if (!p?.email) continue;
      const chave = p.email.toLowerCase();
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      attendees.push({ email: p.email, displayName: p.full_name ?? undefined });
    }

    const accessToken = await getWorkspaceAccessToken();

    // Offset explícito do Brasil: o Google interpreta um instante inequívoco em
    // vez de inferir do campo timeZone. O país abandonou o horário de verão em
    // 2019, então -03:00 vale o ano inteiro.
    const inicio = `${meeting.session_date}T${meeting.start_time}-03:00`;
    const fim = `${meeting.session_date}T${meeting.end_time}-03:00`;

    const space = await createMeetSpaceWithTranscription(accessToken);

    const evento = {
      summary: `${meeting.title}`,
      description: [
        meeting.kind === "devolutiva"
          ? "Academia Empresarial do Gestor — devolutiva do diagnóstico"
          : meeting.kind === "conclusao"
            ? "Academia Empresarial do Gestor — conversa de conclusão"
            : "Academia Empresarial do Gestor",
        professor?.full_name
          ? `${meeting.kind === "cs" ? "Responsável" : "Consultor"}: ${professor.full_name}`
          : null,
        aluno?.full_name ? `Aluno: ${aluno.full_name}` : null,
        convidado?.full_name ? `Convidado: ${convidado.full_name}` : null,
        `Empresa: ${empresa}`,
      ]
        .filter(Boolean)
        .join("\n"),
      start: { dateTime: inicio, timeZone: "America/Sao_Paulo" },
      end: { dateTime: fim, timeZone: "America/Sao_Paulo" },
      attendees,
      conferenceData: {
        conferenceId: space.meetingCode,
        conferenceSolution: {
          key: { type: "hangoutsMeet" },
          name: "Google Meet",
        },
        entryPoints: [{ entryPointType: "video", uri: space.meetingUri }],
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: "email", minutes: 60 },
          { method: "popup", minutes: 15 },
        ],
      },
    };

    const resp = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(evento),
      },
    );

    if (!resp.ok) {
      const detalhe = await resp.text();
      log.error("google_calendar_api_error", { status: resp.status, error: detalhe });
      return json(
        {
          error: "Falha ao criar evento no Google Calendar",
          error_detail: detalhe.slice(0, 500),
          google_status: resp.status,
        },
        500,
      );
    }

    const criado = await resp.json();
    // A URL autoritativa é a do space pré-criado, não o `hangoutLink` do evento
    // — este pode não refletir a conferência anexada.
    await admin
      .schema("academia")
      .from("meetings")
      .update({
        meeting_url: space.meetingUri,
        meeting_code: space.meetingCode,
        google_calendar_event_id: criado.id ?? null,
      })
      .eq("id", meeting_id);

    log.info("success", {
      meetingId: meeting_id,
      meetingCode: space.meetingCode,
      durationMs: performance.now() - t0,
    });

    return json({
      meeting_url: space.meetingUri,
      meeting_code: space.meetingCode,
      google_calendar_event_id: criado.id ?? null,
    });
  } catch (err) {
    captureError(err, { fn: FN, operation: "create_meeting" });
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  } finally {
    await flush();
  }
});
