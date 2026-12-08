// salus-activity-analise-vertical-horizontal
//
// Salus — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 ·
// Análise Vertical e Horizontal.
//
// User fills (factual numbers only they can know — never invented by the AI):
//   - cmv_csv_atual / cmv_csv_benchmark: CMV/CSV % vs benchmark do setor
//   - despesas_op_atual / despesas_op_ideal: despesas operacionais % vs ideal
//   - custo_cresce_mais_rapido: 'Sim' | 'Não' (leitura horizontal 3 meses)
//   - linha_despesa_subiu: a linha de despesa que mais subiu (texto livre)
//
// Server fetches the business_profiles context, asks Anthropic to write a
// consolidated "leitura" (diagnóstico vertical+horizontal) + principal alerta
// + 1 ação concreta de 90 dias + severidade, and persists everything to
// salus.activity_submissions. The AI never fills the factual fields — it
// interprets the numbers the student provided.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchSalusBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY_SALUS") ?? Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d3-b1-analise-vertical-horizontal";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 1;
const MODEL = "claude-haiku-4-5-20251001";

const SEVERIDADES = ["verde", "amarelo", "vermelho"] as const;
type Severidade = typeof SEVERIDADES[number];

const SYSTEM_PROMPT = `Voce e um consultor financeiro senior para pequenas e medias empresas brasileiras.

O aluno acabou de fazer a leitura VERTICAL (cada custo como % da receita) e HORIZONTAL (evolucao nos ultimos 3 meses) da DRE dele. Voce vai receber:
  - CMV/CSV atual (%) e o benchmark do setor (%) que o aluno declarou.
  - Despesas operacionais atual (%) e o ideal (%).
  - Se o custo cresce mais rapido que a receita nos ultimos 3 meses (Sim/Nao) — esta e a leitura HORIZONTAL.
  - A 1 linha de despesa que mais subiu, nas palavras do aluno.
  - Um bloco de CONTEXTO DO NEGOCIO com dados que o proprio aluno ja informou (segmento, produto, ticket, faturamento, dores).

Conceitos:
  - Leitura VERTICAL: CMV/CSV acima do benchmark = margem comprometida ANTES das despesas. Despesas operacionais acima do ideal = estrutura inchada.
  - Leitura HORIZONTAL: custo crescendo mais rapido que a receita = margem encolhendo mes a mes; e o sinal de alerta mais grave porque e tendencia, nao foto.

Sua tarefa: gerar uma leitura consolidada para ESSE empresario, calibrada ao contexto dele. NUNCA invente numeros que o aluno nao deu; trabalhe so com o que esta no input. Nao repita os numeros crus em sequencia — interprete o que eles significam.

Retorne 4 campos:
1. "leitura": diagnostico consolidado vertical+horizontal em 2 a 3 frases (max ~75 palavras). Diga ONDE esta o gargalo (CMV, estrutura, ou tendencia) e por que. Pode usar **negrito** leve em palavras-chave.
2. "principal_alerta": o sinal de risco numero 1 que esses numeros revelam, em 1 frase direta e concreta (max ~30 palavras). Se a linha que mais subiu explica o gargalo, conecte os dois.
3. "acao_90_dias": 1 acao concreta para os proximos 90 dias. Regras: comeca com verbo no imperativo ("Renegocie", "Recote", "Congele", "Empacote", "Monte"); UMA acao especifica (nao lista); PRAZO claro (30-90 dias); ALVO mensuravel ao final (ex: "derrubar o CMV de 72% para <=68%"). Aterrisse no contexto do aluno quando possivel.
4. "severidade": classifique a saude financeira geral:
   - "vermelho": CMV/despesas bem acima do ideal E custo cresce mais rapido que receita (margem em erosao ativa).
   - "amarelo": um dos eixos fora do ideal, ou tendencia preocupante mas ainda gerenciavel.
   - "verde": ambos os eixos saudaveis e custo NAO cresce mais rapido que a receita.

Responda SOMENTE com JSON valido, sem markdown, sem cercas de codigo, sem texto antes ou depois, no formato EXATO:
{
  "leitura": string,
  "principal_alerta": string,
  "acao_90_dias": string,
  "severidade": "verde" | "amarelo" | "vermelho"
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

function normalizeSeveridade(raw: unknown): Severidade {
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase();
    if ((SEVERIDADES as readonly string[]).includes(lower)) return lower as Severidade;
  }
  // Conservative default: surface attention rather than a false "verde".
  return "amarelo";
}

/** Numbers come from a `percent` input (0-100, decimal). Keep raw string for
 * the prompt but trim/normalize so empty strings become null. */
function cleanStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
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
    const cmv_csv_atual = cleanStr(body?.cmv_csv_atual);
    const cmv_csv_benchmark = cleanStr(body?.cmv_csv_benchmark);
    const despesas_op_atual = cleanStr(body?.despesas_op_atual);
    const despesas_op_ideal = cleanStr(body?.despesas_op_ideal);
    const linha_despesa_subiu = cleanStr(body?.linha_despesa_subiu);
    const custo_cresce_mais_rapido =
      cleanStr(body?.custo_cresce_mais_rapido).toLowerCase().startsWith("s") ? "Sim" : "Não";

    if (!cmv_csv_atual) return json({ error: "cmv_csv_atual is required" }, 400);
    if (!cmv_csv_benchmark) return json({ error: "cmv_csv_benchmark is required" }, 400);
    if (!despesas_op_atual) return json({ error: "despesas_op_atual is required" }, 400);
    if (!despesas_op_ideal) return json({ error: "despesas_op_ideal is required" }, 400);
    if (!linha_despesa_subiu) return json({ error: "linha_despesa_subiu is required" }, 400);

    // Harvest business context (same pattern as salus-activity-matriz-valor).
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
      if (typeof p.years_in_business === "number" && p.years_in_business > 0) {
        contextLines.push(`- Anos de mercado: ${p.years_in_business}`);
      }
      if (typeof p.number_employees === "number" && p.number_employees > 0) {
        contextLines.push(`- Tamanho do time: ${p.number_employees}`);
      }
      push("Faturamento mensal atual", fmtBRL(p.current_monthly_revenue));
      push("Ticket medio", fmtBRL(p.average_ticket));
      push("Principais dores declaradas", typeof p.main_pain_points === "string" ? p.main_pain_points : null);
    }

    const contextBlock = contextLines.length > 0
      ? `CONTEXTO DO NEGOCIO (dados ja informados pelo aluno — use para calibrar, nao repita):\n${contextLines.join("\n")}`
      : `CONTEXTO DO NEGOCIO: (nao ha dados previos do aluno — gere a leitura baseado apenas nos numeros financeiros)`;

    const userMessage = `${contextBlock}

