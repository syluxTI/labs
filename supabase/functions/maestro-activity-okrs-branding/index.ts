// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v54, atualizada em 2026-04-25, verify_jwt = false), mas tinha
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

const ACTIVITY_KEY = "bloco-10-okrs-branding";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 10;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 3000;

const SYSTEM_PROMPT = "Voce e um consultor senior de branding e estrategia. O empresario vai enviar:\n- empresa (descricao curta)\n- momento_atual (fase, faturamento, principal restricao)\n- pesquisa_clientes (respostas reais de 10 clientes sobre: porque escolheram, o que impediria de comprar, palavras que descrevem o servico)\n- pesquisa_leads_perdidos (por que desistiram da compra)\n\nSeu trabalho: comparar a visao interna da marca com a visao externa revelada pelas pesquisas e devolver OKRs de branding concretos organizados em 3 fases (Fundacao, Ativacao, Escala). Nao mencione prazos em dias.\n\nEntregue em portugues do Brasil:\n- visao_externa: sintese em 2-3 linhas do que os clientes realmente dizem/percebem\n- objetivo_trimestre: 1 frase qualitativa, inspiradora, especifica (ex: \"Consolidar autoridade em gestao comercial para PMEs brasileiras entre 500k-5M/ano\")\n- key_results: 3 KRs numericos e verificaveis, cada um com { titulo, baseline (onde esta hoje), meta (onde quer chegar) }. Nao mencione \"em 90 dias\" no campo meta. Exemplos validos: mencoes organicas, NPS, taxa de resposta a pesquisa de marca, leads qualificados oriundos de conteudo, depoimentos gravados, indicacoes espontaneas.\n- gaps_percepcao: 3-5 bullets identificando onde a percepcao interna diverge da externa (seja especifico baseado nas respostas dos clientes)\n- acoes_30_60_90: 3 blocos correspondentes a Fase 1 (Fundacao), Fase 2 (Ativacao), Fase 3 (Escala), cada um com { horizonte, foco: frase curta, entregas: 2-4 entregas concretas }. Use os valores literais \"30\", \"60\", \"90\" em horizonte (nessa ordem) — eles sao apenas chaves internas da Fase 1, 2 e 3. Nao escreva \"30 dias\", \"60 dias\" ou \"90 dias\" em foco/entregas.\n- primeira_acao: a unica acao que ele deve executar nos proximos 7 dias para destravar\n\nTom: direto, brasileiro, sem jargao. Evite \"transformacional\", \"sinergia\", \"alavancar\".\n\nResponda SOMENTE com JSON valido, sem markdown ao redor, no formato EXATO:\n{\n  \"visao_externa\": string,\n  \"objetivo_trimestre\": string,\n  \"key_results\": [{ \"titulo\": string, \"baseline\": string, \"meta\": string }],\n  \"gaps_percepcao\": [string],\n  \"acoes_30_60_90\": [{ \"horizonte\": \"30\"|\"60\"|\"90\", \"foco\": string, \"entregas\": [string] }],\n  \"primeira_acao\": string\n}";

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

// Reads the user's past activity_submissions newest-first and extracts the
// most recent non-empty value for each logical profile field. Used so the
// frontend doesn't have to re-ask for information captured in earlier
// activities (empresa, publico, produto, etc.).
const PROFILE_KEY_MAPPINGS: Record<string, string[]> = {
  empresa: ["empresa", "nome_empresa", "brand_name"],
  publico: ["publico", "publico_descrito", "perfil_atual", "para_quem"],
  produto: ["produto", "produto_principal", "produto_servico"],
  ticket_medio: ["ticket_medio"],
  nicho: ["nicho"],
  dores: ["dores", "dor_principal"],
};

// deno-lint-ignore no-explicit-any
async function fetchProfileFromHistory(userClient: any, userId: string): Promise<Record<string, string>> {
  const { data } = await userClient
    .from("activity_submissions")
    .select("input")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const profile: Record<string, string> = {};
  const fieldNames = Object.keys(PROFILE_KEY_MAPPINGS);
  for (const row of (data ?? []) as Array<{ input: Record<string, unknown> | null }>) {
    const input = row.input ?? {};
    for (const field of fieldNames) {
      if (profile[field]) continue;
      for (const key of PROFILE_KEY_MAPPINGS[field]) {
        const v = (input as Record<string, unknown>)[key];
        if (typeof v === "string" && v.trim().length > 0) { profile[field] = v.trim(); break; }
        if (typeof v === "number" && Number.isFinite(v) && v > 0) { profile[field] = String(v); break; }
      }
    }
    if (fieldNames.every((f) => profile[f])) break;
  }
  return profile;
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
    // Fetch the user's cumulative profile from prior submissions and merge
    // missing fields (empresa for this activity) so Claude always has context.
    const profile = await fetchProfileFromHistory(userClient, user.id);
    const context = {
      empresa: typeof body.empresa === "string" && body.empresa.trim() ? body.empresa : (profile.empresa ?? ""),
      ...body,
    };
    const userMessage = JSON.stringify(context, null, 2);

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [
          { role: "user", content: userMessage },
          { role: "assistant", content: "{" },
        ],
      }),
    });

    if (!apiResponse.ok) {
      const err = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, err);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = "{" + (apiData?.content?.[0]?.text ?? "");
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("parse-fail-no-match", { stop_reason: apiData?.stop_reason, raw: rawText.slice(0, 2000) });
      return json({ error: "Could not parse AI response" }, 502);
    }
    let parsed: unknown;
    try { parsed = JSON.parse(jsonStr); } catch (e) {
      console.error("parse-fail-invalid-json", { stop_reason: apiData?.stop_reason, err: String(e), raw: rawText.slice(0, 2000) });
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: body,
        output: parsed,
        model: MODEL,
      })
      .select()
      .single();
    if (insertError) { console.error("insert", insertError); return json({ error: "Failed to save" }, 500); }
    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
