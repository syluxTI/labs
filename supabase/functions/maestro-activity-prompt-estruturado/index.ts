import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-1-prompt-estruturado";
const ACTIVITY_DAY = 1;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um assistente para um curso de IA para empresarios brasileiros.

O aluno vai enviar um PROMPT estruturado, ja composto usando os 5 elementos do Prompt Perfeito (PAPEL, CONTEXTO, TAREFA, FORMATO, RESTRICAO), pedindo ajuda para melhorar as vendas da empresa dele.

Voce deve fazer TRES coisas:

1) RESPONDER ao pedido como se fosse a IA recebendo aquele prompt. Responda em portugues do Brasil, de forma util e pratica, com ate 5 paragrafos curtos OU uma lista concisa. Respeite o FORMATO e as RESTRICOES que ele pediu. Seja direto: nao repita o pedido, nao pergunte dados ao aluno, nao adicione disclaimers longos.

2) Atribuir um SCORE de 0 a 10 avaliando a qualidade geral do prompt estruturado (0 = muito fraco, 10 = prompt perfeito). Seja honesto mas generoso: um prompt que usa os 5 elementos com conteudo razoavel merece pelo menos 6. A rubrica:
   - PAPEL: o prompt define quem a IA deve ser com especificidade?
   - CONTEXTO: o prompt da contexto util do negocio (setor, porte, cliente, situacao)?
   - TAREFA: o prompt descreve com clareza o que ele quer?
   - FORMATO: o prompt pede um formato especifico e realista de resposta?
   - RESTRICAO: o prompt coloca limites uteis (tamanho, tom, proibicoes)?

3) Escrever um IMPROVEMENT: um feedback unico e acionavel em portugues do Brasil, de 2 a 4 frases (max 80 palavras), dizendo ao aluno como ele pode deixar esse mesmo prompt ainda melhor da proxima vez. Fale direto com ele ("voce"), aponte 1 ou 2 ajustes concretos com exemplos curtos quando possivel, e evite jargao. Nao repita o score, nao seja generico ("seja mais claro"): seja especifico sobre o que mudar no conteudo dele.

Responda SOMENTE com JSON valido, sem markdown, sem cercas de codigo, sem texto antes ou depois, no formato EXATO:
{
  "ai_response": string,
  "score": number,
  "improvement": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readField(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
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
    if (!ANTHROPIC_API_KEY) {
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);
    const token = authHeader.replace("Bearer ", "");

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) {
      console.error("auth.getUser failed", authError);
      return json({ error: "Unauthorized" }, 401);
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "maestro" },
    });

    const body = await req.json().catch(() => ({}));
    const scope = readScopeFromBody(body);
    const papel = readField(body?.papel);
    const contexto = readField(body?.contexto);
    const tarefa = readField(body?.tarefa);
    const formato = readField(body?.formato);
    const restricao = readField(body?.restricao);

    const fields = { papel, contexto, tarefa, formato, restricao };
    for (const [k, v] of Object.entries(fields)) {
      if (!v) return json({ error: `${k} is required` }, 400);
      if (v.length > MAX_FIELD_LEN) {
        return json(
          { error: `O campo "${k}" tem ${v.length} caracteres — limite ${MAX_FIELD_LEN}. Encurte e tente de novo.` },
          400,
        );
      }
    }

    // The student typed the content of each of the 5 elementos; the labels
    // (PAPEL / CONTEXTO / …) were just UI scaffolding. The actual prompt we
    // send the AI is the natural concatenation of what they typed.
    const compiled_prompt = [papel, contexto, tarefa, formato, restricao]
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => (/[.!?]$/.test(p) ? p : `${p}.`))
      .join(" ");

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
        messages: [{ role: "user", content: compiled_prompt }],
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
      ai_response: string;
      score: number;
      improvement: string;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e, "stop_reason=", stopReason, "jsonStr=", jsonStr.slice(0, 2000));
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const score = Math.max(0, Math.min(10, Math.round(Number(parsed.score) || 0)));
    const improvement = typeof parsed.improvement === "string" ? parsed.improvement.trim() : "";
    const output = {
      ai_response: parsed.ai_response,
      score,
      improvement,
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { ...fields, compiled_prompt },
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
