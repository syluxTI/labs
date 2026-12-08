import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-5-stack-marketing";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2800;

const SYSTEM_PROMPT = "Voce e um consultor de marketing e IA aplicada para empresas brasileiras. O empresario vai enviar:\n- empresa\n- produto_principal\n- ticket_medio (string)\n- publico_descrito\n- canais_em_uso (array)\n- ja_usa_ia (boolean)\n\nEntregue um stack de marketing IA-first em portugues do Brasil, cobrindo captacao + oferta direta:\n- diagnostico_atual: 1-2 paragrafos sinteticos sobre como esta o marketing hoje e o que esta travando\n- stack_ideal: 5-6 itens cobrindo as funcoes { funcao: 'captacao_lead'|'isca'|'oferta_direta'|'automacao'|'crm'|'whatsapp', ferramenta_atual (do usuario se aparecer, senao null), ferramenta_recomendada (nome concreto ex: Meta Ads, RD Station, Calendly, n8n, HubSpot, ActiveCampaign, ManyChat, UazAPI, ChatGPT, Claude), porque, prioridade: 'alta'|'media'|'baixa' }\n- ias_captacao: 4-6 IAs especificas que ajudam na captacao de leads (nome + funcao em 1 linha). Seja especifico: Claude para scripts, ChatGPT para copy, Midjourney para criativos, Manus AI para automacao de pesquisa, etc.\n- ias_oferta_direta: 4-6 IAs que ajudam na oferta direta / conversao (nome + funcao em 1 linha)\n- exemplos_praticos: 3 exemplos concretos de uso no dia a dia\n- primeira_acao: UMA acao para os proximos 7 dias que destrava o fluxo\n\nTom: direto, numerico, brasileiro. Recomende apenas ferramentas reais.\n\nResponda SOMENTE com JSON valido, sem markdown ao redor, no formato EXATO:\n{\n  \"diagnostico_atual\": string,\n  \"stack_ideal\": [{ \"funcao\": \"captacao_lead\"|\"isca\"|\"oferta_direta\"|\"automacao\"|\"crm\"|\"whatsapp\", \"ferramenta_atual\": string|null, \"ferramenta_recomendada\": string, \"porque\": string, \"prioridade\": \"alta\"|\"media\"|\"baixa\" }],\n  \"ias_captacao\": [string],\n  \"ias_oferta_direta\": [string],\n  \"exemplos_praticos\": [string],\n  \"primeira_acao\": string\n}";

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
    const context = {
      ...body,
      empresa: typeof body.empresa === "string" && body.empresa.trim() ? body.empresa : (profile.empresa ?? ""),
      produto_principal: typeof body.produto_principal === "string" && body.produto_principal.trim() ? body.produto_principal : (profile.produto ?? ""),
      ticket_medio: typeof body.ticket_medio === "string" && body.ticket_medio.trim() ? body.ticket_medio : (profile.ticket_medio ?? ""),
      publico_descrito: typeof body.publico_descrito === "string" && body.publico_descrito.trim() ? body.publico_descrito : (profile.publico ?? ""),
    };

    // Use STANDARDIZED field names in missing_prereqs (matches the
    // frontend's PrereqSpec table). The activity component maps these to its
    // body-key names when filling inline (produto → produto_principal,
    // publico → publico_descrito).
    const missing_prereqs: Array<Record<string, unknown>> = [];
    if (!String(context.empresa ?? "").trim()) {
      missing_prereqs.push({
        field: "empresa",
        label: "Nome da empresa",
        placeholder: "Ex: Acme Ltda",
        source: { kind: "profile" },
      });
    }
    if (!String(context.produto_principal ?? "").trim()) {
      missing_prereqs.push({
        field: "produto",
        label: "Produto / serviço principal",
        placeholder: "Ex: Consultoria de marketing para clínicas",
        source: { kind: "profile" },
      });
    }
    if (!String(context.publico_descrito ?? "").trim()) {
      missing_prereqs.push({
        field: "publico",
        label: "Público-alvo",
        placeholder: "Ex: Pequenas empresas no setor de tecnologia",
        source: {
          kind: "activity",
          activity_key: "bloco-4-posicionamento",
          label: "Posicionamento",
          path: "/maestro/dia/2/bloco/4",
        },
      });
    }
    if (!String(context.ticket_medio ?? "").trim()) {
      missing_prereqs.push({
        field: "ticket_medio",
        label: "Ticket médio (R$)",
        placeholder: "Ex: R$ 4.800",
        source: { kind: "profile" },
      });
    }
    if (missing_prereqs.length > 0) {
      return json({
        error: "Para recomendar a stack certa, complete os pontos abaixo.",
        missing_prereqs,
      }, 400);
    }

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
