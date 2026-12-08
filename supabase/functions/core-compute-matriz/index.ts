/**
 * core-compute-matriz
 *
 * Phase 5 of the CORE Diagnostic Pipeline. Aggregates the per-respondent
 * subcritério notas (Phase 4 output in `core.subcriterio_scores`) into a
 * single row per cycle on `core.matriz_decisao`: pilar averages, Índice
 * CORE, impacto/viabilidade/sustentação and the final pilar
 * principal/secundário decision per §A2-A9 of CORE_Ref_Calculo.
 *
 * Pure compute (no AI call). Reads & writes are the only side effects.
 *
 * Payload: { cycle_id: string, viabilidade?, sustentacao?, pilarSignals?,
 *            donoOperador?, liderancaReal?, receitaPaused? }
 *
 * The per-pilar signals field is `pilarSignals` (see `interface Body`). It
 * used to be documented here as `signals`, which no caller ever read — an
 * unknown key is silently ignored, so the recompute ran with no impacto and
 * returned `pilar_principal: null` with no error. Keep the name in sync.
 *
 * TWO MODES, decided by whether ANY decision input is present:
 *
 *   full     — at least one of pilarSignals / viabilidade / sustentacao /
 *              donoOperador / liderancaReal supplied. Recomputes and persists
 *              everything, including the decision sections.
 *
 *   partial  — none supplied (e.g. the fire-and-forget kick from
 *              core-score-document / core-analyze-document, which posts only
 *              { cycle_id }). Persists ONLY the score-derived columns:
 *              pilar_scores, indice_core, indice_classificacao,
 *              financeiro_score. The decision sections — impacto_by_pilar,
 *              filtro_financeiro_by_pilar, viabilidade, sustentacao, travado,
 *              corte, pilar_principal, pilar_secundario, warnings — are left
 *              UNTOUCHED.
 *
 * Why partial exists: those sections are derived from the signals the staff
 * captured at decision time, not from `subcriterio_scores`. A recompute
 * triggered by new document evidence has nothing to say about them, and the
 * old behaviour (persist whatever decideMatriz returned, i.e. NULLs) silently
 * erased a completed decision every time a consultant approved a document.
 * The response echoes `partial: true` so callers can tell which ran.
 *
 * Auth: same shape as Phase 4 (env service_role OR shared cron secret).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  aggregateSubcriterio,
  decideMatriz,
  isIndiceWarning,
  SUBCRITERIOS_BY_PILAR,
  type DecideMatrizInput,
  type Pilar,
  type PilarSignal,
  type Subcriterio,
  type SubcriterioPilar,
  type SustentacaoInput,
  type ViabilidadeInput,
} from "../_shared/core-matriz.ts";
import { AGENT_STATUS } from "../_shared/core-consultores/index.ts";

const FN = "core-compute-matriz";
const log = createLogger(FN);

interface Body {
  cycle_id?: string;
  /** Optional override — defaults to AGENT_STATUS.receita === 'paused'. */
  receitaPaused?: boolean;
  viabilidade?: ViabilidadeInput;
  sustentacao?: SustentacaoInput;
  /** Per-pilar impacto/filtro-financeiro signals. Optional. */
  pilarSignals?: Partial<Record<Pilar, PilarSignal>>;
  donoOperador?: boolean;
  liderancaReal?: boolean;
}

