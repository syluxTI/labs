import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-5-email-nutricao";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 3500;

const SYSTEM_PROMPT = "Voce e um copywriter brasileiro especializado em email marketing. O empresario vai enviar:\n- empresa\n- produto\n- publico\n- tom_de_voz: 'consultivo' | 'provocador' | 'empatico' | 'direto'\n- objetivo_da_sequencia: 'vender' | 'aquecer' | 'educar' | 'reativar'\n- oferta_final\n\nCrie uma sequencia completa de 5 emails de nutricao em portugues do Brasil. Cada email deve ter:\n- numero: 1 a 5\n- assunto: max 50 caracteres, provocativo ou curioso\n- preview: max 90 caracteres, complementar ao assunto\n- corpo_markdown: 150-250 palavras em markdown, linguagem natural, 1a pessoa. Use paragrafos curtos (2-3 linhas). Sem clichê corporativo.\n- cta: chamada para acao unica e clara\n- objetivo_do_email: o que este email precisa entregar na jornada (ex: \"Provar autoridade com um case concreto\")\n- horario_envio_sugerido: dia/hora sugeridos (ex: \"D+1 terca, 10h\")\n\nEstrutura da sequencia:\n1. Entrega + boas-vindas\n2. Ensina algo especifico que prova metodo\n3. Caso real / historia (sua ou de cliente)\n4. Oferta principal com urgencia leve\n5. Ultima chamada + pergunta para quem nao respondeu\n\nTambem gere:\n- banner_prompt: 1 system prompt pronto para gerar um banner visual (1200x600) para os emails. Descreva estilo, cores, composicao, mensagem-chave. Sem markdown.\n- timing_recomendado: array ex: ['D+1', 'D+3', 'D+5', 'D+8', 'D+12']\n- metricas_acompanhar: 4-5 metricas (open rate, CTR, conversao por email, unsubscribe, replies)\n\nResponda SOMENTE com JSON valido, sem markdown ao redor, no formato EXATO:\n{\n  \"emails\": [{ \"numero\": 1|2|3|4|5, \"assunto\": string, \"preview\": string, \"corpo_markdown\": string, \"cta\": string, \"objetivo_do_email\": string, \"horario_envio_sugerido\": string }],\n  \"banner_prompt\": string,\n  \"timing_recomendado\": [string],\n  \"metricas_acompanhar\": [string]\n}";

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
    const context = {
      ...body,
      empresa: typeof body.empresa === "string" && body.empresa.trim() ? body.empresa : (profile.empresa ?? ""),
      produto: typeof body.produto === "string" && body.produto.trim() ? body.produto : (profile.produto ?? ""),
      publico: typeof body.publico === "string" && body.publico.trim() ? body.publico : (profile.publico ?? ""),
    };

    const missing_prereqs: Array<Record<string, unknown>> = [];
    if (!String(context.empresa ?? "").trim()) {
      missing_prereqs.push({
        field: "empresa",
        label: "Nome da empresa",
        placeholder: "Ex: Acme Ltda",
        source: { kind: "profile" },
      });
    }
    if (!String(context.produto ?? "").trim()) {
      missing_prereqs.push({
        field: "produto",
        label: "Produto / serviço",
        placeholder: "Ex: Consultoria de marketing para clínicas",
        source: { kind: "profile" },
      });
    }
    if (!String(context.publico ?? "").trim()) {
      missing_prereqs.push({
        field: "publico",
        label: "Público-alvo",
        placeholder: "Ex: Pequenas empresas no setor de tecnologia",
        source: {
          kind: "activity",
          activity_key: "bloco-4-posicionamento",
          label: "Posicionamento",
          path: "/maestro/dia/2/bloco/4",
        },
      });
    }
    if (missing_prereqs.length > 0) {
      return json({
        error: "Para gerar essa sequência com qualidade, complete os pontos abaixo.",
        missing_prereqs,
      }, 400);
    }

    const userMessage = JSON.stringify(context, null, 2);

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
