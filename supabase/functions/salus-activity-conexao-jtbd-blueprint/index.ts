// salus-activity-conexao-jtbd-blueprint
//
// Salus — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. The user
// identifies where they ENTREGAM and FALHAM em entregar o JTBD; this edge
// function reads the user's prior d1-b4-jtbd and d1-b4-service-blueprint
// submissions and composes ONE concrete 30-day action that closes the
// biggest gap, anchored in the JTBD frase and the mapped pontos de falha.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d1-b4-conexao-jtbd-blueprint";
const ACTIVITY_DAY = 1;
const ACTIVITY_BLOCO_ID = 4;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_LEN = 2000;

const SYSTEM_PROMPT = `Voce e um consultor senior para empresarios brasileiros (PMEs) cruzando JTBD com Service Blueprint.

Voce vai receber:
- O JTBD do cliente (frase no template "Quando X, eu quero Y, para Z") e os gaps de comunicacao detectados antes — vindos da atividade JTBD do aluno.
- A jornada-chave mapeada pelo aluno e os 3 pontos de falha mais criticos extraidos antes — vindos do Service Blueprint.
- Os 2 momentos que o aluno acabou de identificar: onde ele ENTREGA o JTBD e onde ele FALHA em entregar o JTBD.

Sua tarefa: gerar UMA acao concreta de 30 dias que FECHE O MAIOR GAP entre o que o cliente realmente quer (JTBD) e o que ele recebe hoje (Service Blueprint + momentos identificados). A acao deve:
- atacar diretamente o momento de FALHA descrito pelo aluno
- responder ao JTBD (o "para Z" da frase) — emocional/social, nao so funcional
- conectar com pelo menos UM dos pontos de falha do Service Blueprint quando possivel
- ser executavel em 30 dias por uma PME (sem reorg, sem sistema novo)
- ter um sinal de medicao concreto

Devolva tambem o bloco "ancorada_em" mostrando ao aluno o raciocinio:
- jtbd_frase: a frase JTBD citada (se existir); se nao houver, omita
- pontos_falha: array com 1-2 strings curtas referenciando os pontos do Service Blueprint que a acao ataca (se existirem); se nao houver, array vazio
- aviso_contexto: se o JTBD OU o Service Blueprint nao foi enviado pelo aluno, escreva 1 frase avisando ("Voce ainda nao registrou seu JTBD nesta sessao — a acao foi montada so com os 2 momentos que voce descreveu agora. Faca a atividade JTBD para receber uma acao mais cirurgica."). Se ambos existem, omita esse campo.

Responda SOMENTE com JSON valido, sem cercas, no formato EXATO:
{
  "acao_30d": {
    "titulo": string,
    "descricao": string,
    "como_medir": string
  },
  "ancorada_em": {
    "jtbd_frase": string,
    "pontos_falha": [string, ...],
    "aviso_contexto": string
  }
}

Regras: titulo max 70 chars (imperativo, sem ponto final), descricao max 320 chars (1-2 frases), como_medir max 200 chars. Cada item de pontos_falha max 200 chars. Omitir campos vazios em ancorada_em e valido.`;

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
      entrega_jtbd: readText(body?.entrega_jtbd, MAX_LEN),
      falha_jtbd: readText(body?.falha_jtbd, MAX_LEN),
    };
    if (!input.entrega_jtbd) return json({ error: "entrega_jtbd é obrigatório" }, 400);
    if (!input.falha_jtbd) return json({ error: "falha_jtbd é obrigatório" }, 400);

    // Pull prior submissions in parallel (latest of each).
    const [jtbdRes, blueprintRes] = await Promise.all([
      userClient
        .from("activity_submissions")
        .select("input, output, created_at")
        .eq("user_id", user.id)
        .eq("activity_key", "d1-b4-jtbd")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      userClient
        .from("activity_submissions")
        .select("input, output, created_at")
        .eq("user_id", user.id)
        .eq("activity_key", "d1-b4-service-blueprint")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    type JtbdRow = { input?: Record<string, unknown>; output?: Record<string, unknown> } | null;
    type BlueprintRow = { input?: Record<string, unknown>; output?: Record<string, unknown> } | null;
    const jtbd = (jtbdRes.data ?? null) as JtbdRow;
    const blueprint = (blueprintRes.data ?? null) as BlueprintRow;

    const jtbdLines: string[] = [];
    if (jtbd?.output) {
      const frase = typeof jtbd.output.frase_jtbd === "string" ? jtbd.output.frase_jtbd.trim() : "";
      if (frase) jtbdLines.push(`Frase JTBD: ${frase}`);
      const refl = jtbd.output.reflexao_comunicacao && typeof jtbd.output.reflexao_comunicacao === "object"
        ? (jtbd.output.reflexao_comunicacao as Record<string, unknown>)
        : null;
      if (refl) {
        const ver = typeof refl.veredito === "string" ? refl.veredito.trim() : "";
        if (ver) jtbdLines.push(`Veredito da comunicacao: ${ver}`);
        if (Array.isArray(refl.gaps) && refl.gaps.length > 0) {
          jtbdLines.push("Gaps de comunicacao:");
          // deno-lint-ignore no-explicit-any
          (refl.gaps as any[]).forEach((g) => {
            if (typeof g === "string" && g.trim()) jtbdLines.push(`- ${g.trim()}`);
          });
        }
      }
    }
    if (jtbd?.input) {
      const c = typeof jtbd.input.contexto === "string" ? jtbd.input.contexto.trim() : "";
      const t = typeof jtbd.input.tarefa_funcional === "string" ? jtbd.input.tarefa_funcional.trim() : "";
      const es = typeof jtbd.input.resultado_emocional_social === "string" ? jtbd.input.resultado_emocional_social.trim() : "";
      if (c) jtbdLines.push(`Contexto declarado: ${c}`);
      if (t) jtbdLines.push(`Tarefa funcional: ${t}`);
      if (es) jtbdLines.push(`Resultado emocional+social: ${es}`);
    }

    const blueprintLines: string[] = [];
    if (blueprint?.input) {
      const jornada = typeof blueprint.input.jornada_escolhida === "string" ? blueprint.input.jornada_escolhida.trim() : "";
      if (jornada) blueprintLines.push(`Jornada mapeada: ${jornada}`);
      const acoes = typeof blueprint.input.acoes_cliente === "string" ? blueprint.input.acoes_cliente.trim() : "";
      if (acoes) blueprintLines.push(`Acoes do cliente: ${acoes}`);
    }
    if (blueprint?.output && Array.isArray(blueprint.output.pontos_de_falha)) {
      blueprintLines.push("Pontos de falha detectados:");
      // deno-lint-ignore no-explicit-any
      (blueprint.output.pontos_de_falha as any[]).forEach((p, i) => {
        if (!p || typeof p !== "object") return;
        const pf = typeof p.ponto_de_falha === "string" ? p.ponto_de_falha : "";
        const et = typeof p.etapa === "string" ? p.etapa : "";
        const ac = typeof p.acao_correcao_30d === "string" ? p.acao_correcao_30d : "";
        if (pf) blueprintLines.push(`${i + 1}. ${pf}${et ? ` (etapa: ${et})` : ""}${ac ? ` — fix proposto: ${ac}` : ""}`);
      });
    }

    const jtbdBlock = jtbdLines.length > 0
      ? `=== ATIVIDADE JTBD (resposta anterior do aluno) ===\n${jtbdLines.join("\n")}`
      : `=== ATIVIDADE JTBD ===\n(nao registrada nesta sessao)`;
    const blueprintBlock = blueprintLines.length > 0
      ? `=== ATIVIDADE SERVICE BLUEPRINT (resposta anterior do aluno) ===\n${blueprintLines.join("\n")}`
      : `=== ATIVIDADE SERVICE BLUEPRINT ===\n(nao registrada nesta sessao)`;

    const userMessage =
      `${jtbdBlock}\n\n` +
      `${blueprintBlock}\n\n` +
      `=== CONEXAO (resposta atual do aluno) ===\n` +
      `Maior momento em que ENTREGO o JTBD:\n${input.entrega_jtbd}\n\n` +
      `Maior momento em que FALHO em entregar o JTBD:\n${input.falha_jtbd}\n\n` +
      `Gere a acao concreta de 30 dias conforme o sistema, ancorada no JTBD e nos pontos de falha do Service Blueprint quando existirem.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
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

    let parsed: { acao_30d?: unknown; ancorada_em?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const acaoRaw = parsed.acao_30d && typeof parsed.acao_30d === "object"
      ? parsed.acao_30d as Record<string, unknown>
      : {};
    const acao_30d = {
      titulo: typeof acaoRaw.titulo === "string" ? acaoRaw.titulo.trim().slice(0, 120) : "",
      descricao: typeof acaoRaw.descricao === "string" ? acaoRaw.descricao.trim().slice(0, 500) : "",
      como_medir: typeof acaoRaw.como_medir === "string" ? acaoRaw.como_medir.trim().slice(0, 300) : "",
    };

    const anchorRaw = parsed.ancorada_em && typeof parsed.ancorada_em === "object"
      ? parsed.ancorada_em as Record<string, unknown>
      : {};
    const ancorada_em: Record<string, unknown> = {};
    if (typeof anchorRaw.jtbd_frase === "string" && anchorRaw.jtbd_frase.trim()) {
      ancorada_em.jtbd_frase = anchorRaw.jtbd_frase.trim().slice(0, 400);
    }
    if (Array.isArray(anchorRaw.pontos_falha)) {
      const list = anchorRaw.pontos_falha
        .map((s) => (typeof s === "string" ? s.trim().slice(0, 240) : ""))
        .filter((s): s is string => s.length > 0)
        .slice(0, 3);
      if (list.length > 0) ancorada_em.pontos_falha = list;
    }
    if (typeof anchorRaw.aviso_contexto === "string" && anchorRaw.aviso_contexto.trim()) {
      ancorada_em.aviso_contexto = anchorRaw.aviso_contexto.trim().slice(0, 400);
    }

    const output = { acao_30d, ancorada_em };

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
