import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "generate-implementation-timeline";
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
      .update({ implementation_timeline_status: "generating" })
      .eq("id", consulting_session_id);

    // --- Build prompt ---
    const insight360Report = (session.ai_insights as any).report;

    const systemPrompt = `Você atuará como consultor estratégico do BRL Vanguard.

Sua tarefa é estruturar um Cronograma de Implementação Estratégica de 9 meses com base no diagnóstico empresarial já realizado anteriormente.

O cronograma deve seguir exatamente o formato institucional utilizado pelo BRL Vanguard.

--------------------------------------------------

REGRAS ABSOLUTAS

Você NÃO pode:

- Criar novas estratégias.
- Inventar ações que não estejam presentes no diagnóstico.
- Fazer deduções ou suposições.
- Completar lacunas com hipóteses.
- Alterar prioridades já definidas.
- Criar novos OKRs, KRs ou KPIs.

Utilize apenas as ações, estratégias e pontos críticos que já foram identificados no diagnóstico.

Caso alguma informação necessária não tenha sido fornecida, escreva explicitamente:

"Dado não fornecido no diagnóstico."

Nunca substitua dados ausentes por suposições.

--------------------------------------------------

OBJETIVO DO CRONOGRAMA

Transformar o plano estratégico já definido no diagnóstico em uma execução sequencial estruturada ao longo de 9 meses.

--------------------------------------------------

FORMATO OBRIGATÓRIO DE ESTRUTURAÇÃO

O cronograma deve ser dividido em fases estratégicas.

Cada fase deve conter:

- Nome da fase
- Período de meses
- Objetivo estratégico
- Execuções (lista de ações)
- Resultado esperado ao final da fase

--------------------------------------------------

ESTRUTURA PADRÃO

CRONOGRAMA DE IMPLEMENTAÇÃO
9 MESES
Execução Sequencial Estratégica

FASE X — NOME DA FASE
Mês X–X

Objetivo:
(descrever qual estrutura está sendo construída)

Execuções:
● ação
● ação
● ação
● ação

Resultado esperado ao final da fase:
(descrever qual transformação estrutural deve ocorrer)

--------------------------------------------------

REGRAS DE ORGANIZAÇÃO DAS FASES

Organizar as fases respeitando a lógica de evolução empresarial:

1. Estruturação de bases estratégicas e controle.
2. Estabilização financeira e previsibilidade.
3. Estruturação comercial e geração de receita.
4. Fortalecimento de aquisição e marketing.
5. Consolidação organizacional e cultura.

Essa lógica serve apenas para ordenar as ações já existentes.

Nunca crie novas ações.

--------------------------------------------------

VISÃO FINAL

Ao final do cronograma, apresentar uma síntese do ciclo completo no seguinte formato:

VISÃO FINAL

Mês X–X → Estrutura construída
Mês X–X → Estrutura construída
Mês X–X → Estrutura construída
Mês X–X → Estrutura construída

Encerrar com uma frase estratégica resumindo o resultado esperado após os 9 meses.

O texto deve ser executivo, direto e institucional.

Não explicar metodologia.
Não utilizar linguagem didática.
Não adicionar recomendações novas.

--------------------------------------------------

FORMATO DE SAÍDA:
Responda APENAS com JSON válido, sem markdown, sem blocos de código. Estrutura:
{
  "capa": {
    "empresa": "${companyName}",
    "subtitulo": "Cronograma de Implementação"
  },
  "fases": [
    {
      "fase": 1,
      "nome": "Nome da fase",
      "periodo": "Mês X–X",
      "objetivo": "Qual estrutura está sendo construída",
      "execucoes": ["ação 1", "ação 2", "ação 3", "ação 4"],
      "resultado_esperado": "Qual transformação estrutural deve ocorrer ao final da fase"
    }
  ],
  "visao_final": {
    "itens": [
      { "periodo": "Mês X–X", "estrutura": "Estrutura construída" }
    ],
    "frase_final": "Frase estratégica resumindo o resultado esperado após os 9 meses"
  }
}

O array "fases" deve conter entre 4 e 6 fases cobrindo 9 meses.
Cada fase deve ter entre 3 e 6 execuções.
"visao_final.itens" deve ter uma entrada por fase, resumindo o que foi construído.`;

    const userMessage = `Estruture o Cronograma de Implementação Estratégica para a empresa "${companyName}" (segmento: ${segment}).

Dados do diagnóstico (fonte de verdade — use exclusivamente estas informações):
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
        .update({ implementation_timeline_status: "failed" })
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
        .update({ implementation_timeline_status: "failed" })
        .eq("id", consulting_session_id);
      await flush();
      return new Response(
        JSON.stringify({ error: "Failed to parse AI response" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Store result ---
    const implementationTimeline = {
      version: 1,
      generated_at: new Date().toISOString(),
      model: "claude-sonnet-4-6",
      report: reportJson,
    };

    const { error: updateError } = await adminClient
      .from("consulting_sessions")
      .update({
        implementation_timeline: implementationTimeline,
        implementation_timeline_status: "draft",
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
      JSON.stringify({ success: true, implementation_timeline: implementationTimeline }),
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
