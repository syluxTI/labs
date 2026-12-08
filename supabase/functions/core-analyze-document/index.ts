/**
 * core-analyze-document
 *
 * Phase 7 of the CORE diagnostic pipeline. Takes ONE document uploaded
 * by the dono, asks the corresponding consultant agent (operacao /
 * pessoas / gestao / receita / financeiro) to read it via Anthropic
 * tool calling, and writes per-subcritério notas to
 * `core.subcriterio_scores` with `respondent_kind='document'`.
 *
 * Per `docs/core/calculo.md` §B4-B5, these document notas OUTRANK the
 * narrative scores (dono + leader) at aggregation time — see
 * `aggregateSubcriterio` in `_shared/core-matriz.ts`.
 *
 * Body: { document_id: string }
 * Auth: env service_role OR core_poll_cron_secret OR um user JWT válido
 *       (staff que clicou em "Aprovar para análise" / "Re-analisar" no
 *       Documentos da Imersão).
 *
 * Flow:
 *   1. Load document row → derive pilar from slot.
 *   2. Flip analysis_status='analyzing'.
 *   3. Download file from `core-documents` bucket.
 *   4. Build Anthropic content block based on mime:
 *        - PDF → document block (base64)
 *        - image → image block (base64)
 *        - xlsx/xls → SheetJS → plain-text representation
 *   5. Call Sonnet 4.6 with buildScorePilarSchema(slot.pilar) as tool.
 *   6. Persist subcriterio_scores rows with respondent_kind='document'.
 *   7. Mirror findings into onboarding_documents.analysis_findings.
 *   8. Chain core-compute-matriz so matriz updates.
 *
 * Failures: analysis_status='failed' + Sentry capture. No retry loop —
 * consultor re-approves to retry.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import * as XLSX from "https://esm.sh/xlsx@0.18.5";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/parse-ai-json.ts";
import { buildScorePilarSchema } from "../_shared/core-score-pilar-schema.ts";
import {
  AGENT_PROMPT_BY_PILAR,
  type SubcriterioPilar,
} from "../_shared/core-consultores/index.ts";
import {
  ONBOARDING_SLOT_LOOKUP,
  type CorePilar,
} from "../_shared/core-onboarding-slots.ts";
import {
  buildContentBlock,
  downloadStorageFile,
} from "../_shared/file-helpers.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "core-analyze-document";
const log = createLogger(FN);
const MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 12000;
const STORAGE_BUCKET = "core-documents";

interface DocumentRow {
  id: string;
  engagement_id: string;
  cycle_id: string | null;
  slot: string;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  analysis_status: string;
}

interface CycleRow {
  id: string;
  engagement_id: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Convert a downloaded file to Markdown via the external markitdown-service
 * (services/markitdown). Returns null on ANY miss — service URL unset, HTTP
 * error, network failure, or empty output — so the caller transparently falls
 * back to the base64→vision path. Never throws.
 */
async function convertWithMarkitdown(
  file: { bytes: Uint8Array; mimeType: string },
  filename: string,
): Promise<string | null> {
  const url = Deno.env.get("MARKITDOWN_SERVICE_URL");
  if (!url) return null;
  const secret = Deno.env.get("MARKITDOWN_SERVICE_SECRET");
  try {
    const form = new FormData();
    form.append(
      "file",
      new Blob([file.bytes], { type: file.mimeType }),
      filename,
    );
    const resp = await fetch(`${url.replace(/\/$/, "")}/convert`, {
      method: "POST",
      headers: secret ? { "X-MarkItDown-Secret": secret } : undefined,
      body: form,
    });
    if (!resp.ok) {
      log.warn("markitdown_http_error", { status: resp.status });
      return null;
    }
    const data = (await resp.json().catch(() => ({}))) as { markdown?: string };
    const md = (data.markdown ?? "").trim();
    return md.length > 0 ? md : null;
  } catch (err) {
    log.warn("markitdown_fetch_failed", { error: String(err) });
    return null;
  }
}

