// salus-activity-service-blueprint
//
// Salus — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. The user
// describes the chosen journey + 3 layers (ações do cliente, frontstage,
// backstage). The edge function asks Anthropic to extract exactly 3 pontos
// de falha priorizados and one 30-day fix per pain point.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchSalusBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d1-b4-service-blueprint";
const ACTIVITY_DAY = 1;
const ACTIVITY_BLOCO_ID = 4;
const MODEL = "claude-haiku-4-5-20251001";

const MAX_LEN = 4000;

const SYSTEM_PROMPT = `Voce e um consultor senior de operacoes/CX para empresarios brasileiros (PMEs).

O aluno mapeou UMA jornada-chave do negocio dele em 4 camadas:
1. JORNADA ESCOLHIDA — qual fluxo do cliente foi mapeado.
2. ACOES DO CLIENTE — passos em ordem cronologica.
3. FRONTSTAGE — o que o cliente VE em cada passo.
4. BACKSTAGE — o que existe nos bastidores em cada passo.

Sua tarefa: identificar os 3 PONTOS DE FALHA MAIS CRITICOS dessa jornada e, para cada um, propor uma ACAO DE CORRECAO de 30 dias.

Como priorizar pontos de falha (do mais para o menos urgente):
- atrito do cliente (espera, repeticao de informacao, confusao)
- ruptura de linha de visibilidade (algo do backstage que cedo ou tarde vaza pro cliente)
- handoff sem dono (duas pessoas/sistemas que precisam se falar e nao se falam)
- decisao sem informacao (cliente ou time decide com dado incompleto)
- ausencia de comunicacao (cliente nao sabe o que vai acontecer a seguir)

Regras:
- Devolver EXATAMENTE 3 pontos, ordenados do mais para o menos urgente.
- Cada ponto referencia o passo/etapa onde a falha acontece, usando as palavras do aluno quando possivel.
- Nao inventar etapas que o aluno nao descreveu. Se a jornada esta incompleta, escolha falhas dentro do que foi descrito e mencione a vagueza em "etapa".
- Acao de correcao deve ser concreta, executavel em <= 30 dias, com sinal de medicao quando couber. Sem jargao consultivo vazio.

Responda SOMENTE com JSON valido, sem cercas nem texto extra, no formato EXATO:
{
  "pontos_de_falha": [
    {
      "ponto_de_falha": string,
      "etapa": string,
      "acao_correcao_30d": string
    }
  ]
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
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
      db: { schema: "salus" },
    });

    const body = await req.json().catch(() => ({}));
    const input = {
      jornada_escolhida: readText(body?.jornada_escolhida, MAX_LEN),
      acoes_cliente: readText(body?.acoes_cliente, MAX_LEN),
      frontstage: readText(body?.frontstage, MAX_LEN),
      backstage: readText(body?.backstage, MAX_LEN),
    };

    if (!input.jornada_escolhida) return json({ error: "jornada_escolhida é obrigatória" }, 400);
    if (!input.acoes_cliente) return json({ error: "acoes_cliente é obrigatório" }, 400);
    if (!input.frontstage) return json({ error: "frontstage é obrigatório" }, 400);
    if (!input.backstage) return json({ error: "backstage é obrigatório" }, 400);

    // Light business-profile context — keep it short, this is operacao, not pitch.
    const profile = await fetchSalusBusinessProfile<Record<string, unknown>>(
      userClient,
      user.id,
    );
    const p = profile as Record<string, unknown> | null;
    const ctxLines: string[] = [];
    if (typeof p?.company_name === "string" && p.company_name.trim()) ctxLines.push(`- Empresa: ${p.company_name.trim()}`);
    if (typeof p?.segment === "string" && p.segment.trim()) ctxLines.push(`- Segmento: ${p.segment.trim()}`);
    if (typeof p?.main_product === "string" && p.main_product.trim()) ctxLines.push(`- Produto principal: ${p.main_product.trim()}`);
    const contextBlock = ctxLines.length > 0
      ? `CONTEXTO DO NEGOCIO:\n${ctxLines.join("\n")}\n\n`
      : "";

    const userMessage =
      `${contextBlock}` +
      `JORNADA ESCOLHIDA:\n${input.jornada_escolhida}\n\n` +
      `ACOES DO CLIENTE (em ordem):\n${input.acoes_cliente}\n\n` +
      `FRONTSTAGE (o que o cliente ve):\n${input.frontstage}\n\n` +
      `BACKSTAGE (o que existe nos bastidores):\n${input.backstage}\n\n` +
      `Extraia os 3 pontos de falha mais criticos com uma acao de correcao de 30 dias para cada, conforme o sistema.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1800,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!apiResponse.ok) {
      const errBody = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, errBody);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);

    let parsed: { pontos_de_falha?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const pontos_de_falha = Array.isArray(parsed.pontos_de_falha)
      ? parsed.pontos_de_falha
          .filter((p: unknown): p is Record<string, unknown> => p !== null && typeof p === "object")
          .map((p) => ({
            ponto_de_falha: typeof p.ponto_de_falha === "string" ? p.ponto_de_falha.trim().slice(0, 400) : "",
            etapa: typeof p.etapa === "string" ? p.etapa.trim().slice(0, 200) : "",
            acao_correcao_30d: typeof p.acao_correcao_30d === "string" ? p.acao_correcao_30d.trim().slice(0, 600) : "",
          }))
          .filter((p) => p.ponto_de_falha && p.acao_correcao_30d)
          .slice(0, 3)
      : [];

    const output = { pontos_de_falha };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input,
        output,
        model: MODEL,
      })
      .select()
      .single();

    if (insertError) {
      console.error("insert error", insertError);
      return json({ error: "Failed to save submission" }, 500);
    }

    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
