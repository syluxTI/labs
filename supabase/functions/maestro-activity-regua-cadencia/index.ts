import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-10-regua-relacionamento";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 10;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 3000;

const SYSTEM_PROMPT = `Você é um especialista em pós-venda e customer success para empresas brasileiras.

O aluno enviou a régua de relacionamento que montou para o próprio negócio — com canal, responsável e mensagem para cada momento (Dia 1, 3, 7, 30 e 45) mais a ferramenta de automação e o prazo de implementação.

Sua tarefa: INCREMENTE e MELHORE cada campo com base em boas práticas de pós-venda. Mantenha a essência do que o aluno escreveu, mas:
- Torne as mensagens-chave mais persuasivas, empáticas e orientadas ao sucesso do cliente
- Sugira o canal mais eficaz se o escolhido não for o ideal para aquele momento
- Aprimore os objetivos e conteúdos com referências práticas (ex: "reduz churn em até 30%")
- Para o Dia 7 (check de satisfação), fortaleça o que fazer com resposta negativa
- Para o Dia 30 (NPS), deixe claro o que fazer com cada faixa (0-6, 7-8, 9-10)
- Para o Dia 45 (upsell), deixe o gatilho mais específico e baseado no comportamento do cliente
- Para a ferramenta, confirme ou sugira a mais adequada ao porte/canal descrito
- Para o prazo, avalie se é realista e ajuste se necessário

Responda SOMENTE com JSON válido, no formato EXATO (mesmos campos do input):
{
  "dia1_canal": string,
  "dia1_responsavel": string,
  "dia1_mensagem_chave": string,
  "dia3_canal": string,
  "dia3_conteudo": string,
  "dia3_objetivo": string,
  "dia7_canal": string,
  "dia7_pergunta": string,
  "dia7_acao_negativa": string,
  "dia30_canal": string,
  "dia30_como_enviar": string,
  "dia30_acao_problemas": string,
  "dia45_canal": string,
  "dia45_produto": string,
  "dia45_gatilho": string,
  "ferramenta_automacao": string,
  "prazo_implementacao": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

    const input = await req.json().catch(() => ({}));
    const scope = readScopeFromBody(input);

    const result = await callAnthropicJson<unknown>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: MAX_TOKENS,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: JSON.stringify(input, null, 2) }],
    });
    if (!result.ok) {
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input,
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
