import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const ACTIVITY_KEY = "mkt-bloco-5-isca-digital";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";

const FORMATOS = ["ebook", "checklist", "guia", "aula", "quiz", "diagnostico"] as const;

const SYSTEM_PROMPT = `Voce e um especialista em marketing de conteudo e copywriting para lead magnets. Voce recebe empresa, publico, problema principal e formato da isca. Gere uma isca digital completa + os 3 primeiros emails da trilha de nutricao.

1) ISCA DIGITAL:
- titulo: headline irresistivel (max 10 palavras), promessa clara
- estrutura: array com 5-7 topicos ordenados do conteudo (cada topico ate 8 palavras)
- introducao: ~150 palavras em portugues do Brasil, texto corrido, criando tensao e prometendo o valor
- conclusao_cta: ~80 palavras com CTA claro para o proximo passo (geralmente marcar uma conversa ou baixar outro material)

2) EMAILS (3 emails iniciais da trilha, intervalo sugerido: imediato / +2 dias / +5 dias):
Para cada email:
- numero: 1, 2 ou 3
- subject: max 50 chars, alto CTR
- preview: max 100 chars complementando o subject
- body: markdown, 120-180 palavras, primeira pessoa do plural, arco emocional (conexao -> insight -> pequeno CTA)
- cta: 1 frase de chamada

Regras:
- Zero cliches ("especialistas", "transformador", "revolucionario").
- Use dados/exemplos do publico informado.
- Tom consultivo, direto, respeitoso.

Responda SOMENTE com JSON valido no formato EXATO:
{ "titulo": string, "estrutura": [string], "introducao": string, "conclusao_cta": string, "emails": [ { "numero": number, "subject": string, "preview": string, "body": string, "cta": string } ] }`;

function json(b: unknown, s = 200) {
  return new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function rf(v: unknown) { return typeof v === "string" ? v.trim() : ""; }

// Shared prereq map — used for both real missing-field errors and the
// admin-only test mode that forces the error so the UI can be verified
// without wiping the admin's real profile data.
const PREREQS: Record<"empresa" | "publico", { label: string; placeholder: string }> = {
  empresa: {
    label: "Nome da sua empresa",
    placeholder: "Ex.: BRL Educacao",
  },
  publico: {
    label: "Descricao do seu publico-alvo",
    placeholder: "Ex.: Donos de empresas brasileiras de servicos com R$ 50k-500k/mes.",
  },
};

function prereqErrorResponse(keys: Array<"empresa" | "publico">) {
  const missing_prereqs = keys.map((f) => ({
    field: f,
    label: PREREQS[f].label,
    placeholder: PREREQS[f].placeholder,
  }));
  return json({
    error: "Voce pode ter pulado algumas atividades do capitulo de Branding, entao o Maestro nao encontrou todos os dados que precisa. Preencha os campos abaixo para gerar sua isca digital.",
    missing_prereqs,
  }, 400);
}
function extractJson(r: string): string | null {
  let s = r.trim();
  const f = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (f) s = f[1].trim();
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

    // Admin-only test mode: forces the missing-prereqs 400 so we can verify
    // the UI without wiping the admin's real profile data. Gated by an
    // 'admin' row for maestro in shared.user_roles_v2 server-side — a client
    // passing the flag without being admin gets normal processing.
    if (body?._test_missing_prereqs === true) {
      const { data: roleRow } = await userClient
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "maestro")
        .eq("role", "admin")
        .maybeSingle();
      if (roleRow) {
        return prereqErrorResponse(["empresa", "publico"]);
      }
    }

    const profile = await fetchProfileFromHistory(userClient, user.id);
    const empresa = rf(body?.empresa) || profile.empresa || "";
    const publico = rf(body?.publico) || profile.publico || "";
    const problema = rf(body?.problema);
    const formato = (FORMATOS as readonly string[]).includes(rf(body?.formato).toLowerCase())
      ? rf(body?.formato).toLowerCase()
      : "ebook";
    const fields = { empresa, publico, problema, formato };
    if (!fields.problema) {
      return json({ error: "Descreva o problema principal que sua empresa resolve antes de enviar." }, 400);
    }
    const missing: Array<"empresa" | "publico"> = [];
    if (!fields.empresa) missing.push("empresa");
    if (!fields.publico) missing.push("publico");
    if (missing.length > 0) {
      return prereqErrorResponse(missing);
    }

    const userMessage = `EMPRESA: ${fields.empresa}\nPUBLICO: ${fields.publico}\nPROBLEMA PRINCIPAL: ${fields.problema}\nFORMATO: ${fields.formato}\n\nGere a isca digital completa + 3 emails conforme instrucoes.`;
    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 3500, system: comRegrasDeEstilo(SYSTEM_PROMPT), messages: [{ role: "user", content: userMessage }] }),
    });
    if (!apiResponse.ok) {
      const eb = await apiResponse.text();
      console.error("Anthropic", apiResponse.status, eb);
      return json({ error: "AI provider error" }, 502);
    }
    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);
    let parsed: { titulo: string; estrutura: string[]; introducao: string; conclusao_cta: string; emails: unknown[] };
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }

    const emails = (Array.isArray(parsed.emails) ? parsed.emails : []).map((e: unknown, i: number) => {
      const o = (e && typeof e === "object") ? e as Record<string, unknown> : {};
      const num = Math.max(1, Math.min(3, Math.round(Number(o.numero) || (i + 1)))) as 1 | 2 | 3;
      return { numero: num, subject: rf(o.subject), preview: rf(o.preview), body: rf(o.body), cta: rf(o.cta) };
    }).filter((e) => e.subject && e.body).slice(0, 3);
    const output = {
      titulo: rf(parsed.titulo),
      estrutura: Array.isArray(parsed.estrutura) ? parsed.estrutura.map(rf).filter(Boolean).slice(0, 8) : [],
      introducao: rf(parsed.introducao),
      conclusao_cta: rf(parsed.conclusao_cta),
      emails,
    };
    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({ user_id: user.id, ...scope, activity_key: ACTIVITY_KEY, day: ACTIVITY_DAY, bloco_id: ACTIVITY_BLOCO_ID, input: fields, output, model: MODEL })
      .select()
      .single();
    if (insertError) return json({ error: "Failed to save submission" }, 500);
    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
