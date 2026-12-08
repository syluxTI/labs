// salus-activity-matriz-bcg
//
// Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta · Matriz BCG /
// Portfólio em 4 Quadrantes.
//
// User submits a portfolio: a list of produtos, each with { nome, quadrante }
// where quadrante ∈ Estrela | Vaca Leiteira | Interrogação | Abacaxi.
//
// Server computes the per-quadrant distribution (% by product count) and asks
// Anthropic for two concrete recommendations:
//   - abacaxi_descontinuar: 1 abacaxi para descontinuar (+ por quê)
//   - estrela_investir:     1 estrela para investir (+ por quê)
// using the business_profiles context. Everything is persisted to
// salus.activity_submissions.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchSalusBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d3-b2-matriz-bcg";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";

const QUADRANTES = ["Estrela", "Vaca Leiteira", "Interrogação", "Abacaxi"] as const;
type Quadrante = typeof QUADRANTES[number];

const QUADRANTE_DESC: Record<Quadrante, string> = {
  "Estrela":       "Alto crescimento + alta participação — líder em mercado que cresce; exige investimento para manter a liderança",
  "Vaca Leiteira": "Baixo crescimento + alta participação — gera caixa estável; ordenhe para financiar o resto",
  "Interrogação":  "Alto crescimento + baixa participação — futuro incerto; decida investir forte ou abandonar",
  "Abacaxi":       "Baixo crescimento + baixa participação — consome energia sem retorno; candidato a descontinuar",
};

