import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory, fetchMaestroBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-2-audit-10-dimensoes";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 1;
const MODEL = "claude-haiku-4-5-20251001";

const DIMENSIONS = [
  { title: "Propósito claro",       question: "Sua equipe explica por que a empresa existe além de vender?" },
  { title: "Posicionamento",         question: "Você ocupa espaço único na mente do cliente?" },
  { title: "Identidade visual",      question: "Mesma aplicação visual em todos os canais?" },
  { title: "Tom de voz",             question: "Comunicação reconhecível em qualquer canal?" },
  { title: "Experiência de marca",   question: "Jornada coerente do 1º ao último contato?" },
  { title: "Presença digital",       question: "Gera confiança quando alguém pesquisa sobre você?" },
  { title: "Prova social",           question: "Avaliações e depoimentos visíveis e atualizados?" },
  { title: "Diferenciação",          question: "Consegue explicar em 1 frase por que escolher você?" },
  { title: "Narrativa",              question: "A história da marca conecta emocionalmente?" },
  { title: "Marca pessoal do dono",  question: "O dono tem presença reconhecida no mercado?" },
];

type Tier = "fundacao" | "base_gaps" | "em_desenvolvimento" | "estruturada";

function computeTier(total: number): { tier: Tier; label: string; description: string } {
  if (total <= 20) return {
    tier: "fundacao",
    label: "Fundação a construir",
    description: "Sua marca ainda é percebida quase só por preço ou produto. Os alicerces — propósito, posicionamento, narrativa — precisam vir primeiro, antes de qualquer investimento em design ou mídia paga.",
  };
  if (total <= 35) return {
    tier: "base_gaps",
    label: "Base presente, gaps críticos",
    description: "Há elementos importantes no lugar, mas inconsistências derrubam a percepção. Foque em fechar os gaps nas dimensões com nota 1 ou 2 antes de ampliar alcance.",
  };
  if (total <= 45) return {
    tier: "em_desenvolvimento",
    label: "Marca em desenvolvimento",
    description: "A marca está tomando forma. Este é o momento de refinar: transformar o que funciona em padrão replicável, profissionalizar a execução e escalar os pontos fortes.",
  };
  return {
    tier: "estruturada",
    label: "Marca estruturada e consistente",
    description: "Raro. Você tem um ativo de marca. Agora o jogo é proteção e amplificação: processos que mantenham consistência com o time, parcerias que carreguem o nome, defesa do posicionamento contra concorrência direta.",
  };
}

