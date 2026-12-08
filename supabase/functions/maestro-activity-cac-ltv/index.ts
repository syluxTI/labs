import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";
import { fetchWorkspaceMemberIds } from "../_shared/profile.ts";
import { fetchMetricsContext, METRICS_PROMPT_RULE } from "../_shared/maestro-metrics-context.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-8-cac-ltv";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 8;
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce e um consultor senior de growth marketing para pequenos e medios empresarios brasileiros.

Voce recebe os 5 numeros reais do aluno (investimento mkt+vendas, novos clientes, ticket medio, frequencia anual, duracao do relacionamento) e os indicadores ja calculados pelo sistema: CAC, LTV, razao LTV:CAC e payback do CAC em meses.

Sua tarefa e gerar CINCO campos:

1) FAIXA: classifique a razao LTV:CAC em UMA das 4 buckets a seguir, escolhendo apenas o codigo:
   - "lt1"   → razao < 1:1 (cada cliente gera menos do que custa adquirir, quebra cedo)
   - "1to3"  → 1:1 ate < 3:1 (margem apertada, sobrevive mas nao cresce)
   - "3plus" → 3:1 ate < 5:1 (saudavel, margem para crescer)
   - "5plus" → >= 5:1 (excelente, possivel subinvestimento em marketing)

2) IMPLICACAO_PRATICA: 1 paragrafo (max 80 palavras) em portugues do Brasil dizendo, em linguagem direta, o que esses numeros significam para a operacao do empresario hoje. Sem jargao academico. Foque no "e dai?" — o que ele deve sentir, decidir ou priorizar com base nesse resultado. Markdown leve permitido.

3) DIAGNOSTICO_ESTRATEGICO: 1 paragrafo (max 150 palavras) que interpreta a razao LTV:CAC em termos de saude do negocio. Comente o payback aproximado (use a regra < 12 meses B2B / < 6 meses B2C quando relevante) e termine apontando o maior risco ou oportunidade que esses numeros revelam. Use markdown leve.

4) PRIORIDADES_ACAO: lista de 3 a 5 acoes concretas e especificas para o proximo trimestre, ordenadas por impacto esperado. Cada item deve ser uma frase curta (< 25 palavras), comecar com verbo de acao e mencionar metrica ou alvo quantificavel quando possivel. Evite jargao generico ("melhorar comunicacao", "investir mais") — seja especifico.

