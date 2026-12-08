/**
 * Invite a CORE leader to an engagement.
 *
 * Authorization: the caller must be the OWNER of the engagement, OR be
 * internal staff. Non-owner, non-staff callers are rejected.
 *
 * Flow:
 *   1. Validate caller & authorize.
 *   2. Send Supabase Auth invite by email (creates auth.users row + dispatches email).
 *   3. Upsert shared.profiles row tied to the owner's company.
 *   4. Upsert core.engagement_participants row with pilar_responsavel.
 *
 * All writes use service_role to bypass RLS deliberately — the authorization
 * gate is the explicit checks above, not RLS.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { bootstrapAccount, isBootstrapError } from "../_shared/bootstrap-account.ts";

type Pilar = "gestao" | "pessoas" | "operacao" | "receita";

const VALID_PILARES: readonly Pilar[] = ["gestao", "pessoas", "operacao", "receita"];

function normalizePilares(
  input: Pilar | Pilar[] | null | undefined,
): Pilar[] | null {
  if (input == null) return null;
  const arr = Array.isArray(input) ? input : [input];
  const out: Pilar[] = [];
  for (const p of arr) {
    if (!(VALID_PILARES as readonly string[]).includes(p)) return null;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

interface InvitePayload {
  engagement_id: string;
  email: string;
  full_name: string;
  /**
   * Optional. Per CORE methodology, the pilar is attributed by the dono
   * AFTER the Priorização phase — at invite time we just register the
   * person. Null/undefined is the expected default for fresh invites.
   * Accepts a single Pilar or an array (a leader can own multiple pilares).
   */
  pilar_responsavel?: Pilar | Pilar[] | null;
  cargo?: string;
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

  // Segunda camada do verify_jwt do gateway: sem ele (auto-hospedado), a função se protege sozinha.
  const jwt = await exigeJwtDoProjeto(req);
  if (!jwt.ok) return jwt.resposta;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const siteUrl = Deno.env.get("SITE_URL") ?? "";

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Validate caller.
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

    // 2. Parse and validate payload.
    const payload = (await req.json()) as InvitePayload;
    const {
      engagement_id,
      email,
      full_name,
      pilar_responsavel,
      cargo,
    } = payload;

    if (!engagement_id || !email || !full_name) {
      return jsonResponse({ error: "Payload inválido." }, 400);
    }
    // Pilar is optional. When provided every element must be one of the canonical 4.
    const pilarValue: Pilar[] | null =
      pilar_responsavel == null ? null : normalizePilares(pilar_responsavel);
    if (pilar_responsavel != null && pilarValue == null) {
      return jsonResponse({ error: "Pilar inválido." }, 400);
    }

    // 3. Authorize: owner of engagement OR internal staff.
    const [{ data: engagement, error: engErr }, { data: isStaff }] =
      await Promise.all([
        admin
          .schema("core")
          .from("engagements")
          .select("id, company_id, owner_user_id")
          .eq("id", engagement_id)
          .maybeSingle(),
        admin.rpc("is_internal_staff", { _user_id: callerId }),
      ]);

    if (engErr) {
      return jsonResponse({ error: engErr.message }, 500);
    }
    if (!engagement) {
      return jsonResponse({ error: "Engagement não encontrado." }, 404);
    }
    const authorized = isStaff === true || engagement.owner_user_id === callerId;
    if (!authorized) {
      return jsonResponse(
        { error: "Apenas o dono do engagement ou staff podem convidar líderes." },
        403,
      );
    }

    // 4. Bootstrap the account (auth.users + shared.profiles). Existing users
    //    get reused — covers the "leader was previously invited / removed and
    //    is being re-invited" case.
    const result = await bootstrapAccount(admin, {
      email,
      full_name,
      company_id: engagement.company_id,
      auth: {
        kind: "invite",
        redirect_to: siteUrl ? `${siteUrl}/login?core=1` : undefined,
      },
      user_metadata: {
        invited_for: "core",
        company_id: engagement.company_id,
        engagement_id,
        pilar_responsavel: pilarValue,
      },
    });
    if (isBootstrapError(result)) {
      return jsonResponse({ error: result.error }, 500);
    }
    const userId = result.user_id;
    const isNewUser = result.created;

    // 6. Upsert engagement_participants. If there's already a row (reinvite
    //    of removed leader, for example), reactivate it with the new pilar.
    const { data: existingPart } = await admin
      .schema("core")
      .from("engagement_participants")
      .select("id")
      .eq("engagement_id", engagement_id)
      .eq("user_id", userId)
      .maybeSingle();

    if (existingPart) {
      const { error: updateErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .update({
          active: true,
          removed_at: null,
          pilar_responsavel: pilarValue,
          cargo: cargo ?? null,
        })
        .eq("id", existingPart.id);
      if (updateErr) {
        return jsonResponse({ error: updateErr.message }, 500);
      }
    } else {
      const { error: insertErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .insert({
          engagement_id,
          user_id: userId,
          pilar_responsavel: pilarValue,
          cargo: cargo ?? null,
        });
      if (insertErr) {
        return jsonResponse({ error: insertErr.message }, 500);
      }
    }

    return jsonResponse({
      success: true,
      user_id: userId,
      new_user: isNewUser,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