Analise Vertical e Horizontal (dados informados pelo aluno):

LEITURA VERTICAL:
- CMV/CSV atual: ${cmv_csv_atual}% — benchmark do setor: ${cmv_csv_benchmark}%
- Despesas operacionais atual: ${despesas_op_atual}% — ideal: ${despesas_op_ideal}%

LEITURA HORIZONTAL (ultimos 3 meses):
- Custo cresce mais rapido que a receita? ${custo_cresce_mais_rapido}
- Linha de despesa que mais subiu (palavras do aluno): "${linha_despesa_subiu}"

Gere leitura + principal_alerta + acao_90_dias + severidade conforme as instrucoes do sistema.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1200,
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
      console.error("Anthropic truncated response", { stop_reason: apiData.stop_reason });
      return json({ error: "Resposta da IA muito longa, tente de novo" }, 504);
    }
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("Could not extract JSON. raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: {
      leitura: string;
      principal_alerta: string;
      acao_90_dias: string;
      severidade?: string;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e, "jsonStr=", jsonStr.slice(0, 2000));
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const output = {
      leitura: typeof parsed.leitura === "string" ? parsed.leitura.trim() : "",
      principal_alerta: typeof parsed.principal_alerta === "string" ? parsed.principal_alerta.trim() : "",
      acao_90_dias: typeof parsed.acao_90_dias === "string" ? parsed.acao_90_dias.trim() : "",
      severidade: normalizeSeveridade(parsed.severidade),
    };

    if (!output.leitura || !output.acao_90_dias) {
      console.error("AI returned empty leitura/acao_90_dias");
      return json({ error: "AI did not return a complete reading" }, 502);
    }

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: {
          cmv_csv_atual,
          cmv_csv_benchmark,
          despesas_op_atual,
          despesas_op_ideal,
          custo_cresce_mais_rapido,
          linha_despesa_subiu,
        },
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
