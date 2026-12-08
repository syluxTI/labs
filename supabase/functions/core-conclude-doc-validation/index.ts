/**
 * core-conclude-doc-validation
 *
 * Imersão — "Concluir validação dos documentos" do CONSULTOR. Estampa
 * `core.cycles.imersao_docs_validated_at`, que é o último critério de
 * `core.fase_complete('imersao')` (ver 20260729140000). É o espelho do
 * `core-confirm-imersao-docs`, que é a conclusão do CLIENTE
 * (`imersao_docs_confirmed_at`).
 *
 * Antes desta função a fase virava sozinha na aprovação do último documento.
 * Agora o consultor revisa o conjunto e fecha explicitamente.
 *
 * A checagem é server-side porque o timestamp destrava a fase — um PATCH
 * feito à mão não pode fechar a etapa com documento pendente. Duas condições:
 *
 *   1. Todo arquivo real precisa estar avaliado — aprovado OU reprovado.
 *      Reprovar é uma avaliação concluída: o consultor olhou e decidiu que o
 *      documento não serve como evidência. O cliente não reenvia e o ciclo
 *      segue; o reprovado só não entra na nota. Mesma regra de
 *      `v_docs_validated` no gate. Markers "não possuo" (sem arquivo) não têm
 *      o que avaliar.
 *
 *   2. Toda aprovação precisa de ao menos uma nota. Este é o furo que
 *      20260729120000 teve que limpar na mão: havia 43 documentos aprovados
 *      sem nota nenhuma em prod, e como a nota de documento VENCE a narrativa
 *      por §B4, esses ciclos calcularam a matriz sem a evidência de maior
 *      peso. A UI já obriga a nota antes de aprovar; aqui a regra também
 *      existe no servidor, para dado antigo não escapar.
 *
 * Body: { engagement_id: string }
 * Auth: JWT de staff interno (is_internal_staff) — quem valida é o consultor,
 *       não o cliente. Difere de core-confirm-imersao-docs de propósito.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { ONBOARDING_SLOT_LOOKUP } from "../_shared/core-onboarding-slots.ts";

const FN = "core-conclude-doc-validation";
const log = createLogger(FN);

interface DocRow {
  id: string;
  slot: string;
  file_name: string | null;
  file_path: string | null;
  analysis_status: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Rótulo humano do slot para as mensagens de erro. */
