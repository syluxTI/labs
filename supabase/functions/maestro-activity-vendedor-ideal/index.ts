import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-5-vendedor-ideal";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2000;

const SYSTEM_PROMPT = "Voce e um especialista em recrutamento e selecao para times comerciais de empresas brasileiras. O aluno vai descrever o modelo comercial e o produto/servico dele, o estilo de atendimento, o nivel de autonomia esperado e o modelo de remuneracao. Com base nisso, construa o perfil do vendedor ideal seguindo o Metodo Turbo (triade Soft / Hard / Fit).\n\nRegras:\n- 'perfil_resumo' e UM paragrafo em markdown (PT-BR, 3-5 linhas) descrevendo a persona ideal - nao generico, mas especifico ao modelo comercial informado.\n- 'soft_skills' = EXATAMENTE 5 traits comportamentais (ex: 'Escuta ativa', 'Resiliencia emocional', 'Proatividade').\n- 'hard_skills' = EXATAMENTE 5 habilidades tecnicas (ex: 'Dominio de CRM', 'Analise de funil', 'Conhecimento do segmento X').\n- 'fit_modelo' = 3 a 5 bullets especificos ao modelo comercial/produto informado (ex: 'Confortavel com ciclo de venda de 60+ dias', 'Experiencia em ticket medio acima de R$X').\n- 'red_flags' = 3 a 5 sinais claros do anti-perfil (quem NAO deve ser contratado para essa posicao), especificos.\n- 'perguntas_screening' = EXATAMENTE 3 perguntas objetivas para usar ja na triagem (nao perguntas comportamentais longas - sao filtros rapidos).\n- 'teste_pratico' = 2 a 3 frases descrevendo um teste pratico de aproximadamente 30 minutos para avaliar a habilidade mais critica da funcao (ex: role play de ligacao fria, analise de pipeline fake, resposta a objecao por mensagem).\n\nSeja especifico e acionavel. Evite jargao corporativo genérico.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"perfil_resumo\": string,\n  \"soft_skills\": string[],\n  \"hard_skills\": string[],\n  \"fit_modelo\": string[],\n  \"red_flags\": string[],\n  \"perguntas_screening\": string[],\n  \"teste_pratico\": string\n}";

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
    const userMessage = "Modelo comercial: " + (body?.modelo_comercial ?? "") + "\nProduto/servico: " + (body?.produto_servico ?? "") + "\nEstilo de atendimento: " + (body?.estilo_atendimento ?? "") + "\nNivel de autonomia: " + (body?.nivel_autonomia ?? "") + "\nModelo de remuneracao: " + (body?.modelo_remuneracao ?? "") + "\n\nConstrua o perfil conforme as instrucoes.";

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
