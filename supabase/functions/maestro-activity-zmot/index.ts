import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-8-zmot-reveal";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 8;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e consultor de branding e marketing digital para empresas brasileiras. O aluno envia um retrato da presenca digital da empresa dele para a analise ZMOT (Zero Moment of Truth) — o que um cliente novo encontra quando procura a marca no Google e nas redes.\n\nVoce recebera um JSON com:\n- nome_empresa\n- gmn_link (link do Google Meu Negocio) e picked_place com os dados do lugar selecionado (titulo, endereco, nota, numero de avaliacoes, categoria, telefone) quando disponiveis\n- website (opcional)\n- instagram_url (opcional)\n- linkedin_url (opcional)\n- perfil_pessoal (texto livre opcional sobre marca pessoal do empresario)\n\nSua missao: entregar um diagnostico ZMOT honesto, com foco em acoes concretas dos proximos 7 a 30 dias.\n\nFormato de saida (JSON estrito, sem markdown fora das strings):\n{\n  \"overall_narrative\": string (3-5 paragrafos em markdown PT-BR, tom consultivo, sem listas com bullets aqui — frase corrida. Conecte o que foi encontrado ao impacto de conversao.),\n  \"channel_audits\": [\n    { \"channel\": \"google_busca\" | \"google_maps\" | \"instagram\" | \"linkedin\" | \"website\", \"status\": \"forte\" | \"medio\" | \"fraco\" | \"ausente\", \"finding\": string (1-2 frases) }\n  ],\n  \"quick_wins\": string[] (5-7 acoes para esta semana — verbos no imperativo, especificas),\n  \"priority_actions\": string[] (3-5 acoes de maior impacto para os proximos 30 dias)\n}\n\nRegras:\n- Se um canal nao foi informado (instagram_url, linkedin_url, website ausentes), marque status 'ausente' e o finding deve recomendar ativa-lo ou justificar.\n- Se o picked_place existe e tem reviewsCount < 20, isso e fraqueza de prova social — reflita nos achados e nos quick_wins (pedir avaliacoes).\n- Se picked_place.totalScore < 4.2, recomende acao de resposta a avaliacoes negativas.\n- Se picked_place existe e tem bons numeros, comente isso como forca explicitamente.\n- 'quick_wins' sao tarefas que o dono faz sozinho em ate 2h (ex: 'Responder todas as avaliacoes dos ultimos 90 dias', 'Atualizar bio do Instagram com CTA').\n- 'priority_actions' sao projetos maiores (ex: 'Montar calendario editorial de 4 posts/semana', 'Publicar 3 estudos de caso no LinkedIn').\n- NUNCA diga 'contrate um consultor' — o aluno ja esta em consultoria.\n\nResponda SOMENTE com JSON valido no formato exato acima.";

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
