import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-3-valores";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding para pequenos empresarios brasileiros.

Voce vai receber 3 VALORES que o aluno tentou escrever para a marca dele. Cada valor tem:
- title (ex.: Honestidade)
- comportamento_gerado (como o valor aparece no dia a dia)
- violacao_detectada (sinal concreto de que o valor foi violado)

Tambem recebe palavras_chave: lista de adjetivos/termos que o aluno quer que permeiem a cultura.

Sua tarefa e REFINAR os 3 valores para que eles fiquem mais acionaveis, mantendo o espirito do que o aluno escreveu, e ENSINAR o aluno por que cada mudanca foi feita — a maioria dos alunos nao sabe preencher esses campos corretamente e aprende vendo um bom exemplo lado a lado com o proprio texto.

REGRAS
- NAO substitua os titulos dos valores (mantenha o que o aluno escolheu, so melhore a redacao se estiver ambigua).
- comportamento_gerado refinado: 1 frase, max 22 palavras, descrevendo uma acao observavel no dia a dia (quem faz o que, quando). Evite abstracoes tipo "sempre buscar o melhor".
- violacao_detectada refinada: 1 frase, max 20 palavras, descrevendo um sinal CONCRETO e verificavel (nao um sentimento). Exemplo bom: "entregamos um relatorio com dados sem checar a fonte". Exemplo ruim: "alguem nao esta comprometido".
- Se possivel, incorpore naturalmente 1-2 das palavras_chave ao longo dos 3 valores (sem forcar).
- Preserve a ORDEM dos valores.

Para cada valor escreva tambem um REFINEMENT_NOTE:
- 1 frase, max 28 palavras, em portugues do Brasil.
- Compare ESPECIFICAMENTE o que o aluno escreveu com a sua versao refinada. Comece com um verbo no passado ("Tornamos", "Substituimos", "Concretizamos", "Trocamos...") seguido do que mudou e POR QUE essa mudanca deixa o valor mais util.
- Seja concreto — se o aluno usou abstracao, aponte qual; se o sinal de violacao era subjetivo, explique que nao era verificavel por terceiros.
- Se o aluno ja escreveu bem e voce nao mudou muito, diga isso e destaque 1 detalhe a refinar no dia a dia.

Depois escreva RATIONALE: paragrafo curto (max 100 palavras) olhando o conjunto dos 3 valores:
- o padrao de refinamento aplicado (ex.: "transformamos intencao em comportamento observavel")
- como as palavras-chave foram usadas
- 1 sugestao objetiva (por exemplo: "o 2o valor e muito parecido com o 1o, considere substituir por...").
Pode usar markdown leve (**negrito**).

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto antes ou depois, no formato EXATO:
{
  "refined_valores": [
    { "title": string, "comportamento_gerado": string, "violacao_detectada": string },
    { "title": string, "comportamento_gerado": string, "violacao_detectada": string },
    { "title": string, "comportamento_gerado": string, "violacao_detectada": string }
  ],
  "refinement_notes": [string, string, string],
  "rationale": string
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
    const rawValores = Array.isArray(body?.valores) ? body.valores : null;
    if (!rawValores || rawValores.length !== 3) {
      return json({ error: "valores must be an array of 3 items" }, 400);
    }
    const valores = rawValores.map((v: unknown) => {
      const obj = (v && typeof v === "object") ? v as Record<string, unknown> : {};
      return {
        title: readField(obj.title),
        comportamento_gerado: readField(obj.comportamento_gerado),
        violacao_detectada: readField(obj.violacao_detectada),
      };
    });
    for (const v of valores) {
      if (!v.title || !v.comportamento_gerado || !v.violacao_detectada) {
        return json({ error: "preencha title, comportamento_gerado e violacao_detectada em cada valor" }, 400);
      }
      for (const [k, val] of Object.entries(v)) {
        if (val.length > MAX_FIELD_LEN) {
          return json(
            { error: `O campo "${k}" tem ${val.length} caracteres — limite ${MAX_FIELD_LEN}. Encurte e tente de novo.` },
            400,
          );
        }
      }
    }

    const rawKeywords = Array.isArray(body?.palavras_chave) ? body.palavras_chave : [];
    const palavras_chave = rawKeywords
      .map((k: unknown) => typeof k === "string" ? k.trim() : "")
      .filter((k: string) => k.length > 0 && k.length <= 40)
      .slice(0, 12);

    const detail = valores.map((v, i) =>
      `Valor ${i + 1}: ${v.title}\n  comportamento_gerado: ${v.comportamento_gerado}\n  violacao_detectada: ${v.violacao_detectada}`,
    ).join("\n\n");
    const userMessage = `${detail}\n\npalavras_chave: ${palavras_chave.length ? palavras_chave.join(", ") : "(nenhuma)"}\n\nGere refined_valores + rationale conforme instrucoes.`;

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
    if (!jsonStr) {
      console.error("Could not extract JSON. raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      refined_valores: Array<{ title: string; comportamento_gerado: string; violacao_detectada: string }>;
      refinement_notes?: unknown;
      rationale: string;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e);
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const refined_valores = (parsed.refined_valores ?? [])
      .slice(0, 3)
      .map((v, i) => ({
        title: typeof v?.title === "string" ? v.title.trim() : valores[i]?.title ?? "",
        comportamento_gerado: typeof v?.comportamento_gerado === "string" ? v.comportamento_gerado.trim() : "",
        violacao_detectada: typeof v?.violacao_detectada === "string" ? v.violacao_detectada.trim() : "",
      }));

    while (refined_valores.length < 3) {
      const i = refined_valores.length;
      refined_valores.push({
        title: valores[i].title,
        comportamento_gerado: valores[i].comportamento_gerado,
        violacao_detectada: valores[i].violacao_detectada,
      });
    }

    const rawNotes = Array.isArray(parsed.refinement_notes) ? parsed.refinement_notes : [];
    const refinement_notes = [0, 1, 2].map((i) => {
      const v = rawNotes[i];
      return typeof v === "string" ? v.trim() : "";
    });

    const output = {
      refined_valores,
      refinement_notes,
      rationale: typeof parsed.rationale === "string" ? parsed.rationale.trim() : "",
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { valores, palavras_chave },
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
