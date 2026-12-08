// salus-activity-raio-x-9d
//
// Salus — Dia 1, Bloco 2, Ferramenta 2 · As 9 dimensões do Raio-X 360°.
// User submits 9 scores (1-5 each) covering 5 dimensões da Empresa (Marketing,
// Vendas, Pessoas, Finanças, Processos) + 4 do Empresário (Negócio, Saúde,
// Família, Propósito). Server computes total + tier, asks Anthropic for a
// narrative + 3-4 priority actions, and persists everything to
// salus.activity_submissions.
//
// Mirrors maestro-activity-audit-10d but with 9 dimensions, the Salus schema,
// and the Salus business_profiles columns (salus_expectations etc.).

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchSalusBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d1-b2-raio-x-360";
const ACTIVITY_DAY = 1;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";

// Order MUST match RAIOX_9D_DIMENSIONS in
// src/components/salus/activities/RaioX9DActivity.tsx — the scores[] array
// from the client is positional.
const DIMENSIONS = [
  { pillar: "empresa",    title: "Marketing",      question: "Visibilidade, marca e atracao de leads." },
  { pillar: "empresa",    title: "Vendas",         question: "Conversao, ticket medio e ciclo de venda." },
  { pillar: "empresa",    title: "Pessoas",        question: "Cultura, retencao e qualidade de contratacao." },
  { pillar: "empresa",    title: "Financas",       question: "Margem, fluxo, previsibilidade e lucro." },
  { pillar: "empresa",    title: "Processos",      question: "Padronizacao, automacao e qualidade de entrega." },
  { pillar: "empresario", title: "Negocio (dono)", question: "Clareza estrategica, decisao, energia para liderar." },
  { pillar: "empresario", title: "Saude",          question: "Energia fisica, marcadores clinicos, qualidade do sono." },
  { pillar: "empresario", title: "Familia",        question: "Presenca real, qualidade de relacao, alinhamento sobre o futuro." },
  { pillar: "empresario", title: "Proposito",      question: "Porque o que voce faz importa para voce." },
];

type Tier = "fundacao" | "base_gaps" | "em_desenvolvimento" | "consolidado";

// Total range is 9..45. Tiers chosen to mirror the Maestro 10D bands at a
// 9/45 scale (rough quartiles).
function computeTier(total: number): { tier: Tier; label: string; description: string } {
  if (total <= 18) return {
    tier: "fundacao",
    label: "Fundação a construir",
    description: "Sua empresa e/ou você como dono ainda operam no modo apagar incêndio. Antes de qualquer plano ambicioso, é preciso estabilizar o básico: clareza de papéis, fluxo de caixa visível, processos mínimos. Sem fundação, qualquer escala vira caos.",
  };
  if (total <= 27) return {
    tier: "base_gaps",
    label: "Base presente, gaps críticos",
    description: "Há partes funcionando, mas inconsistências derrubam o resultado. As dimensões com nota 1 ou 2 são a área crítica do trimestre — atacá-las gera mais retorno do que ampliar o que já vai bem.",
  };
  if (total <= 36) return {
    tier: "em_desenvolvimento",
    label: "Em desenvolvimento",
    description: "Empresa e dono estão tomando forma. Este é o momento de profissionalizar: transformar o que funciona em padrão replicável, fechar os gaps remanescentes e escalar pontos fortes sem sacrificar o equilíbrio pessoal.",
  };
  return {
    tier: "consolidado",
    label: "Consolidado",
    description: "Raro. Você tem empresa madura E está inteiro como dono. Agora o jogo é proteção, sucessão e amplificação: rotinas que sustentem a consistência, próxima curva estratégica, e cuidado para o sucesso da empresa não custar você.",
  };
}

