/**
 * generate-core-ata
 *
 * Drafts a CORE meeting ATA from a `core.meetings` transcript using Claude,
 * and stores it as a `core.artifacts` row (artifact_type='ata_quinzenal',
 * status='draft', source_meeting_id=<meeting>). Mirrors the Vanguard
 * `generate-meeting-ata` shape, adapted to the CORE schema + the 5-section
 * CORE ATA content.
 *
 * Generation is automatic: the `core-poll-meeting-transcripts` cron poller
 * calls this in batch mode (no body) after pulling transcripts. A single
 * meeting can also be (re)generated with `{ meeting_id }`.
 *
 * Auth: service-role token (poller) OR a staff user JWT
 * (admin/director/consultant/cs). verify_jwt=false in config.toml so the
 * service-role Bearer from the poller isn't rejected by the gateway.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "generate-core-ata";
const log = createLogger(FN);
const MODEL = "claude-sonnet-4-6";

const KIND_LABELS: Record<string, string> = {
  entrevista_dono: "Entrevista — Dono",
  entrevista_lider: "Entrevista — Líder",
  reuniao_quinzenal: "Reunião Quinzenal",
  devolutiva: "Devolutiva",
  consolidacao: "Consolidação",
  other: "Reunião",
};

interface TranscriptEntry {
  participant: string;
  text: string;
  startTime?: string;
}

interface MeetingRow {
  id: string;
  cycle_id: string | null;
  engagement_id: string;
  kind: string;
  session_date: string;
  consultant_user_id: string;
  transcript: string | null;
  transcript_entries: TranscriptEntry[] | null;
  transcript_status: string | null;
}

interface AtaSections {
  resumo_reuniao: string;
  participantes: string;
  revisao_ultima_quinzena: string;
  analise_indicadores: string;
  diagnostico_desvios: string;
  acoes_proxima_quinzena: string;
  bloqueios: string;
}

async function generateForMeeting(
  admin: ReturnType<typeof createClient>,
  meeting: MeetingRow,
  anthropicKey: string,
  force = false,
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!meeting.cycle_id) {
    return { ok: false, error: "meeting has no cycle_id" };
  }
  const transcript = meeting.transcript?.trim();
  if (!transcript) {
    return { ok: false, error: "transcript is empty" };
  }

  // An ata already exists for this meeting? Default (auto-generation) skips —
  // never clobbers a consultant's work. `force` (staff "Regenerar") overwrites
  // a DRAFT in place, but still never touches an APPROVED (signed) ata — the
  // consultant must Reabrir it first.
  const { data: existing } = await admin
    .schema("core")
    .from("artifacts")
    .select("id, status")
    .eq("artifact_type", "ata_quinzenal")
    .eq("source_meeting_id", meeting.id)
    .maybeSingle();
  const existingId = (existing as { id: string; status: string } | null)?.id ?? null;
  const existingStatus = (existing as { id: string; status: string } | null)?.status ?? null;
  if (existingId) {
    if (!force) return { ok: true, skipped: true };
    if (existingStatus === "signed") {
      return { ok: true, skipped: true, error: "ata aprovada — reabra antes de regenerar" };
    }
  }

  // Participant hints from the structured transcript.
  const participantSet = new Set<string>();
  for (const entry of meeting.transcript_entries ?? []) {
    if (entry?.participant) participantSet.add(entry.participant.trim());
  }
  const participantHints = Array.from(participantSet);

  // Company name via engagement → company.
  const { data: engagement } = await admin
    .schema("core")
    .from("engagements")
    .select("company_id")
    .eq("id", meeting.engagement_id)
    .single();
  let companyName = "Empresa";
  if (engagement?.company_id) {
    const { data: company } = await admin
      .from("companies")
      .select("name, trading_name")
      .eq("id", engagement.company_id)
      .single();
    companyName =
      (company as { trading_name?: string; name?: string } | null)
        ?.trading_name ||
      (company as { name?: string } | null)?.name ||
      "Empresa";
  }

  const kindLabel = KIND_LABELS[meeting.kind] ?? "Reunião";

  const systemPrompt = `Você é um assistente que gera ATAS (meeting minutes) profissionais em português do Brasil a partir de transcrições de reuniões de consultoria CORE.

Retorne EXCLUSIVAMENTE um objeto JSON válido, sem markdown, sem comentários, com exatamente estas chaves (todas string):
{
  "resumo_reuniao": "Resumo DETALHADO e específico do que foi realmente conversado na reunião. 3 a 5 parágrafos em prosa corrida, cobrindo: os temas tratados na ordem em que apareceram, o que cada lado trouxe/argumentou, decisões e combinados, números, prazos e fatos concretos citados, dúvidas levantadas e como foram respondidas, e o tom/contexto geral. Seja concreto e fiel à transcrição — cite o que foi dito de fato. NADA de frases genéricas tipo 'a reunião abordou diversos temas'.",
  "participantes": "Nomes das pessoas presentes, separados por vírgula.",
  "revisao_ultima_quinzena": "O que foi entregue/feito desde o último encontro, com evidências citadas na reunião.",
  "analise_indicadores": "KPIs, números e tendências discutidos. Se não houve indicadores, descreva brevemente o que foi analisado.",
  "diagnostico_desvios": "O que não saiu como previsto: percepção × padrão × causa. Vazio se não houve.",
  "acoes_proxima_quinzena": "Ações combinadas para o próximo período, com responsável e prazo quando mencionados.",
  "bloqueios": "Bloqueios, dependências e riscos levantados. Vazio se não houve."
}

Regras:
- Esta reunião é do tipo: "${kindLabel}". Preencha as seções que fizerem sentido para esse tipo; deixe "" (string vazia) nas que não se aplicam. NUNCA invente conteúdo que não esteja na transcrição.
- "resumo_reuniao" é o campo MAIS IMPORTANTE: deve dar a quem não esteve presente um entendimento real do que rolou. Use 3 a 5 parágrafos substanciais; não resuma em uma única frase. Apoie-se em detalhes concretos da transcrição (nomes, números, exemplos, decisões). As demais seções complementam, não substituem, este resumo.
- "participantes": use os nomes em "Participantes detectados" como fonte principal; normalize maiúsculas/minúsculas; remova duplicatas.
- Datas/prazos: se a transcrição citar prazos ("até sexta", "próxima semana"), descreva-os de forma clara usando a data da reunião (${meeting.session_date}) como âncora.
- Escreva em parágrafos corridos e objetivos (sem bullets), prontos para revisão do consultor.`;

  const userMessage = `Empresa: ${companyName}
Data da reunião: ${meeting.session_date}
Tipo da reunião: ${kindLabel}
Participantes detectados (nomes extraídos do Google Meet): ${JSON.stringify(participantHints)}

Transcrição completa da reunião:
---
${transcript}
---

Gere a ATA conforme as instruções do system prompt.`;

  const t0 = performance.now();
  const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": anthropicKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      system: comRegrasDeEstilo(systemPrompt),
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  const apiMs = Math.round(performance.now() - t0);

  if (!claudeResponse.ok) {
    const errText = await claudeResponse.text();
    log.error("claude_api_failed", { meetingId: meeting.id, apiMs, error: errText });
    return { ok: false, error: `Claude API error: ${errText}` };
  }

  const claudeResult = await claudeResponse.json();
  const rawText = claudeResult.content?.[0]?.text ?? "";

  let parsed: Partial<AtaSections>;
  try {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON found in Claude response");
    parsed = JSON.parse(jsonMatch[0]);
  } catch (parseError) {
    captureError(parseError, { fn: FN, operation: "parse_response", extra: { meetingId: meeting.id } });
    return { ok: false, error: "Failed to parse Claude JSON" };
  }

  const participantes =
    (parsed.participantes && parsed.participantes.trim()) ||
    participantHints.join(", ");

  const sections: AtaSections = {
    resumo_reuniao: parsed.resumo_reuniao ?? "",
    participantes,
    revisao_ultima_quinzena: parsed.revisao_ultima_quinzena ?? "",
    analise_indicadores: parsed.analise_indicadores ?? "",
    diagnostico_desvios: parsed.diagnostico_desvios ?? "",
    acoes_proxima_quinzena: parsed.acoes_proxima_quinzena ?? "",
    bloqueios: parsed.bloqueios ?? "",
  };

  // content shape matches src/pages/core/engagements/fase5/AtaQuinzenalPage AtaContent
  // plus generation metadata (ai_original kept for revert/diff).
  const content = {
    data_reuniao: meeting.session_date,
    ...sections,
    source_meeting_id: meeting.id,
    generated_at: new Date().toISOString(),
    model: MODEL,
    ai_original: { data_reuniao: meeting.session_date, ...sections },
  };

  if (existingId) {
    // Regenerate in place — refresh the draft's content (keeps the same row,
    // status stays draft).
    const { error: updateError } = await admin
      .schema("core")
      .from("artifacts")
      .update({ content, status: "draft" })
      .eq("id", existingId);
    if (updateError) {
      captureError(updateError, { fn: FN, operation: "db_update", extra: { meetingId: meeting.id } });
      return { ok: false, error: String(updateError) };
    }
    log.info("ata_regenerated", { meetingId: meeting.id, apiMs });
    return { ok: true };
  }

  const { error: insertError } = await admin
    .schema("core")
    .from("artifacts")
    .insert({
      cycle_id: meeting.cycle_id,
      fase: "execucao_guiada",
      artifact_type: "ata_quinzenal",
      title: `Ata — ${kindLabel} — ${meeting.session_date}`,
      content,
      status: "draft",
      source_meeting_id: meeting.id,
      created_by: meeting.consultant_user_id,
    });

  if (insertError) {
    // 23505 = unique violation: a concurrent poller already created it. Treat
    // as success (idempotent), don't error the batch.
    if ((insertError as { code?: string }).code === "23505") {
      return { ok: true, skipped: true };
    }
    captureError(insertError, { fn: FN, operation: "db_write", extra: { meetingId: meeting.id } });
    return { ok: false, error: String(insertError) };
  }

  log.info("ata_generated", { meetingId: meeting.id, apiMs });
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const isServiceRole = token === serviceRoleKey;

    const admin = createClient(supabaseUrl, serviceRoleKey);

    if (!isServiceRole) {
      const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error: userError } = await userClient.auth.getUser();
      if (userError || !user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: roles } = await admin
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "vanguard");
      const userRoles = ((roles as { role: string }[] | null) ?? []).map((r) => r.role);
      if (!userRoles.some((r) => ["admin", "consultant", "cs"].includes(r))) {
        return new Response(JSON.stringify({ error: "Staff role required" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const body = await req.json().catch(() => ({}));
    const { meeting_id } = body;
    // Staff "Regenerar" passes force:true to overwrite an existing DRAFT ata.
    // Only honored in single-meeting mode; batch (auto) never forces.
    const force = body.force === true && !!meeting_id;

    const selectCols =
      "id, cycle_id, engagement_id, kind, session_date, consultant_user_id, transcript, transcript_entries, transcript_status";

    let meetings: MeetingRow[];
    if (meeting_id) {
      const { data, error } = await admin
        .schema("core")
        .from("meetings")
        .select(selectCols)
        .eq("id", meeting_id)
        .single();
      if (error || !data) {
        return new Response(JSON.stringify({ error: "Reunião não encontrada" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      meetings = [data as MeetingRow];
    } else {
      // Batch mode: meetings with a ready transcript and no ata yet. O anti-join
      // não dá para fazer no PostgREST (artifacts e meetings são schemas
      // diferentes), então lemos o conjunto de meeting_ids que já têm ata e
      // filtramos em código.
      //
      // O filtro é em código, mas a JANELA lida do banco não pode ser fixa: a
      // versão anterior pegava as 50 reuniões `ready` MAIS ANTIGAS e filtrava
      // depois. Quando o nº de reuniões já com ata passou de 50, a janela
      // inteira virou "já tem ata" e o batch passou a devolver zero para
      // sempre — silenciosamente (`processed: 0` a cada 5 min). Aconteceu em
      // prod em 27/07/2026: da 51ª reunião em diante nenhuma ata foi gerada.
      //
      // Agora: páginas da MAIS NOVA para a mais antiga (reunião recém-puxada
      // sempre cai na 1ª página) e seguimos paginando até juntar PAGE_TARGET
      // sem ata ou acabarem as reuniões. O backlog acumulado é drenado
      // PAGE_TARGET por ciclo do cron.
      const { data: existingAtas } = await admin
        .schema("core")
        .from("artifacts")
        .select("source_meeting_id")
        .eq("artifact_type", "ata_quinzenal")
        .not("source_meeting_id", "is", null);
      const withAta = new Set(
        ((existingAtas as { source_meeting_id: string }[] | null) ?? []).map(
          (a) => a.source_meeting_id,
        ),
      );

      // 4 e não 10: cada ata é uma chamada Sonnet sequencial sobre um
      // transcript de 30-120k caracteres. Com o cron a cada 5 min isso drena
      // ~48 atas/hora, de sobra para o volume real (1-3 reuniões/dia), e cabe
      // no wall-clock da edge function. Se o batch morrer no meio, as atas já
      // inseridas ficam — o ciclo seguinte continua de onde parou.
      const PAGE_TARGET = 4; // atas geradas por ciclo
      const PAGE_SIZE = 200;
      const MAX_PAGES = 10; // teto duro: 2000 reuniões varridas por ciclo
      const pending: MeetingRow[] = [];
      for (let page = 0; page < MAX_PAGES && pending.length < PAGE_TARGET; page++) {
        const { data: ready, error } = await admin
          .schema("core")
          .from("meetings")
          .select(selectCols)
          .eq("transcript_status", "ready")
          .not("transcript", "is", null)
          .neq("status", "cancelled")
          .order("session_date", { ascending: false })
          // desempate estável: sem ele, datas repetidas podem trocar de
          // posição entre páginas e uma reunião escapar da varredura.
          .order("id", { ascending: true })
          .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
        if (error) {
          log.error("batch_query_failed", { error: String(error), page });
          return new Response(JSON.stringify({ error: "batch query failed" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const rows = (ready ?? []) as MeetingRow[];
        for (const m of rows) {
          if (!withAta.has(m.id)) pending.push(m);
          if (pending.length >= PAGE_TARGET) break;
        }
        if (rows.length < PAGE_SIZE) break; // última página
      }
      meetings = pending;
    }

    const results = [];
    for (const m of meetings) {
      try {
        const r = await generateForMeeting(admin, m, anthropicKey, force);
        results.push({ meeting_id: m.id, ...r });
      } catch (err) {
        captureError(err, { fn: FN, operation: "generate", extra: { meetingId: m.id } });
        results.push({ meeting_id: m.id, ok: false, error: String(err) });
      }
    }

    const generated = results.filter((r) => r.ok && !r.skipped).length;
    log.info("batch_complete", { processed: results.length, generated });

    await flush();
    return new Response(
      JSON.stringify({ processed: results.length, generated, results }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    await flush();
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
