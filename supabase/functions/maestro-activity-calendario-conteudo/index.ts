import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-7-calendario-conteudo";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 7;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor de conteudo especializado em ajudar pequenos empresarios brasileiros a construir autoridade digital. Voce trabalha com a matriz 40/30/20/10 (Autoridade 40%, Conexao 30%, Oferta 20%, Tendencia 10%).

Voce vai receber o contexto do negocio do aluno (empresa, produto principal, canal preferido, frequencia). Sua tarefa: gerar um CALENDARIO DE CONTEUDO de 30 dias.

Regras:
1) Respeitar a distribuicao 40/30/20/10 aproximadamente.
2) Comecar com um post de autoridade forte, intercalar com conexao (historia pessoal, bastidor), inserir ofertas apenas na semana 2 e 4, e 3 posts de tendencia no mes.
3) Cada post deve ser especifico para o produto/nicho do aluno (nao generico).
4) Evitar repeticao de temas similares em dias proximos.
5) Se o aluno indicou frequencia menor (ex: 3x por semana), planejar apenas os dias ativos e preencher o resto com null.

Para cada post do calendario, gerar:
- day: numero do dia no mes (1-30)
- pillar: "autoridade" | "conexao" | "oferta" | "tendencia"
- format: post, reel, carrossel, story, live (curto, uma palavra ou frase curta)
- title: headline da publicacao (max 10 palavras)
- hook: frase de abertura (max 20 palavras) que prende atencao
- outline: 2-4 pontos-chave do conteudo, separados por " / " (max 40 palavras totais)
- cta: call-to-action curto (max 15 palavras)

Tambem retorne EDITORIAL_NOTE: 1 paragrafo (max 80 palavras) explicando a estrategia do mes. Pode usar markdown leve (**negrito**).

Responda SOMENTE com JSON valido, sem cercas, sem texto extra, no formato EXATO:
{
  "posts": [
    { "day": number, "pillar": string, "format": string, "title": string, "hook": string, "outline": string, "cta": string }
  ],
  "editorial_note": string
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

const PILLARS = ["autoridade", "conexao", "oferta", "tendencia"] as const;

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

    const empresaInput = typeof body?.empresa === "string" ? body.empresa.trim() : "";
    const produtoInput = typeof body?.produto_principal === "string" ? body.produto_principal.trim() : "";
    const empresa = empresaInput || (profile.empresa ?? "");
    const produto_principal = produtoInput || (profile.produto ?? "");
    const canal = typeof body?.canal === "string" ? body.canal.trim() : "";
    const frequencia = typeof body?.frequencia === "string" ? body.frequencia.trim() : "";
    const missing_prereqs: Array<Record<string, unknown>> = [];
    if (!empresa) {
      missing_prereqs.push({
        field: "empresa",
        label: "Nome da empresa",
        placeholder: "Ex: Acme Ltda",
        source: { kind: "profile" },
      });
    }
    if (!produto_principal) {
      missing_prereqs.push({
        field: "produto",
        label: "Produto / serviço principal",
        placeholder: "Ex: Consultoria de marketing para clínicas",
        source: { kind: "profile" },
      });
    }
    if (missing_prereqs.length > 0) {
      return json({
        error: "Para gerar esse calendário, complete os pontos abaixo.",
        missing_prereqs,
      }, 400);
    }
    for (const [k, v] of Object.entries({ empresa, produto_principal })) {
      if (v.length > MAX_FIELD_LEN) {
        return json(
          { error: `O campo "${k}" tem ${v.length} caracteres — limite ${MAX_FIELD_LEN}. Encurte e tente de novo.` },
          400,
        );
      }
    }

    const fields = { empresa: empresaInput, produto_principal: produtoInput, canal, frequencia };
    const userMessage = `EMPRESA: ${empresa}\n\nPRODUTO PRINCIPAL: ${produto_principal}\n\nCANAL: ${canal || "(nao especificado)"}\n\nFREQUENCIA: ${frequencia || "(sem preferencia)"}\n\nGere o calendario de 30 dias conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 8000,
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
    let parsed: { posts: Array<Record<string, unknown>>; editorial_note: string };
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }

    const posts = (parsed.posts ?? [])
      .map((p) => ({
        day: Math.max(1, Math.min(30, Math.round(Number(p.day) || 0))),
        pillar: (PILLARS as readonly string[]).includes(String(p.pillar || "").toLowerCase())
          ? String(p.pillar).toLowerCase() as typeof PILLARS[number]
          : "autoridade" as const,
        format: typeof p.format === "string" ? p.format.trim() : "post",
        title: typeof p.title === "string" ? p.title.trim() : "",
        hook: typeof p.hook === "string" ? p.hook.trim() : "",
        outline: typeof p.outline === "string" ? p.outline.trim() : "",
        cta: typeof p.cta === "string" ? p.cta.trim() : "",
      }))
      .filter((p) => p.title && p.day)
      .sort((a, b) => a.day - b.day)
      .slice(0, 30);

    const output = {
      posts,
      editorial_note: typeof parsed.editorial_note === "string" ? parsed.editorial_note.trim() : "",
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
