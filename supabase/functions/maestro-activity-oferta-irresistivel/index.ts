import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-5-oferta-irresistivel";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e um copywriter direct response brasileiro. O aluno vai enviar:\n- produto/servico\n- publico\n- dor principal\n- transformacao prometida\n- objecao frequente\n- preco atual\n\nGere uma oferta irresistivel estruturada em portugues do Brasil:\n- headline: 1 frase, promessa especifica + publico, max 12 palavras\n- sub_headline: 1 frase que resolve a objecao mais obvia\n- bullets_valor: 5-7 beneficios em formato \"O que ele recebe -> o que muda para ele\". Use concretude (dias, numeros, formato) em vez de palavras vagas.\n- bonus: 2-3 bonus com nome criativo + valor percebido entre parenteses (ex: \"Planilha Diagnostico 90 dias (valor: R$ 397)\")\n- garantia: 1 frase de garantia reversa, concreta e especifica\n- ancoragem_preco: 1 frase que ancora o valor real (soma dos bonus + principal) antes de revelar o preco final\n- cta_principal: chamada final direta, imperativa, sem enrolacao\n- copy_completa: versao em markdown de pagina de venda (headline + sub + bullets + bonus + garantia + ancoragem + cta no fim), pronta para publicar\n\nTom: direto, claro, anti-jargao, brasileiro. Evite \"transforme\", \"destrave\", \"revolucionario\".\n\nResponda SOMENTE com JSON valido, sem markdown ao redor, no formato EXATO:\n{\n  \"headline\": string,\n  \"sub_headline\": string,\n  \"bullets_valor\": [string],\n  \"bonus\": [string],\n  \"garantia\": string,\n  \"ancoragem_preco\": string,\n  \"cta_principal\": string,\n  \"copy_completa\": string\n}";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Fields required from the profile (past submissions). If any is missing the
// function returns a structured 400 so the UI can collect them inline instead
// of sending a user to another chapter.
const PREREQS: Record<"produto" | "publico" | "dor_principal", { label: string; placeholder: string }> = {
  produto: {
    label: "Nome ou descricao do seu produto/servico",
    placeholder: "Ex.: Mentoria de gestao comercial para empresas",
  },
  publico: {
    label: "Descricao do seu publico-alvo",
    placeholder: "Ex.: Donos de empresas brasileiras de servicos com R$ 50k-500k/mes.",
  },
  dor_principal: {
    label: "Dor principal que o seu produto resolve",
    placeholder: "Ex.: Empresarios dependem de indicacao e nao preveem o faturamento do mes.",
  },
};

function prereqErrorResponse(keys: Array<"produto" | "publico" | "dor_principal">) {
  const missing_prereqs = keys.map((f) => ({
    field: f,
    label: PREREQS[f].label,
    placeholder: PREREQS[f].placeholder,
  }));
  return json({
    error: "Voce pode ter pulado algumas atividades do capitulo de Branding, entao o Maestro nao encontrou todos os dados que precisa. Preencha os campos abaixo para gerar sua oferta irresistivel.",
    missing_prereqs,
  }, 400);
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

    // Admin-only test mode: forces the missing-prereqs 400 so we can verify
    // the inline-fill UI without wiping real profile data.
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
        return prereqErrorResponse(["produto", "publico", "dor_principal"]);
      }
    }

    const profile = await fetchProfileFromHistory(userClient, user.id);
    const resolved = {
      produto: typeof body.produto === "string" && body.produto.trim() ? body.produto.trim() : (profile.produto ?? ""),
      publico: typeof body.publico === "string" && body.publico.trim() ? body.publico.trim() : (profile.publico ?? ""),
      dor_principal: typeof body.dor_principal === "string" && body.dor_principal.trim() ? body.dor_principal.trim() : (profile.dores ?? ""),
    };
    const missing: Array<"produto" | "publico" | "dor_principal"> = [];
    if (!resolved.produto) missing.push("produto");
    if (!resolved.publico) missing.push("publico");
    if (!resolved.dor_principal) missing.push("dor_principal");
    if (missing.length > 0) {
      return prereqErrorResponse(missing);
    }

    // Body carries the user-typed fields (transformacao, objecao_frequente,
    // preco_atual). `resolved` overrides produto/publico/dor_principal with
    // the non-empty values (either from body or from profile history).
    const context = { ...body, ...resolved };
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
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!apiResponse.ok) {
      const err = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, err);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);
    let parsed: unknown;
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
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
