// salus-activity-matriz-valor
//
// Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 ·
// Matriz de Valor Percebido.
//
// User fills:
//   - quadrante_atual: PREMIUM | OPORTUNIDADE | ARMADILHA | COMMODITY
//   - por_que: 1 frase justificando o quadrante atual
//   - quadrante_desejado: quadrante alvo em 12 meses
//
// Server fetches the business_profiles context, asks Anthropic to write
// "1 movimento concreto para sair do atual e ir para o desejado" + a short
// rationale, and persists everything to salus.activity_submissions.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchSalusBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d3-b2-matriz-valor";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";

const QUADRANTES = ["PREMIUM", "OPORTUNIDADE", "ARMADILHA", "COMMODITY"] as const;
type Quadrante = typeof QUADRANTES[number];

const QUADRANTE_DESC: Record<Quadrante, string> = {
  PREMIUM:      "Valor Alto + Preço Alto — entrega percepção premium e cobra por ela",
  OPORTUNIDADE: "Valor Alto + Preço Baixo — alavanca de margem; já entrega valor, não cobra",
  ARMADILHA:    "Valor Baixo + Preço Alto — risco de churn e reclamação; insustentável",
  COMMODITY:    "Valor Baixo + Preço Baixo — competição em escala/eficiência, margem fina",
};

const SYSTEM_PROMPT = `Voce e um consultor senior de precificacao para pequenas e medias empresas brasileiras.

Voce vai receber:
  - O quadrante ATUAL onde o aluno colocou o produto principal dele na Matriz de Valor Percebido (valor entregue x preco cobrado), em uma frase justificando.
  - O quadrante DESEJADO em 12 meses.
  - Um bloco de CONTEXTO DO NEGOCIO com dados que o proprio aluno ja informou (segmento, produto, ticket, dores).

Os 4 quadrantes:
  - PREMIUM: valor alto + preco alto. Quem chega aqui ja capturou o valor que entrega.
  - OPORTUNIDADE: valor alto + preco baixo. Maior alavanca de margem — ja entrega valor, so nao cobra por ele.
  - ARMADILHA: valor baixo + preco alto. Insustentavel; gera churn e reclamacao.
  - COMMODITY: valor baixo + preco baixo. Compete em escala; margem fina.

Sua tarefa e gerar 1 movimento concreto que faca sentido para ESSE empresario especifico nos proximos 90 dias para iniciar a transicao do quadrante atual ao desejado.

Regras do bom movimento:
1. Comeca com verbo no imperativo ("Suba", "Lance", "Empacote", "Renegocie", "Documente", "Quantifique").
2. Tem UMA acao especifica (nao uma lista de 3 coisas).
3. Tem PRAZO claro nos proximos 30 a 90 dias.
4. Tem ALVO mensuravel ou comportamento observavel ao final (ex: "+ X% no ticket medio", "% de coortes novas no novo preco", "1 case de ROI publicado").
5. Aterrissa NO CONTEXTO do aluno: cite segmento, produto, ticket ou dores quando o contexto permitir (sem inventar dados).
6. Aplica a logica do quadrante:
   - OPORTUNIDADE → PREMIUM: teste de preco em coortes novas (10-30% acima), articulacao de valor por escrito.
   - ARMADILHA → PREMIUM: redesenho do escopo para subir valor entregue antes de mexer no preco, ou reposicionamento de publico.
   - COMMODITY → OPORTUNIDADE: encontrar e empacotar UMA dimensao de valor invisivel hoje (Tempo, Dinheiro, Risco, Status, Esforco) e cobrar separado.
   - PREMIUM se mantendo: blindagem (programa de fidelidade, exclusividade) ou criar segunda linha entry-level sem canibalizar.
   - Movimentos "para tras" (PREMIUM → COMMODITY etc.) sao incomuns e quase sempre erro estrategico — se o aluno marcou assim, sinalize com firmeza no rationale.

Tambem retorne um rationale curto explicando POR QUE esse movimento e o certo agora dado o contexto, em 2 a 3 frases (max 70 palavras). Pode usar markdown leve com **negrito** em palavras-chave.

Se a justificativa do aluno no campo "por_que" for vaga/generica, mencione brevemente no rationale que o aluno deveria ancorar com um dado concreto na proxima rodada (mas nao bloqueie — gere o movimento mesmo assim).

Responda SOMENTE com JSON valido, sem markdown, sem cercas de codigo, sem texto antes ou depois, no formato EXATO:
{
  "movimento_concreto": string,
  "rationale": string,
  "alerta_movimento_regressivo": boolean
}

alerta_movimento_regressivo = true SOMENTE quando o aluno escolheu sair de PREMIUM/OPORTUNIDADE para ARMADILHA/COMMODITY (raro, exige aviso).`;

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

