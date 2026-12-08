/**
 * core-extract-interview
 *
 * Reads `core.meetings.transcript`, asks Claude to fill the structured
 * `extraction` JSONB against the roteiro contract, and persists the
 * result. Status flips pending → processing → ready (or failed).
 *
 * Migrated to Anthropic tool calling — the model is forced into a
 * single tool call whose input matches a Zod-derived JSON Schema. The
 * old `sanitizeExtraction` is gone: invented block_ids / question_ids /
 * subcritérios are now impossible by construction.
 *
 * A extração roda em BACKGROUND (`EdgeRuntime.waitUntil`): a resposta sai
 * assim que a corrida é aceita e o trabalho segue depois dela. Antes rodava
 * dentro do request e o gateway cortava em ~150s (504 em prod com transcripts
 * longos), matando o worker antes do `catch` que gravaria `failed` — a linha
 * ficava `processing` para sempre e nenhum retry a pegava de volta.
 *
 * Payload: { meeting_id: string, force?: boolean }
 * Returns: 202 { success, extraction_status: 'processing', queued: true }
 *          | { success, extraction_status: 'processing', skipped: 'already_running' }
 *          | { error }
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { zodToJsonSchema } from "https://esm.sh/zod-to-json-schema@3.25.2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/parse-ai-json.ts";
import {
  buildExtractionSchema,
  type LeaderCargo,
} from "../_shared/core-extraction-schema.ts";
import { isExtractionRunning } from "../_shared/core-extraction-status.ts";
import {
  buildSystemPrompt,
  DONO_ROTEIRO,
  LIDER_ROTEIRO,
  type Kind,
} from "./prompts.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "core-extract-interview";
const log = createLogger(FN);
// Haiku 4.5 — extraction is pattern-matching + summarization gated by the
// Zod tool schema, not a reasoning-heavy task. Sonnet 4.6 estava levando
// >120s com transcripts longos + schema complexo (10 blocos × 10 perguntas).
// Haiku completa em ~30-40s com qualidade equivalente pra esse shape.
const MODEL = "claude-haiku-4-5-20251001";
// Worst case (dono, all 10 blocks filled): ~10 blocks × ~10 questions ×
// (answer + 2 subcritério excerpts) + summary ≈ 12-15k tokens. Com o
// schema strict TODAS as respostas são obrigatórias (81 no dono), então o
// piso subiu — 24k dá folga. We pay per token produced, not per max — the
// cap is just a safety ceiling.
const MAX_TOKENS = 24000;

/**
 * Orçamento total das chamadas de IA, em ms.
 *
 * A extração roda como background task (`EdgeRuntime.waitUntil`), que sobrevive
 * à resposta mas ainda morre no teto de wall-clock do edge runtime (400s).
 * Estourar esse teto é o que travava a linha em `processing` para sempre — o
 * worker é morto sem passar pelo `catch`. 340s deixa ~60s de folga pro resto
 * (leituras, persistência, o disparo do score).
 */
const AI_BUDGET_MS = 340_000;
/** Teto da passada 1. Transcripts de reuniões de 2h+ chegam perto disso. */
const PASS1_TIMEOUT_MS = 200_000;
/** Teto da passada 2 (retry strict do que faltou), limitado pelo que sobrou. */
const PASS2_MAX_TIMEOUT_MS = 120_000;
/** Abaixo disto não vale começar a passada 2 — persistimos a passada 1. */
const PASS2_MIN_TIMEOUT_MS = 40_000;

interface MeetingRow {
  id: string;
  cycle_id: string;
  kind: string;
  pilar: string | null;
  transcript: string | null;
  leader_contact_id: string | null;
  extraction_status: string | null;
  extraction_started_at: string | null;
}

