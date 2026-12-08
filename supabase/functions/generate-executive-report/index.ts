import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "generate-executive-report";
const log = createLogger(FN);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");

    if (!anthropicKey) {
      return new Response(
        JSON.stringify({ error: "ANTHROPIC_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Auth: verify caller is staff or service-role ---
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const isServiceCall = authHeader === `Bearer ${serviceRoleKey}`;
    if (!isServiceCall) {
      const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error: authError } = await userClient.auth.getUser();
      if (authError || !user) {
        return new Response(
          JSON.stringify({ error: "Invalid authentication" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: roles } = await adminClient
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "vanguard")
        .in("role", ["admin", "consultant", "cs"]);

      if (!roles || roles.length === 0) {
        return new Response(
          JSON.stringify({ error: "Insufficient permissions — staff role required" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // --- Parse request body ---
    const { consulting_session_id } = await req.json();
    if (!consulting_session_id) {
      return new Response(
        JSON.stringify({ error: "consulting_session_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Fetch session with existing Insight 360° ---
    const { data: session, error: sessionError } = await adminClient
      .from("consulting_sessions")
      .select("id, company_id, ai_insights, ai_report_status")
      .eq("id", consulting_session_id)
      .single();

    if (sessionError || !session) {
      return new Response(
        JSON.stringify({ error: "Consulting session not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!session.ai_insights || !(session.ai_insights as any).report) {
      return new Response(
        JSON.stringify({ error: "Insight 360° report not found — generate the devolutiva first" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Fetch company metadata ---
    const { data: company } = await adminClient
      .from("companies")
      .select("name, segment, trading_name")
      .eq("id", session.company_id)
      .single();

    const companyName = company?.trading_name || company?.name || "Empresa";
    const segment = company?.segment || "Não informado";

    // --- Set status to generating ---
    await adminClient
      .from("consulting_sessions")
      .update({ executive_report_status: "generating" })
      .eq("id", consulting_session_id);

    // --- Build prompt ---
    const insight360Report = (session.ai_insights as any).report;

    const today = new Date();
    const dataFormatada = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;

    const systemPrompt = `REGRAS ABSOLUTAS

Você NÃO pode:

- Criar novos dados.
- Inventar números.
- Fazer deduções ou suposições.
- Criar novas estratégias.
- Alterar conclusões do diagnóstico.
- Explicar metodologia.
- Mencionar cálculos, fórmulas ou processo de análise.

Utilize exclusivamente as informações fornecidas no diagnóstico.

Caso alguma informação não esteja presente, simplesmente desconsidere esse ponto e continue a estrutura do relatório normalmente.

Nunca complete lacunas com hipóteses.

--------------------------------------------------

OBJETIVO DO RELATÓRIO

Apresentar uma leitura executiva da empresa, explicando:

- como o negócio se encontra atualmente
- qual fragilidade estrutural foi identificada
- qual decisão estratégica foi adotada
- qual transformação estrutural será implementada
- qual resultado é esperado ao final do ciclo

--------------------------------------------------

ESTILO DO TEXTO

O relatório deve ter:

- tom construtivo e respeitoso
- linguagem executiva
- parágrafos curtos
- alta densidade de informação
- clareza e objetividade
- números escritos em algarismos (ex: 3, 50%, R$ 120 mil), nunca por extenso

Evitar:

- linguagem didática
- explicação de conceitos
- tom motivacional
- linguagem de consultoria genérica
- termos típicos de inteligência artificial
- linguagem agressiva, acusatória ou alarmista (ex: "cegueira", "contamina", "colapso")
- dramatização de problemas — prefira enquadrar como oportunidades de melhoria

--------------------------------------------------

ESTRUTURA DO RELATÓRIO

O texto deve seguir esta lógica narrativa:

1. Contextualização da empresa
2. Diagnóstico geral do negócio
3. Fragilidade estrutural principal
4. Leitura das áreas estratégicas
5. Decisão estratégica adotada
6. Transformação organizacional esperada
7. Resultado esperado ao final do ciclo
8. Fechamento executivo sobre responsabilidade da liderança

--------------------------------------------------

FORMATO

Texto contínuo.

Extensão aproximada:
10 a 16 parágrafos curtos.

Não usar listas.
Não usar tópicos.
Não usar emojis.

--------------------------------------------------

FORMATO DE SAÍDA:
Responda APENAS com JSON válido, sem markdown, sem blocos de código. Estrutura:
{
  "capa": {
    "empresa": "${companyName}",
    "data": "${dataFormatada}",
    "subtitulo": "Relatório Executivo"
  },
  "paragrafos": ["parágrafo 1", "parágrafo 2", ..., "parágrafo N"]
}

O array "paragrafos" deve conter entre 10 e 16 parágrafos de texto contínuo, seguindo a lógica narrativa acima naturalmente. Sem títulos, sem listas, sem tópicos dentro dos parágrafos.`;

    const userMessage = `Gere o Relatório Executivo para a empresa "${companyName}" (segmento: ${segment}).

Dados do Insight 360° Estratégico (fonte de verdade — use exclusivamente estas informações):
${JSON.stringify(insight360Report, null, 2)}`;

    // --- Call Claude ---
    const tApi = performance.now();
    const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 4000,
        system: comRegrasDeEstilo(systemPrompt),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    const apiDurationMs = performance.now() - tApi;
    if (!claudeResponse.ok) {
      const errBody = await claudeResponse.text();
      captureError(new Error(`Claude API error: ${claudeResponse.status}`), { fn: FN, operation: "anthropic_api", extra: { sessionId: consulting_session_id, apiDurationMs } });
      log.error("claude_api_error", { error: errBody, status: claudeResponse.status, sessionId: consulting_session_id, apiDurationMs });
      await adminClient
        .from("consulting_sessions")
        .update({ executive_report_status: "failed" })
        .eq("id", consulting_session_id);
      await flush();
      return new Response(
        JSON.stringify({ error: "AI generation failed", details: errBody }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    log.info("claude_api_success", { sessionId: consulting_session_id, apiDurationMs });

    const claudeResult = await claudeResponse.json();
    const rawText = claudeResult.content?.[0]?.text ?? "";

    // Parse JSON from Claude's response
    let reportJson: any;
    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("No JSON found in response");
      reportJson = JSON.parse(jsonMatch[0]);
    } catch (parseError) {
      captureError(parseError, { fn: FN, operation: "parse_response", extra: { sessionId: consulting_session_id } });
      log.error("parse_response_failed", { sessionId: consulting_session_id, rawTextLength: rawText.length });
      await adminClient
        .from("consulting_sessions")
        .update({ executive_report_status: "failed" })
        .eq("id", consulting_session_id);
      await flush();
      return new Response(
        JSON.stringify({ error: "Failed to parse AI response" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Force a deterministic cover date — never trust the year the model emits
    // (it tends to default to a stale training-era date). companyName is known here.
    reportJson.capa = {
      ...(reportJson.capa ?? {}),
      empresa: reportJson.capa?.empresa ?? companyName,
      data: dataFormatada,
      subtitulo: reportJson.capa?.subtitulo ?? "Relatório Executivo",
    };

    // --- Store result ---
    const executiveReport = {
      version: 1,
      generated_at: new Date().toISOString(),
      model: "claude-sonnet-4-6",
      report: reportJson,
    };

    const { error: updateError } = await adminClient
      .from("consulting_sessions")
      .update({
        executive_report: executiveReport,
        executive_report_status: "draft",
      })
      .eq("id", consulting_session_id);

    if (updateError) {
      captureError(updateError, { fn: FN, operation: "db_write", extra: { sessionId: consulting_session_id } });
      log.error("db_write_failed", { error: String(updateError), sessionId: consulting_session_id });
      await flush();
      return new Response(
        JSON.stringify({ error: "Failed to store report", details: updateError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    log.info("success", { sessionId: consulting_session_id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({ success: true, executive_report: executiveReport }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Internal server error", details: String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
