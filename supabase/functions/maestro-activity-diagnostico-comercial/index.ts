// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v53, atualizada em 2026-04-23, verify_jwt = false), mas tinha
// saído do repo em d9583517 ("remove DiagnosticoComercial").
// Este é o fonte tipado do último commit antes da remoção, conferido contra o
// código baixado de produção: são iguais depois de tirar tipos e espaços.
// Única diferença: fetchProfileFromHistory foi trazida para dentro do arquivo
// (ver abaixo). Não mudar a lógica sem antes decidir se a função continua viva.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-1-diagnostico-comercial";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2000;

const SYSTEM_PROMPT = "Voce e um consultor senior de vendas para PMEs brasileiras. O aluno vai enviar um diagnostico comercial: nicho do negocio + notas de 1 a 5 em 6 dimensoes nesta ordem:\n1. Processo comercial definido (etapas claras e documentadas)\n2. Funil de vendas mensuravel (com taxa de conversao por etapa)\n3. ICP e perfil de cliente ideal definido\n4. CRM ou registro organizado de leads/oportunidades\n5. Follow-up estruturado (pos-proposta nao morre)\n6. Metas e indicadores comerciais (individuais e de time)\n\nCalcule a soma (6..30). Classifique: 6-12 critico; 13-18 em_construcao; 19-24 funcional; 25-30 maduro.\n\nIdentifique as 2 ou 3 dimensoes com nota mais baixa como prioridade. Para cada uma, diga qual o problema concreto tipico e qual o primeiro fix acionavel (1 frase cada).\n\nEscreva uma narrative em portugues do Brasil (markdown, 3-5 paragrafos curtos) conectando as notas ao nicho informado, comentando o trade-off tipico do estagio atual, e indicando o maior risco se ele continuar como esta.\n\nAo final, entregue UMA primeira_acao: a acao UNICA e concreta que ele deve tomar nos proximos 7 dias para destravar o processo. Seja especifico; nao diga \"contrate um consultor\".\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"score\": number,\n  \"classification\": \"critico\" | \"em_construcao\" | \"funcional\" | \"maduro\",\n  \"classification_label\": string,\n  \"narrative\": string,\n  \"primeira_acao\": string,\n  \"priority_dimensions\": [{\"dimension\": string, \"issue\": string, \"fix\": string}]\n}";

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

// Cópia local do fetchProfileFromHistory de _shared/profile.ts na versão com
// que esta função foi publicada (abr/2026, igual a d9583517^): só varre o
// input das últimas 100 activity_submissions do próprio usuário. O
// _shared/profile.ts atual tem a mesma assinatura mas lê shared.companies
// antes (o nicho passa a vir de companies.segment), o que mudaria o prompt
// enviado à IA; por isso a função não importa mais de lá.
const PROFILE_KEY_MAPPINGS: Record<string, string[]> = {
  empresa: ["empresa", "nome_empresa", "brand_name"],
  publico: ["publico", "publico_descrito", "perfil_atual", "para_quem"],
  produto: ["produto", "produto_principal", "produto_servico"],
  ticket_medio: ["ticket_medio"],
  nicho: ["nicho"],
  dores: ["dores", "dor_principal"],
};

// deno-lint-ignore no-explicit-any
async function fetchProfileFromHistory(userClient: any, userId: string): Promise<Record<string, string>> {
  const { data } = await userClient
    .from("activity_submissions")
    .select("input")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const profile: Record<string, string> = {};
  const fieldNames = Object.keys(PROFILE_KEY_MAPPINGS);
  for (const row of (data ?? []) as Array<{ input: Record<string, unknown> | null }>) {
    const input = row.input ?? {};
    for (const field of fieldNames) {
      if (profile[field]) continue;
      for (const key of PROFILE_KEY_MAPPINGS[field]) {
        const v = (input as Record<string, unknown>)[key];
        if (typeof v === "string" && v.trim().length > 0) { profile[field] = v.trim(); break; }
        if (typeof v === "number" && Number.isFinite(v) && v > 0) { profile[field] = String(v); break; }
      }
    }
    if (fieldNames.every((f) => profile[f])) break;
  }
  return profile;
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
    const profile = await fetchProfileFromHistory(userClient, user.id);
    const bodyNicho = typeof body?.nicho === "string" ? body.nicho.trim() : "";
    const nicho = bodyNicho || profile.nicho || "";
    const scores = Array.isArray(body?.scores) ? body.scores : [];
    const input = { ...body, nicho, scores };
    const userMessage = "Nicho: " + nicho + "\n\nNotas (1..5) nas 6 dimensoes, na ordem padrao: " + JSON.stringify(scores) + "\n\nAvalie conforme as instrucoes.";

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
        system: SYSTEM_PROMPT,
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
        user_id: user.id,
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