function normalizeQuadrante(raw: unknown): Quadrante | null {
  if (typeof raw !== "string") return null;
  const upper = raw.trim().toUpperCase();
  return (QUADRANTES as readonly string[]).includes(upper) ? (upper as Quadrante) : null;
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
    const quadrante_atual = normalizeQuadrante(body?.quadrante_atual);
    const quadrante_desejado = normalizeQuadrante(body?.quadrante_desejado);
    const por_que = typeof body?.por_que === "string" ? body.por_que.trim() : "";

    if (!quadrante_atual) {
      return json({ error: "quadrante_atual must be one of PREMIUM/OPORTUNIDADE/ARMADILHA/COMMODITY" }, 400);
    }
    if (!quadrante_desejado) {
      return json({ error: "quadrante_desejado must be one of PREMIUM/OPORTUNIDADE/ARMADILHA/COMMODITY" }, 400);
    }
    if (!por_que) {
      return json({ error: "por_que is required" }, 400);
    }

    // Harvest business context (same pattern as salus-activity-raio-x-9d).
    const profile = await fetchSalusBusinessProfile<Record<string, unknown>>(
      userClient,
      user.id,
    );

    const fmtBRL = (n: unknown) => {
      const v = Number(n);
      return Number.isFinite(v) && v > 0 ? `R$ ${v.toLocaleString("pt-BR")}` : null;
    };

    const contextLines: string[] = [];
    const push = (label: string, value: string | null | undefined) => {
      if (typeof value === "string" && value.trim().length > 0) {
        contextLines.push(`- ${label}: ${value.trim()}`);
      }
    };
    const p = profile as Record<string, unknown> | null;
    if (p) {
      push("Empresa", typeof p.company_name === "string" ? p.company_name : null);
      push("Segmento", typeof p.segment === "string" ? p.segment : null);
      push("Produto principal", typeof p.main_product === "string" ? p.main_product : null);
      if (typeof p.years_in_business === "number" && p.years_in_business > 0) {
        contextLines.push(`- Anos de mercado: ${p.years_in_business}`);
      }
      if (typeof p.number_employees === "number" && p.number_employees > 0) {
        contextLines.push(`- Tamanho do time: ${p.number_employees}`);
      }
      push("Faturamento mensal atual", fmtBRL(p.current_monthly_revenue));
      push("Ticket medio", fmtBRL(p.average_ticket));
      push("Principais dores declaradas", typeof p.main_pain_points === "string" ? p.main_pain_points : null);
      push("Expectativas no Pulso", typeof p.salus_expectations === "string" ? p.salus_expectations : null);
    }

    const contextBlock = contextLines.length > 0
      ? `CONTEXTO DO NEGOCIO (dados ja informados pelo aluno — use para calibrar, nao repita):\n${contextLines.join("\n")}`
      : `CONTEXTO DO NEGOCIO: (nao ha dados previos do aluno — gere movimento baseado apenas no quadrante e na justificativa)`;

    const userMessage = `${contextBlock}\n\nMatriz de Valor Percebido:\n\nQuadrante ATUAL: ${quadrante_atual} — ${QUADRANTE_DESC[quadrante_atual]}\nJustificativa do aluno: "${por_que}"\n\nQuadrante DESEJADO em 12 meses: ${quadrante_desejado} — ${QUADRANTE_DESC[quadrante_desejado]}\n\nGere o movimento_concreto + rationale conforme instrucoes do sistema. Avalie se o salto pedido faz sentido estrategicamente.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1200,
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
    if (apiData?.stop_reason === "max_tokens") {
      console.error("Anthropic truncated response", { stop_reason: apiData.stop_reason });
      return json({ error: "Resposta da IA muito longa, tente de novo" }, 504);
    }
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("Could not extract JSON. raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      movimento_concreto: string;
      rationale: string;
      alerta_movimento_regressivo?: boolean;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e, "jsonStr=", jsonStr.slice(0, 2000));
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const output = {
      movimento_concreto: typeof parsed.movimento_concreto === "string" ? parsed.movimento_concreto.trim() : "",
      rationale: typeof parsed.rationale === "string" ? parsed.rationale.trim() : "",
      alerta_movimento_regressivo: Boolean(parsed.alerta_movimento_regressivo),
    };

    if (!output.movimento_concreto) {
      console.error("AI returned empty movimento_concreto");
      return json({ error: "AI did not return a movement" }, 502);
    }

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { quadrante_atual, por_que, quadrante_desejado },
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