async function isAuthorized(authHeader: string | null): Promise<boolean> {
  if (!authHeader?.startsWith("Bearer ")) return false;
  const token = authHeader.replace("Bearer ", "");

  // Server-to-server triggers (cron, outras edge functions)
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (token === serviceRoleKey) return true;
  const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
  if (cronSecret && token === cronSecret) return true;

  // Staff clicando "Aprovar/Re-analisar" do frontend: valida JWT do user
  // via supabase.auth.getUser(). Se for um usuário autenticado, libera —
  // a regra de negócio (só staff aprovando) é enforçada pelo RLS de
  // core.onboarding_documents na hora do UPDATE que precede o invoke.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user }, error } = await supabase.auth.getUser();
  return !error && !!user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();
  let documentId: string | undefined;
  let admin: ReturnType<typeof createClient> | null = null;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!(await isAuthorized(authHeader))) return json({ error: "Unauthorized" }, 401);

    const body = (await req.json().catch(() => ({}))) as {
      document_id?: string;
      reader?: string;
    };
    documentId = body.document_id;
    if (!documentId) return json({ error: "document_id is required" }, 400);
    // Per-document reader choice. "vision" (default) = base64→Claude vision;
    // "markitdown" = convert to Markdown text via the markitdown-service.
    const reader = body.reader === "markitdown" ? "markitdown" : "vision";

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      log.error("missing_anthropic_api_key");
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // 1. Load document + verify state.
    const { data: doc, error: docErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("id, engagement_id, cycle_id, slot, file_path, file_name, mime_type, analysis_status")
      .eq("id", documentId)
      .single<DocumentRow>();
    if (docErr || !doc) {
      log.error("document_not_found", { documentId, error: docErr?.message });
      return json({ error: "Documento não encontrado" }, 404);
    }

    const slot = ONBOARDING_SLOT_LOOKUP[doc.slot];
    if (!slot) {
      log.error("unknown_slot", { documentId, slot: doc.slot });
      return json({ error: `Slot desconhecido: ${doc.slot}` }, 400);
    }
    const pilar = slot.pilar as SubcriterioPilar & CorePilar;

    // Resolve cycle_id — older uploads may have null cycle_id, infer
    // from the engagement's active cycle in that case.
    let cycleId = doc.cycle_id;
    if (!cycleId) {
      const { data: cycle } = await admin
        .schema("core")
        .from("cycles")
        .select("id, engagement_id")
        .eq("engagement_id", doc.engagement_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<CycleRow>();
      cycleId = cycle?.id ?? null;
    }
    if (!cycleId) {
      log.error("no_cycle_for_document", { documentId, engagementId: doc.engagement_id });
      return json({ error: "Sem ciclo ativo para este documento" }, 400);
    }

    // 2. Flip status to 'analyzing'.
    await admin
      .schema("core")
      .from("onboarding_documents")
      .update({ analysis_status: "analyzing" })
      .eq("id", documentId);

    // 3. Download file.
    const file = await downloadStorageFile(admin, {
      bucket: STORAGE_BUCKET,
      path: doc.file_path,
      mimeTypeHint: doc.mime_type,
      filename: doc.file_name,
    });

    // 4. Build content block. Reader choice is per-document: "markitdown"
    // routes the file through the external markitdown-service (→ Markdown
    // text); "vision" (default) sends base64 to Claude. A MarkItDown miss
    // (service unset/down/empty) falls back to the vision path below, so
    // analysis never hard-fails on it.
    const userContent: Array<Record<string, unknown>> = [];
    const markdownText =
      reader === "markitdown"
        ? await convertWithMarkitdown(file, doc.file_name)
        : null;
    if (markdownText) {
      userContent.push({
        type: "text",
        text:
          `Documento "${doc.file_name}" convertido para Markdown (via MarkItDown):\n\n` +
          markdownText.slice(0, 200_000),
      });
      log.info("reader_markitdown", { documentId, chars: markdownText.length });
    } else {
      if (reader === "markitdown") {
        log.warn("markitdown_fallback_vision", { documentId });
      }
      const block = buildContentBlock(file);
      if (block) {
      userContent.push(block);
    } else if (file.mimeType.includes("spreadsheet") || file.mimeType.includes("excel") || /\.xlsx?$/i.test(doc.file_name)) {
      // SheetJS path: parse workbook → CSV-ish text representation.
      try {
        const wb = XLSX.read(file.bytes, { type: "array" });
        const sheetsText = wb.SheetNames.map((name) => {
          const csv = XLSX.utils.sheet_to_csv(wb.Sheets[name]);
          return `## Sheet: ${name}\n${csv}`;
        }).join("\n\n");
        userContent.push({
          type: "text",
          text: `Planilha "${doc.file_name}" (extraída via SheetJS, formato CSV por aba):\n\n${sheetsText.slice(0, 100_000)}`,
        });
      } catch (xlsxErr) {
        log.warn("xlsx_parse_failed", { documentId, error: String(xlsxErr) });
        await admin
          .schema("core")
          .from("onboarding_documents")
          .update({
            analysis_status: "skipped",
            rejected_reason: `Não foi possível ler a planilha: ${String(xlsxErr).slice(0, 200)}`,
          })
          .eq("id", documentId);
        return json({
          skipped: true,
          reason: "Excel parse failed — re-upload como PDF",
          document_id: documentId,
        });
      }
    } else {
      log.warn("unsupported_mime", { documentId, mime: file.mimeType });
      await admin
        .schema("core")
        .from("onboarding_documents")
        .update({
          analysis_status: "skipped",
          rejected_reason: `Formato não suportado: ${file.mimeType}. Re-envie como PDF, imagem ou planilha Excel.`,
        })
        .eq("id", documentId);
      return json({
        skipped: true,
        reason: `Unsupported mime ${file.mimeType}`,
        document_id: documentId,
      });
      }
    }

    // Context line for the agent.
    userContent.push({
      type: "text",
      text:
        `Documento entregue pelo dono: "${slot.label}" (slot=${slot.id}, pilar=${pilar}).\n` +
        `Analise o conteúdo acima e atribua notas 1-5 por subcritério deste pilar, ` +
        `com base no que o documento REVELA — não no que ele PROMETE.`,
    });

    // 5. Build tool schema + call.
    const zodSchema = buildScorePilarSchema(pilar);
    // deno-lint-ignore no-explicit-any
    const inputSchema = zodToJsonSchema(zodSchema as any, {
      name: "DocScoreInput",
      $refStrategy: "none",
    });
    const resolvedInputSchema =
      (inputSchema as { definitions?: Record<string, unknown> }).definitions
        ?.DocScoreInput ?? inputSchema;

    const agentBasePrompt = AGENT_PROMPT_BY_PILAR[pilar];
    const systemPrompt = [
      agentBasePrompt,
      "",
      "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
      "TAREFA — Análise de evidência documental",
      "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
      "",
      `Você está analisando UM documento entregue pelo dono. O documento foi enviado como evidência do pilar **${pilar}**.`,
      "",
      "Regras (CORE_Ref_Calculo §B3-B5):",
      "  • Vale o que o documento REVELA — não o que ele declara nem o que parece prometer.",
      "  • Em conflito entre narrativa e dado, o DADO MANDA (§B4: dado tem precedência sobre narrativa).",
      "  • Use a escala 1-5 do §A1: 1=Crítico (inexistente), 2=Baixo, 3=Médio, 4=Bom, 5=Alta performance.",
      "  • Confidence='low' quando o documento é genérico/incompleto; 'medium' quando há dados claros mas sem comparativos; 'high' quando há dados + comparativos + responsável + período recente.",
      "  • Se um subcritério não pode ser avaliado pelo documento (e.g. um DRE não fala sobre 'lideranca'), OMITA a entrada — não force uma nota.",
      "",
      "Chame a tool `submit_doc_scores` com o array de notas. O schema enumera exatamente os 5 subcritérios válidos deste pilar.",
    ].join("\n");

    interface AgentScore {
      subcriterio: string;
      respondent_kind: "dono" | "leader";
      respondent_id: string | null;
      nota: number;
      rationale: string;
      confidence: "high" | "medium" | "low";
    }

    const aiResult = await callAnthropicTool<{ scores: AgentScore[] }>({
      apiKey,
      model: MODEL,
      system: comRegrasDeEstilo(systemPrompt),
      messages: [{ role: "user", content: "(payload do documento em blocos abaixo)" }],
      extraUserContent: userContent,
      tool: {
        name: "submit_doc_scores",
        description:
          "Submete notas 1-5 por subcritério extraídas DO documento. O schema enumera os subcritérios válidos para este pilar; respondent_kind/respondent_id são preenchidos no servidor.",
        input_schema: resolvedInputSchema as Record<string, unknown>,
      },
      maxTokens: MAX_TOKENS,
      timeoutMs: 55_000,
    });

    if (!aiResult.ok) {
      log.error("ai_call_failed", { documentId, error: aiResult.error, detail: aiResult.detail });
      await admin
        .schema("core")
        .from("onboarding_documents")
        .update({ analysis_status: "failed" })
        .eq("id", documentId);
      return json(
        { error: aiResult.error === "AI_PROVIDER" ? "Falha ao chamar a IA." : "IA respondeu em formato inválido." },
        502,
      );
    }

    const parsed = aiResult.parsed;
    if (!parsed?.scores || !Array.isArray(parsed.scores) || parsed.scores.length === 0) {
      log.warn("agent_returned_no_scores", { documentId });
      await admin
        .schema("core")
        .from("onboarding_documents")
        .update({
          analysis_status: "analyzed",
          analyzed_at: new Date().toISOString(),
          analysis_findings: { scores: [], note: "Agente não extraiu notas deste documento." },
        })
        .eq("id", documentId);
      return json({ ok: true, document_id: documentId, persisted: 0, note: "no scores" });
    }

    // 6. Persist scores. respondent_kind='document', respondent_id=document.id.
    const rows = parsed.scores.map((s) => ({
      cycle_id: cycleId!,
      pilar,
      subcriterio: s.subcriterio,
      respondent_kind: "document" as const,
      respondent_id: documentId!,
      nota: s.nota,
      rationale: s.rationale?.trim() || null,
      confidence: s.confidence,
      scored_by_model: MODEL,
    }));
    const { error: upsertErr } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .upsert(rows, {
        onConflict: "cycle_id,pilar,subcriterio,respondent_kind,respondent_id",
      });
    if (upsertErr) {
      log.error("upsert_failed", { documentId, error: String(upsertErr) });
      await admin
        .schema("core")
        .from("onboarding_documents")
        .update({ analysis_status: "failed" })
        .eq("id", documentId);
      return json({ error: "Persistence failed", detail: String(upsertErr) }, 500);
    }

    // 7. Mirror findings + flip status.
    await admin
      .schema("core")
      .from("onboarding_documents")
      .update({
        analysis_status: "analyzed",
        analyzed_at: new Date().toISOString(),
        analysis_findings: { scores: parsed.scores, pilar, slot: slot.id, model: MODEL },
      })
      .eq("id", documentId);

    log.info("analyzed", {
      documentId,
      pilar,
      slot: slot.id,
      persisted: rows.length,
      durationMs: performance.now() - t0,
    });

    // 8. Chain compute-matriz so the matriz row picks up the new evidence.
    kickComputeMatriz(cycleId!);

    return json({
      ok: true,
      document_id: documentId,
      pilar,
      persisted: rows.length,
      scores: parsed.scores,
    });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(err), documentId, durationMs: performance.now() - t0 });
    if (admin && documentId) {
      try {
        await admin
          .schema("core")
          .from("onboarding_documents")
          .update({ analysis_status: "failed" })
          .eq("id", documentId);
      } catch {
        // best-effort
      }
    }
    await flush();
    return json({ error: "Erro interno na análise. Tente novamente." }, 500);
  }
});

/** Fire-and-forget: kick core-compute-matriz so the matriz aggregates
 * the new document evidence immediately. Failures here are logged but
 * don't block the analyze response. */
function kickComputeMatriz(cycleId: string): void {
  const url = `${Deno.env.get("SUPABASE_URL")!}/functions/v1/core-compute-matriz`;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const task = fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ cycle_id: cycleId }),
  })
    .then(async (resp) => {
      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        log.warn("auto_compute_non_2xx", { cycleId, status: resp.status, body: body.slice(0, 300) });
      } else {
        log.info("auto_compute_fired", { cycleId });
      }
    })
    .catch((err) => {
      log.warn("auto_compute_invoke_failed", {
        cycleId,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(task);
}
