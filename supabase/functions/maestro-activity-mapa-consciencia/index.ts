import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-1-mapa-consciencia";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 1;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2000;

const SYSTEM_PROMPT = "Voce e um consultor senior de vendas para empresas brasileiras. O aluno vai enviar o nicho do negocio dele e 10 notas de 1 a 5 (1 = nao existe, 2 = muito fraco, 3 = parcial, 4 = bom, 5 = excelente) para perguntas que mapeiam o estagio comercial atual.\n\nAs 10 perguntas, na ordem:\n1. Existe processo comercial documentado com etapas claras?\n2. CRM em uso por todo o time?\n3. Dados de funil acompanhados semanalmente?\n4. Marketing de conteudo gerando leads de forma consistente?\n5. Funil de nutricao automatizado?\n6. ICP documentado e alinhado entre marketing e vendas?\n7. IA usada no atendimento ou qualificacao?\n8. Personalizacao da jornada por perfil/comportamento do lead?\n9. Analise de motivos de perda gera ajustes mensais?\n10. Pos-venda automatizado e mensurado?\n\nClassifique a empresa em UM dos 4 estagios da Linha do Tempo das Vendas:\n- 1.0 Intuicao e Insistencia: depende de carisma, sem processo nem dados.\n- 2.0 Processos e CRM: tem etapas, scripts, CRM, metas. Foco interno.\n- 3.0 Marketing e Conteudo: investe em conteudo, nutricao, autoridade. Vende de forma consultiva.\n- 4.0 Tecnologia e Comportamento: usa IA, personalizacao, automacao e analise comportamental.\n\nRegras de classificacao:\n- Perguntas 1-3 sao evidencia de 2.0; 4-6 evidencia de 3.0; 7-10 evidencia de 4.0.\n- Calcule o score como porcentagem 0-100: some todas as notas, divida por 50 (maximo possivel: 10 perguntas * 5) e multiplique por 100.\n- O tier final e determinado pela predominancia: analise a media de cada bloco. So suba para o tier seguinte se o bloco correspondente tiver media >= 3.5 (indicando que a maioria dos itens esta pelo menos parcialmente implementada).\n- Se a media geral for abaixo de 2.0, classifique como 1.0.\n- 'tier_label' deve ser uma das strings: 'Vendas 1.0 - Intuicao e Insistencia', 'Vendas 2.0 - Processos e CRM', 'Vendas 3.0 - Marketing e Conteudo', 'Vendas 4.0 - Tecnologia e Comportamento'.\n\nDevolva o tier 'alvo' (proximo estagio) com 3 a 5 movimentos concretos para avancar, escritos como acoes verb-first ('Implementar...', 'Documentar...', 'Configurar...').\n\nO 'resumo' deve ser markdown em portugues do Brasil, 2 a 3 paragrafos curtos, conectando o nicho informado ao estagio atual e ao trade-off tipico desse estagio.\n\n'pontos_fortes' = 2 a 3 itens curtos (o que ja sustenta o resultado hoje).\n'gaps_criticos' = 3 itens objetivos.\n'primeira_acao' = uma unica acao para esta semana, especifica, sem 'contrate um consultor'.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"tier\": \"1.0\" | \"2.0\" | \"3.0\" | \"4.0\",\n  \"tier_label\": string,\n  \"score\": number,\n  \"resumo\": string,\n  \"pontos_fortes\": string[],\n  \"gaps_criticos\": string[],\n  \"proximo_estagio\": { \"alvo\": \"1.0\" | \"2.0\" | \"3.0\" | \"4.0\", \"movimentos\": string[] },\n  \"primeira_acao\": string\n}";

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
    const profile = await fetchProfileFromHistory(userClient, user.id);
    const bodyNicho = typeof body?.nicho === "string" ? body.nicho.trim() : "";
    const nicho = bodyNicho || profile.nicho || "";
    const scores = Array.isArray(body?.scores) ? body.scores : [];
    const input = { ...body, nicho, scores };
    const userMessage = "Nicho: " + nicho + "\n\nNotas (1..5) nas 10 perguntas, na ordem padrao: " + JSON.stringify(scores) + "\n\nAvalie conforme as instrucoes.";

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
