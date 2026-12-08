import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "generate-meeting-ata";
const log = createLogger(FN);

interface TranscriptEntry {
  participant: string;
  text: string;
  startTime?: string;
}

interface SessionRow {
  id: string;
  company_id: string;
  session_date: string;
  session_type: string | null;
  kr_number: number | null;
  transcript_text: string | null;
  transcript_entries: TranscriptEntry[] | null;
  transcript_status: string | null;
}

interface AtaResult {
  participants: string[];
  summary: string;
  next_steps: Array<{ atividade: string; data: string | null }>;
}

async function generateForSession(
  adminClient: ReturnType<typeof createClient>,
  session: SessionRow,
  anthropicKey: string
): Promise<{ ok: boolean; error?: string }> {
  const transcript = session.transcript_text?.trim();
  if (!transcript) {
    return { ok: false, error: "transcript_text is empty" };
  }

  // Collect distinct participants from transcript entries
  const participantSet = new Set<string>();
  for (const entry of session.transcript_entries || []) {
    if (entry?.participant) participantSet.add(entry.participant.trim());
  }
  const participantHints = Array.from(participantSet);

  // Fetch company name
  const { data: company } = await adminClient
    .from("companies")
    .select("name, trading_name")
    .eq("id", session.company_id)
    .single();
  const companyName = (company as any)?.trading_name || (company as any)?.name || "Empresa";

  const systemPrompt = `Você é um assistente que gera ATAS (meeting minutes) profissionais em português do Brasil a partir de transcrições de reuniões de consultoria.

Retorne EXCLUSIVAMENTE um objeto JSON válido, sem markdown, sem comentários, com exatamente este formato:
{
  "participants": ["Nome Sobrenome", ...],
  "summary": "Resumo corrido em pt-BR com 6 a 7 linhas (uma parágrafo coeso), descrevendo os principais temas tratados, decisões tomadas e contexto geral. Não use listas nem marcadores.",
  "next_steps": [
    { "atividade": "Ação concreta que o cliente precisa fazer", "data": "YYYY-MM-DD ou null" }
  ]
}

Regras:
- "participants": nomes das pessoas que falaram na reunião. Use os nomes fornecidos em "Participantes detectados" abaixo como fonte principal; normalize maiúsculas/minúsculas; remova duplicatas.
- "summary": SEM bullets, SEM quebras de linha explícitas (um único parágrafo). Entre 6 e 7 linhas quando renderizado em largura ~550px — escreva ~80-110 palavras.
- "next_steps": extraia APENAS as atividades que o consultor pediu para o CLIENTE fazer. Ignore o que o consultor fará. Para cada uma:
  - "atividade": descrição clara e acionável (ex: "Revisar plano de contas com o contador").
  - "data": se o transcript mencionar prazo ("até sexta", "próxima semana", "antes da próxima reunião"), converta para YYYY-MM-DD usando a data da reunião (${session.session_date}) como âncora. Se não houver prazo explícito, retorne null.
- Se não houver próximas atividades, retorne next_steps: [].
- Nunca invente informações que não estejam no transcript.`;

  const userMessage = `Empresa: ${companyName}
Data da reunião: ${session.session_date}
Participantes detectados (nomes extraídos do Google Meet): ${JSON.stringify(participantHints)}

Transcript completo da reunião:
---
${transcript}
---

Gere a ATA conforme instruções do system prompt.`;

  const t0 = performance.now();
  const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": anthropicKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 2000,
      system: comRegrasDeEstilo(systemPrompt),
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  const apiMs = Math.round(performance.now() - t0);

  if (!claudeResponse.ok) {
    const errText = await claudeResponse.text();
    log.error("claude_api_failed", { sessionId: session.id, apiMs, error: errText });
    return { ok: false, error: `Claude API error: ${errText}` };
  }

  const claudeResult = await claudeResponse.json();
  const rawText = claudeResult.content?.[0]?.text ?? "";

  let parsed: AtaResult;
  try {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON found in Claude response");
    parsed = JSON.parse(jsonMatch[0]);
  } catch (parseError) {
    captureError(parseError, { fn: FN, operation: "parse_response", extra: { sessionId: session.id } });
    return { ok: false, error: "Failed to parse Claude JSON" };
  }

  // Dedup participants (trust transcript over Claude)
  const finalParticipants = participantHints.length > 0 ? participantHints : (parsed.participants || []);

  const ata = {
    version: 1,
    generated_at: new Date().toISOString(),
    model: "claude-sonnet-4-6",
    participants: finalParticipants,
    summary: parsed.summary || "",
    next_steps: Array.isArray(parsed.next_steps) ? parsed.next_steps : [],
  };

  const { error: updateError } = await adminClient
    .from("consulting_sessions")
    .update({
      ata,
      ata_generated_at: new Date().toISOString(),
      // Newly generated ATAs land as drafts: the consultant reviews/edits and
      // approves before the client can download. ata_original keeps the
      // untouched AI output for diff tracking / revert.
      ata_status: "draft",
      ata_original: ata,
    })
    .eq("id", session.id);

  if (updateError) {
    captureError(updateError, { fn: FN, operation: "db_write", extra: { sessionId: session.id } });
    return { ok: false, error: String(updateError) };
  }

  log.info("ata_generated", { sessionId: session.id, apiMs });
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

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // If not service-role, require staff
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
      const { data: roles } = await adminClient
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "vanguard")
        .in("role", ["admin", "consultant", "cs"]);
      if (!roles || roles.length === 0) {
        return new Response(JSON.stringify({ error: "Staff role required" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const body = await req.json().catch(() => ({}));
    const { session_id } = body;

    const selectCols =
      "id, company_id, session_date, session_type, kr_number, transcript_text, transcript_entries, transcript_status";

    let sessions: SessionRow[];
    if (session_id) {
      const { data, error } = await adminClient
        .from("consulting_sessions")
        .select(selectCols)
        .eq("id", session_id)
        .single();
      if (error || !data) {
        return new Response(JSON.stringify({ error: "Sessão não encontrada" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      sessions = [data as SessionRow];
    } else {
      // Batch mode: all sessions ready for ATA generation
      const { data, error } = await adminClient
        .from("consulting_sessions")
        .select(selectCols)
        .eq("transcript_status", "ready")
        .not("transcript_text", "is", null)
        .is("ata", null)
        .limit(10);
      if (error) {
        log.error("batch_query_failed", { error: String(error) });
        return new Response(JSON.stringify({ error: "batch query failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      sessions = (data || []) as SessionRow[];
    }

    const results = [];
    for (const s of sessions) {
      try {
        const r = await generateForSession(adminClient, s, anthropicKey);
        results.push({ session_id: s.id, ...r });
      } catch (err) {
        captureError(err, { fn: FN, operation: "generate", extra: { sessionId: s.id } });
        results.push({ session_id: s.id, ok: false, error: String(err) });
      }
    }

    await flush();
    return new Response(
      JSON.stringify({ processed: sessions.length, results }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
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
