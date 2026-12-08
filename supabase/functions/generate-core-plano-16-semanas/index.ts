/**
 * Agent — Plano de 16 Semanas CORE (Fase 4, por pilar).
 * Produces: Plano16SemanasReport stored as artifact `plano_16_semanas_report`.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  buildPlanoSeed,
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

const SYSTEM_PROMPT = `Você é um consultor sênior CORE produzindo o Plano de 16 Semanas de um pilar.

ESTRUTURA OBRIGATÓRIA — 4 fases × 4 semanas:
- Semanas 1-4: "Estruturação base"
- Semanas 5-8: "Disciplina"
- Semanas 9-12: "Otimização"
- Semanas 13-16: "Consolidação"

REGRAS:
- Máximo 3 ações por semana. Excesso destrói foco.
- Cada ação tem dono nomeado e entregável concreto.
- Critério de avanço entre fases é VERIFICÁVEL (ex.: "processo X documentado e rodando por 2 semanas", não "equipe pronta").
- Ações devem conectar com os KRs do OKR e com os papéis da RACI.
- NÃO invente pessoas. Use nomes que aparecem nas fontes (ownership, RACI).
- Português brasileiro, tom executivo.

FORMATO DE SAÍDA — JSON exato (retorne EXATAMENTE 4 fases, cada uma com 4 semanas numeradas):
{
  "capa": { "empresa": string, "data": string, "consultor": string|null, "subtitulo": "Plano de 16 Semanas" },
  "pilar": "gestao"|"pessoas"|"operacao"|"receita",
  "visao_geral": string,
  "fases": [
    { "nome": "Estruturação base", "semanas_range": "1-4", "foco": string,
      "semanas": [
        { "numero": 1, "acoes": [ { "texto": string, "dono": string, "entregavel": string } ] },
        { "numero": 2, "acoes": [...] },
        { "numero": 3, "acoes": [...] },
        { "numero": 4, "acoes": [...] }
      ],
      "criterio_avanco": string },
    { "nome": "Disciplina", "semanas_range": "5-8", ... },
    { "nome": "Otimização", "semanas_range": "9-12", ... },
    { "nome": "Consolidação", "semanas_range": "13-16", ... }
  ],
  "riscos_principais": [ { "fase": string, "risco": string, "mitigacao": string } ],
  "dicas_de_execucao": string[]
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

    const [{ data: company }, { data: participants }] = await Promise.all([
      admin
        .schema("shared")
        .from("companies")
        .select("name, trading_name")
        .eq("id", engagement.company_id)
        .maybeSingle(),
      admin
        .schema("core")
        .from("engagement_participants")
        .select("user_id, pilar_responsavel, cargo")
        .eq("engagement_id", engagement.id)
        .eq("active", true),
    ]);

    const participantIds = (participants ?? []).map((p) => p.user_id);
    const { data: profiles } =
      participantIds.length > 0
        ? await admin
            .schema("shared")
            .from("profiles")
            .select("id, full_name")
            .in("id", participantIds)
        : { data: [] };

    // pilar_responsavel é TEXT[] — a comparação com === (string) nunca
    // casava e a lista ia vazia pro prompt. Corrigido junto com o seed.
    const temPilar = (v: unknown): boolean =>
      Array.isArray(v) ? v.includes(pilar) : v === pilar;
    const participantesPorPilar = (participants ?? [])
      .filter((p) => temPilar(p.pilar_responsavel))
      .map((p) => {
        const profile = (profiles ?? []).find((pr) => pr.id === p.user_id);
        return {
          nome: profile?.full_name ?? "—",
          cargo: p.cargo ?? "(não informado)",
        };
      });
    // nome (lower/trim) → user_id, para o seed resolver o dono das ações.
    const ownersPorNome: Record<string, string> = {};
    for (const part of participants ?? []) {
      const profile = (profiles ?? []).find((pr) => pr.id === part.user_id);
      const nome = (profile?.full_name ?? "").trim().toLowerCase();
      if (nome) ownersPorNome[nome] = part.user_id as string;
    }

    const { data: artifacts } = await admin
      .schema("core")
      .from("artifacts")
      .select("*")
      .eq("cycle_id", cycle_id);

    // Blueprint saiu do produto (set/2026); o OKR do pilar é a espinha do
    // plano. Anti-eco: seed da IA não volta como "rascunho do consultor".
    const okrReport =
      artifacts?.find(
        (a) => a.artifact_type === "okr_report" && a.pilar === pilar,
      )?.content ?? null;
    const raciRow =
      artifacts?.find(
        (a) => a.artifact_type === "matriz_raci" && a.pilar === pilar,
      ) ?? null;
    const raciRascunho =
      raciRow && !isArquiteturaSeed(raciRow) ? raciRow.content : null;
    const planoRow =
      artifacts?.find(
        (a) => a.artifact_type === "plano_16_semanas" && a.pilar === pilar,
      ) ?? null;
    const planoRascunho =
      planoRow && !isArquiteturaSeed(planoRow) ? planoRow.content : null;

    const sources = {
      okr_report: okrReport,
      raci_rascunho: raciRascunho,
      plano_rascunho: planoRascunho,
      participantes_do_pilar: participantesPorPilar,
    };

    const today = new Date();
    const dataFormatada = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;
    const empresaNome = company?.trading_name || company?.name || "Empresa";

    const userMessage = `Gere o Plano de 16 Semanas do pilar "${pilar}" para "${empresaNome}".

Data: ${dataFormatada}.

FONTES:
${JSON.stringify(sources, null, 2)}`;

    // ── Geração em BACKGROUND ─────────────────────────────────────────
    // A chamada à Anthropic + persistência + seeds passam do limite de wall
    // clock do runtime em respostas síncronas (foi exatamente o erro em
    // generate-core-plano-16-semanas: "early termination"). O ReportActions já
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
        // 16 semanas × ações + capa/sumário passam fácil de 8k tokens de JSON —
        // com 8000 a resposta era cortada no meio de um array e o parse
        // falhava com "Expected ',' or ']'".
        max_tokens: 16000,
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
      .eq("artifact_type", "plano_16_semanas_report")
      .eq("pilar", pilar)
      .maybeSingle();

    const base = {
      cycle_id,
      fase: "arquitetura",
      artifact_type: "plano_16_semanas_report",
      pilar,
      title: `Plano de 16 Semanas — ${pilar}`,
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

    // ── Seed do plano editável (o documento-GATE da fase) ─────────────
    // Preenchido para o consultor revisar e "Aprovar plano" — a aprovação
    // assina e avança a fase. NUNCA gravar signed aqui: o trigger avançaria
    // a fase sozinho. Falha é não-fatal — o relatório já está persistido.
    try {
      if (planoRow && planoRow.status !== "approved") {
        console.log(
          `[generate-core-plano-16-semanas] seed_skipped_editado_por_humano cycle=${cycle_id} pilar=${pilar}`,
        );
      } else {
        const seed = buildPlanoSeed({
          report: reportJson,
          pilar: pilar as SeedPilar,
          ownersPorNome,
          model: CLAUDE_MODEL,
        });
        const seedBase = {
          cycle_id,
          fase: "arquitetura",
          artifact_type: "plano_16_semanas",
          pilar,
          title: `Plano de 16 semanas — ${pilar}`,
          content: seed,
          status: "approved",
        };
        if (planoRow) {
          await admin
            .schema("core")
            .from("artifacts")
            .update(seedBase)
            .eq("id", planoRow.id);
        } else {
          await admin
            .schema("core")
            .from("artifacts")
            .insert({ ...seedBase, created_by: userRes.user.id });
        }
        console.log(
          `[generate-core-plano-16-semanas] seed_persistido cycle=${cycle_id} pilar=${pilar}`,
        );
      }
    } catch (seedErr) {
      console.error(
        `[generate-core-plano-16-semanas] seed falhou cycle=${cycle_id}:`,
        seedErr instanceof Error ? seedErr.message : String(seedErr),
      );
    }


    console.log(`[generate-core-plano-16-semanas] concluído cycle=${cycle_id} pilar=${pilar}`);
    };

    const gerarComLog = gerar().catch((e) => {
      console.error(
        `[generate-core-plano-16-semanas] geração falhou cycle=${cycle_id} pilar=${pilar}:`,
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
