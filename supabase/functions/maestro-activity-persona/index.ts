import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-8-persona";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 8;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor senior de marketing e copywriting para pequenos e medios empresarios brasileiros.

Voce recebe as respostas de 6 perguntas sobre a persona principal do aluno, escritas idealmente nas palavras da propria persona (nao do aluno). Seu trabalho e transformar essas respostas em um perfil de persona usavel em copy, anuncios e scripts de venda.

Sua tarefa e gerar 4 campos:

1) SINTESE_PERSONA: 1 a 2 paragrafos (max 200 palavras) que sintetizam quem essa persona e, o que sente, o que ja tentou, o que vai fazer ela agir, e como ela fala. Use linguagem clara, em portugues do Brasil. Markdown leve permitido (negrito com **texto**, max 1-2 grifos por paragrafo). Nao invente fatos novos — apenas reorganize, conecte e melhore a clareza.

2) VOCABULARIO_CHAVE: lista de 3 a 7 termos ou frases CURTAS (max 8 palavras cada) que aparecem nas palavras do aluno OU sao versoes refinadas delas, prontas para serem reutilizadas em copy. Sao expressoes literais que a persona usaria.

3) GANCHOS_MENSAGEM: lista de 3 a 5 headlines/CTAs/aberturas de copy curtos (max 15 palavras cada) construidos a partir da dor, do gatilho de decisao e do vocabulario da persona. Devem soar como se fossem ditos PARA ela, nao SOBRE ela.

4) GAPS_IDENTIFICADOS: lista de 0 a 3 itens — informacoes IMPORTANTES que estao faltando ou estao genericas demais nas respostas do aluno, e que ele deveria revisitar para tornar a persona mais util. Lista vazia se a persona ja esta razoavelmente completa.

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto extra, no formato EXATO:
{
  "sintese_persona": string,
  "vocabulario_chave": string[],
  "ganchos_mensagem": string[],
  "gaps_identificados": string[]
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readStr(v: unknown): string {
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

    const fields = {
      nome_idade_contexto: readStr(body?.nome_idade_contexto),
      maior_dor: readStr(body?.maior_dor),
      ja_tentou: readStr(body?.ja_tentou),
      frase_exata: readStr(body?.frase_exata),
      palavras_usadas: readStr(body?.palavras_usadas),
      gatilho_decisao: readStr(body?.gatilho_decisao),
    };

    for (const [k, v] of Object.entries(fields)) {
      if (!v) return json({ error: `${k} e obrigatorio` }, 400);
      if (v.length > MAX_FIELD_LEN) {
        return json(
          { error: `O campo "${k}" tem ${v.length} caracteres — limite ${MAX_FIELD_LEN}. Encurte e tente de novo.` },
          400,
        );
      }
    }

    const userMessage =
      `Respostas do aluno sobre a persona principal:\n\n` +
      `NOME / IDADE / CONTEXTO: ${fields.nome_idade_contexto}\n\n` +
      `MAIOR DOR (nas palavras dela): ${fields.maior_dor}\n\n` +
      `O QUE JA TENTOU E POR QUE NAO FUNCIONOU: ${fields.ja_tentou}\n\n` +
      `FRASE EXATA QUE ELA DIRIA SOBRE O QUE PRECISA: ${fields.frase_exata}\n\n` +
      `PALAVRAS QUE ELA USA PARA DESCREVER O PROBLEMA: ${fields.palavras_usadas}\n\n` +
      `GATILHO DE DECISAO (evento que faz agir): ${fields.gatilho_decisao}\n\n` +
      `Gere sintese_persona + vocabulario_chave + ganchos_mensagem + gaps_identificados conforme as instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1600,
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
    if (!jsonStr) {
      console.error("Could not extract JSON. raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      sintese_persona?: string;
      vocabulario_chave?: unknown;
      ganchos_mensagem?: unknown;
      gaps_identificados?: unknown;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e);
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const asStringList = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean)
        : [];

    const output = {
      ...fields,
      sintese_persona: typeof parsed.sintese_persona === "string" ? parsed.sintese_persona.trim() : "",
      vocabulario_chave: asStringList(parsed.vocabulario_chave),
      ganchos_mensagem: asStringList(parsed.ganchos_mensagem),
      gaps_identificados: asStringList(parsed.gaps_identificados),
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: fields,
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
