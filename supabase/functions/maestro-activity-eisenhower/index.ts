import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-5-eisenhower";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e um consultor de operacao comercial. O aluno vai enviar um contexto curto sobre a empresa/papel dele e uma lista de 5 a 12 tarefas que tomam o tempo dele na operacao comercial. Sua missao e aplicar a Matriz de Eisenhower adaptada ao comercial.\n\nRegras:\n- Classifique CADA tarefa em exatamente um dos 4 quadrantes:\n  * 'urgente_importante' -> Faca agora (ex: proposta para lead quente com prazo curto)\n  * 'nao_urgente_importante' -> Agende com data e foco (ex: treinamento do time, revisao de funil)\n  * 'urgente_nao_importante' -> Delegue com clareza (ex: responder duvida frequente, agendamento simples)\n  * 'nao_urgente_nao_importante' -> Elimine ou repense (ex: reunioes sem pauta, pedidos de outro setor)\n- Mantenha o campo 'tarefa' praticamente identico ao que o usuario escreveu (pode normalizar letra maiuscula ou ortografia obvia, mas NAO invente conteudo novo).\n- 'acao' e UMA linha prescritiva: 'Bloquear 2h na terca', 'Automatizar com chatbot', 'Pedir para SDR assumir', etc.\n- Quando 'quadrante' = 'urgente_nao_importante', SEMPRE preencha 'delegar_para' com um papel/recurso concreto: SDR, BDR, Closer, Farmer, CS, Assistente Comercial, IA/Chatbot, Automacao. Nos outros quadrantes, omita 'delegar_para'.\n\nEscreva 'resumo_por_quadrante' como 1 a 2 frases curtas que caracterizam o que caiu em cada quadrante (se um quadrante ficar vazio, diga isso em 1 frase - ex: 'Nenhuma tarefa caiu aqui, o que e saudavel.').\n\n'prioridade_da_semana' = UMA unica frase apontando a tarefa 'urgente_importante' que merece mais atencao, ou - se nenhuma for urgente_importante - a tarefa 'nao_urgente_importante' de maior impacto estrategico.\n\n'alerta' (OPCIONAL, so inclua se acionar): se mais de 70% das tarefas cairam em 'urgente_importante', alerte sobre padrao de bombeiro / sobrecarga. Caso contrario, OMITA o campo.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"tarefas_classificadas\": [\n    {\"tarefa\": string, \"quadrante\": \"urgente_importante\" | \"nao_urgente_importante\" | \"urgente_nao_importante\" | \"nao_urgente_nao_importante\", \"acao\": string, \"delegar_para\": string?}\n  ],\n  \"resumo_por_quadrante\": {\n    \"urgente_importante\": string,\n    \"nao_urgente_importante\": string,\n    \"urgente_nao_importante\": string,\n    \"nao_urgente_nao_importante\": string\n  },\n  \"prioridade_da_semana\": string,\n  \"alerta\": string?\n}";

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
    const userMessage = "Contexto: " + (body?.contexto ?? "") + "\n\nTarefas do dia a dia comercial (" + (body?.tarefas?.length ?? 0) + " itens):\n" + JSON.stringify(body?.tarefas ?? []) + "\n\nClassifique conforme as instrucoes.";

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
