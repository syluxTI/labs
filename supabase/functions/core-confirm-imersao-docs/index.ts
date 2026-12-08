/**
 * core-confirm-imersao-docs
 *
 * Imersão wizard — Passo 2 "Concluir esta etapa".
 *
 * Sets `core.cycles.imersao_docs_confirmed_at = now()` for the engagement's
 * active cycle ONLY if EVERY document slot is resolved — an uploaded file OR a
 * "não possui" marker (not_available). The server-side check is the gate — we don't trust the
 * client because a hand-crafted PATCH could otherwise flip the timestamp
 * with documents missing.
 *
 * Authorization: staff OR the engagement's owner.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { ONBOARDING_SLOT_LOOKUP } from "../_shared/core-onboarding-slots.ts";

interface Payload {
  engagement_id: string;
}

// TODOS os slots de documento — pra concluir a Imersão o cliente precisa
// resolver CADA um (enviar arquivo OU marcar "não possui"). Fonte: o lookup
// compartilhado, espelho de src/data/core/onboarding-documents.ts + a CHECK
// constraint de core.onboarding_documents.slot.
const ALL_SLOT_IDS = Object.keys(ONBOARDING_SLOT_LOOKUP);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) {
      return jsonResponse({ error: "Invalid token" }, 401);
    }
    const callerId = userRes.user.id;

    const payload = (await req.json()) as Payload;
    const { engagement_id } = payload;
    if (!engagement_id) {
      return jsonResponse({ error: "engagement_id é obrigatório." }, 400);
    }

    const [{ data: engagement, error: engErr }, { data: isStaff }] = await Promise.all([
      admin
        .schema("core")
        .from("engagements")
        .select("id, owner_user_id")
        .eq("id", engagement_id)
        .maybeSingle(),
      admin.rpc("is_internal_staff", { _user_id: callerId }),
    ]);
    if (engErr) return jsonResponse({ error: engErr.message }, 500);
    if (!engagement) return jsonResponse({ error: "Engagement não encontrado." }, 404);
    const authorized = isStaff === true || engagement.owner_user_id === callerId;
    if (!authorized) {
      return jsonResponse(
        { error: "Apenas staff ou o dono do engagement podem confirmar esta etapa." },
        403,
      );
    }

    const { data: cycle, error: cycleErr } = await admin
      .schema("core")
      .from("cycles")
      .select("id, imersao_docs_confirmed_at")
      .eq("engagement_id", engagement_id)
      .eq("status", "active")
      .maybeSingle();
    if (cycleErr) return jsonResponse({ error: cycleErr.message }, 500);
    if (!cycle) {
      return jsonResponse({ error: "Ciclo ativo não encontrado." }, 409);
    }

    if (cycle.imersao_docs_confirmed_at) {
      return jsonResponse({
        success: true,
        already_confirmed: true,
        confirmed_at: cycle.imersao_docs_confirmed_at,
      });
    }

    // Qualquer linha resolve o slot. Reprovado conta: reprovar é o consultor
    // avaliando e decidindo que o documento não serve como evidência — não é
    // pedido de reenvio, e o cliente não pode ficar preso nesta etapa por uma
    // decisão que é do consultor. O reprovado só não entra na nota. O marker
    // "não possui" (analysis_status='not_available', BRL-314) também conta:
    // a declaração do cliente resolve o slot.
    const { data: docs, error: docsErr } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("slot, analysis_status")
      .eq("engagement_id", engagement_id);
    if (docsErr) return jsonResponse({ error: docsErr.message }, 500);

    const filled = new Set<string>();
    for (const d of docs ?? []) {
      if (typeof d.slot === "string") filled.add(d.slot);
    }
    const missing = ALL_SLOT_IDS.filter((s) => !filled.has(s));
    if (missing.length > 0) {
      return jsonResponse(
        {
          error: "Documentos pendentes.",
          code: "missing_docs",
          missing,
          message: `Resolva todos os documentos antes de concluir esta etapa: envie o arquivo ou marque "não possui" em cada um. Faltam ${missing.length}. Documentos reprovados pelo consultor precisam ser reenviados.`,
        },
        409,
      );
    }

    const confirmedAt = new Date().toISOString();
    const { error: updateErr } = await admin
      .schema("core")
      .from("cycles")
      .update({ imersao_docs_confirmed_at: confirmedAt })
      .eq("id", cycle.id);
    if (updateErr) {
      return jsonResponse({ error: updateErr.message }, 500);
    }

    return jsonResponse({
      success: true,
      already_confirmed: false,
      confirmed_at: confirmedAt,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
