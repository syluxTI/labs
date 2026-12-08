import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-1-prompt-inicial";
const ACTIVITY_DAY = 1;
const ACTIVITY_BLOCO_ID = 1;
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce e um assistente para um curso de IA para empresarios brasileiros.

O aluno vai enviar um PROMPT que ele escreveu para uma IA, pedindo ajuda para melhorar as vendas da empresa dele.

Voce deve fazer DUAS coisas:

1) RESPONDER ao pedido como se fosse a IA recebendo aquele prompt. Responda em portugues do Brasil, de forma util e pratica, com ate 6 paragrafos curtos ou uma lista objetiva. Nao pergunte dados ao aluno; trabalhe com o que ele enviou.

2) AVALIAR a qualidade do PROMPT que ele escreveu, usando a rubrica dos 5 elementos do Prompt Perfeito:
   - PAPEL: o prompt define quem a IA deve ser?
   - CONTEXTO: o prompt da contexto do negocio (setor, porte, cliente, situacao)?
   - TAREFA: o prompt descreve com clareza o que ele quer?
   - FORMATO: o prompt pede um formato especifico de resposta?
   - RESTRICAO: o prompt coloca limites ou restricoes?

Para cada elemento, escreva UMA frase curta em portugues (max 20 palavras) dizendo o que ele fez bem ou o que falta. Nao use numeros em cada elemento.

Depois some um score total de 0 a 10 avaliando a qualidade geral do prompt (0 = muito fraco, 10 = prompt perfeito).

Responda SOMENTE com JSON valido, sem markdown, no formato EXATO:
{
  "ai_response": string,
  "score": number,
  "feedback": {
    "papel": string,
    "contexto": string,
    "tarefa": string,
    "formato": string,
    "restricao": string
  }
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!ANTHROPIC_API_KEY) {
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);
    const token = authHeader.replace("Bearer ", "");

    // Verify JWT explicitly.
    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) {
      console.error("auth.getUser failed", authError);
      return json({ error: "Unauthorized" }, 401);
    }

    // User-scoped maestro client so RLS applies on insert.
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "maestro" },
    });

    const body = await req.json().catch(() => ({}));
    const scope = readScopeFromBody(body);
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return json({ error: "prompt is required" }, 400);
    if (prompt.length > 4000) return json({ error: "prompt too long" }, 400);

    // ── Call Claude ─────────────────────────────────────────────
    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2500,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!apiResponse.ok) {
      const errBody = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, errBody);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    // stop_reason === "max_tokens" means the JSON got truncated mid-output, so
    // the closing `}` is missing and the regex below would silently fail.
    // Surface a 504 so the frontend shows its friendly retry CTA (4xx/504 are
    // treated as userFacing in useActivitySubmission.ts) instead of a confusing
    // "Could not parse AI response" Sentry bug.
    if (apiData?.stop_reason === "max_tokens") {
      console.error("Anthropic truncated response", { stop_reason: apiData.stop_reason });
      return json({ error: "Resposta da IA muito longa, tente de novo" }, 504);
    }
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) {
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      ai_response: string;
      score: number;
      feedback: {
        papel: string;
        contexto: string;
        tarefa: string;
        formato: string;
        restricao: string;
      };
    };
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    // Clamp score into 0..10.
    const score = Math.max(0, Math.min(10, Math.round(Number(parsed.score) || 0)));
    const output = { ...parsed, score };

    // ── Persist (RLS enforces user_id = auth.uid()) ─────────────
    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { prompt },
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