interface SubcriterioScoreRow {
  pilar: SubcriterioPilar;
  subcriterio: string;
  respondent_kind: "dono" | "leader" | "document";
  respondent_id: string | null;
  nota: number;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isAuthorized(token: string): boolean {
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (token === serviceRoleKey) return true;
  const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
  if (cronSecret && token === cronSecret) return true;
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();

  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    if (!token || !isAuthorized(token)) return json({ error: "Unauthorized" }, 401);

    const body = (await req.json().catch(() => ({}))) as Body;
    if (!body.cycle_id) return json({ error: "cycle_id is required" }, 400);

    const receitaPaused = body.receitaPaused ?? (AGENT_STATUS.receita === "paused");

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // 1. Load every subcritério_score row for the cycle.
    const { data: rowsRaw, error: scoresErr } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .select("pilar, subcriterio, respondent_kind, respondent_id, nota")
      .eq("cycle_id", body.cycle_id);
    if (scoresErr) {
      log.error("scores_query_failed", { error: String(scoresErr) });
      return json({ error: "Failed to load scores" }, 500);
    }

    const rows = (rowsRaw ?? []) as SubcriterioScoreRow[];

    if (rows.length === 0) {
      log.info("no_scores", { cycle_id: body.cycle_id });
      return json({ skipped: true, reason: "no subcriterio scores", cycle_id: body.cycle_id });
    }

    // 2. Bucket scores per (pilar, subcritério) by respondent_kind.
    //    Documents are kept separate so aggregateSubcriterio can apply
    //    the §B4 "dado manda" rule.
    type Bucket = { dono: number | null; leaders: number[]; documents: number[] };
    const bucketKey = (pilar: SubcriterioPilar, sub: string) => `${pilar}::${sub}`;
    const buckets = new Map<string, Bucket>();

    for (const row of rows) {
      const key = bucketKey(row.pilar, row.subcriterio);
      const cur = buckets.get(key) ?? { dono: null, leaders: [], documents: [] };
      if (row.respondent_kind === "dono") {
        cur.dono = row.nota;
      } else if (row.respondent_kind === "leader") {
        cur.leaders.push(row.nota);
      } else if (row.respondent_kind === "document") {
        cur.documents.push(row.nota);
      }
      buckets.set(key, cur);
    }

    // 2b. Make sure Financeiro pilar gets the §B5 "no docs → low confidence"
    //     flag even for subcritérios that had NO scores at all — seed the
    //     bucket map with empty buckets for every Financeiro subcritério
    //     so aggregateSubcriterio gets called with pilar='financeiro'.
    for (const sub of SUBCRITERIOS_BY_PILAR.financeiro) {
      const k = bucketKey("financeiro", sub);
      if (!buckets.has(k)) {
        buckets.set(k, { dono: null, leaders: [], documents: [] });
      }
    }

    // Flatten to the format core-matriz expects (subcriterio → nota).
    const subcriterioNotas: Partial<Record<Subcriterio, number | null>> = {};
    const financeiroSubcriterioNotas: Partial<Record<Subcriterio, number | null>> = {};
    const aggregateDetails: Record<string, { nota: number | null; confidence: string; reason: string }> = {};

    for (const [key, b] of buckets.entries()) {
      const [pilar, sub] = key.split("::") as [SubcriterioPilar, Subcriterio];
      const agg = aggregateSubcriterio({
        dono: b.dono,
        leaders: b.leaders,
        documents: b.documents,
        pilar,
      });
      aggregateDetails[key] = agg;
      if (pilar === "financeiro") {
        financeiroSubcriterioNotas[sub] = agg.nota;
      } else {
        subcriterioNotas[sub] = agg.nota;
      }
    }

    // 3. Decide.
    //
    // `undefined` (key absent) means "não tenho opinião, preserve o que está
    // gravado" — distinto de um valor explícito. Um caller que queira ZERAR a
    // decisão precisa mandar a seção explicitamente, não omiti-la.
    const decisionInputsSupplied =
      body.pilarSignals !== undefined ||
      body.viabilidade !== undefined ||
      body.sustentacao !== undefined ||
      body.donoOperador !== undefined ||
      body.liderancaReal !== undefined;

    const input: DecideMatrizInput = {
      receitaPaused,
      subcriterioNotas,
      financeiroSubcriterioNotas,
      pilarSignals: body.pilarSignals ?? {},
      viabilidade: body.viabilidade,
      sustentacao: body.sustentacao,
      donoOperador: body.donoOperador,
      liderancaReal: body.liderancaReal,
    };
    const result = decideMatriz(input);

    // 4. Persist (upsert per cycle_id).
    //
    // PostgREST's upsert only writes the columns present in the payload, so
    // omitting the decision keys preserves whatever the row already has —
    // that's what makes the partial mode a no-op for the staff decision.
    // Echoed na resposta: quem encadeia (core-derive-signals) precisa saber
    // QUAL cálculo gerou a decisão pra carimbar a justificativa e, depois, a UI
    // conseguir detectar texto escrito antes da última alteração da matriz.
    const computedAt = new Date().toISOString();

    // Os warnings que descrevem a composição do Índice são score-derived e
    // PRECISAM acompanhar o recompute parcial: sem isso a linha fica
    // auto-contraditória (Índice recalculado + aviso da rodada anterior
    // dizendo que ele foi calculado de outro jeito). Os demais warnings
    // dependem de inputs de decisão que o modo parcial não tem, então esses
    // são preservados como estão.
    let warningsParaGravar = result.warnings;
    if (!decisionInputsSupplied) {
      const { data: stored } = await admin
        .schema("core")
        .from("matriz_decisao")
        .select("warnings")
        .eq("cycle_id", body.cycle_id)
        .maybeSingle();
      const preservados = ((stored?.warnings as string[] | null) ?? []).filter(
        (w) => !isIndiceWarning(w),
      );
      warningsParaGravar = [
        ...result.warnings.filter(isIndiceWarning),
        ...preservados,
      ];
    }

    const scoreDerived = {
      cycle_id: body.cycle_id,
      pilar_scores: result.pilar_scores,
      indice_core: result.indice_core,
      indice_classificacao: result.indice_classificacao,
      financeiro_score: result.financeiro_score,
      warnings: warningsParaGravar,
      computed_at: computedAt,
    };

    const persistRow = decisionInputsSupplied
      ? {
        ...scoreDerived,
        filtro_financeiro_by_pilar: result.filtro_financeiro_by_pilar,
        impacto_by_pilar: result.impacto_by_pilar,
        viabilidade: result.viabilidade,
        sustentacao: result.sustentacao,
        travado: result.travado,
        corte: result.corte,
        pilar_principal: result.pilar_principal,
        pilar_secundario: result.pilar_secundario,
        desempate_por_efeito_dominio: result.desempate_por_efeito_dominio,
      }
      : scoreDerived;

    const { error: upsertErr } = await admin
      .schema("core")
      .from("matriz_decisao")
      .upsert(persistRow, { onConflict: "cycle_id" });
    if (upsertErr) {
      log.error("upsert_failed", { error: String(upsertErr) });
      return json({ error: "Persistence failed", detail: String(upsertErr) }, 500);
    }

    log.info("matriz_computed", {
      cycle_id: body.cycle_id,
      mode: decisionInputsSupplied ? "full" : "partial",
      indice_core: result.indice_core,
      // No modo partial estes dois saem do decideMatriz sem sinal nenhum, então
      // NÃO refletem o que ficou gravado — a linha manteve a decisão anterior.
      pilar_principal: decisionInputsSupplied ? result.pilar_principal : "(preservado)",
      travado: decisionInputsSupplied ? result.travado : "(preservado)",
      n_score_rows: rows.length,
      durationMs: performance.now() - t0,
    });

    return json({
      ok: true,
      cycle_id: body.cycle_id,
      partial: !decisionInputsSupplied,
      computed_at: computedAt,
      result,
      aggregateDetails,
    });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Internal error computing matriz" }, 500);
  }
});
