/**
 * Agent — Mapa de Decisão CORE (Fase 3).
 * Reads: diagnostico_estrutural_report, matriz_priorizacao, mapa_decisao (rascunho),
 *        engagement_participants.
 * Produces: MapaDecisaoReport JSON stored as artifact `mapa_decisao_report`.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  buildMapaDecisaoSeed,
  isMapaAiSeed,
} from "../_shared/priorizacao-seed.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const CLAUDE_MODEL = "claude-sonnet-4-6";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const SYSTEM_PROMPT = `Você é um consultor sênior CORE produzindo o Mapa de Decisão (Fase 3).

REGRAS:
- A escolha de pilar é do consultor. Respeite-a.
- Se há divergência entre ranking da Matriz e a escolha, justifique explicitamente com base nos dados — não esconda.
- Riscos devem ser específicos e verificáveis, nunca genéricos.
- Próximos 30 dias: ações concretas do cliente.
- Não invente dados. Use exclusivamente as fontes fornecidas.
- Português brasileiro, tom executivo.

FORMATO DE SAÍDA — JSON exato (sem markdown):
{
  "capa": { "empresa": string, "data": string, "consultor": string|null, "subtitulo": "Mapa de Decisão" },
  "contexto": string,
  "hipoteses_priorizadas": [
    { "ranking": number, "pilar": "gestao"|"pessoas"|"operacao"|"receita",
      "titulo": string, "impact_score": number, "viability_score": number,
      "real_priority": number, "comentario_consultor": string }
  ],
  "decisao": {
    "pilar_principal": "gestao"|"pessoas"|"operacao"|"receita",
    "pilar_secundario": "gestao"|"pessoas"|"operacao"|"receita"|null,
    "justificativa": string,
    "riscos": string[],
    "proximos_30_dias": string[]
  },
  "ownership": [
    { "pilar": "gestao"|"pessoas"|"operacao"|"receita",
      "responsavel_nome": string, "cargo": string|null }
  ],
  "compromissos_das_partes": {
    "core": string[],
    "cliente": string[]
  }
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

    const { cycle_id } = await req.json();
    if (!cycle_id) return json({ error: "cycle_id required" }, 400);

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
        .select("name, trading_name, segment")
        .eq("id", engagement.company_id)
        .maybeSingle(),
      admin
        .schema("core")
        .from("engagement_participants")
        .select("id, user_id, pilar_responsavel, cargo")
        .eq("engagement_id", engagement.id)
        .eq("active", true),
    ]);

    const participantIds = (participants ?? []).map((p) => p.user_id);
    const { data: profiles } =
      participantIds.length > 0
        ? await admin
            .schema("shared")
            .from("profiles")
            .select("id, full_name, email")
            .in("id", participantIds)
        : { data: [] };

    const participantsWithProfile = (participants ?? []).map((p) => {
      const profile = (profiles ?? []).find((pr) => pr.id === p.user_id);
      return {
        participant_id: p.id,
        pilar: p.pilar_responsavel,
        nome: profile?.full_name ?? profile?.email ?? "—",
        cargo: p.cargo,
      };
    });

    const { data: artifacts } = await admin
      .schema("core")
      .from("artifacts")
      .select("*")
      .eq("cycle_id", cycle_id)
      .in("artifact_type", [
        "diagnostico_estrutural_report",
        "matriz_priorizacao",
        "mapa_decisao",
      ]);

    const byType = (t: string) =>
      (artifacts ?? []).find((a) => a.artifact_type === t)?.content ?? null;
    const gateRow =
      (artifacts ?? []).find((a) => a.artifact_type === "mapa_decisao") ?? null;

    const sources = {
      diagnostico_estrutural_report: byType("diagnostico_estrutural_report"),
      matriz_priorizacao: byType("matriz_priorizacao"),
      // Anti-eco: o seed que esta function escreve não volta como fonte —
      // só rascunho de autoria humana entra no prompt.
      mapa_decisao_rascunho:
        gateRow && !isMapaAiSeed(gateRow) ? gateRow.content : null,
      participantes_ativos: participantsWithProfile,
    };

    const today = new Date();
    const dataFormatada = `${String(today.getDate()).padStart(2, "0")}/${String(today.getMonth() + 1).padStart(2, "0")}/${today.getFullYear()}`;

    const empresaNome = company?.trading_name || company?.name || "Empresa";

    const userMessage = `Gere o Mapa de Decisão CORE para "${empresaNome}".

Data: ${dataFormatada}.
Ciclo de maturidade: ${cycle.ciclo_maturidade}.
Pilar principal escolhido pelo consultor: ${cycle.pilar_principal ?? "(não definido)"}
Pilar secundário: ${cycle.pilar_secundario ?? "(nenhum)"}

FONTES:
${JSON.stringify(sources, null, 2)}`;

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

    let reportJson: unknown;
    try {
      reportJson = JSON.parse(match[0]);
    } catch (e) {
      return json({ error: "Failed to parse JSON", details: String(e) }, 502);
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
      .eq("artifact_type", "mapa_decisao_report")
      .maybeSingle();

    const base = {
      cycle_id,
      fase: "priorizacao",
      artifact_type: "mapa_decisao_report",
      title: "Mapa de Decisão — Relatório",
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

    // ── Seed do documento-gate `mapa_decisao` ─────────────────────────
    // A Decisão estratégica (justificativa/riscos/próximos passos/pilares)
    // nasce preenchida do relatório para o consultor revisar e assinar.
    // Contrato do diagnostico-seed: só escreve se o artifact não existe ou
    // ainda é seed (`approved`); autoria humana nunca é sobrescrita. Falha
    // aqui é não-fatal — o relatório já está persistido.
    try {
      if (gateRow && gateRow.status !== "approved") {
        console.log(
          `[generate-core-mapa-decisao] seed_skipped_editado_por_humano cycle=${cycle_id} status=${gateRow.status}`,
        );
      } else {
        const seed = buildMapaDecisaoSeed({
          report: reportJson,
          model: CLAUDE_MODEL,
        });
        const seedBase = {
          cycle_id,
          fase: "priorizacao",
          artifact_type: "mapa_decisao",
          title: "Mapa de Decisão",
          content: seed,
          status: "approved",
        };
        if (gateRow) {
          await admin
            .schema("core")
            .from("artifacts")
            .update(seedBase)
            .eq("id", gateRow.id);
        } else {
          await admin
            .schema("core")
            .from("artifacts")
            .insert({ ...seedBase, created_by: userRes.user.id });
        }
        console.log(
          `[generate-core-mapa-decisao] seed_persistido cycle=${cycle_id}`,
        );
      }
    } catch (seedErr) {
      console.error(
        `[generate-core-mapa-decisao] seed falhou cycle=${cycle_id}:`,
        seedErr instanceof Error ? seedErr.message : String(seedErr),
      );
    }

    return json({ success: true, report: reportJson, wrapper });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "unknown" },
      500,
    );
  }
});