interface LeaderContactRow {
  id: string;
  cargo: string | null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  let meetingId: string | undefined;
  let adminClient: ReturnType<typeof createClient> | null = null;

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
    }

    const body = await req.json();
    meetingId = body.meeting_id;
    if (!meetingId) return json({ error: "meeting_id is required" }, 400);
    // Atropela a guarda de corrida em andamento. Só pra reparo manual — o
    // custo é duas extrações escrevendo na mesma linha.
    const force = body.force === true;

    adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: meeting, error: meetingErr } = await adminClient
      .schema("core")
      .from("meetings")
      .select(
        "id, cycle_id, kind, pilar, transcript, leader_contact_id, extraction_status, extraction_started_at",
      )
      .eq("id", meetingId)
      .single<MeetingRow>();

    if (meetingErr || !meeting) {
      log.error("meeting_not_found", { meetingId, error: meetingErr?.message });
      return json({ error: "Reunião não encontrada" }, 404);
    }
    if (!meeting.transcript || !meeting.transcript.trim()) {
      return json({ error: "Reunião sem transcript ainda" }, 400);
    }
    if (meeting.kind !== "entrevista_dono" && meeting.kind !== "entrevista_lider") {
      return json(
        { error: `Roteiro não suportado para kind=${meeting.kind}` },
        400,
      );
    }

    const kind = meeting.kind as Kind;
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      log.error("missing_anthropic_api_key");
      return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    }

    // Resolve os cargos do líder (TEXT[] depois da migration
    // 20260524000000 — um líder pode cobrir múltiplos pilares). O schema
    // de extração inclui blocos universais + blocos de cada área coberta.
    let leaderCargos: LeaderCargo[] = [];
    if (kind === "entrevista_lider" && meeting.leader_contact_id) {
      const { data: lc } = await adminClient
        .schema("core")
        .from("leader_contacts")
        .select("id, cargo")
        .eq("id", meeting.leader_contact_id)
        .single<LeaderContactRow>();
      const rawList = Array.isArray(lc?.cargo)
        ? lc!.cargo as unknown[]
        : (typeof lc?.cargo === "string" ? [lc!.cargo as unknown] : []);
      const valid: LeaderCargo[] = [];
      for (const raw of rawList) {
        if (typeof raw !== "string") continue;
        const norm = raw.trim().toLowerCase();
        if (
          norm === "receita" || norm === "operacao" ||
          norm === "financeiro" || norm === "pessoas" ||
          norm === "gestao"
        ) {
          if (!valid.includes(norm as LeaderCargo)) {
            valid.push(norm as LeaderCargo);
          }
        }
      }
      leaderCargos = valid;
      if (leaderCargos.length === 0) {
        log.warn("lider_meeting_missing_cargo", { meetingId, leader_contact_id: meeting.leader_contact_id });
      }
    }

    // Já tem uma extração viva rodando nessa reunião? Não dispara outra —
    // duas corridas gravando na mesma linha se sobrescrevem. A guarda é por
    // TEMPO (`extraction_started_at`), não pelo status puro: um `processing`
    // velho é corrida morta, e travar nele era exatamente o bug — ninguém
    // recuperava a linha nunca mais.
    if (
      !force &&
      isExtractionRunning(meeting.extraction_status, meeting.extraction_started_at)
    ) {
      log.info("already_running", {
        meetingId,
        startedAt: meeting.extraction_started_at,
      });
      return json({
        success: true,
        extraction_status: "processing",
        skipped: "already_running",
      });
    }

    // Flip status to processing so the UI can reflect "rodando". O
    // `extraction_started_at` é o que permite distinguir depois "rodando" de
    // "morreu no meio" — sem ele, worker morto = linha travada pra sempre.
    const { error: flipErr } = await adminClient
      .schema("core")
      .from("meetings")
      .update({
        extraction_status: "processing",
        extraction_started_at: new Date().toISOString(),
      })
      .eq("id", meetingId);
    if (flipErr) {
      // Não aborta: a extração em si não depende do flag. Vale o log alto
      // porque sem o carimbo a linha volta a depender do fallback de stale.
      log.warn("flip_processing_failed", { meetingId, error: flipErr.message });
    }

    // Daqui pra baixo roda DEPOIS da resposta, via `EdgeRuntime.waitUntil`.
    // Antes rodava dentro do request e o gateway cortava em ~150s (504
    // observado em prod), matando o worker antes do `catch` que gravaria
    // `failed`. Como background task, a corrida sobrevive à resposta e tem o
    // wall-clock inteiro; ninguém do outro lado espera — o poller invoca
    // fire-and-forget e a UI acompanha pelo `extraction_status`.
    const runExtraction = async (): Promise<
      { ok: true; blocks: unknown; summary: unknown } | { ok: false; error: string }
    > => {
      const admin = adminClient!;
      const mId = meetingId!;
      try {
        // Build the Zod schema for this exact (kind, cargo) → derive the
        // JSON Schema for the Anthropic tool. The result of the call is
        // already guaranteed to fit; no sanitizer needed.
        const roteiro = kind === "entrevista_dono" ? DONO_ROTEIRO : LIDER_ROTEIRO;
        const zodSchema = buildExtractionSchema(roteiro, { cargos: leaderCargos });
        // zodToJsonSchema's expected ZodEffects type from esm.sh isn't a
        // perfect match for our local zod — cast to bypass the versioning
        // mismatch (runtime is fine).
        // deno-lint-ignore no-explicit-any
        const inputSchema = zodToJsonSchema(zodSchema as any, {
          name: "ExtractionInput",
          $refStrategy: "none",
        });
        // zodToJsonSchema wraps the schema in { $ref, definitions } when name is set
        // — Anthropic wants the schema directly. Unwrap.
        const resolvedInputSchema =
          (inputSchema as { definitions?: Record<string, unknown> }).definitions
            ?.ExtractionInput ?? inputSchema;

        const system = comRegrasDeEstilo(buildSystemPrompt(kind));
        const result = await callAnthropicTool<unknown>({
          apiKey,
          model: MODEL,
          system,
          messages: [
            {
              role: "user",
              content: [
                "Transcript da entrevista a seguir (texto bruto da transcrição). ",
                kind === "entrevista_lider" && leaderCargos.length > 0
                  ? `Cargos do líder: ${leaderCargos.join(", ")}. Use os blocos das áreas correspondentes + os blocos universais.\n`
                  : "",
                meeting.pilar ? `Pilar do entrevistado: ${meeting.pilar}\n` : "",
                "\n---\n",
                meeting.transcript,
                "\n---\n",
                "\nChame a tool `submit_extraction` com a estrutura preenchida.",
              ].join(""),
            },
          ],
          tool: {
            name: "submit_extraction",
            description:
              "Submete a extração estruturada da entrevista CORE: respostas por pergunta + evidência por subcritério + resumo. O schema enumera exatamente os blocos, perguntas e subcritérios válidos.",
            input_schema: resolvedInputSchema as Record<string, unknown>,
            // SEM strict na passada completa: o schema inteiro (10 blocos ×
            // ~81 perguntas + evidências) estoura os limites de compilação de
            // gramática da API (24 opcionais / 16 unions / tamanho total). A
            // garantia de completude vem da passada 2 logo abaixo, que roda
            // strict só no subconjunto que faltou.
          },
          maxTokens: MAX_TOKENS,
          // Transcripts de reuniões de 2h+ chegam perto desse teto (os 120s
          // originais davam 502 com ~2.5h de entrevista). O que sobrar do
          // AI_BUDGET_MS depois desta passada é o que a passada 2 pode usar.
          timeoutMs: PASS1_TIMEOUT_MS,
        });

        if (!result.ok) {
          log.error("ai_call_failed", {
            meetingId: mId,
            error: result.error,
            detail: result.detail,
          });
          await admin
            .schema("core")
            .from("meetings")
            .update({ extraction_status: "failed" })
            .eq("id", mId);
          return {
            ok: false,
            error:
              result.error === "AI_PROVIDER"
                ? "Falha ao chamar a IA. Tente novamente em alguns segundos."
                : "A IA respondeu em formato inválido. Tente novamente.",
          };
        }

        // Limpa os "vazios" ("" / null / objetos vazios) antes de qualquer
        // coisa — o shape persistido mantém só chaves com conteúdo real.
        // deno-lint-ignore no-explicit-any
        type BlockOut = Record<string, any>;
        const extraction = stripNulls(result.parsed) as {
          blocks?: Record<string, BlockOut>;
          summary?: Record<string, unknown>;
        };

        // ── Passada 2: completude garantida ──────────────────────────────
        // Sem strict o modelo pode omitir perguntas/blocos (era o bug: Haiku
        // trata `required` como sugestão). Detecta o que faltou e roda UMA
        // chamada extra com strict:true APENAS no subconjunto faltante — o
        // schema pequeno compila e a decodificação restrita força a resposta.
        const blocksOut: Record<string, BlockOut> = extraction.blocks ?? {};
        const missingByBlock: Record<string, string[]> = {};
        for (const b of roteiro.blocks) {
          const answers = (blocksOut[b.id]?.answers ?? {}) as Record<string, unknown>;
          const missing = b.questions
            .filter((q) => {
              const v = answers[q.id];
              return typeof v !== "string" || v.trim() === "";
            })
            .map((q) => q.id);
          if (missing.length > 0) missingByBlock[b.id] = missing;
        }
        const summaryOut = extraction.summary ?? {};
        const needSummary = roteiro.summaryKeys.some((k) => summaryOut[k] === undefined);
        const missingCount = Object.values(missingByBlock).reduce((a, m) => a + m.length, 0);

        // Quanto sobrou do orçamento pra passada 2. Sem esse corte as duas
        // passadas somadas passam do wall-clock e o worker morre com a passada 1
        // já pronta na memória e nada persistido — o pior dos dois mundos.
        const pass2Budget = Math.min(
          PASS2_MAX_TIMEOUT_MS,
          AI_BUDGET_MS - (performance.now() - t0),
        );

        if ((missingCount > 0 || needSummary) && pass2Budget < PASS2_MIN_TIMEOUT_MS) {
          log.warn("extraction_gap_retry_skipped_no_budget", {
            meetingId: mId,
            missingCount,
            needSummary,
            remainingMs: Math.round(pass2Budget),
          });
        } else if (missingCount > 0 || needSummary) {
          log.warn("extraction_gaps_detected", {
            meetingId: mId,
            missingCount,
            needSummary,
            missingByBlock,
          });
          const retryBlocks = roteiro.blocks
            .filter((b) => missingByBlock[b.id])
            .map((b) => ({
              ...b,
              questions: b.questions.filter((q) => missingByBlock[b.id].includes(q.id)),
            }));
          const retryRoteiro = { ...roteiro, blocks: retryBlocks };
          const retryZod = buildExtractionSchema(retryRoteiro, { includeSummary: needSummary });
          // deno-lint-ignore no-explicit-any
          const retryJson = zodToJsonSchema(retryZod as any, {
            name: "ExtractionInput",
            $refStrategy: "none",
          });
          const retrySchema =
            (retryJson as { definitions?: Record<string, unknown> }).definitions
              ?.ExtractionInput ?? retryJson;
          const missingList = retryBlocks
            .map((b) => `- ${b.title}: ${b.questions.map((q) => q.text).join(" | ")}`)
            .join("\n");
          const retry = await callAnthropicTool<unknown>({
            apiKey,
            model: MODEL,
            system,
            messages: [
              {
                role: "user",
                content: [
                  "Transcript da entrevista a seguir.\n---\n",
                  meeting.transcript,
                  "\n---\n\nNa primeira extração, as perguntas abaixo ficaram SEM resposta. ",
                  "Varra o transcript inteiro procurando cada uma pelo SENTIDO (a entrevistadora parafraseia as perguntas) e responda todas",
                  needSummary ? ", incluindo o resumo (`summary`)" : "",
                  ". Use 'não abordado na entrevista' apenas se o tema realmente não apareceu.\n\n",
                  missingList,
                  "\n\nChame a tool `submit_extraction` com tudo preenchido.",
                ].join(""),
              },
            ],
            tool: {
              name: "submit_extraction",
              description: "Preenche as perguntas faltantes da extração CORE.",
              input_schema: retrySchema as Record<string, unknown>,
              strict: true,
            },
            maxTokens: MAX_TOKENS,
            timeoutMs: pass2Budget,
          });
          if (retry.ok) {
            const patch = stripNulls(retry.parsed) as {
              blocks?: Record<string, BlockOut>;
              summary?: Record<string, unknown>;
            };
            for (const [bid, pb] of Object.entries(patch.blocks ?? {})) {
              const target = (blocksOut[bid] ??= {});
              target.answers = { ...(target.answers ?? {}), ...(pb.answers ?? {}) };
              if (pb.subcriterio_assignments) {
                target.subcriterio_assignments = {
                  ...(target.subcriterio_assignments ?? {}),
                  ...pb.subcriterio_assignments,
                };
              }
              if (pb.notes && !target.notes) target.notes = pb.notes;
              if (
                Array.isArray(pb.inconsistencies) && pb.inconsistencies.length > 0 &&
                !target.inconsistencies
              ) {
                target.inconsistencies = pb.inconsistencies;
              }
            }
            extraction.blocks = blocksOut;
            if (needSummary && patch.summary) {
              extraction.summary = { ...summaryOut, ...patch.summary };
            }
            log.info("extraction_gaps_filled", { meetingId: mId, missingCount, needSummary });
          } else {
            // Persistimos a passada 1 mesmo assim — parcial é melhor que failed.
            log.warn("extraction_gap_retry_failed", {
              meetingId: mId,
              error: retry.error,
              detail: retry.detail?.slice(0, 300),
            });
          }
        }

        await admin
          .schema("core")
          .from("meetings")
          .update({
            extraction,
            extraction_status: "ready",
            extracted_at: new Date().toISOString(),
          })
          .eq("id", mId);

        log.info("success", {
          meetingId: mId,
          kind,
          cargos: leaderCargos,
          durationMs: performance.now() - t0,
          blockCount: Object.keys((extraction.blocks as Record<string, unknown>) ?? {}).length,
        });

        // Chain: now that the extraction landed, fire the scoring run for
        // every non-paused pilar followed by compute-matriz. Background tasks
        // — extraction returns immediately; scoring/compute self-heal as new
        // extractions arrive (idempotent upserts on core.subcriterio_scores).
        kickAutoScoreAndCompute(meeting.cycle_id);

        return { ok: true, blocks: extraction.blocks, summary: extraction.summary };
      } catch (err) {
        // Falha DENTRO da background task. A resposta já foi embora, então o
        // único jeito de contar é o status: `failed` devolve a linha pro retry
        // do poller e traz o botão de volta na UI.
        captureError(err, { fn: FN, operation: "background_extraction" });
        log.error("background_unhandled", {
          error: String(err),
          meetingId: mId,
          durationMs: performance.now() - t0,
        });
        try {
          await admin
            .schema("core")
            .from("meetings")
            .update({ extraction_status: "failed" })
            .eq("id", mId);
        } catch {
          // best-effort — sobra a detecção por stale.
        }
        await flush();
        return { ok: false, error: "Erro interno na extração." };
      }
    };

    const task = runExtraction();
    const runtime = (globalThis as {
      EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void };
    }).EdgeRuntime;

    if (runtime?.waitUntil) {
      runtime.waitUntil(task);
      // 202: aceita e roda em background. Quem chama (poller, botão da UI)
      // acompanha o desfecho pelo `extraction_status` da reunião.
      return json(
        { success: true, extraction_status: "processing", queued: true },
        202,
      );
    }

    // Sem EdgeRuntime (dev local / teste): roda inline e devolve o desfecho
    // real. Aqui não existe gateway pra cortar em 150s.
    const outcome = await task;
    return outcome.ok
      ? json({
        success: true,
        extraction_status: "ready",
        blocks: outcome.blocks,
        summary: outcome.summary,
      })
      : json({ error: outcome.error }, 502);
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", {
      error: String(err),
      meetingId,
      durationMs: performance.now() - t0,
    });
    if (adminClient && meetingId) {
      try {
        await adminClient
          .schema("core")
          .from("meetings")
          .update({ extraction_status: "failed" })
          .eq("id", meetingId);
      } catch {
        // best-effort
      }
    }
    await flush();
    return json({ error: "Erro interno na extração. Tente novamente." }, 500);
  }
});

