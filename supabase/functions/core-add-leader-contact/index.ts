/**
 * core-add-leader-contact
 *
 * Stage-1 of the two-stage leader flow. Captures a lightweight contact
 * (name + email + phone + optional cargo) without creating any auth.users
 * row — this is just an interview-only contact.
 *
 * The Imersão wizard now defers email delivery: this endpoint ONLY inserts
 * the `leader_contacts` row with `invited_at = NULL`. The owner adds every
 * leader, sees them in a flat list, and clicks "Confirmar líderes e enviar
 * convites" which calls `core-send-leader-invites` to mint booking tokens
 * and dispatch emails in one batch.
 *
 * Stage-2 (creating a real platform account) happens later via
 * core-promote-leader-contact, when staff decides this leader deserves
 * platform access.
 *
 * Authorization: caller must be `is_internal_staff()` OR the engagement's
 * owner.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

interface AddContactPayload {
  engagement_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  /** Aceita string (legado, virá `[string]`) ou array de pilares.
   * Vazio/null = sem pilar atribuído (líder ainda sem cargo). */
  cargo?: string | string[] | null;
}

const VALID_CARGOS = new Set([
  "receita",
  "operacao",
  "financeiro",
  "pessoas",
  "gestao",
]);

function normalizeCargoArray(
  raw: string | string[] | null | undefined,
): string[] | null {
  if (raw == null) return null;
  const candidates = Array.isArray(raw) ? raw : [raw];
  const cleaned = candidates
    .map((c) => (typeof c === "string" ? c.trim().toLowerCase() : ""))
    .filter((c) => c.length > 0)
    .filter((c) => VALID_CARGOS.has(c));
  // Dedupe preservando ordem
  const unique = Array.from(new Set(cleaned));
  return unique.length > 0 ? unique : null;
}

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

    const payload = (await req.json()) as AddContactPayload;
    const { engagement_id, full_name, email, phone, cargo } = payload;
    if (!engagement_id || !full_name?.trim() || !email?.trim()) {
      return jsonResponse(
        { error: "engagement_id, full_name e email são obrigatórios." },
        400,
      );
    }
    const normalizedEmail = email.trim().toLowerCase();

    const [{ data: engagement, error: engErr }, { data: isStaff }] = await Promise.all([
      admin
        .schema("core")
        .from("engagements")
        .select("id, company_id, owner_user_id")
        .eq("id", engagement_id)
        .maybeSingle(),
      admin.rpc("is_internal_staff", { _user_id: callerId }),
    ]);
    if (engErr) return jsonResponse({ error: engErr.message }, 500);
    if (!engagement) return jsonResponse({ error: "Engagement não encontrado." }, 404);
    const authorized = isStaff === true || engagement.owner_user_id === callerId;
    if (!authorized) {
      return jsonResponse(
        { error: "Apenas staff ou o dono do engagement podem cadastrar contatos." },
        403,
      );
    }

    const { data: cycle, error: cycleErr } = await admin
      .schema("core")
      .from("cycles")
      .select("id")
      .eq("engagement_id", engagement_id)
      .eq("status", "active")
      .maybeSingle();
    if (cycleErr) return jsonResponse({ error: cycleErr.message }, 500);
    if (!cycle) {
      return jsonResponse({ error: "Ciclo ativo não encontrado." }, 409);
    }

    const { data: contact, error: insertErr } = await admin
      .schema("core")
      .from("leader_contacts")
      .insert({
        engagement_id,
        full_name: full_name.trim(),
        email: normalizedEmail,
        phone: phone?.trim() || null,
        cargo: normalizeCargoArray(cargo),
        added_by: callerId,
        // invited_at intentionally NULL — the wizard's "Confirmar e enviar
        // convites" step (core-send-leader-invites) flips this.
      })
      .select("id, full_name, email, phone, cargo, status, added_at, invited_at")
      .single();
    if (insertErr) {
      if (insertErr.code === "23505") {
        return jsonResponse(
          { error: "Já existe um contato ativo com esse email neste engagement." },
          409,
        );
      }
      return jsonResponse({ error: insertErr.message }, 500);
    }

    return jsonResponse({
      success: true,
      contact,
      // Kept for backward compatibility with any caller that still reads
      // these fields — the new wizard flow sends the email separately.
      email_sent: false,
      owner_notified: false,
      owner_notify_error: null,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