const SYSTEM_PROMPT = `Voce e um consultor senior para empresarios brasileiros (pequenas e medias empresas).

Voce vai receber (a) o resultado de um Raio-X 360 em 9 dimensoes, cada uma pontuada de 1 (muito ruim) a 5 (excelente), divididas em dois pilares — Empresa (Marketing, Vendas, Pessoas, Financas, Processos) e Empresario (Negocio, Saude, Familia, Proposito) — e (b) um bloco de CONTEXTO DO NEGOCIO com dados que o proprio usuario ja informou (segmento, produto principal, ticket, dores, etc.). Sua tarefa e produzir UMA analise direta, honesta e acionavel calibrada para ESSE empresario especifico.

Use o CONTEXTO para aterrissar a analise: cite o segmento ou o produto quando couber, dimensione esforco pelo ticket, e encaixe as dores declaradas nas recomendacoes. Nao invente dados que nao estao no contexto — se um campo nao foi informado, ignore-o em silencio. Nao liste o contexto de volta ao usuario.

Atencao ao GAP ENTRE PILARES: se as 5 dimensoes da Empresa estao bem mas as 4 do Empresario estao baixas (ou vice-versa), aponte isso explicitamente — esse desalinhamento e onde mora o gargalo real de crescimento sustentavel.

1) NARRATIVA: 2 paragrafos curtos em portugues do Brasil interpretando o PADRAO dos pontos fortes e fracos desse negocio especifico. Nao repita os numeros literalmente. Foque em o que esse conjunto revela sobre maturidade da empresa, momento do dono, e onde mora a area critica do trimestre. Pode usar markdown leve (negrito com **texto** para destacar palavras-chave). Max 130 palavras total.

2) PRIORITY_ACTIONS: de 3 a 4 acoes priorizadas, sempre focadas nas dimensoes com menor nota e contextualizadas ao segmento/produto quando o contexto permitir. Cada acao tem:
   - title: 3 a 6 palavras, imperativo ("Reestruture o fluxo de caixa", "Bloqueie 2h de saude por semana")
   - description: 1 ou 2 frases do que fazer nos proximos 7 a 14 dias. Especifico, concreto, sem jargao. Referencie o segmento ou produto do usuario quando tornar a acao mais util.
   - addresses: array com os NUMEROS das dimensoes que a acao ataca (1 a 9).

Ordene as acoes da mais urgente para a menos urgente. Se houver gap pilar empresa vs pilar empresario, garanta que pelo menos uma acao enderece o pilar mais fraco.

Responda SOMENTE com JSON valido, sem markdown, sem cercas de codigo, sem texto antes ou depois, no formato EXATO:
{
  "narrative": string,
  "priority_actions": [
    { "title": string, "description": string, "addresses": number[] }
  ]
}`;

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
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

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
    const raw = Array.isArray(body?.scores) ? body.scores : null;
    if (!raw || raw.length !== 9) {
      return json({ error: "scores must be an array of 9 numbers" }, 400);
    }
    const scores = raw.map((v: unknown) => {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n < 1 || n > 5) return null;
      return n;
    });
    if (scores.some((s: number | null) => s === null)) {
      return json({ error: "each score must be an integer 1-5" }, 400);
    }

    const total = (scores as number[]).reduce((sum, v) => sum + v, 0);
    const tier = computeTier(total);

    const empresaScores = (scores as number[]).slice(0, 5);
    const empresarioScores = (scores as number[]).slice(5);
    const empresaTotal = empresaScores.reduce((a, b) => a + b, 0);
    const empresarioTotal = empresarioScores.reduce((a, b) => a + b, 0);

    const scoreLines = DIMENSIONS.map((d, i) =>
      `${i + 1}. [${d.pillar}] ${d.title} — ${d.question} -> nota ${scores[i]}/5`,
    ).join("\n");

    // Harvest business context from the Salus business profile so the AI can
    // tailor the narrative and actions to THIS user's business. Every field
    // is optional — missing values are dropped from the context block.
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
      if (typeof p.has_partners === "boolean") {
        contextLines.push(`- Tem socios: ${p.has_partners ? "sim" : "nao"}`);
      }
      push("Principais dores declaradas", typeof p.main_pain_points === "string" ? p.main_pain_points : null);
      push("Expectativas no Pulso", typeof p.salus_expectations === "string" ? p.salus_expectations : null);
    }

    const contextBlock = contextLines.length > 0
      ? `CONTEXTO DO NEGOCIO (dados ja informados pelo usuario — use para calibrar, nao repita):\n${contextLines.join("\n")}`
      : `CONTEXTO DO NEGOCIO: (nao ha dados previos do usuario — gere analise geral baseada apenas nos scores)`;

    const userMessage = `${contextBlock}\n\nResultado do Raio-X 360:\nTotal: ${total}/45 (tier: ${tier.label})\nPilar Empresa (5 dim): ${empresaTotal}/25\nPilar Empresario (4 dim): ${empresarioTotal}/20\n\nDetalhe por dimensao:\n${scoreLines}\n\nGere a narrativa e as priority_actions conforme instrucoes do sistema, calibrando para esse empresario especifico quando houver contexto.`;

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
    const stopReason: string | undefined = apiData?.stop_reason;
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("Could not extract JSON. stop_reason=", stopReason, "raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      narrative: string;
      priority_actions: Array<{ title: string; description: string; addresses: number[] }>;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e, "jsonStr=", jsonStr.slice(0, 2000));
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const priority_actions = (parsed.priority_actions ?? [])
      .filter((a) => a && typeof a.title === "string" && typeof a.description === "string")
      .map((a) => ({
        title: a.title,
        description: a.description,
        addresses: (Array.isArray(a.addresses) ? a.addresses : [])
          .map((n: unknown) => Math.round(Number(n)))
          .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 9),
      }))
      .slice(0, 6);

    const output = {
      total,
      tier: tier.tier,
      tier_label: tier.label,
      tier_description: tier.description,
      narrative: typeof parsed.narrative === "string" ? parsed.narrative : "",
      priority_actions,
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { scores },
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
