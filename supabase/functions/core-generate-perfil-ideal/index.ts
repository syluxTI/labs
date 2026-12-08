/**
 * core-generate-perfil-ideal
 *
 * Gera o "Perfil Ideal por Área" pra um cycle a partir da entrevista do dono:
 *   1. Lê meeting `entrevista_dono` do cycle (transcript + extraction).
 *   2. Chama Claude (tool-use) que retorna 4 áreas × 5 blocos descritivos.
 *   3. UPSERT em `core.artifacts` com `artifact_type='perfil_ideal'`.
 *      - Se status='approved' já existir, retorna 409 (consultor precisa
 *        desaprovar primeiro pra evitar perder edição manual).
 *
 * Payload: { cycle_id: string }
 * Returns: { success, artifact_id, content, status } ou { error }
 *
 * Auto-dispara via `core-extract-interview` → `kickAutoScoreAndCompute`.
 * Botão "Regerar" no portal do consultor invoca direto via supabase-js.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/parse-ai-json.ts";
import {
  perfilIdealSchema,
  type PerfilIdealContent,
} from "../_shared/perfil-ideal-schema.ts";
import {
  PERFIL_IDEAL_SYSTEM_PROMPT,
  PERFIL_IDEAL_USER_PROMPT_PREFIX,
  PERFIL_IDEAL_USER_PROMPT_SUFFIX,
} from "./prompts.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "core-generate-perfil-ideal";
const log = createLogger(FN);
// Sonnet 4.6 — Haiku 4.5 ocasionalmente retornou `areas` como string
// malformada nos testes (tool calling com schema aninhado). Sonnet é mais
// confiável; o schema aqui é pequeno (4 áreas × 5 campos) então cabe no
// timeout de 90s sem problema.
const MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 8000;

interface CyclePayload {
  cycle_id: string;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  let cycleId: string | undefined;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Unauthorized" }, 401);
    }
    const token = authHeader.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const isServiceRole = token === serviceRoleKey;

    if (!isServiceRole) {
      const userClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: { user }, error } = await userClient.auth.getUser();
      if (error || !user) return json({ error: "Unauthorized" }, 401);
      // is_internal_staff check (admin/cs/consultant/director/manager)
      const { data: isStaff } = await userClient.rpc("is_internal_staff", {
        _user_id: user.id,
      });
      if (isStaff !== true) return json({ error: "Forbidden" }, 403);
    }

    const body = (await req.json()) as CyclePayload;
    cycleId = body.cycle_id;
    if (!cycleId) return json({ error: "cycle_id is required" }, 400);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      serviceRoleKey,
    );

    // 1) Localiza cycle + engagement + empresa pra contexto
    const { data: cycle, error: cycleErr } = await admin
      .schema("core")
      .from("cycles")
      .select("id, engagement_id, current_fase")
      .eq("id", cycleId)
      .single<{ id: string; engagement_id: string; current_fase: string }>();
    if (cycleErr || !cycle) {
      return json({ error: "Cycle não encontrado" }, 404);
    }

    let companyName = "Cliente";
    const { data: engagement } = await admin
      .schema("core")
      .from("engagements")
      .select("company_id, owner_user_id")
      .eq("id", cycle.engagement_id)
      .maybeSingle<{ company_id: string | null; owner_user_id: string }>();
    if (engagement?.company_id) {
      const { data: comp } = await admin
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", engagement.company_id)
        .maybeSingle<{ name: string | null }>();
      if (comp?.name) companyName = comp.name;
    }

    // 2) Verifica se já existe artifact perfil_ideal pra esse cycle
    const { data: existing } = await admin
      .schema("core")
      .from("artifacts")
      .select("id, status")
      .eq("cycle_id", cycleId)
      .eq("artifact_type", "perfil_ideal")
      .maybeSingle<{ id: string; status: string }>();

    if (existing && existing.status === "approved") {
      return json(
        {
          error: "Perfil ideal já aprovado — desaprove antes de regerar.",
          existing_artifact_id: existing.id,
        },
        409,
      );
    }

    // 3) Lê meeting entrevista_dono do cycle
    const { data: meeting } = await admin
      .schema("core")
      .from("meetings")
      .select("id, transcript, transcript_status, extraction, extraction_status, consultant_user_id")
      .eq("cycle_id", cycleId)
      .eq("kind", "entrevista_dono")
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{
        id: string;
        transcript: string | null;
        transcript_status: string | null;
        extraction: Record<string, unknown> | null;
        extraction_status: string | null;
        consultant_user_id: string;
      }>();
    if (!meeting) {
      return json({ error: "Entrevista do dono não encontrada nesse cycle." }, 409);
    }
    if (!meeting.transcript || !meeting.transcript.trim()) {
      return json({ error: "Entrevista do dono sem transcript ainda." }, 409);
    }

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      log.error("missing_anthropic_api_key");
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    // 4) Chama Claude com tool-use
    const inputSchema = zodToJsonSchema(perfilIdealSchema as never, {
      name: "PerfilIdealInput",
      $refStrategy: "none",
    });
    const resolvedInputSchema =
      (inputSchema as { definitions?: Record<string, unknown> }).definitions
        ?.PerfilIdealInput ?? inputSchema;

    const extractionTxt = meeting.extraction
      ? JSON.stringify(meeting.extraction, null, 2)
      : "(extração estruturada não disponível)";

    const userPrompt = [
      PERFIL_IDEAL_USER_PROMPT_PREFIX,
      `Empresa: ${companyName}`,
      "",
      "--- TRANSCRIPT BRUTO ---",
      meeting.transcript,
      "",
      "--- EXTRAÇÃO ESTRUTURADA (roteiro respondido) ---",
      extractionTxt,
      "",
      PERFIL_IDEAL_USER_PROMPT_SUFFIX,
    ].join("\n");

    const result = await callAnthropicTool<PerfilIdealContent>({
      apiKey,
      model: MODEL,
      system: comRegrasDeEstilo(PERFIL_IDEAL_SYSTEM_PROMPT),
      messages: [{ role: "user", content: userPrompt }],
      tool: {
        name: "submit_perfil_ideal",
        description:
          "Submete o Perfil Ideal por Área (4 áreas funcionais × 5 blocos descritivos). O schema enumera exatamente as 4 áreas e os 5 blocos válidos.",
        input_schema: resolvedInputSchema as Record<string, unknown>,
      },
      maxTokens: MAX_TOKENS,
      timeoutMs: 90_000,
    });

    if (!result.ok) {
      log.error("ai_call_failed", {
        cycleId,
        error: result.error,
        detail: result.detail,
      });
      return json(
        {
          error:
            result.error === "AI_PROVIDER"
              ? "Falha ao chamar a IA. Tente novamente em alguns segundos."
              : "A IA respondeu em formato inválido.",
        },
        502,
      );
    }

    const generated = result.parsed;
    const generatedAt = new Date().toISOString();
    const persistedContent = {
      ...generated,
      generated_at: generatedAt,
      model: MODEL,
      edited_by_consultant: false,
    };

    // 5) UPSERT em core.artifacts
    const title = `Perfil Ideal — ${companyName}`;
    const createdBy = meeting.consultant_user_id; // = Renata pra entrevistas novas

    let artifactId: string;
    let newStatus = "draft";
    if (existing) {
      // UPDATE preservando o status (que aqui é draft ou review)
      newStatus = existing.status === "approved" ? "approved" : "draft"; // approved já saiu por 409
      const { error: updErr } = await admin
        .schema("core")
        .from("artifacts")
        .update({
          content: persistedContent,
          updated_at: generatedAt,
          status: newStatus,
        })
        .eq("id", existing.id);
      if (updErr) {
        log.error("artifact_update_failed", { cycleId, error: updErr.message });
        return json({ error: updErr.message }, 500);
      }
      artifactId = existing.id;
    } else {
      const { data: ins, error: insErr } = await admin
        .schema("core")
        .from("artifacts")
        .insert({
          cycle_id: cycleId,
          fase: "imersao",
          artifact_type: "perfil_ideal",
          title,
          content: persistedContent,
          status: "draft",
          pilar: null,
          created_by: createdBy,
        })
        .select("id")
        .single<{ id: string }>();
      if (insErr || !ins) {
        log.error("artifact_insert_failed", { cycleId, error: insErr?.message });
        return json({ error: insErr?.message ?? "insert failed" }, 500);
      }
      artifactId = ins.id;
    }

    log.info("success", {
      cycleId,
      artifactId,
      durationMs: performance.now() - t0,
    });

    return json({
      success: true,
      artifact_id: artifactId,
      content: persistedContent,
      status: newStatus,
    });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", {
      error: String(err),
      cycleId,
      durationMs: performance.now() - t0,
    });
    await flush();
    return json({ error: "Erro interno na geração do perfil ideal." }, 500);
  }
});