/** Fire-and-forget: invoke core-score-pilar for every pilar in parallel,
 * then core-compute-matriz once they settle. All background — extraction's
 * response has already gone out. Failures are logged; each call is
 * idempotent so re-firing on the next extraction is the recovery path.
 *
 * Receita is paused at the agent level (AGENT_STATUS.receita='paused')
 * and its score-pilar call returns { skipped: true } cleanly — we still
 * fire it for symmetry and to surface the skip in logs.
 *
 * The matriz compute doesn't take filtro/impacto/viabilidade/sustentação
 * here — those are staff-supplied judgment inputs that arrive via a
 * separate form. Without them, the matriz row lands with pilar scores +
 * Índice CORE filled and pilar_principal=null, which is the correct
 * state until the consultor finishes their pass. */
function kickAutoScoreAndCompute(cycleId: string): void {
  const baseUrl = `${Deno.env.get("SUPABASE_URL")!}/functions/v1`;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const PILARES = ["receita", "operacao", "pessoas", "gestao", "financeiro"] as const;

  const chain = (async () => {
    // 1. Fire scoring for every pilar in parallel. Don't bail on individual
    //    failures — Promise.allSettled gives us per-pilar outcomes.
    const scoring = await Promise.allSettled(
      PILARES.map((pilar) =>
        fetch(`${baseUrl}/core-score-pilar`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ cycle_id: cycleId, pilar }),
        }).then(async (resp) => {
          const text = await resp.text().catch(() => "");
          if (!resp.ok) {
            log.warn("auto_score_non_2xx", {
              cycleId,
              pilar,
              status: resp.status,
              body: text.slice(0, 300),
            });
            return { pilar, ok: false, status: resp.status };
          }
          return { pilar, ok: true, body: text.slice(0, 200) };
        }),
      ),
    );
    const summary = scoring.map((s, i) =>
      s.status === "fulfilled"
        ? s.value
        : { pilar: PILARES[i], ok: false, error: String(s.reason) },
    );
    log.info("auto_score_completed", { cycleId, results: summary });

    // 2. After scoring settles, kick core-derive-signals. Ele lê as
    //    entrevistas extraídas, deriva os sinais §A4-§A8 via Claude usando
    //    CORE_REF_CALCULO_PROMPT como referência, e encadeia compute-matriz
    //    com os sinais incluídos. Caso falhe, cai num fallback de chamar
    //    compute-matriz direto (matriz incompleta — sem pilar_principal).
    try {
      const deriveResp = await fetch(`${baseUrl}/core-derive-signals`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ cycle_id: cycleId }),
      });
      if (!deriveResp.ok) {
        const body = await deriveResp.text().catch(() => "");
        log.warn("auto_derive_signals_non_2xx", {
          cycleId,
          status: deriveResp.status,
          body: body.slice(0, 300),
        });
        // Fallback: compute-matriz direto (sem signals, matriz incompleta)
        const computeResp = await fetch(`${baseUrl}/core-compute-matriz`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ cycle_id: cycleId }),
        });
        if (!computeResp.ok) {
          const cb = await computeResp.text().catch(() => "");
          log.warn("auto_compute_fallback_non_2xx", {
            cycleId,
            status: computeResp.status,
            body: cb.slice(0, 300),
          });
        } else {
          log.info("auto_compute_fallback_fired", { cycleId });
        }
      } else {
        log.info("auto_derive_and_compute_fired", { cycleId });
      }
    } catch (err) {
      log.warn("auto_compute_invoke_failed", {
        cycleId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // 3. Kick perfil-ideal generation in parallel with the matriz compute.
    //    Not blocking — fire-and-forget. If the artifact already exists with
    //    status=approved the function returns 409 which is fine (não
    //    sobrescreve trabalho do consultor).
    try {
      const perfilResp = await fetch(`${baseUrl}/core-generate-perfil-ideal`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ cycle_id: cycleId }),
      });
      if (!perfilResp.ok && perfilResp.status !== 409) {
        const body = await perfilResp.text().catch(() => "");
        log.warn("auto_perfil_ideal_non_2xx", {
          cycleId,
          status: perfilResp.status,
          body: body.slice(0, 300),
        });
      } else {
        log.info("auto_perfil_ideal_fired", { cycleId, status: perfilResp.status });
      }
    } catch (err) {
      log.warn("auto_perfil_ideal_invoke_failed", {
        cycleId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  })().catch((err) => {
    // Top-level safety — Promise.allSettled shouldn't reject, but defend.
    log.warn("auto_chain_unhandled", {
      cycleId,
      error: err instanceof Error ? err.message : String(err),
    });
  });

  const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (runtime?.waitUntil) {
    runtime.waitUntil(chain);
  }
}

/** Remove recursivamente os "vazios" que o schema strict obriga o modelo a
 * emitir (string vazia = ausente, null, arrays/objetos que ficaram vazios).
 * O resultado é o mesmo shape que o schema antigo (tudo optional) produzia:
 * só chaves com conteúdo real. As respostas em `answers` nunca somem — o
 * sentinela é "não abordado na entrevista", não "". */
function stripNulls(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== null && !(typeof v === "string" && v.trim() === ""))
      .map(stripNulls);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === null) continue;
      if (typeof v === "string" && v.trim() === "") continue;
      const cleaned = stripNulls(v);
      if (typeof cleaned === "object" && cleaned !== null) {
        const size = Array.isArray(cleaned)
          ? cleaned.length
          : Object.keys(cleaned as Record<string, unknown>).length;
        if (size === 0) continue;
      }
      out[k] = cleaned;
    }
    return out;
  }
  return value;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