const SYSTEM_PROMPT = `Voce e um consultor senior de estrategia e portfolio para pequenas e medias empresas brasileiras.

Voce vai receber:
  - Um PORTFOLIO: a lista de produtos/servicos do aluno, cada um classificado em um quadrante da Matriz BCG.
  - A DISTRIBUICAO do portfolio por quadrante (quantos produtos em cada um).
  - Um bloco de CONTEXTO DO NEGOCIO com dados que o proprio aluno ja informou (segmento, produto, ticket, dores).

Os 4 quadrantes BCG:
  - Estrela: alto crescimento + alta participacao. Lider num mercado que cresce; exige caixa para manter a lideranca.
  - Vaca Leiteira: baixo crescimento + alta participacao. Gera caixa estavel; financia o resto.
  - Interrogacao: alto crescimento + baixa participacao. Futuro incerto; investir forte ou abandonar.
  - Abacaxi: baixo crescimento + baixa participacao. Consome energia sem retorno; candidato a descontinuar.

Sua tarefa e gerar DUAS recomendacoes concretas e especificas para ESSE portfolio:

1) abacaxi_descontinuar: escolha 1 produto para descontinuar/reduzir e explique por que, em 1-2 frases.
   - Priorize um produto do quadrante Abacaxi. Se NAO houver abacaxis, escolha o produto mais fraco (ex: uma Interrogacao sem tracao) e diga explicitamente que nao ha abacaxis hoje.
   - Cite o NOME do produto escolhido.

2) estrela_investir: escolha 1 produto para investir e explique por que, em 1-2 frases.
   - Priorize um produto do quadrante Estrela. Se NAO houver estrelas, escolha a melhor Interrogacao para promover a estrela e diga explicitamente que nao ha estrelas hoje.
   - Cite o NOME do produto escolhido.

Regras de cada recomendacao:
1. Comeca com verbo no imperativo ("Descontinue", "Reduza", "Invista", "Dobre", "Promova").
2. Cita o NOME exato do produto escolhido.
3. Tem UMA acao especifica (nao uma lista).
4. Aterrissa no contexto do aluno (segmento, ticket, dores) quando o contexto permitir — sem inventar dados.
5. No maximo 2 frases (max 45 palavras) por recomendacao. Pode usar **negrito** leve em palavras-chave.

Responda SOMENTE com JSON valido, sem markdown, sem cercas de codigo, sem texto antes ou depois, no formato EXATO:
{
  "abacaxi_descontinuar": string,
  "estrela_investir": string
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

function normalizeQuadrante(raw: unknown): Quadrante | null {
  if (typeof raw !== "string") return null;
  const s = raw.toLowerCase();
  if (s.includes("estrela")) return "Estrela";
  if (s.includes("vaca")) return "Vaca Leiteira";
  if (s.includes("interroga")) return "Interrogação";
  if (s.includes("abacaxi")) return "Abacaxi";
  return null;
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
    const rawProdutos = Array.isArray(body?.produtos) ? body.produtos : [];

    const produtos: { nome: string; quadrante: Quadrante }[] = [];
    for (const r of rawProdutos) {
      const nome = typeof r?.nome === "string" ? r.nome.trim() : "";
      const quadrante = normalizeQuadrante(r?.quadrante);
      if (nome && quadrante) produtos.push({ nome, quadrante });
    }

    if (produtos.length === 0) {
      return json({ error: "Envie ao menos 1 produto com nome e quadrante." }, 400);
    }

    // Distribuição por quadrante (contagem + % por número de produtos).
    const contagem: Record<Quadrante, number> = {
      "Estrela": 0, "Vaca Leiteira": 0, "Interrogação": 0, "Abacaxi": 0,
    };
    for (const p of produtos) contagem[p.quadrante] += 1;
    const total = produtos.length;
    const pct = (n: number) => Math.round((n / total) * 100);
    const percentuais: Record<Quadrante, number> = {
      "Estrela": pct(contagem["Estrela"]),
      "Vaca Leiteira": pct(contagem["Vaca Leiteira"]),
      "Interrogação": pct(contagem["Interrogação"]),
      "Abacaxi": pct(contagem["Abacaxi"]),
    };

    // Contexto do negócio (mesmo padrão de salus-activity-matriz-valor).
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
      push("Produto principal", typeof p.main_product === "string" ? p.main_product : null);
      push("Ticket medio", fmtBRL(p.average_ticket));
      push("Principais dores declaradas", typeof p.main_pain_points === "string" ? p.main_pain_points : null);
    }
    const contextBlock = contextLines.length > 0
      ? `CONTEXTO DO NEGOCIO (dados ja informados pelo aluno — use para calibrar, nao repita):\n${contextLines.join("\n")}`
      : `CONTEXTO DO NEGOCIO: (nao ha dados previos do aluno — baseie-se apenas no portfolio)`;

    const portfolioLines = QUADRANTES.map((q) => {
      const itens = produtos.filter((x) => x.quadrante === q).map((x) => x.nome);
      return `- ${q} (${QUADRANTE_DESC[q]}): ${itens.length > 0 ? itens.join("; ") : "(nenhum)"}`;
    }).join("\n");

    const userMessage = `${contextBlock}\n\nPORTFOLIO classificado na Matriz BCG:\n${portfolioLines}\n\nDISTRIBUICAO: ${total} produto(s) — Estrelas ${percentuais["Estrela"]}%, Vacas Leiteiras ${percentuais["Vaca Leiteira"]}%, Interrogacoes ${percentuais["Interrogação"]}%, Abacaxis ${percentuais["Abacaxi"]}%.\n\nGere abacaxi_descontinuar e estrela_investir conforme as instrucoes do sistema, citando o nome exato do produto escolhido.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1000,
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
    if (apiData?.stop_reason === "max_tokens") {
      console.error("Anthropic truncated response");
      return json({ error: "Resposta da IA muito longa, tente de novo" }, 504);
    }
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("Could not extract JSON. raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: { abacaxi_descontinuar: string; estrela_investir: string };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e, "jsonStr=", jsonStr.slice(0, 2000));
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const output = {
      contagem,
      percentuais,
      abacaxi_descontinuar: typeof parsed.abacaxi_descontinuar === "string" ? parsed.abacaxi_descontinuar.trim() : "",
      estrela_investir: typeof parsed.estrela_investir === "string" ? parsed.estrela_investir.trim() : "",
    };

    if (!output.abacaxi_descontinuar && !output.estrela_investir) {
      console.error("AI returned empty recommendations");
      return json({ error: "AI did not return recommendations" }, 502);
    }

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { produtos },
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
