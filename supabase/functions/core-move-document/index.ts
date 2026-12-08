/**
 * core-move-document
 *
 * Move um documento da Imersão de uma categoria (slot) para outra. Serve para
 * o caso comum de o cliente subir o arquivo no lugar errado — ex.: POPs
 * enviados em "Lista da equipe com funções e salários".
 *
 * O arquivo no storage NÃO é movido, de propósito. `file_path` é um ponteiro
 * opaco: nada no produto deriva o slot do caminho (a UI agrupa pela COLUNA
 * `slot`, o download usa `file_path` verbatim). O caminho é montado como
 * `<uid>/<engagement>/documentos/<slot>-<ts>-<nome>` em core-document-upload.ts,
 * então o prefixo do slot fica desatualizado depois do move — é cosmético e não
 * viola constraint nem policy nenhuma. Mexer no objeto seria pior: as policies
 * de `core-documents` dão ao staff apenas SELECT (as de escrita são
 * `foldername(name)[1] = auth.uid()`, o uid de quem SUBIU), então uma cópia
 * exigiria service_role e criaria a chance de órfão/perda por um ganho zero.
 *
 * Por que server-side (e não um UPDATE do client, que a RLS até permitiria):
 *
 *  1. As NOTAS. O slot decide o pilar, e o pilar decide quais subcritérios
 *     podem ser pontuados. `subcriterio_scores` guarda o próprio
 *     pilar/subcriterio com respondent_kind='document', e por §B4 a nota de
 *     documento VENCE a narrativa do dono e dos líderes. Mover um documento já
 *     pontuado sem apagar as notas deixaria a evidência de maior peso somando
 *     no pilar errado — o mesmo problema que a migration 20260729150000 teve
 *     que consertar na mão. `authenticated` só tem SELECT nessa tabela.
 *  2. O MARKER do destino. Se o slot de destino tem "não possuo", ele precisa
 *     sair (senão o slot declara que o cliente não tem o documento e contém um
 *     arquivo). O trigger `clear_slot_not_available` passou a cobrir UPDATE OF
 *     slot em 20260729160000; aqui apagamos explicitamente também.
 *  3. O SIGN-OFF. Mover muda quais slots têm arquivo, então a validação do
 *     consultor deixa de estar concluída — `imersao_docs_validated_at` é limpo,
 *     igual ao core-reopen-document.
 *
 * O documento volta para `pending`: no destino ele tem outros subcritérios
 * disponíveis, então precisa ser reavaliado de qualquer forma.
 *
 * O que NÃO é tocado: `imersao_docs_confirmed_at` (a conclusão do CLIENTE).
 * Se o move esvaziar a categoria de origem, ela volta a aparecer sem arquivo,
 * mas a etapa do cliente continua concluída — decisão de produto, para uma
 * correção do consultor não jogar trabalho de volta para o cliente. A resposta
 * traz `source_slot_left_empty` para a UI avisar.
 *
 * Body: { document_id: string, target_slot: string }
 * Auth: JWT de staff interno (is_internal_staff).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { ONBOARDING_SLOT_LOOKUP } from "../_shared/core-onboarding-slots.ts";

const FN = "core-move-document";
const log = createLogger(FN);

interface DocumentRow {
  id: string;
  engagement_id: string;
  cycle_id: string | null;
  slot: string;
  file_path: string | null;
  file_name: string | null;
  analysis_status: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const slotLabel = (slot: string): string =>
  ONBOARDING_SLOT_LOOKUP[slot]?.label ?? slot;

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
    if (isStaff !== true) {
      return json({ error: "Apenas o time interno pode mover documentos." }, 403);
    }

    const body = (await req.json().catch(() => ({}))) as {
      document_id?: string;
      target_slot?: string;
    };
    documentId = body.document_id;
    const targetSlot = body.target_slot;
    if (!documentId) return json({ error: "document_id é obrigatório." }, 400);
    if (!targetSlot) return json({ error: "target_slot é obrigatório." }, 400);
    // A CHECK do banco é a lista autoritativa; o lookup é o espelho em Deno.
    // Validar aqui dá erro legível em vez de um 500 de constraint.
    if (!ONBOARDING_SLOT_LOOKUP[targetSlot]) {
      return json({ error: `Categoria desconhecida: ${targetSlot}` }, 400);
    }

    const { data: doc, error: docErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("id, engagement_id, cycle_id, slot, file_path, file_name, analysis_status")
      .eq("id", documentId)
      .maybeSingle<DocumentRow>();
    if (docErr) return json({ error: docErr.message }, 500);
    if (!doc) return json({ error: "Documento não encontrado." }, 404);

    if (doc.analysis_status === "not_available" || !doc.file_path) {
      return json(
        {
          error: 'A marcação "não possuo" não é um documento e não pode ser movida.',
          code: "not_a_file",
        },
        409,
      );
    }
    if (doc.slot === targetSlot) {
      return json(
        { error: "O documento já está nesta categoria.", code: "same_slot" },
        409,
      );
    }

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

    // 1. Notas primeiro. Se falhar, aborta antes de mexer no slot — melhor o
    //    documento continuar no lugar errado do que virar de categoria
    //    carregando notas do pilar antigo (§B4: elas venceriam a narrativa).
    let scoresRemoved = 0;
    const { data: deletedScores, error: delScoresErr } = await admin
      .schema("core")
      .from("subcriterio_scores")
      .delete()
      .eq("respondent_kind", "document")
      .eq("respondent_id", documentId)
      .select("id");
    if (delScoresErr) {
      log.error("scores_delete_failed", { documentId, error: String(delScoresErr) });
      return json(
        { error: "Falha ao remover as notas do documento.", detail: String(delScoresErr) },
        500,
      );
    }
    scoresRemoved = deletedScores?.length ?? 0;

    // 2. Marker do destino. O trigger já cobre UPDATE OF slot, mas apagar aqui
    //    mantém a função correta mesmo se o trigger for alterado no futuro.
    const { data: deletedMarkers } = await admin
      .schema("core")
      .from("onboarding_documents")
      .delete()
      .eq("engagement_id", doc.engagement_id)
      .eq("slot", targetSlot)
      .eq("analysis_status", "not_available")
      .select("id");
    const markerRemoved = (deletedMarkers?.length ?? 0) > 0;

    // 3. Move + volta para a fila de análise.
    const { error: updErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .update({
        slot: targetSlot,
        analysis_status: "pending",
        approved_by: null,
        approved_at: null,
        rejected_reason: null,
        review_feedback: null,
      })
      .eq("id", documentId);
    if (updErr) {
      log.error("move_failed", { documentId, targetSlot, error: String(updErr) });
      return json({ error: updErr.message }, 500);
    }

    // 4. A validação deixou de estar concluída.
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

    // 5. A origem ficou sem arquivo? Só informativo — a UI avisa o consultor.
    //    `imersao_docs_confirmed_at` do cliente fica intacto de propósito.
    const { count: remainingInSource } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("id", { count: "exact", head: true })
      .eq("engagement_id", doc.engagement_id)
      .eq("slot", doc.slot)
      .not("file_path", "is", null);

    log.info("moved", {
      documentId,
      from: doc.slot,
      to: targetSlot,
      scoresRemoved,
      markerRemoved,
      signOffCleared,
      remainingInSource: remainingInSource ?? 0,
      durationMs: performance.now() - t0,
    });

    if (cycleId && scoresRemoved > 0) kickComputeMatriz(cycleId);

    return json({
      ok: true,
      document_id: documentId,
      from_slot: doc.slot,
      to_slot: targetSlot,
      to_slot_label: slotLabel(targetSlot),
      scores_removed: scoresRemoved,
      marker_removed: markerRemoved,
      sign_off_cleared: signOffCleared,
      source_slot_left_empty: (remainingInSource ?? 0) === 0,
    });
  } catch (err) {
    captureError(err, { fn: FN, operation: "handler" });
    log.error("unhandled", {
      error: String(err),
      documentId,
      durationMs: performance.now() - t0,
    });
    await flush();
    return json({ error: "Erro interno ao mover o documento. Tente novamente." }, 500);
  }
});

/** Fire-and-forget: recalcula a matriz sem as notas removidas. Mesmo padrão de
 * core-score-document / core-reopen-document. */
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