function slotLabel(slot: string): string {
  return ONBOARDING_SLOT_LOOKUP[slot]?.label ?? slot;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();
  let engagementId: string | undefined;

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) return json({ error: "Invalid token" }, 401);
    const { data: isStaff } = await admin.rpc("is_internal_staff", {
      _user_id: userRes.user.id,
    });
    if (isStaff !== true) {
      return json({ error: "Apenas o time interno pode concluir a validação." }, 403);
    }

    const body = (await req.json().catch(() => ({}))) as { engagement_id?: string };
    engagementId = body.engagement_id;
    if (!engagementId) return json({ error: "engagement_id é obrigatório." }, 400);

    const { data: cycle, error: cycleErr } = await admin
      .schema("core")
      .from("cycles")
      .select("id, imersao_docs_validated_at")
      .eq("engagement_id", engagementId)
      .eq("status", "active")
      .maybeSingle<{ id: string; imersao_docs_validated_at: string | null }>();
    if (cycleErr) return json({ error: cycleErr.message }, 500);
    if (!cycle) return json({ error: "Ciclo ativo não encontrado." }, 409);

    if (cycle.imersao_docs_validated_at) {
      return json({
        ok: true,
        already_validated: true,
        validated_at: cycle.imersao_docs_validated_at,
      });
    }

    const { data: docs, error: docsErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("id, slot, file_name, file_path, analysis_status")
      .eq("engagement_id", engagementId)
      .returns<DocRow[]>();
    if (docsErr) return json({ error: docsErr.message }, 500);

    // ── Condição 1: todo arquivo foi avaliado (aprovado OU reprovado) ──────
    const pending = new Set<string>();
    for (const d of docs ?? []) {
      if (d.file_path === null) continue; // marker "não possuo" — nada a avaliar
      if (d.analysis_status !== "approved" && d.analysis_status !== "rejected") {
        pending.add(d.slot);
      }
    }
    const pendingSlots = [...pending];
    if (pendingSlots.length > 0) {
      return json(
        {
          error: "Ainda há documentos sem avaliação.",
          code: "docs_not_reviewed",
          pending_slots: pendingSlots,
          message:
            `Aprove ou reprove todos os documentos antes de concluir. ` +
            `Faltam ${pendingSlots.length}: ${pendingSlots.map(slotLabel).join(", ")}. ` +
            `Reprovar também conta como avaliado — o documento só não entra na nota.`,
        },
        409,
      );
    }

    // Zero arquivos é um caso VÁLIDO de conclusão, não um erro: se o cliente
    // resolveu todos os slots com "não possuo", não há nada a validar e o
    // consultor precisa poder confirmar isso. Rejeitar aqui prenderia o ciclo
    // na Imersão para sempre — nenhum arquivo chegaria, então nenhuma
    // aprovação destravaria o gate. (Mesmo tipo de trava que o critério de
    // entrevista tinha antes de 20260729130000.)

    // ── Condição 2: toda aprovação tem ao menos uma nota ───────────────────
    const approvedIds = (docs ?? [])
      .filter((d) => d.analysis_status === "approved" && d.file_path !== null)
      .map((d) => d.id);

    // Só consulta se houver aprovado — um .in() com lista vazia é pedido inútil.
    // Sem filtro de cycle_id de propósito: respondent_id já é o UUID do
    // documento, então (kind, respondent_id) é preciso. Filtrar por ciclo
    // divergiria do `useScoredDocumentIds` do front (que não filtra) e um
    // documento pontuado sob outro ciclo apareceria "com nota" na tela e "sem
    // nota" aqui, travando o botão sem explicação possível.
    const scored = new Set<string>();
    if (approvedIds.length > 0) {
      const { data: scores, error: scoresErr } = await admin
        .schema("core")
        .from("subcriterio_scores")
        .select("respondent_id")
        .eq("respondent_kind", "document")
        .in("respondent_id", approvedIds)
        .returns<{ respondent_id: string }[]>();
      if (scoresErr) return json({ error: scoresErr.message }, 500);
      for (const s of scores ?? []) scored.add(s.respondent_id);
    }

    const approvedIdSet = new Set(approvedIds);
    const unscored = (docs ?? []).filter(
      (d) => approvedIdSet.has(d.id) && !scored.has(d.id),
    );
    if (unscored.length > 0) {
      return json(
        {
          error: "Há documentos aprovados sem nota.",
          code: "approved_without_nota",
          unscored: unscored.map((d) => ({
            id: d.id,
            slot: d.slot,
            file_name: d.file_name,
          })),
          message:
            `Todo documento aprovado precisa de ao menos uma nota 1-5 — a nota do ` +
            `documento é a evidência de maior peso no cálculo (§B4). ` +
            `${unscored.length} sem nota: ` +
            `${unscored.map((d) => d.file_name ?? slotLabel(d.slot)).join(", ")}. ` +
            `Reabra a avaliação de cada um e aprove novamente atribuindo as notas.`,
        },
        409,
      );
    }

    // ── Estampa o sign-off. O trigger advance_from_cycle_flag (alargado em
    // 20260729140000 para incluir esta coluna) reavalia a fase no UPDATE.
    const validatedAt = new Date().toISOString();
    const { error: updErr } = await admin
      .schema("core")
      .from("cycles")
      .update({ imersao_docs_validated_at: validatedAt })
      .eq("id", cycle.id);
    if (updErr) return json({ error: updErr.message }, 500);

    log.info("validated", {
      engagementId,
      cycleId: cycle.id,
      slots: hasFile.size,
      approvedDocs: approvedIds.length,
      durationMs: performance.now() - t0,
    });

    return json({
      ok: true,
      already_validated: false,
      validated_at: validatedAt,
      slots_validated: hasFile.size,
      approved_documents: approvedIds.length,
    });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", {
      error: String(err),
      engagementId,
      durationMs: performance.now() - t0,
    });
    await flush();
    return json({ error: "Erro interno ao concluir a validação. Tente novamente." }, 500);
  }
});
