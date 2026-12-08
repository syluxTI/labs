// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v48, atualizada em 2026-04-23, verify_jwt = true), mas tinha
// saído do repo em b1ca5a47 ("fold OKRs + 30-day plan into Playbook capstone").
// Este é o fonte tipado do último commit antes da remoção, conferido contra o
// código baixado de produção: são iguais depois de tirar tipos e espaços.
// Não mudar a lógica sem antes decidir se a função continua viva.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-10-plano-30-dias";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 10;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 2000;

const SYSTEM_PROMPT = `Voce e um planejador executivo para PMEs brasileiras.

O empresario vai te passar: tamanho da equipe, horas/semana/pessoa, orcamento mensal e objetivo principal. Sua tarefa e gerar um plano de 30 dias (4 semanas) com tarefas concretas respeitando capacidade e orcamento.

Regras:
- TASKS: array de tarefas distribuidas entre semanas 1, 2, 3 e 4. Cada semana deve ter pelo menos 1 tarefa e nao mais que 6. Total entre 8 e 16 tarefas.
- Cada task tem:
  - semana: 1 | 2 | 3 | 4
  - title: ate 80 chars, acao clara
  - description: 1-2 frases (max 240 chars) explicando o entregavel
  - owner: papel (ex: "Dono", "Marketing", "Designer", "Freelancer", "Vendas")
  - estimated_hours: numero inteiro de horas
  - estimated_cost: custo direto em R$ (inteiro, 0 se for so horas internas)
- Capacidade teorica = tamanho_equipe * horas_semanais_por_pessoa * 4. A soma de estimated_hours NAO pode exceder 120% da capacidade.
- Soma de estimated_cost NAO pode exceder orcamento_mensal. Se o objetivo exigir mais, ajuste escopo e avise no resumo_narrative.
- Ordene crescendo: semana 1 (fundacao) -> semana 4 (lancamento/resultado).

- TOTAL_HORAS: soma dos estimated_hours
- TOTAL_CUSTO: soma dos estimated_cost
- RESUMO_NARRATIVE: 1 paragrafo curto (max 140 palavras) em markdown. Explique a logica da distribuicao, o que acontece em cada semana, e avisos sobre capacidade/orcamento. Pode usar **negrito**.

Responda SOMENTE com JSON valido, sem cercas nem texto extra:
{
  "tasks": [{ "semana": 1|2|3|4, "title": string, "description": string, "owner": string, "estimated_hours": number, "estimated_cost": number }, ...],
  "total_horas": number,
  "total_custo": number,
  "resumo_narrative": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readField(v: unknown, max = MAX_FIELD_LEN): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

function readInt(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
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
    const input = {
      tamanho_equipe: readInt(body?.tamanho_equipe),
      horas_semanais_por_pessoa: readInt(body?.horas_semanais_por_pessoa),
      orcamento_mensal: readInt(body?.orcamento_mensal),
      objetivo_principal: readField(body?.objetivo_principal),
    };

    if (input.tamanho_equipe < 1) return json({ error: "tamanho_equipe must be >= 1" }, 400);
    if (input.horas_semanais_por_pessoa < 1) return json({ error: "horas_semanais_por_pessoa must be >= 1" }, 400);
    if (!input.objetivo_principal) return json({ error: "objetivo_principal is required" }, 400);

    const capacidade = input.tamanho_equipe * input.horas_semanais_por_pessoa * 4;

    const userMessage =
      `Equipe: ${input.tamanho_equipe} pessoas\n` +
      `Horas/semana por pessoa: ${input.horas_semanais_por_pessoa}\n` +
      `Capacidade teorica no mes: ${capacidade}h\n` +
      `Orcamento mensal: R$ ${input.orcamento_mensal.toLocaleString("pt-BR")}\n\n` +
      `Objetivo principal: ${input.objetivo_principal}\n\n` +
      `Gere tasks + totais + resumo conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2400,
        system: SYSTEM_PROMPT,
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

    let parsed: { tasks?: unknown; total_horas?: unknown; total_custo?: unknown; resumo_narrative?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const tasks = Array.isArray(parsed.tasks)
      ? parsed.tasks
          .filter((t: unknown): t is Record<string, unknown> => t !== null && typeof t === "object")
          .map((t) => {
            const semanaNum = Number(t.semana);
            const semana: 1 | 2 | 3 | 4 =
              semanaNum === 1 || semanaNum === 2 || semanaNum === 3 || semanaNum === 4 ? (semanaNum as 1 | 2 | 3 | 4) : 1;
            return {
              semana,
              title: typeof t.title === "string" ? t.title.trim() : "",
              description: typeof t.description === "string" ? t.description.trim() : "",
              owner: typeof t.owner === "string" ? t.owner.trim() : "Dono",
              estimated_hours: readInt(t.estimated_hours),
              estimated_cost: readInt(t.estimated_cost),
            };
          })
          .filter((t) => t.title.length > 0)
      : [];

    // Deterministic totals: recompute to guarantee consistency with tasks.
    const total_horas = tasks.reduce((n, t) => n + t.estimated_hours, 0);
    const total_custo = tasks.reduce((n, t) => n + t.estimated_cost, 0);

    const output = {
      tasks,
      total_horas,
      total_custo,
      resumo_narrative: typeof parsed.resumo_narrative === "string" ? parsed.resumo_narrative.trim() : "",
    };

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