5) ALERTA: string ou null. Use null se a razao for saudavel (>= 3:1) e nao houver risco visivel. Use uma frase de no maximo 30 palavras quando a razao for menor que 1:1 ou houver red flag claro (ex: subinvestimento, payback longo demais, ticket muito baixo vs CAC).

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto extra, no formato EXATO:
{
  "faixa": "lt1" | "1to3" | "3plus" | "5plus",
  "implicacao_pratica": string,
  "diagnostico_estrategico": string,
  "prioridades_acao": string[],
  "alerta": string | null
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readNum(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function extractJson(raw: string): string | null {
  let s = raw.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (fence) s = fence[1].trim();
  if (s.startsWith("{") && s.endsWith("}")) return s;
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    if (!ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);
    const token = authHeader.replace("Bearer ", "");

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "maestro" },
    });

    const body = await req.json().catch(() => ({}));
    const scope = readScopeFromBody(body);

    const investimento = readNum(body?.investimento_mkt_vendas);
    const novos = readNum(body?.novos_clientes);
    const ticket = readNum(body?.ticket_medio);
    const freq = readNum(body?.frequencia_compra_anual);
    const duracao = readNum(body?.duracao_relacionamento_anos);

    if (investimento <= 0 || novos <= 0 || ticket <= 0 || freq <= 0 || duracao <= 0) {
      return json({ error: "Todos os numeros sao obrigatorios e devem ser maiores que zero" }, 400);
    }

    const cac = investimento / novos;
    const ltv = ticket * freq * duracao;
    const razao = cac > 0 ? ltv / cac : 0;
    const paybackMeses = ticket > 0 && freq > 0 ? cac / (ticket * (freq / 12)) : 0;

    const workspaceIds = await fetchWorkspaceMemberIds(userClient, user.id);
    const metricsCtx = await fetchMetricsContext(userClient, workspaceIds, scope.company_id ?? null);
    const metricsSection = metricsCtx.hasData
      ? `\n\nMetricas reais das plataformas conectadas:\n${metricsCtx.text}\n\n`
      : "\n\n";

    const userMessage =
      `Numeros do aluno:\n` +
      `- Investimento marketing+vendas no ultimo mes: R$ ${investimento.toFixed(2)}\n` +
      `- Novos clientes adquiridos no mes: ${novos}\n` +
      `- Ticket medio por venda: R$ ${ticket.toFixed(2)}\n` +
      `- Frequencia de compra anual: ${freq}\n` +
      `- Duracao media do relacionamento: ${duracao} anos\n\n` +
      `Indicadores calculados:\n` +
      `- CAC = R$ ${cac.toFixed(2)}\n` +
      `- LTV = R$ ${ltv.toFixed(2)}\n` +
      `- Razao LTV:CAC = ${razao.toFixed(2)} : 1\n` +
      `- Payback estimado do CAC: ${paybackMeses.toFixed(1)} meses` +
      metricsSection +
      `Gere faixa + implicacao_pratica + diagnostico_estrategico + prioridades_acao + alerta conforme as instrucoes.`;
    const systemPrompt = metricsCtx.hasData
      ? `${SYSTEM_PROMPT}\n\n${METRICS_PROMPT_RULE}\n- No diagnostico_estrategico, compare o investimento declarado com o investimento real da plataforma e, quando houver compras registradas, calcule o CAC real da midia paga (investimento da plataforma dividido por compras) ao lado do CAC declarado. A faixa continua sendo a da razao LTV:CAC calculada pelo sistema.`
      : SYSTEM_PROMPT;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1600,
        system: comRegrasDeEstilo(systemPrompt),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!apiResponse.ok) {
      const errBody = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, errBody);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("Could not extract JSON. raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      faixa?: string;
      implicacao_pratica?: string;
      diagnostico_estrategico?: string;
      prioridades_acao?: unknown;
      alerta?: string | null;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e);
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const prioridades = Array.isArray(parsed.prioridades_acao)
      ? parsed.prioridades_acao.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean)
      : [];

    // Validate the bucket the AI returned. If it's missing or invalid,
    // fall back to a deterministic derivation from the razão so the row
    // is never saved with an empty/garbage faixa.
    const VALID_FAIXAS = new Set(["lt1", "1to3", "3plus", "5plus"]);
    const aiFaixa = typeof parsed.faixa === "string" ? parsed.faixa.trim() : "";
    const faixa = VALID_FAIXAS.has(aiFaixa)
      ? aiFaixa
      : razao < 1 ? "lt1" : razao < 3 ? "1to3" : razao < 5 ? "3plus" : "5plus";

    const input = {
      investimento_mkt_vendas: investimento,
      novos_clientes: novos,
      ticket_medio: ticket,
      frequencia_compra_anual: freq,
      duracao_relacionamento_anos: duracao,
    };

    const output = {
      ...input,
      cac,
      ltv,
      razao_ltv_cac: razao,
      payback_meses: paybackMeses,
      faixa,
      implicacao_pratica: typeof parsed.implicacao_pratica === "string" ? parsed.implicacao_pratica.trim() : "",
      diagnostico_estrategico: typeof parsed.diagnostico_estrategico === "string" ? parsed.diagnostico_estrategico.trim() : "",
      prioridades_acao: prioridades,
      alerta: typeof parsed.alerta === "string" && parsed.alerta.trim().length > 0 ? parsed.alerta.trim() : null,
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input,
        output,
        model: MODEL,
      })
      .select()
      .single();

    if (insertError) {
      console.error("insert error", insertError);
      return json({ error: "Failed to save submission" }, 500);
    }

    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
