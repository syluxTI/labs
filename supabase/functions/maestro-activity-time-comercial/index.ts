import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-5-time-comercial";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 1800;

const SYSTEM_PROMPT = "Voce e um consultor senior de vendas estruturando times comerciais de empresas brasileiras. O aluno vai enviar um diagnostico do time comercial atual com os campos abaixo:\n\n- pessoas_vendas: numero TOTAL de pessoas no comercial\n- num_sdr: quantos SDRs (qualificacao/prospecao)\n- num_closer: quantos Closers (fechamento)\n- num_pos_venda: quantos no pos-venda / CS\n- quem_qualifica, quem_fecha, quem_pos_venda: descricao livre de quem ocupa cada papel hoje (pode ser \"o dono\", \"ninguem\", \"vendedor faz tambem\", etc.)\n- existe_gestor: boolean — se ha gestor comercial dedicado (nao vendedor)\n- maior_gargalo: descricao livre do gargalo percebido\n\nUse os contadores (num_sdr, num_closer, num_pos_venda) para detectar desbalanceamento da composicao: por exemplo, muitos closers e poucos SDRs gera fome de pipeline; pos-venda zerado em modelo recorrente significa churn iminente; soma menor que pessoas_vendas indica papeis nao mapeados (vendedor generico).\n\nDevolva:\n- principal_gargalo: 1 frase em portugues do Brasil apontando o gargalo real (pode ser diferente do que ele acha). Se a composicao numerica revelar o gargalo (ex: zero SDR), aponte isso explicitamente.\n- funcao_ausente: o CARGO que falta com mais urgencia no time (ex: 'SDR — sem ele, Closers ficam ociosos prospectando'), ou null se o time ja esta balanceado para o estagio atual.\n- risco_operacional: 1 frase concreta sobre o que quebra se a empresa crescer 30% assim, citando os numeros do time quando relevante.\n- prioridade_imediata: UMA acao de estruturacao para os proximos 30 dias (nao 'contrate um consultor'; seja especifico — ex: 'Contratar 1 SDR junior, custo ~R$ 3-4k+comissao, libera o Closer para focar so em fechamento').\n- narrative: 2-3 paragrafos em markdown com a leitura geral, conectando a composicao numerica do time ao contexto tipico de empresas no nivel atual.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"principal_gargalo\": string,\n  \"funcao_ausente\": string | null,\n  \"risco_operacional\": string,\n  \"prioridade_imediata\": string,\n  \"narrative\": string\n}";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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
    const userMessage = JSON.stringify(body, null, 2);

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!apiResponse.ok) {
      const err = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, err);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);
    let parsed: unknown;
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: body,
        output: parsed,
        model: MODEL,
      })
      .select()
      .single();
    if (insertError) { console.error("insert", insertError); return json({ error: "Failed to save" }, 500); }
    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
