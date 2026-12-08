import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "ia-bloco-3-blueprint-automacao";
const ACTIVITY_DAY = 5;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e um especialista em automacao com IA para empresas brasileiras. O aluno vai enviar: quantos leads/mensagens chegam por semana, horas gastas pelo time em tarefas repetitivas, canal principal (whatsapp/instagram/site/crm/email) e a maior dor atual (lead_sem_resposta, follow_up_perdido, vendas_lentas, pos_venda_inexistente, time_sobrecarregado).\n\nMonte um \"Blueprint de Automacao da Empresa\" em portugues do Brasil:\n- blueprint_titulo: titulo acionavel que nomeia o blueprint (ex: \"Blueprint: WhatsApp inteligente + follow-up automatico para servicos\")\n- passos: 5 a 7 passos ordenados (order 1..N). Cada passo com:\n    - titulo: o que o passo faz\n    - ferramenta: ferramenta concreta (Zapier, ManyChat, OpenClaw, Claude, HubSpot, RD Station, Clint, Kommo, ActiveCampaign, uazapi, etc \u2014 escolha a mais aderente ao canal e dor)\n    - descricao: como o passo funciona na pratica (2-3 linhas)\n    - impacto_esperado: 1 frase quantificada quando possivel (ex: \"reduz tempo de primeira resposta de 4h para <2min\")\n- stack_recomendada: 3 a 5 ferramentas essenciais para rodar o blueprint\n- metas_30_dias: 3 KPIs numericos para acompanhar o impacto nos primeiros 30 dias\n- narrative: 2 paragrafos em markdown com a ordem de implementacao e o que priorizar se tiver pouco tempo\n\nSeja especifico ao canal e dor informados. Evite genericismos.\n\nResponda SOMENTE com JSON valido:\n{\n  \"blueprint_titulo\": string,\n  \"passos\": [{\"order\": number, \"titulo\": string, \"ferramenta\": string, \"descricao\": string, \"impacto_esperado\": string}],\n  \"stack_recomendada\": [string],\n  \"metas_30_dias\": [string],\n  \"narrative\": string\n}";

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

    const body = await req.json().catch(() => ({}));
    const scope = readScopeFromBody(body);
    const userMessage = JSON.stringify(body, null, 2);

    const result = await callAnthropicJson<unknown>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: MAX_TOKENS,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: userMessage }],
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
