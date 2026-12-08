import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

// Read env as nullable so a missing secret returns a CORS-wrapped 500 from
// inside the handler instead of crashing Deno at module load (which yields
// a 500 with no Access-Control-Allow-Origin — a browser "CORS error").
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-4-ia-anuncios";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 4;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e um copywriter e media buyer senior para trafego pago no Brasil. O empresario vai enviar:\n- empresa\n- produto (o que esta sendo anunciado)\n- publico\n- objetivo_campanha: 'conversao' | 'leads' | 'trafego'\n- plataforma: 'meta' | 'google' | 'tiktok' | 'linkedin'\n\nEntregue uma estrutura de campanha completa em portugues do Brasil:\n- segmentacao_sugerida: 4-6 bullets com segmentacao concreta (idade, geografia, interesse, comportamento, publico semelhante, exclusoes)\n- copy_anuncios: EXATAMENTE 3 variacoes, cada uma com { titulo (max 40 chars), corpo (max 125 chars), cta (max 5 palavras), angulo: 'dor'|'desejo'|'contraste' }. Cada angulo deve aparecer uma vez.\n- image_prompt: 1 system prompt pronto para colar em um gerador de imagem (Midjourney/DALL-E/Firefly). Descreva composicao, estilo, cores, mood. Sem markdown ao redor.\n- testes_ab: 3 testes A/B estruturados (o que testar + hipotese + criterio de sucesso)\n- kpis_monitorar: 4-5 KPIs prioritarios para a plataforma/objetivo (CTR, CPC, CPL, CPA, ROAS etc.)\n- orcamento_diario_sugerido: 1 string curta com faixa sugerida em BRL e justificativa (ex: \"R$ 50-80/dia por anuncio ativo, com 3 ativos simultaneos no aprendizado\")\n\nTom: direto, numerico, brasileiro. Zero jargao vago.\n\nResponda SOMENTE com JSON valido, sem markdown ao redor, no formato EXATO:\n{\n  \"segmentacao_sugerida\": [string],\n  \"copy_anuncios\": [{ \"titulo\": string, \"corpo\": string, \"cta\": string, \"angulo\": \"dor\"|\"desejo\"|\"contraste\" }],\n  \"image_prompt\": string,\n  \"testes_ab\": [string],\n  \"kpis_monitorar\": [string],\n  \"orcamento_diario_sugerido\": string\n}";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return json({ error: "Supabase env not configured" }, 500);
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
        error: "Para gerar essa campanha com qualidade, complete os pontos abaixo.",
        missing_prereqs,
      }, 400);
    }

    const userMessage = JSON.stringify(context, null, 2);

    const result = await callAnthropicJson<unknown>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: MAX_TOKENS,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: userMessage }],
    });
    if (!result.ok) {
      if (result.error === "AI_PROVIDER" && result.status === 504) {
        return json({ error: "A IA demorou demais para responder. Tente novamente em alguns segundos." }, 504);
      }
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;

    const p = parsed as Record<string, unknown>;
    const isValidOutput = p
      && Array.isArray(p.segmentacao_sugerida)
      && Array.isArray(p.copy_anuncios)
      && typeof p.image_prompt === "string"
      && Array.isArray(p.testes_ab)
      && Array.isArray(p.kpis_monitorar)
      && typeof p.orcamento_diario_sugerido === "string";
    if (!isValidOutput) {
      console.error("AI returned non-campaign shape", parsed);
      return json({ error: "A IA não conseguiu gerar a campanha com os dados enviados. Complete empresa, produto e público em atividades anteriores e tente novamente." }, 502);
    }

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
