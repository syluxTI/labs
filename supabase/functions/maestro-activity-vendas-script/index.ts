import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory, fetchLatestOutputByKey } from "../_shared/profile.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const ACTIVITY_KEY = "vendas-bloco-3-script-vendas";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";

const CANAIS = ["whatsapp", "ligacao", "reuniao_video", "email_consultivo"] as const;
const ETAPAS = ["abertura", "diagnostico", "apresentacao", "objecoes", "fechamento"] as const;

const SYSTEM_PROMPT = `Voce e um consultor senior de vendas consultivas. Voce recebe produto, ICP e canal (whatsapp, ligacao, reuniao_video, email_consultivo). Gere um script de vendas acionavel adequado ao canal.

- intro: 1 paragrafo (max 60 palavras) contextualizando o script (qual o "vibe" esperado no canal escolhido, onde ele se encaixa no funil).
- steps: 5 etapas (abertura, diagnostico, apresentacao, objecoes, fechamento). Para cada:
    - etapa: literal exato
    - roteiro: texto pronto para uso, adaptado ao canal, em portugues do Brasil, primeira pessoa (voce/vc quando canal whatsapp). 80-140 palavras. Markdown leve permitido.
    - dicas: 1-2 frases com o que observar ou ajustar nessa etapa.
- objecoes_chave: 4 a 5 objecoes mais comuns no nicho + resposta pronta (max 45 palavras por resposta, direto ao ponto, sem enrolar).

Regras: zero clichês ("aproveitar oportunidade", "solucoes customizadas"), respeitar o tom do canal (whatsapp mais direto e curto, reuniao_video mais consultivo), evitar script-robo.

Responda SOMENTE com JSON valido, formato EXATO:
{ "intro": string, "steps": [ { "etapa": string, "roteiro": string, "dicas": string } ], "objecoes_chave": [ { "objecao": string, "resposta": string } ] }`;

function json(b: unknown, s = 200) {
  return new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function rf(v: unknown) { return typeof v === "string" ? v.trim() : ""; }
// Strip diacritics so "diagnóstico" / "apresentação" / "objeções" match the
// ASCII ETAPAS whitelist — Claude often returns the accented Portuguese form
// even when the prompt asks for the literal key.
function stripAccents(s: string) { return s.normalize("NFD").replace(/[̀-ͯ]/g, ""); }

// Normalize the ICP activity's `perfil_ideal` output (legacy string or
// topic array) into a single human-readable string for the script prompt.
function normalizeIcpOutput(output: Record<string, unknown> | null): string {
  if (!output) return "";
  const perfil = output.perfil_ideal;
  if (Array.isArray(perfil)) return perfil.filter((v): v is string => typeof v === "string").join("; ");
  if (typeof perfil === "string") return perfil.trim();
  return "";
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
    const canal = (CANAIS as readonly string[]).includes(rf(body?.canal).toLowerCase())
      ? rf(body?.canal).toLowerCase()
      : "reuniao_video";

    // Resolve produto + icp server-side if not provided.
    const profile = await fetchProfileFromHistory(userClient, user.id);
    const produto = rf(body?.produto) || profile.produto || "";
    let icp = rf(body?.icp);
    if (!icp) {
      const icpOutput = await fetchLatestOutputByKey(userClient, user.id, "vendas-bloco-3-icp");
      icp = normalizeIcpOutput(icpOutput);
    }
    const fields = { produto, icp, canal };
    if (!fields.produto) return json({ error: "produto obrigatorio (nenhum produto encontrado no historico)" }, 400);
    if (!fields.icp) return json({ error: "icp obrigatorio (gere a atividade de ICP primeiro)" }, 400);

    const userMessage = `PRODUTO: ${fields.produto}\n\nICP: ${fields.icp}\n\nCANAL: ${fields.canal}\n\nGere script completo + objecoes_chave conforme instrucoes.`;
    const result = await callAnthropicJson<{ intro: string; steps: unknown[]; objecoes_chave: unknown[] }>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: 3500,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: userMessage }],
    });
    if (!result.ok) {
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;
    const byEtapa = new Map<string, { etapa: string; roteiro: string; dicas: string }>();
    (Array.isArray(parsed.steps) ? parsed.steps : []).forEach((s: unknown) => {
      const o = (s && typeof s === "object") ? s as Record<string, unknown> : {};
      const e = stripAccents(rf(o.etapa).toLowerCase());
      if ((ETAPAS as readonly string[]).includes(e)) byEtapa.set(e, { etapa: e, roteiro: rf(o.roteiro), dicas: rf(o.dicas) });
    });
    const steps = ETAPAS.map((e) => byEtapa.get(e) ?? { etapa: e, roteiro: "", dicas: "" });
    const objecoes_chave = (Array.isArray(parsed.objecoes_chave) ? parsed.objecoes_chave : []).map((o: unknown) => {
      const obj = (o && typeof o === "object") ? o as Record<string, unknown> : {};
      return { objecao: rf(obj.objecao), resposta: rf(obj.resposta) };
    }).filter((o) => o.objecao && o.resposta).slice(0, 6);
    const output = { intro: rf(parsed.intro), steps, objecoes_chave };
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
