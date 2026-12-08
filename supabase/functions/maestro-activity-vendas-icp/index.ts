import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const ACTIVITY_KEY = "vendas-bloco-3-icp";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce e um consultor senior de vendas e go-to-market para empresas brasileiras. Voce recebe uma definicao crua do ICP com 6 campos: segmento, faixa de faturamento/renda, dor principal, gatilho que leva o cliente a buscar solucao, quem toma a decisao de compra, e 3 caracteristicas do anti-ICP. Gere o ICP acionavel sintetizado:

- perfil_ideal: 5 a 8 topicos curtos (max 15 palavras cada) que juntos descrevem o cliente ideal. Inclua setor/porte, momento do negocio, perfil do decisor e comportamento tipico — todos amarrados aos dados enviados.
- criterios_qualificacao: 5-7 criterios objetivos observaveis no primeiro contato (max 15 palavras). Formato "X: criterio" (ex: "Faturamento: R$ 50k-500k/mes"). Derivados diretamente dos campos enviados.
- sinais_amarelos: 3-5 sinais CLAROS de nao-fit (max 18 palavras). Sempre derivados do anti-ICP + leituras do gatilho/decisor que indicam timing errado.
- perguntas_discovery: 5 perguntas de descoberta praticas para fazer no primeiro contato (max 20 palavras). Precisam confirmar fit e expor o gatilho real — nao perguntas genericas.

Regras: zero cliches, seja especifico ao setor e porte informado, use o gatilho e a dor para dar nervo aos topicos.

Responda SOMENTE com JSON valido, formato EXATO:
{ "perfil_ideal": [string], "criterios_qualificacao": [string], "sinais_amarelos": [string], "perguntas_discovery": [string] }`;

function json(b: unknown, s = 200) {
  return new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function rf(v: unknown) { return typeof v === "string" ? v.trim() : ""; }
function extractJson(r: string): string | null {
  let s = r.trim();
  const f = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (f) s = f[1].trim();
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
    const profile = await fetchProfileFromHistory(userClient, user.id);
    const segmento          = rf(body?.segmento)          || profile.nicho   || "";
    const faixa_faturamento = rf(body?.faixa_faturamento);
    const dor_principal     = rf(body?.dor_principal)     || profile.dores   || "";
    const gatilho           = rf(body?.gatilho);
    const decisor           = rf(body?.decisor);
    const anti_icp          = rf(body?.anti_icp);
    const fields = { segmento, faixa_faturamento, dor_principal, gatilho, decisor, anti_icp };
    if (!segmento || !faixa_faturamento || !dor_principal || !gatilho || !decisor || !anti_icp) {
      return json({ error: "campos obrigatorios ausentes" }, 400);
    }

    const userMessage = [
      `SEGMENTO / SETOR: ${fields.segmento}`,
      `FAIXA DE FATURAMENTO / RENDA: ${fields.faixa_faturamento}`,
      `PRINCIPAL DOR RESOLVIDA: ${fields.dor_principal}`,
      `GATILHO DE BUSCA DE SOLUCAO: ${fields.gatilho}`,
      `QUEM DECIDE A COMPRA: ${fields.decisor}`,
      `3 CARACTERISTICAS DO ANTI-ICP: ${fields.anti_icp}`,
      "",
      "Gere o ICP sintetizado conforme instrucoes.",
    ].join("\n");
    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 2000, system: comRegrasDeEstilo(SYSTEM_PROMPT), messages: [{ role: "user", content: userMessage }] }),
    });
    if (!apiResponse.ok) return json({ error: "AI provider error" }, 502);
    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);
    let parsed: { perfil_ideal: unknown; criterios_qualificacao: unknown; sinais_amarelos: unknown; perguntas_discovery: unknown };
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }
    const arr = (a: unknown, n: number) => Array.isArray(a) ? a.map(rf).filter(Boolean).slice(0, n) : [];
    const output = {
      perfil_ideal:           arr(parsed.perfil_ideal,           8),
      criterios_qualificacao: arr(parsed.criterios_qualificacao, 8),
      sinais_amarelos:        arr(parsed.sinais_amarelos,        6),
      perguntas_discovery:    arr(parsed.perguntas_discovery,    7),
    };
    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({ user_id: user.id, ...scope, activity_key: ACTIVITY_KEY, day: ACTIVITY_DAY, bloco_id: ACTIVITY_BLOCO_ID, input: fields, output, model: MODEL })
      .select()
      .single();
    if (insertError) return json({ error: "Failed to save submission" }, 500);
    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
