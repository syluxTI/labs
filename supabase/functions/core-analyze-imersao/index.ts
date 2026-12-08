/**
 * Agent — Análise de Imersão CORE (Fase 2, final da Imersão).
 *
 * Dispara quando a Imersão é concluída (consultor validou os documentos). Cruza
 * o que o DONO disse (entrevista), o que os LÍDERES disseram (entrevistas) e o
 * que os DADOS mostram (notas por subcritério: dono vs líder vs documento) e
 * produz, via IA, duas matrizes que alimentam a tela "Imersão concluída":
 *
 *   • Matriz de Coerência  — dono disse × dados mostram × coerência × risco
 *   • Matriz de Validação  — dono × líder × dados × realidade × classificação
 *
 * Persiste como os artifacts canônicos `matriz_coerencia` e `matriz_validacao`
 * (fase imersao) — os mesmos que `generate-core-diagnostico` lê como fonte.
 * Mirror do padrão de generate-core-diagnostico (auth staff + fetch Anthropic).
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { loadDocumentContext } from "../_shared/core-doc-context.ts";
import {
  CORE_TOM_DIAGNOSTICO,
  RECEITA_ESCOPO_NOTA,
} from "../_shared/core-consultores/index.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const SYSTEM_PROMPT = `Você é um consultor sênior da BRL Labs, operador da metodologia CORE, na fase de IMERSÃO.

Sua tarefa: cruzar três fontes — o que o DONO disse (entrevista), o que os LÍDERES disseram (entrevistas) e o que os DADOS mostram (notas 0–5 por subcritério vindas do dono, dos líderes e dos documentos financeiros/operacionais, mais documentos_validados: o feedback que o CONSULTOR escreveu ao validar cada documento e as observações do cliente no upload — evidência de alta confiança pro "dados mostram") — e produzir DUAS matrizes.

1) MATRIZ DE COERÊNCIA — por área/pilar: o que o dono AFIRMOU vs. o que os DADOS mostram, se é coerente, e o risco identificado quando diverge.
2) MATRIZ DE VALIDAÇÃO — por área/pilar: a fala do dono, a fala do líder, o que os dados mostram, a realidade consolidada e a classificação.

REGRAS ABSOLUTAS:
- ${RECEITA_ESCOPO_NOTA}
- NÃO invente. Cada célula precisa ter base nas fontes fornecidas. Se uma fonte não cobrir uma área, diga isso ("sem evidência do líder", etc.).
- ${CORE_TOM_DIAGNOSTICO} Frases curtas, densas, em português brasileiro.
- "dono_disse"/"dono": resuma a percepção declarada do dono (aspas curtas quando útil).
- "dados_mostram"/"dados": traduza as notas e evidências (ex.: "Margem abaixo de 18%, precificação sem método").
- "coerencia": exatamente "coerente" | "parcial" | "divergente".
- "classificacao": exatamente "problema_real" | "risco_alto" | "saudavel".
- Cubra os pilares com evidência: gestao, pessoas, operacao, receita, e financeiro quando houver dados. Priorize as áreas onde há divergência ou risco.
- Use nomes de área legíveis em português: Gestão, Pessoas, Operação, Receita, Financeiro.

FORMATO DE SAÍDA:
Responda APENAS com JSON válido, sem markdown, sem blocos de código. Exatamente o schema:
{
  "coerencia": [
    { "area": string, "dono_disse": string, "dados_mostram": string, "coerencia": "coerente"|"parcial"|"divergente", "risco": string }
  ],
  "validacao": [
    { "area": string, "dono": string, "lider": string, "dados": string, "realidade": string, "classificacao": "problema_real"|"risco_alto"|"saudavel" }
  ]
}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) return json({ error: "ANTHROPIC_API_KEY not set" }, 500);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ── Auth: staff (botão Regerar) OU credencial interna — o trigger de
    //    avanço de fase dispara a análise automaticamente via cron secret,
    //    espelhando as demais functions da fase 2.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer "))
      return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
    const isInternal =
      token === serviceKey || (!!cronSecret && token === cronSecret);
    let userId: string | null = null;
    if (!isInternal) {
      const { data: userRes } = await admin.auth.getUser(token);
      if (!userRes.user) return json({ error: "Invalid token" }, 401);
      const { data: isStaff } = await admin.rpc("is_internal_staff", {
        _user_id: userRes.user.id,
      });
      if (!isStaff) return json({ error: "Staff only" }, 403);
      userId = userRes.user.id;
    }

    // ── Payload ──────────────────────────────────────────────────────────
    const { cycle_id } = await req.json();
    if (!cycle_id) return json({ error: "cycle_id required" }, 400);

    // Chamada interna (trigger de avanço de fase) não tem usuário: o autor
    // do artifact cai pro consultor do ciclo → CS → dono do engagement.
    // (if-chain em vez de ?? por causa do falso-positivo TS2871 do Deno.)
    const resolveAutor = (): string => {
      let autor: string | null = userId;
      if (!autor) autor = (cycle.consultant_user_id as string | null) ?? null;
      if (!autor)
        autor = ((cycle as { cs_user_id?: string | null }).cs_user_id ?? null);
      if (!autor) autor = engagement.owner_user_id as string;
      return autor;
    };

    // ── Load context ─────────────────────────────────────────────────────
    const { data: cycle } = await admin
      .schema("core")
      .from("cycles")
      .select("*")
      .eq("id", cycle_id)
      .maybeSingle();
    if (!cycle) return json({ error: "Cycle not found" }, 404);

    const { data: engagement } = await admin
      .schema("core")
      .from("engagements")
      .select("*")
      .eq("id", cycle.engagement_id)
      .maybeSingle();
    if (!engagement) return json({ error: "Engagement not found" }, 404);

    const { data: company } = await admin
      .schema("shared")
      .from("companies")
      .select("name, trading_name, segment")
      .eq("id", engagement.company_id)
      .maybeSingle();

    // ── Interviews (extraction distilada, não o transcript cru) ──────────
    const { data: meetings } = await admin
      .schema("core")
      .from("meetings")
      .select("kind, extraction, extraction_status, leader_contact_id")
      .eq("cycle_id", cycle_id)
      .eq("extraction_status", "ready");

    const { data: leaders } = await admin
      .schema("core")
      .from("leader_contacts")
      .select("id, full_name, cargo")
      .eq("engagement_id", engagement.id);
    const leaderById = new Map(
      (leaders ?? []).map((l) => [l.id, l]),
    );

    const donoInterview =
      (meetings ?? []).find((m) => m.kind === "entrevista_dono")?.extraction ??
      null;
    const leaderInterviews = (meetings ?? [])
      .filter((m) => m.kind === "entrevista_lider")
      .map((m) => {
        const lc = m.leader_contact_id
          ? leaderById.get(m.leader_contact_id)
          : null;
        return {
          lider: lc?.full_name ?? "Líder",
          cargo: lc?.cargo ?? null,
          extraction: m.extraction,
        };
      });

    // ── Notas por subcritério: dono vs líder vs documento ────────────────
    const { data: scoreRows } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .select("pilar, subcriterio, respondent_kind, nota, rationale")
      .eq("cycle_id", cycle_id);

    // Agrupa por pilar/subcritério: média por tipo de respondente + racionais
    // dos documentos (a evidência do "dados mostram").
    const grouped: Record<
      string,
      {
        pilar: string;
        subcriterio: string;
        dono?: number[];
        leader?: number[];
        document?: number[];
        document_rationales: string[];
      }
    > = {};
    for (const r of scoreRows ?? []) {
      const key = `${r.pilar}/${r.subcriterio}`;
      const g =
        grouped[key] ??
        (grouped[key] = {
          pilar: r.pilar,
          subcriterio: r.subcriterio,
          document_rationales: [],
        });
      const bucket = r.respondent_kind as "dono" | "leader" | "document";
      (g[bucket] ??= []).push(r.nota);
      if (bucket === "document" && r.rationale)
        g.document_rationales.push(r.rationale);
    }
    const avg = (xs?: number[]) =>
      xs && xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;
    const notasPorSubcriterio = Object.values(grouped).map((g) => ({
      pilar: g.pilar,
      subcriterio: g.subcriterio,
      nota_dono: avg(g.dono),
      nota_lider: avg(g.leader),
      nota_documento: avg(g.document),
      evidencia_documentos: g.document_rationales.slice(0, 4),
    }));

    const empresaNome = company?.trading_name || company?.name || "Empresa";
    // O que o consultor escreveu ao validar cada documento (e as observações
    // do cliente no upload): é o "dados mostram" em prosa — os racionais dos
    // scores de documento são nulos no fluxo humano de validação.
    const documentosValidados = await loadDocumentContext(admin, cycle_id);
    const sources = {
      entrevista_dono: donoInterview,
      entrevistas_lideres: leaderInterviews,
      notas_por_subcriterio: notasPorSubcriterio,
      documentos_validados: documentosValidados,
    };

    const userMessage = `Gere as matrizes de Coerência e Validação da Imersão para "${empresaNome}" (segmento: ${company?.segment ?? "não informado"}).

FONTES DE DADOS (use EXCLUSIVAMENTE isto):
${JSON.stringify(sources, null, 2)}`;

    // ── Call Claude ──────────────────────────────────────────────────────
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 6000,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      return json({ error: "Claude API error", details: errText }, 502);
    }

    const claudeResult = await resp.json();
    const rawText = claudeResult.content?.[0]?.text ?? "";
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) return json({ error: "No JSON in Claude response" }, 502);

    let parsed: { coerencia?: unknown[]; validacao?: unknown[] };
    try {
      parsed = JSON.parse(match[0]);
    } catch (e) {
      return json({ error: "Failed to parse JSON", details: String(e) }, 502);
    }
    const coerencia = Array.isArray(parsed.coerencia) ? parsed.coerencia : [];
    const validacao = Array.isArray(parsed.validacao) ? parsed.validacao : [];

    // ── Persist as artifacts (upsert per type) ───────────────────────────
    const generatedAt = new Date().toISOString();
    const persist = async (
      artifactType: "matriz_coerencia" | "matriz_validacao",
      title: string,
      rows: unknown[],
    ) => {
      const content = {
        version: 1,
        generated_at: generatedAt,
        model: CLAUDE_MODEL,
        rows,
      };
      const { data: existing } = await admin
        .schema("core")
        .from("artifacts")
        .select("id")
        .eq("cycle_id", cycle_id)
        .eq("artifact_type", artifactType)
        .maybeSingle();
      const base = {
        cycle_id,
        fase: "imersao",
        artifact_type: artifactType,
        title,
        content,
        status: "approved",
      };
      if (existing) {
        await admin
          .schema("core")
          .from("artifacts")
          .update(base)
          .eq("id", existing.id);
      } else {
        await admin
          .schema("core")
          .from("artifacts")
          .insert({ ...base, created_by: resolveAutor() });
      }
    };

    await persist("matriz_coerencia", "Matriz de Coerência", coerencia);
    await persist("matriz_validacao", "Matriz de Validação", validacao);

    return json({ success: true, coerencia, validacao, generated_at: generatedAt });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "unknown" },
      500,
    );
  }
});