const SYSTEM_PROMPT = `Voce e um consultor de branding para pequenos empresarios brasileiros.

Voce vai receber (a) o resultado de um diagnostico de marca em 10 dimensoes, cada uma pontuada de 1 (nao existe) a 5 (excelente), e (b) um bloco de CONTEXTO DO NEGOCIO com dados que o proprio usuario ja informou antes (segmento, produto principal, publico, ticket, dores, etc.). Sua tarefa e produzir UMA analise direta e acionavel calibrada para ESSE negocio especifico.

Use o CONTEXTO para aterrissar a analise: cite o segmento ou o produto quando couber, use o ticket para dimensionar esforco, e encaixe as dores declaradas nas recomendacoes. Nao invente dados que nao estao no contexto — se um campo nao foi informado, ignore-o em silencio. Nao liste o contexto de volta ao usuario; ele ja conhece o proprio negocio.

1) NARRATIVA: 2 paragrafos curtos em portugues do Brasil interpretando o PADRAO dos pontos fortes e fracos desse negocio especifico. Nao repita os numeros literalmente. Foque em o que esse conjunto revela da maturidade da marca e do momento do negocio. Pode usar markdown leve (negrito com **texto** para destacar palavras-chave). Max 120 palavras total.

2) PRIORITY_ACTIONS: de 3 a 4 acoes priorizadas, sempre focadas nas dimensoes com menor nota e contextualizadas ao segmento/produto quando o contexto permitir. Cada acao tem:
   - title: 3 a 6 palavras, imperativo ("Defina um proposito claro", "Publique 3 provas sociais")
   - description: 1 ou 2 frases do que fazer nos proximos 7 a 14 dias. Especifico, concreto, sem jargao. Referencie o segmento ou produto do usuario quando tornar a acao mais util.
   - addresses: array com os NUMEROS das dimensoes que a acao ataca (1 a 10).

Ordene as acoes da mais urgente para a menos urgente.

Responda SOMENTE com JSON valido, sem markdown, sem cercas de codigo, sem texto antes ou depois, no formato EXATO:
{
  "narrative": string,
  "priority_actions": [
    { "title": string, "description": string, "addresses": number[] }
  ]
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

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
    const raw = Array.isArray(body?.scores) ? body.scores : null;
    if (!raw || raw.length !== 10) return json({ error: "scores must be an array of 10 numbers" }, 400);
    const scores = raw.map((v: unknown) => {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n < 1 || n > 5) return null;
      return n;
    });
    if (scores.some((s: number | null) => s === null)) {
      return json({ error: "each score must be an integer 1-5" }, 400);
    }

    const total = (scores as number[]).reduce((sum, v) => sum + v, 0);
    const tier = computeTier(total);

    const scoreLines = DIMENSIONS.map((d, i) =>
      `${i + 1}. ${d.title} — ${d.question} -> nota ${scores[i]}/5`,
    ).join("\n");

    // Harvest business context from prior submissions + the user's Maestro
    // business profile (lives in maestro.business_profiles; cohort doesn't
    // matter for this read) so the AI can tailor the narrative and actions
    // to THIS user's business. Everything here is optional — missing fields
    // are simply omitted from the context block and the prompt instructs
    // Claude to ignore what is absent.
    type AttendeeContext = {
      company_name: string | null;
      segment: string | null;
      main_product: string | null;
      years_in_business: number | null;
      number_employees: number | null;
      current_monthly_revenue: number | null;
      average_ticket: number | null;
      main_pain_points: string | null;
      maestro_expectations: string | null;
      website: string | null;
      instagram_enterprise: string | null;
      linkedin_company: string | null;
    };
    const [historyProfile, attendee] = await Promise.all([
      fetchProfileFromHistory(userClient, user.id).catch(() => ({})),
      fetchMaestroBusinessProfile<AttendeeContext>(
        userClient,
        user.id,
        "company_name, segment, main_product, years_in_business, number_employees, current_monthly_revenue, average_ticket, main_pain_points, maestro_expectations, website, instagram_enterprise, linkedin_company",
      ).catch(() => null),
    ]);

    const fmtBRL = (n: number | null | undefined) =>
      typeof n === "number" && Number.isFinite(n) && n > 0
        ? `R$ ${n.toLocaleString("pt-BR")}`
        : null;

    const contextLines: string[] = [];
    const push = (label: string, value: string | null | undefined) => {
      if (typeof value === "string" && value.trim().length > 0) {
        contextLines.push(`- ${label}: ${value.trim()}`);
      }
    };
    push("Empresa", attendee?.company_name ?? historyProfile.empresa);
    push("Segmento", attendee?.segment ?? historyProfile.nicho);
    push("Produto principal", attendee?.main_product ?? historyProfile.produto);
    push("Publico", historyProfile.publico);
    if (typeof attendee?.years_in_business === "number" && attendee.years_in_business > 0) {
      contextLines.push(`- Anos de mercado: ${attendee.years_in_business}`);
    }
    if (typeof attendee?.number_employees === "number" && attendee.number_employees > 0) {
      contextLines.push(`- Tamanho do time: ${attendee.number_employees}`);
    }
    push("Faturamento mensal atual", fmtBRL(attendee?.current_monthly_revenue));
    push("Ticket medio", fmtBRL(attendee?.average_ticket) ?? historyProfile.ticket_medio);
    push("Principais dores declaradas", attendee?.main_pain_points ?? historyProfile.dores);
    push("Expectativas no Maestro", attendee?.maestro_expectations);
    push("Site", attendee?.website);
    push("Instagram", attendee?.instagram_enterprise);
    push("LinkedIn da empresa", attendee?.linkedin_company);

    const contextBlock = contextLines.length > 0
      ? `CONTEXTO DO NEGOCIO (dados ja informados pelo usuario — use para calibrar, nao repita):\n${contextLines.join("\n")}`
      : `CONTEXTO DO NEGOCIO: (nao ha dados previos do usuario — gere analise geral baseada apenas nos scores)`;

    const userMessage = `${contextBlock}\n\nResultado do diagnostico:\nTotal: ${total}/50 (tier: ${tier.label})\n\nDetalhe por dimensao:\n${scoreLines}\n\nGere a narrativa e as priority_actions conforme instrucoes do sistema, calibrando para esse negocio especifico quando houver contexto.`;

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
    const stopReason: string | undefined = apiData?.stop_reason;
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("Could not extract JSON. stop_reason=", stopReason, "raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      narrative: string;
      priority_actions: Array<{ title: string; description: string; addresses: number[] }>;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e, "jsonStr=", jsonStr.slice(0, 2000));
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const priority_actions = (parsed.priority_actions ?? [])
      .filter((a) => a && typeof a.title === "string" && typeof a.description === "string")
      .map((a) => ({
        title: a.title,
        description: a.description,
        addresses: (Array.isArray(a.addresses) ? a.addresses : [])
          .map((n: unknown) => Math.round(Number(n)))
          .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 10),
      }))
      .slice(0, 6);

    const output = {
      total,
      tier: tier.tier,
      tier_label: tier.label,
      tier_description: tier.description,
      narrative: typeof parsed.narrative === "string" ? parsed.narrative : "",
      priority_actions,
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { scores },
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
