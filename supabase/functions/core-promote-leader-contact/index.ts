/**
 * core-promote-leader-contact
 *
 * Stage-2 of the two-stage leader flow. Promotes a stage-1
 * core.leader_contacts row to a real platform participant by:
 *   1. Bootstrapping an auth.users + shared.profiles row (invite email).
 *   2. Inserting (or reactivating) a core.engagement_participants row.
 *   3. Marking the source contact as status='promoted'.
 *
 * Authorization: staff only.
 * Guard: the contact must already have an entrevista_lider meeting with
 * extraction_status='ready' (i.e., we don't grant platform access to
 * leaders we haven't actually interviewed yet).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { bootstrapAccount, isBootstrapError } from "../_shared/bootstrap-account.ts";

type Pilar = "gestao" | "pessoas" | "operacao" | "receita";

const PILARES: readonly Pilar[] = ["gestao", "pessoas", "operacao", "receita"];
const PILAR_LABELS: Record<Pilar, string> = {
  gestao: "Gestão",
  pessoas: "Pessoas",
  operacao: "Operação",
  receita: "Receita",
};

function asPilar(value: string | null | undefined): Pilar | null {
  if (!value) return null;
  return (PILARES as readonly string[]).includes(value) ? (value as Pilar) : null;
}

function normalizePilares(
  input: Pilar | Pilar[] | null | undefined,
): Pilar[] | null {
  if (input == null) return null;
  const arr = Array.isArray(input) ? input : [input];
  const out: Pilar[] = [];
  for (const p of arr) {
    if (!(PILARES as readonly string[]).includes(p)) return null;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

interface PromotePayload {
  contact_id: string;
  /** Single Pilar or array — a leader can own multiple pilares. */
  pilar_responsavel?: Pilar | Pilar[] | null;
  cargo?: string | null;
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
    const siteUrl = Deno.env.get("SITE_URL") ?? "";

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
    const { data: isStaff } = await admin.rpc("is_internal_staff", { _user_id: callerId });
    if (isStaff !== true) {
      return jsonResponse(
        { error: "Apenas staff pode promover líderes para a plataforma." },
        403,
      );
    }

    const payload = (await req.json()) as PromotePayload;
    const { contact_id, pilar_responsavel, cargo } = payload;
    if (!contact_id) {
      return jsonResponse({ error: "contact_id é obrigatório." }, 400);
    }
    const normalizedPilares: Pilar[] | null =
      pilar_responsavel == null ? null : normalizePilares(pilar_responsavel);
    if (pilar_responsavel != null && normalizedPilares == null) {
      return jsonResponse({ error: "Pilar inválido." }, 400);
    }

    const { data: contact, error: contactErr } = await admin
      .schema("core")
      .from("leader_contacts")
      .select("id, engagement_id, full_name, email, phone, cargo, status, promoted_participant_id, removed_at")
      .eq("id", contact_id)
      .maybeSingle();
    if (contactErr) return jsonResponse({ error: contactErr.message }, 500);
    if (!contact) return jsonResponse({ error: "Contato não encontrado." }, 404);
    if (contact.removed_at) {
      return jsonResponse({ error: "Contato foi removido." }, 409);
    }
    if (contact.status === "promoted" && contact.promoted_participant_id) {
      return jsonResponse({ error: "Contato já foi promovido para a plataforma." }, 409);
    }

    const { data: readyMeeting, error: meetingErr } = await admin
      .schema("core")
      .from("meetings")
      .select("id")
      .eq("kind", "entrevista_lider")
      .eq("leader_contact_id", contact_id)
      .eq("extraction_status", "ready")
      .limit(1)
      .maybeSingle();
    if (meetingErr) return jsonResponse({ error: meetingErr.message }, 500);
    if (!readyMeeting) {
      return jsonResponse(
        { error: "A entrevista do líder ainda não foi concluída. Promova após o extraction estar pronto." },
        409,
      );
    }

    const { data: engagement, error: engErr } = await admin
      .schema("core")
      .from("engagements")
      .select("id, company_id")
      .eq("id", contact.engagement_id)
      .maybeSingle();
    if (engErr) return jsonResponse({ error: engErr.message }, 500);
    if (!engagement) return jsonResponse({ error: "Engagement não encontrado." }, 404);
    // If the caller didn't pass pilar_responsavel explicitly, derive it
    // from contact.cargo — the owner picked the leader's sector when
    // registering the contact and we store the pillar key in that column.
    const pilarValue: Pilar[] | null = (() => {
      if (normalizedPilares && normalizedPilares.length > 0) return normalizedPilares;
      const fromCargo = asPilar(contact.cargo);
      return fromCargo ? [fromCargo] : null;
    })();

    const result = await bootstrapAccount(admin, {
      email: contact.email,
      full_name: contact.full_name,
      phone: contact.phone ?? undefined,
      company_id: engagement.company_id,
      auth: {
        kind: "invite",
        redirect_to: siteUrl ? `${siteUrl}/login?core=1` : undefined,
      },
      user_metadata: {
        invited_for: "core",
        company_id: engagement.company_id,
        engagement_id: contact.engagement_id,
        pilar_responsavel: pilarValue,
        promoted_from_contact_id: contact.id,
      },
    });
    if (isBootstrapError(result)) {
      return jsonResponse({ error: result.error }, 500);
    }
    const newUserId = result.user_id;

    // For display: if the contact's cargo is a pillar key we mapped above,
    // store the human label ("Receita") instead of the raw key ("receita").
    // When the leader owns more than one pilar, join the labels.
    // Explicit caller-provided cargo always wins.
    const contactCargoPilar = asPilar(contact.cargo);
    const derivedCargo =
      pilarValue && pilarValue.length > 0
        ? pilarValue.map((p) => PILAR_LABELS[p]).join(" / ")
        : contactCargoPilar
          ? PILAR_LABELS[contactCargoPilar]
          : contact.cargo;
    const cargoValue = cargo ?? derivedCargo ?? null;
    const { data: existingPart } = await admin
      .schema("core")
      .from("engagement_participants")
      .select("id")
      .eq("engagement_id", contact.engagement_id)
      .eq("user_id", newUserId)
      .maybeSingle();

    let participantId: string;
    if (existingPart) {
      const { error: updateErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .update({
          active: true,
          removed_at: null,
          pilar_responsavel: pilarValue,
          cargo: cargoValue,
        })
        .eq("id", existingPart.id);
      if (updateErr) return jsonResponse({ error: updateErr.message }, 500);
      participantId = existingPart.id;
    } else {
      const { data: inserted, error: insertErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .insert({
          engagement_id: contact.engagement_id,
          user_id: newUserId,
          pilar_responsavel: pilarValue,
          cargo: cargoValue,
        })
        .select("id")
        .single();
      if (insertErr) return jsonResponse({ error: insertErr.message }, 500);
      participantId = inserted.id;
    }

    const { error: contactUpdateErr } = await admin
      .schema("core")
      .from("leader_contacts")
      .update({
        status: "promoted",
        promoted_participant_id: participantId,
      })
      .eq("id", contact.id);
    if (contactUpdateErr) {
      return jsonResponse({ error: contactUpdateErr.message }, 500);
    }

    return jsonResponse({
      success: true,
      user_id: newUserId,
      participant_id: participantId,
      contact_id: contact.id,
      new_user: result.created,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
