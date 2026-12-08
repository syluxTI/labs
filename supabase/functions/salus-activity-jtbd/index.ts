// salus-activity-jtbd
//
// Salus — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions
// (contexto, tarefa funcional, resultado emocional+social) and we ask
// Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z"
// sentence and (b) analyze whether the user's current communication
// (proxied by business_profiles.main_product etc.) reflects that JTBD.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchSalusBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d1-b4-jtbd";
const ACTIVITY_DAY = 1;
const ACTIVITY_BLOCO_ID = 4;
const MODEL = "claude-haiku-4-5-20251001";

const MAX_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor senior de marca/marketing para empresarios brasileiros (PMEs).

O aluno descreveu o JTBD (Jobs to be Done) de UM cliente real dele em 3 dimensoes:
1. CONTEXTO (situacao em que o cliente "contrata" o produto)
2. TAREFA FUNCIONAL (o que o cliente quer fazer concretamente)
3. RESULTADO EMOCIONAL + SOCIAL (como quer SE SENTIR e como quer ser PERCEBIDO)

Sua tarefa tem DUAS partes.

==== PARTE 1 - FRASE JTBD ====
Componha UMA frase usando exatamente o template:
  "Quando <contexto>, eu quero <tarefa funcional>, para <resultado emocional/social>."

Regras:
- Maximo 280 caracteres.
- Use as palavras do aluno quando possivel — mas reescreva para fluir naturalmente.
- Nao invente dados. Se o aluno foi vago em uma dimensao, mantenha a frase honesta sobre essa vagueza.
- Comece literalmente com "Quando" e use as 3 separadoras "Quando ... eu quero ... para ...".

==== PARTE 2 - REFLEXAO SOBRE A COMUNICACAO ATUAL ====
Voce recebeu tambem o CONTEXTO DO NEGOCIO do aluno — principalmente o produto/servico que ele vende (main_product) e dores declaradas. Trate o main_product como proxy da "comunicacao atual" dele com o mercado.

Compare o JTBD que o aluno acabou de descrever com como ele comunica hoje (main_product). Devolva:

- veredito: 1-2 frases (max 280 chars) avaliando se a comunicacao atual reflete esse JTBD. Seja honesto — pode ser "reflete bem", "reflete so o funcional", "nao reflete nada", etc. Se o main_product nao foi informado, diga isso: "Voce nao registrou seu produto/servico principal — preencha o perfil para uma analise mais cirurgica."

- gaps: array de 2 a 4 strings com pontos especificos onde a comunicacao NAO reflete o JTBD. Cada item:
    * comeca com o tipo de gap entre colchetes: [funcional], [emocional], [social], ou [contexto]
    * indica o que esta faltando concretamente
    * max 200 chars
  Ex.: "[emocional] Voce vende 'planilha personalizada' (funcional), mas o cliente contrata para dormir tranquilo no dia 28 — nao aparece em lugar nenhum."

- sugestoes: array de 3 a 5 strings com ajustes concretos para alinhar a comunicacao ao JTBD. Cada item:
    * comeca com um verbo imperativo
    * cita ONDE aplicar (headline, prova social, pagina de venda, primeiro print do Instagram, etc.)
    * max 200 chars
  Ex.: "Reescreva a headline para liderar com o resultado emocional, nao com a feature."

Responda SOMENTE com JSON valido, sem cercas, no formato EXATO:
{
  "frase_jtbd": string,
  "reflexao_comunicacao": {
    "veredito": string,
    "gaps": [string, ...],
    "sugestoes": [string, ...]
  }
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
      contexto: readText(body?.contexto, MAX_LEN),
      tarefa_funcional: readText(body?.tarefa_funcional, MAX_LEN),
      resultado_emocional_social: readText(body?.resultado_emocional_social, MAX_LEN),
    };

    if (!input.contexto) return json({ error: "contexto é obrigatório" }, 400);
    if (!input.tarefa_funcional) return json({ error: "tarefa_funcional é obrigatória" }, 400);
    if (!input.resultado_emocional_social) return json({ error: "resultado_emocional_social é obrigatório" }, 400);

    // Light business-profile context for the communication-gap analysis.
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
      push("Produto/servico principal (proxy da comunicacao atual)", typeof p.main_product === "string" ? p.main_product : null);
      push("Ticket medio", fmtBRL(p.average_ticket));
      push("Principais dores declaradas", typeof p.main_pain_points === "string" ? p.main_pain_points : null);
    }
    const contextBlock = contextLines.length > 0
      ? `CONTEXTO DO NEGOCIO DO ALUNO:\n${contextLines.join("\n")}`
      : `CONTEXTO DO NEGOCIO DO ALUNO: (nao ha dados de perfil — informe isso no veredito da reflexao)`;

    const userMessage =
      `${contextBlock}\n\n` +
      `JTBD descrito pelo aluno:\n` +
      `- CONTEXTO: ${input.contexto}\n` +
      `- TAREFA FUNCIONAL: ${input.tarefa_funcional}\n` +
      `- RESULTADO EMOCIONAL + SOCIAL: ${input.resultado_emocional_social}\n\n` +
      `Execute PARTE 1 (frase_jtbd) e PARTE 2 (reflexao_comunicacao) conforme o sistema.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2000,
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

    let parsed: {
      frase_jtbd?: unknown;
      reflexao_comunicacao?: unknown;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const frase_jtbd = typeof parsed.frase_jtbd === "string"
      ? parsed.frase_jtbd.trim().slice(0, 600)
      : "";

    const reflRaw = parsed.reflexao_comunicacao && typeof parsed.reflexao_comunicacao === "object"
      ? (parsed.reflexao_comunicacao as Record<string, unknown>)
      : {};
    const cleanList = (v: unknown, max: number): string[] => {
      if (!Array.isArray(v)) return [];
      return v
        .map((s) => (typeof s === "string" ? s.trim().slice(0, 280) : ""))
        .filter((s): s is string => s.length > 0)
        .slice(0, max);
    };
    const reflexao_comunicacao = {
      veredito: typeof reflRaw.veredito === "string" ? reflRaw.veredito.trim().slice(0, 500) : "",
      gaps: cleanList(reflRaw.gaps, 6),
      sugestoes: cleanList(reflRaw.sugestoes, 8),
    };

    const output = { frase_jtbd, reflexao_comunicacao };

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
