// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v47, atualizada em 2026-05-05, verify_jwt = false), mas tinha
// saído do repo em 3d4356d1 ("promote BRL Match to peer product").
// Este é o fonte tipado do último commit antes da remoção, conferido contra o
// código baixado de produção: são iguais depois de tirar tipos e espaços.
// Não mudar a lógica sem antes decidir se a função continua viva.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── Auth ─────────────────────────────────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
    ).auth.getUser(token);

    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    // Service-role client for the rest of the work.
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // ── Parse + validate payload ────────────────────────────────
    const body = await req.json();
    const { to_company_id } = body as { to_company_id?: string };

    if (!to_company_id) {
      return json({ error: "to_company_id is required" }, 400);
    }

    // Resolve from_company_id from the user's profile (never trust client).
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("company_id, full_name")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile?.company_id) {
      return json({ error: "User has no associated company" }, 403);
    }

    const fromCompanyId = profile.company_id as string;

    if (fromCompanyId === to_company_id) {
      return json({ error: "Cannot match your own company" }, 400);
    }

    // ── Insert (or upsert) the interest ──────────────────────────
    const { data: inserted, error: insertError } = await supabase
      .from("match_vanguard_interests")
      .insert({
        from_company_id: fromCompanyId,
        to_company_id,
        from_user_id: user.id,
        notified_at: new Date().toISOString(),
      })
      .select("*")
      .maybeSingle();

    if (insertError) {
      // Unique violation = already matched; surface a friendly message.
      if (insertError.code === "23505") {
        return json({ error: "Você já enviou um match para essa empresa." }, 409);
      }
      console.error("insert interest error", insertError);
      return json({ error: insertError.message }, 500);
    }

    // Re-read to capture the trigger's mutual flip.
    const { data: finalInterest } = await supabase
      .from("match_vanguard_interests")
      .select("*")
      .eq("id", inserted!.id)
      .maybeSingle();

    const isMutual = finalInterest?.status === "mutual";

    // ── Lookup recipient profile + company ───────────────────────
    const { data: recipientProfile } = await supabase
      .from("match_vanguard_profiles")
      .select("whatsapp_contact, email_contact")
      .eq("company_id", to_company_id)
      .maybeSingle();

    const { data: recipientCompany } = await supabase
      .schema("shared")
      .from("companies")
      .select("name, trading_name")
      .eq("id", to_company_id)
      .maybeSingle();

    const recipientName =
      recipientCompany?.trading_name || recipientCompany?.name || "Empresa";

    // Contact info is always returned now — both sides see it on first click.
    const recipientContact = {
      whatsapp: recipientProfile?.whatsapp_contact ?? null,
      email: recipientProfile?.email_contact ?? null,
    };

    return json({
      success: true,
      isMutual,
      recipientName,
      recipientContact,
    });
  } catch (err) {
    console.error("match-vanguard-notify exception", err);
    return json({ error: (err as Error).message }, 500);
  }
});
