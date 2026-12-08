import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory, parseTicketMedio } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-8-regua-pos-venda";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 8;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e um especialista em pos-venda e customer success para empresas brasileiras. O aluno vai enviar: produto/servico, ticket medio, ciclo medio de cliente (em meses), descricao da regua atual, NPS atual (ou null), objetivo principal (reducao_churn, upsell, indicacao, satisfacao).\n\nGere uma regua refinada em \"passos\" (5-8 passos), cada um com:\n- momento: marcos como \"D+0 (apos compra)\", \"D+7\", \"Fim do 1o mes\", \"Checkpoint trimestral\"\n- canal: \"whatsapp\", \"email\", \"ligacao\", \"presencial\" ou \"sms\"\n- acao: o que fazer objetivamente (1 frase)\n- mensagem_exemplo: COPY pronta para enviar em ate 2-3 frases em portugues do Brasil, no tom natural do canal. Use {nome} como placeholder quando fizer sentido.\n\n\"kpis\": 3 indicadores especificos (nao genericos) para acompanhar essa regua de acordo com o objetivo informado.\n\"riscos\": 2 ou 3 armadilhas comuns que derrubam esse tipo de regua (ex: cadencia excessiva, mensagem generica).\n\nPriorize ritmo e diferenciacao de canal; nunca use 2 canais iguais seguidos. Se o objetivo for \"reducao_churn\", inclua um checkpoint de renovacao.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"passos\": [{\"momento\": string, \"canal\": \"whatsapp\" | \"email\" | \"ligacao\" | \"presencial\" | \"sms\", \"acao\": string, \"mensagem_exemplo\": string}],\n  \"kpis\": [string],\n  \"riscos\": [string]\n}";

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
    const bodyProduto = typeof body?.produto === "string" ? body.produto.trim() : "";
    const produto = bodyProduto || profile.produto || "";
    const bodyTicket = typeof body?.ticket_medio === "number" && body.ticket_medio > 0 ? body.ticket_medio : null;
    const ticket_medio = bodyTicket ?? parseTicketMedio(profile.ticket_medio) ?? 0;

    const missing_prereqs: Array<Record<string, unknown>> = [];
    if (!produto.trim()) {
      missing_prereqs.push({
        field: "produto",
        label: "Produto / serviço",
        placeholder: "Ex: Consultoria de marketing para clínicas",
        source: { kind: "profile" },
      });
    }
    if (ticket_medio <= 0) {
      missing_prereqs.push({
        field: "ticket_medio",
        label: "Ticket médio (R$)",
        placeholder: "Ex: 4800",
        source: { kind: "profile" },
      });
    }
    if (missing_prereqs.length > 0) {
      return json({
        error: "Para gerar a régua de pós-venda, complete os pontos abaixo.",
        missing_prereqs,
      }, 400);
    }

    const input = { ...body, produto, ticket_medio };
    const userMessage = JSON.stringify(input, null, 2);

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
