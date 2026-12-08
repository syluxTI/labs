/**
 * academia-poll-meeting-transcripts
 *
 * Cron de 5 em 5 minutos. Duas fases:
 *   1. busca a transcrição das devolutivas que já aconteceram;
 *   2. rascunha a ata das que ganharam transcrição e ainda não têm ata.
 *
 * SOBRE AUTENTICAÇÃO — leia antes de depurar um 401.
 *
 * O cron manda um segredo dedicado (`academia_poll_cron_secret` no vault), e
 * NÃO o `service_role_key`. Neste projeto o valor guardado no vault com esse
 * nome não bate com o env das edge functions, e o sintoma é um 401 silencioso
 * que faz o job "rodar" para sempre sem efeito nenhum. O CORE já pagou esse
 * custo (`core-poll-meeting-transcripts/index.ts:39-48`).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "academia-poll-meeting-transcripts";
const log = createLogger(FN);

/** Quantas reuniões por rodada. Segura o tempo total do cron. */
const LOTE = 10;
/** Só busca depois de a reunião ter terminado, com folga. */
const FOLGA_MIN = 10;
/** O Brasil não tem horário de verão desde 2019, então -03:00 vale o ano inteiro. */
const OFFSET_BR_MS = -3 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const t0 = performance.now();
  try {
    const auth = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const cronSecret = Deno.env.get("ACADEMIA_POLL_CRON_SECRET");

    const autorizado = auth === serviceKey || (!!cronSecret && auth === cronSecret);
    if (!autorizado) {
      log.warn("nao_autorizado");
      return json({ error: "Unauthorized" }, 401);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const agora = new Date();
    // session_date e end_time estão em horário de Brasília; comparar com o
    // relógio UTC do runtime adiantava a janela em 3 horas e o cron buscava a
    // transcrição de uma reunião que ainda nem tinha começado.
    const emBrasilia = (d: Date) =>
      new Date(d.getTime() + OFFSET_BR_MS).toISOString();
    const hoje = emBrasilia(agora).slice(0, 10);
    const corteHoje = emBrasilia(new Date(agora.getTime() - FOLGA_MIN * 60_000))
      .slice(11, 19);

    // Fase 1 — quem ainda não tem transcrição.
    //
    // Inclui `not_available` de volta: uma transcrição pode aparecer minutos
    // (ou horas) depois, e desistir na primeira tentativa foi exatamente o que
    // deixou 83 sessões do Vanguard presas nesse estado.
    const { data: pendentes } = await admin
      .schema("academia").from("meetings")
      .select("id, session_date, end_time, transcript_status")
      .is("transcript", null)
      .in("status", ["scheduled", "confirmed", "completed"])
      .lte("session_date", hoje)
      .order("session_date", { ascending: true })
      .limit(LOTE);

    const elegiveis = (pendentes ?? []).filter((m) => {
      if (m.session_date < hoje) return true;
      return (m.end_time ?? "23:59:59") <= corteHoje;
    });

    let buscadas = 0;
    for (const m of elegiveis) {
      const resp = await fetch(`${url}/functions/v1/academia-fetch-meeting-artifacts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ meeting_id: m.id }),
      });
      if (resp.ok) buscadas++;
    }

    // Fase 2 — ata para quem já tem transcrição e ainda não tem rascunho.
    const { data: semAta } = await admin
      .schema("academia").from("meetings")
      .select("id")
      .not("transcript", "is", null)
      .is("ata", null)
      .limit(LOTE);

    let atas = 0;
    for (const m of semAta ?? []) {
      const resp = await fetch(`${url}/functions/v1/generate-academia-ata`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ meeting_id: m.id }),
      });
      if (resp.ok) atas++;
    }

    log.info("rodada", {
      candidatas: elegiveis.length,
      buscadas,
      atas,
      durationMs: Math.round(performance.now() - t0),
    });

    return json({ candidatas: elegiveis.length, buscadas, atas });
  } catch (err) {
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  }
});
