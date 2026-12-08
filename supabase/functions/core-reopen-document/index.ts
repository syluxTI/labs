/**
 * core-reopen-document
 *
 * Desfaz a avaliação de um documento da Imersão — aprovação OU reprovação.
 * Volta `analysis_status` para 'pending' e limpa approved_by/approved_at/
 * rejected_reason/review_feedback, deixando o documento na fila do consultor
 * como se nunca tivesse sido avaliado.
 *
 * Por que é server-side e não um UPDATE do client:
 *
 * 1. As NOTAS. Aprovar grava `core.subcriterio_scores` com
 *    respondent_kind='document' e respondent_id=<doc>. Por §B4 ("o dado
 *    manda") essas notas VENCEM a narrativa do dono e dos líderes em
 *    `aggregateSubcriterio`. Se a aprovação fosse desfeita deixando as notas,
 *    elas seguiriam mandando no cálculo por um documento que não está mais
 *    aprovado — o mesmo tipo de nota órfã que a lixeira em documento aprovado
 *    evita. Então reabrir DELETA as notas do documento e recalcula a matriz.
 *    `authenticated` só tem SELECT em subcriterio_scores; o delete precisa de
 *    service_role.
 *
 * 2. O gate da fase. Se o ciclo já tinha `imersao_docs_validated_at`
 *    estampado, reabrir um documento significa que a validação não está mais
 *    concluída — o timestamp é limpo junto. Sem isso o checklist diria
 *    "validação concluída" com um documento pendente na tela.
 *
 * Body: { document_id: string }
 * Auth: JWT de staff interno (is_internal_staff). A escrita roda como
 *       service_role, então a trava de staff mora aqui.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "core-reopen-document";
const log = createLogger(FN);

/** Estados que representam uma avaliação já feita pelo consultor. Só esses
 * podem ser reabertos — 'pending' já está aberto e 'not_available' é o marker
 * "não possuo" do cliente, que não é avaliação nenhuma. */
const REOPENABLE = new Set(["approved", "rejected", "analyzed", "failed"]);

interface DocumentRow {
  id: string;
  engagement_id: string;
  cycle_id: string | null;
  slot: string;
  file_path: string | null;
  analysis_status: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = performance.now();
  let documentId: string | undefined;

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
    if (isStaff !== true) return json({ error: "Staff only" }, 403);

    const body = (await req.json().catch(() => ({}))) as { document_id?: string };
    documentId = body.document_id;
    if (!documentId) return json({ error: "document_id é obrigatório." }, 400);

    const { data: doc, error: docErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("id, engagement_id, cycle_id, slot, file_path, analysis_status")
      .eq("id", documentId)
      .maybeSingle<DocumentRow>();
    if (docErr) return json({ error: docErr.message }, 500);
    if (!doc) return json({ error: "Documento não encontrado." }, 404);

    if (doc.analysis_status === "pending") {
      return json({ ok: true, already_pending: true, document_id: documentId });
    }
    if (!REOPENABLE.has(doc.analysis_status)) {
      return json(
        {
          error: `Documento com status "${doc.analysis_status}" não é uma avaliação reabrível.`,
          code: "not_reopenable",
        },
        409,
      );
    }
    // A CHECK `onboarding_documents_file_presence_check` exige arquivo em
    // qualquer status != 'not_available'. Um registro reprovado sem arquivo
    // não deveria existir, mas se existir o UPDATE quebraria a constraint —
    // melhor falhar explicando do que estourar 500.
    if (!doc.file_path) {
      return json(
        {
          error: "Documento sem arquivo não pode voltar para pendente.",
          code: "no_file",
        },
        409,
      );
    }

    // Resolve o ciclo — uploads antigos podem ter cycle_id nulo.
    let cycleId = doc.cycle_id;
    if (!cycleId) {
      const { data: cycle } = await admin
        .schema("core")
        .from("cycles")
        .select("id")
        .eq("engagement_id", doc.engagement_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<{ id: string }>();
      cycleId = cycle?.id ?? null;
    }

    // 1. Apaga as notas deste documento ANTES de reabrir. Se o delete falhar,
    // aborta sem mexer no status — melhor um documento ainda aprovado do que
    // um pendente com notas órfãs mandando na matriz por §B4.
    let scoresRemoved = 0;
    if (cycleId) {
      const { data: deleted, error: delErr } = await admin
        .schema("core")
        .from("subcriterio_scores")
        .delete()
        .eq("cycle_id", cycleId)
        .eq("respondent_kind", "document")
        .eq("respondent_id", documentId)
        .select("id");
      if (delErr) {
        log.error("scores_delete_failed", { documentId, error: String(delErr) });
        return json({ error: "Falha ao remover as notas do documento.", detail: String(delErr) }, 500);
      }
      scoresRemoved = deleted?.length ?? 0;
    }

    // 2. Reabre o documento.
    const { error: updErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .update({
        analysis_status: "pending",
        approved_by: null,
        approved_at: null,
        rejected_reason: null,
        review_feedback: null,
      })
      .eq("id", documentId);
    if (updErr) {
      log.error("reopen_failed", { documentId, error: String(updErr) });
      return json({ error: updErr.message }, 500);
    }

    // 3. A validação deixou de estar concluída — solta o sign-off do consultor.
    let signOffCleared = false;
    if (cycleId) {
      const { data: cleared, error: clearErr } = await admin
        .schema("core")
        .from("cycles")
        .update({ imersao_docs_validated_at: null })
        .eq("id", cycleId)
        .not("imersao_docs_validated_at", "is", null)
        .select("id");
      if (clearErr) {
        log.warn("clear_signoff_failed", { cycleId, error: String(clearErr) });
      } else {
        signOffCleared = (cleared?.length ?? 0) > 0;
      }
    }

    log.info("reopened", {
      documentId,
      from: doc.analysis_status,
      scoresRemoved,
      signOffCleared,
      durationMs: performance.now() - t0,
    });

    // 4. Recalcula a matriz sem as notas removidas.
    if (cycleId && scoresRemoved > 0) kickComputeMatriz(cycleId);

    return json({
      ok: true,
      document_id: documentId,
      previous_status: doc.analysis_status,
      scores_removed: scoresRemoved,
      sign_off_cleared: signOffCleared,
    });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", {
      error: String(err),
      documentId,
      durationMs: performance.now() - t0,
    });
    await flush();
    return json({ error: "Erro interno ao reabrir o documento. Tente novamente." }, 500);
  }
});

/** Fire-and-forget: recalcula a matriz depois de remover as notas. Mesmo
 * padrão de core-score-document. */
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
        const b = await resp.text().catch(() => "");
        log.warn("auto_compute_non_2xx", { cycleId, status: resp.status, body: b.slice(0, 300) });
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
