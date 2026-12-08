import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { ensureMembership, userCompanyIds } from "../_shared/entitlements.ts";

const FN = "invite-user";
const log = createLogger(FN);

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface InviteRequest {
  email: string;
  full_name: string;
  company_id: string;
  role?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Não autorizado" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await supabaseAdmin.auth.getUser(token);

    if (authError || !caller) {
      return new Response(
        JSON.stringify({ error: "Token inválido" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Empresas do chamador (Fase 3 TI-390: pertença em users_companies).
    const callerCompanyIds = await userCompanyIds(supabaseAdmin, caller.id);

    if (callerCompanyIds.length === 0) {
      return new Response(
        JSON.stringify({ error: "Usuário não vinculado a uma empresa" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: InviteRequest = await req.json();
    const { email, full_name, company_id, role } = body;

    // Input validation
    if (!email || !validateEmail(email)) {
      return new Response(
        JSON.stringify({ error: "E-mail inválido" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!full_name || typeof full_name !== "string" || full_name.trim().length < 2 || full_name.length > 200) {
      return new Response(
        JSON.stringify({ error: "Nome inválido (2-200 caracteres)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!company_id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(company_id)) {
      return new Response(
        JSON.stringify({ error: "ID da empresa inválido" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify the caller is inviting to one of their own companies
    if (!callerCompanyIds.includes(company_id)) {
      return new Response(
        JSON.stringify({ error: "Não autorizado a convidar para esta empresa" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const sanitizedEmail = email.trim().toLowerCase();
    const sanitizedName = full_name.trim();

    // Check if email already exists
    const { data: existingUser } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", sanitizedEmail)
      .single();

    if (existingUser) {
      return new Response(
        JSON.stringify({ error: "E-mail já cadastrado" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Invite user
    const { data: inviteData, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      sanitizedEmail,
      {
        data: {
          full_name: sanitizedName,
          company_id,
          invited_by: caller.id,
        },
        redirectTo: `${req.headers.get("origin") || "https://brlvanguard.lovable.app"}/login`,
      }
    );

    if (inviteError) {
      log.error("invite_failed", { error: String(inviteError) });
      return new Response(
        JSON.stringify({ error: "Não foi possível enviar o convite. Tente novamente." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (inviteData.user) {
      await new Promise((resolve) => setTimeout(resolve, 500));

      await supabaseAdmin
        .schema("shared")
        .from("profiles")
        .update({
          full_name: sanitizedName,
        })
        .eq("id", inviteData.user.id);

      // Pertença na empresa (Fase 3 TI-390): o convidado herda os produtos
      // da empresa via users_companies ⋈ company_entitlements — nenhum grant
      // por usuário é necessário.
      const memberErr = await ensureMembership(supabaseAdmin, company_id, inviteData.user.id);
      if (memberErr) log.error("users_companies_upsert_failed", { error: memberErr });

      await supabaseAdmin
        .schema("shared")
        .from("user_roles_v2")
        .upsert(
          { user_id: inviteData.user.id, product: "vanguard", role: "client" },
          { onConflict: "user_id,product,role" },
        );

      if (role) {
        await supabaseAdmin.from("company_contacts").insert({
          company_id,
          name: sanitizedName,
          email: sanitizedEmail,
          role: role.trim(),
          is_primary: false,
        });
      }
    }

    log.info("success", { email: sanitizedEmail, userId: inviteData.user?.id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({
        success: true,
        message: `Convite enviado para ${sanitizedEmail}`,
        user_id: inviteData.user?.id,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Erro interno. Tente novamente." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
