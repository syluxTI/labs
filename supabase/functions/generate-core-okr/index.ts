/**
 * Agent — OKR CORE (Fase 4, por pilar).
 * Produces: OKRReport stored as artifact `okr_report` tagged with pilar.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  buildKpisSeed,
  buildOkrSeed,
  buildRaciSeed,
  isArquiteturaSeed,
  type SeedPilar,
} from "../_shared/arquitetura-seed.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const SYSTEM_PROMPT = `Você é um consultor sênior CORE produzindo o OKR de um pilar.

REGRAS:
- 3-5 KRs no pilar principal / 2-3 no secundário.
- Todo KR precisa ser SMART: específico, mensurável, alcançável, relevante, com prazo.
- Baseline e alvo obrigatórios. Se não há dado, seja explícito ("linha de base a ser medida no início do ciclo").
- NÃO invente números. Use linguagem condicional quando o dado não existe.
- Cada KR tem "como_medir" e "risco_principal".
- Cada KR tem "kpi": o nome EXATO (copiado letra por letra) do KPI da ficha de KPIs do pilar (fonte kpis_do_pilar) que mede esse KR. É por esse nome que a plataforma liga o KR às medições e desenha o progresso. Se nenhum KPI da ficha mede o KR, use null; NÃO invente nomes.
- Português brasileiro, tom executivo.

FORMATO DE SAÍDA — JSON exato:
{
  "capa": { "empresa": string, "data": string, "consultor": string|null, "subtitulo": "OKR" },
  "pilar": "gestao"|"pessoas"|"operacao"|"receita",
  "contexto": string,
  "objetivo": {
    "declaracao": string,
    "por_que_importa": string
  },
  "key_results": [
    { "numero": number, "declaracao": string, "baseline": string, "alvo": string,
      "prazo": string, "como_medir": string, "risco_principal": string, "kpi": string|null }
  ],
  "dependencias": string[],
  "sugestoes_checkpoint": string[]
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

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer "))
      return json({ error: "Unauthorized" }, 401);
    const { data: userRes } = await admin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (!userRes.user) return json({ error: "Invalid token" }, 401);
    const { data: isStaff } = await admin.rpc("is_internal_staff", {
      _user_id: userRes.user.id,
    });
    if (!isStaff) return json({ error: "Staff only" }, 403);

    const { cycle_id, pilar } = await req.json();
    if (!cycle_id || !pilar)
      return json({ error: "cycle_id and pilar required" }, 400);
    if (!["gestao", "pessoas", "operacao", "receita"].includes(pilar))
      return json({ error: "Invalid pilar" }, 400);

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
      .select("name, trading_name")
      .eq("id", engagement.company_id)
      .maybeSingle();

    const { data: artifacts } = await admin
      .schema("core")
      .from("artifacts")
      .select("*")
      .eq("cycle_id", cycle_id);

    // Blueprint saiu do produto (set/2026) — o deck do Diagnóstico assume o
    // papel de fonte estrutural (traz propostas de OKR/KPI por pilar).
    const diagnosticoDeckWrapper =
      artifacts?.find((a) => a.artifact_type === "diagnostico_estrutural_report")
        ?.content ?? null;
    const diagnosticoDeck =
      diagnosticoDeckWrapper && typeof diagnosticoDeckWrapper === "object" &&
      "report" in (diagnosticoDeckWrapper as object)
        ? (diagnosticoDeckWrapper as { report: unknown }).report
        : diagnosticoDeckWrapper;
    // Anti-eco: seed da IA não volta como "rascunho do consultor".
    const okrRow =
      artifacts?.find((a) => a.artifact_type === "okr" && a.pilar === pilar) ??
      null;
    const okrRascunho =
      okrRow && !isArquiteturaSeed(okrRow) ? okrRow.content : null;
    const mapaDecisao =
      artifacts?.find((a) => a.artifact_type === "mapa_decisao_report")
        ?.content ?? null;
    // Ficha de KPIs do pilar: o KR precisa apontar para um KPI que exista.
    const kpisRow =
      artifacts?.find((a) => a.artifact_type === "kpis" && a.pilar === pilar) ??
      null;
    const kpisDoPilar =
      kpisRow && !isArquiteturaSeed(kpisRow) ? kpisRow.content : null;

    const sources = {
      diagnostico_estrutural_report: diagnosticoDeck,
      okr_rascunho: okrRascunho,
      mapa_decisao_report: mapaDecisao,
      kpis_do_pilar: kpisDoPilar,
    };

    const today = new Date();
    const dataFormatada = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;
    const empresaNome = company?.trading_name || company?.name || "Empresa";
    const isPrincipal = cycle.pilar_principal === pilar;

    const userMessage = `Gere o OKR do pilar "${pilar}" para "${empresaNome}".

Data: ${dataFormatada}.
Este é o pilar ${isPrincipal ? "PRINCIPAL (3-5 KRs)" : "SECUNDÁRIO (2-3 KRs)"} do ciclo.

FONTES:
${JSON.stringify(sources, null, 2)}`;

    // ── Geração em BACKGROUND ─────────────────────────────────────────
    // A chamada à Anthropic + persistência + seeds passam do limite de wall
    // clock do runtime em respostas síncronas (foi exatamente o erro em
    // generate-core-okr: "early termination"). O ReportActions já
    // acompanha por polling do generated_at, então respondemos 202 na hora.
    const gerar = async (): Promise<void> => {
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 8000,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Claude API error: ${errText.slice(0, 300)}`);
    }

    const claudeResult = await resp.json();
    if (claudeResult.stop_reason === "max_tokens") {
      throw new Error("Resposta truncada em max_tokens — relatório grande demais");
    }
    const rawText = claudeResult.content?.[0]?.text ?? "";
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("No JSON in Claude response");
    let reportJson: unknown;
    try {
      reportJson = JSON.parse(match[0]);
    } catch (e) {
      throw new Error(`Failed to parse JSON: ${String(e)}`);
    }

    const wrapper = {
      version: 1,
      generated_at: new Date().toISOString(),
      model: CLAUDE_MODEL,
      report: reportJson,
    };

    const { data: existing } = await admin
      .schema("core")
      .from("artifacts")
      .select("id")
      .eq("cycle_id", cycle_id)
      .eq("artifact_type", "okr_report")
      .eq("pilar", pilar)
      .maybeSingle();

    const base = {
      cycle_id,
      fase: "arquitetura",
      artifact_type: "okr_report",
      pilar,
      title: `OKR — ${pilar}`,
      content: wrapper,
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
        .insert({ ...base, created_by: userRes.user.id });
    }

    // ── Seeds dos documentos editáveis do pilar ───────────────────────
    // Gerar o OKR também preenche OKR + KPIs + RACI para o consultor
    // revisar e aprovar. Contrato "trabalho humano manda": só escreve por
    // cima de linha inexistente ou ainda-seed (approved); NUNCA signed.
    // Falha aqui é não-fatal — o relatório já está persistido.
    try {
      const seeds: Array<{ tipo: string; titulo: string; content: unknown }> = [
        {
          tipo: "okr",
          titulo: `OKR — ${pilar}`,
          content: buildOkrSeed({
            report: reportJson,
            pilar: pilar as SeedPilar,
            model: CLAUDE_MODEL,
          }),
        },
        {
          tipo: "kpis",
          titulo: `KPIs — ${pilar}`,
          content: buildKpisSeed({
            diagnosticoReport: diagnosticoDeck,
            okrReport: reportJson,
            pilar: pilar as SeedPilar,
            model: CLAUDE_MODEL,
          }),
        },
        {
          tipo: "matriz_raci",
          titulo: `RACI — ${pilar}`,
          content: buildRaciSeed({
            okrReport: reportJson,
            pilar: pilar as SeedPilar,
            model: CLAUDE_MODEL,
          }),
        },
      ];
      for (const seed of seeds) {
        const row =
          artifacts?.find(
            (a) => a.artifact_type === seed.tipo && a.pilar === pilar,
          ) ?? null;
        if (row && row.status !== "approved") {
          console.log(
            `[generate-core-okr] seed_skipped_editado_por_humano tipo=${seed.tipo} cycle=${cycle_id} pilar=${pilar}`,
          );
          continue;
        }
        const seedBase = {
          cycle_id,
          fase: "arquitetura",
          artifact_type: seed.tipo,
          pilar,
          title: seed.titulo,
          content: seed.content,
          status: "approved",
        };
        if (row) {
          await admin
            .schema("core")
            .from("artifacts")
            .update(seedBase)
            .eq("id", row.id);
        } else {
          await admin
            .schema("core")
            .from("artifacts")
            .insert({ ...seedBase, created_by: userRes.user.id });
        }
      }
      console.log(
        `[generate-core-okr] seeds_persistidos cycle=${cycle_id} pilar=${pilar}`,
      );
    } catch (seedErr) {
      console.error(
        `[generate-core-okr] seed falhou cycle=${cycle_id}:`,
        seedErr instanceof Error ? seedErr.message : String(seedErr),
      );
    }


    console.log(`[generate-core-okr] concluído cycle=${cycle_id} pilar=${pilar}`);
    };

    const gerarComLog = gerar().catch((e) => {
      console.error(
        `[generate-core-okr] geração falhou cycle=${cycle_id} pilar=${pilar}:`,
        e instanceof Error ? e.message : String(e),
      );
    });
    const runtime = (globalThis as {
      EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void };
    }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(gerarComLog);
    else await gerarComLog;

    return json({ accepted: true, status: "generating" }, 202);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "unknown" },
      500,
    );
  }
});
