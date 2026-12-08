import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { findAuthUserIdByEmail } from "../_shared/bootstrap-account.ts";
import { ensureMembership, grantEntitlement, grantUserProduct } from "../_shared/entitlements.ts";
import { toE164BrPhone } from "../_shared/br-phone.ts";
import { checkPassword } from "../_shared/password.ts";

const FN = "create-user";
const log = createLogger(FN);

const VALID_ROLES = ["admin", "director", "consultant", "cs", "client"];
const VALID_V2_ROLES = ["admin", "consultant", "cs", "client"] as const;
const VALID_PRODUCTS = ["vanguard", "maestro", "core"] as const;

type V2Role = typeof VALID_V2_ROLES[number];
type ProductName = typeof VALID_PRODUCTS[number];

interface Enrollment {
  product: ProductName;
  role: V2Role;
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface CreateUserRequest {
  email: string;
  password: string;
  full_name?: string;
  phone?: string;
  company_id?: string;
  role?: string;                 // Legacy single-role (vanguard implied).
  enrollments?: Enrollment[];    // Per-product enrollment list (decision #11).
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Use anon client with user's auth header for proper token validation
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    
    // Try getClaims first, fall back to getUser
    let callerId: string | null = null;
    try {
      const { data: claimsData, error: claimsError } = await supabaseAuth.auth.getClaims(token);
      if (!claimsError && claimsData?.claims?.sub) {
        callerId = claimsData.claims.sub as string;
      }
    } catch (_e) {
      // getClaims not available, try getUser
    }

    if (!callerId) {
      const { data: { user: caller }, error: authError } = await supabaseAuth.auth.getUser(token);
      if (authError || !caller) {
        log.error("auth_failed", { error: String(authError) });
        return new Response(JSON.stringify({ error: "Token inválido" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      callerId = caller.id;
    }

    const { data: isStaff } = await supabaseAdmin.rpc("is_internal_staff", { _user_id: callerId });
    
    if (!isStaff) {
      return new Response(JSON.stringify({ error: "Acesso negado" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body: CreateUserRequest = await req.json();
    const { email, password, full_name, phone, company_id, role, enrollments } = body;

    // Input validation
    if (!email || !validateEmail(email)) {
      return new Response(JSON.stringify({ error: "E-mail inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const passwordError = await checkPassword(password, { email, full_name });
    if (passwordError) {
      return new Response(JSON.stringify({ error: passwordError }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (role && !VALID_ROLES.includes(role)) {
      return new Response(JSON.stringify({ error: "Papel (role) inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (enrollments) {
      if (!Array.isArray(enrollments)) {
        return new Response(JSON.stringify({ error: "enrollments deve ser uma lista" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      for (const e of enrollments) {
        if (!VALID_PRODUCTS.includes(e.product)) {
          return new Response(JSON.stringify({ error: `Produto inválido: ${e.product}` }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (!VALID_V2_ROLES.includes(e.role)) {
          return new Response(JSON.stringify({ error: `Papel inválido para ${e.product}: ${e.role}` }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    if (full_name && (typeof full_name !== "string" || full_name.length > 200)) {
      return new Response(JSON.stringify({ error: "Nome inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate company_id format if provided
    if (company_id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(company_id)) {
      return new Response(JSON.stringify({ error: "ID da empresa inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const sanitizedEmail = email.trim().toLowerCase();
    const sanitizedPhone = toE164BrPhone(phone); // E.164 canônico (BRL-207)

    // Reject if the email is already registered (BRL-300: the old
    // delete-and-recreate path silently destroyed the existing account and
    // its roles — a CS got demoted to client). Admins who genuinely need to
    // recreate a user must go through delete-user first.
    const emailTakenResponse = () =>
      new Response(
        JSON.stringify({
          error: "Este e-mail já possui cadastro. Edite o usuário existente ou exclua-o antes de recriar.",
          code: "email_taken",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );

    const existingUserId = await findAuthUserIdByEmail(supabaseAdmin, sanitizedEmail);
    if (existingUserId) {
      log.warn("email_taken", { existingUserId });
      return emailTakenResponse();
    }

    // Create user in auth.users
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: sanitizedEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: full_name?.trim() },
    });

    if (createError) {
      // Race safety net: the lookup above can miss a user created in between.
      if (/already.*(registered|exists)|duplicate/i.test(String(createError.message ?? createError))) {
        log.warn("email_taken_on_create", { error: String(createError) });
        return emailTakenResponse();
      }
      log.error("user_creation_failed", { error: String(createError) });
      return new Response(JSON.stringify({ error: "Não foi possível criar o usuário. Verifique os dados e tente novamente." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Wait for trigger to create profile (poll instead of fixed timeout)
    if (newUser.user) {
      let profileReady = false;
      for (let attempt = 0; attempt < 10; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("id", newUser.user.id)
          .single();
        if (profile) { profileReady = true; break; }
      }

      if (!profileReady) {
        log.warn("profile_trigger_missed", { userId: newUser.user.id });
        await supabaseAdmin.schema("shared").from("profiles").insert({
          id: newUser.user.id,
          email: sanitizedEmail,
          full_name: full_name?.trim() || null,
          phone: sanitizedPhone,
        });
      } else {
        const { error: profileError } = await supabaseAdmin
          .schema("shared")
          .from("profiles")
          .update({
            full_name: full_name?.trim() || null,
            phone: sanitizedPhone,
          })
          .eq("id", newUser.user.id);

        if (profileError) {
          log.error("profile_update_failed", { error: String(profileError) });
        }
      }

      // Pertença usuário↔empresa (Fase 3 TI-390 — profiles.company_id morreu).
      if (company_id) {
        const memberErr = await ensureMembership(supabaseAdmin, company_id, newUser.user.id);
        if (memberErr) log.error("users_companies_upsert_failed", { error: memberErr });
      }

      // Resolve effective enrollments. Priority: explicit `enrollments` array,
      // else derive from legacy single `role` (vanguard-scoped, with director
      // collapsed to admin per decision #10).
      const effectiveEnrollments: Enrollment[] = enrollments && enrollments.length > 0
        ? enrollments
        : role
          ? [{
              product: "vanguard",
              role: (role === "director" ? "admin" : role) as V2Role,
            }]
          : [];

      for (const e of effectiveEnrollments) {
        const { error: roleErr } = await supabaseAdmin
          .schema("shared")
          .from("user_roles_v2")
          .upsert(
            { user_id: newUser.user.id, product: e.product, role: e.role },
            { onConflict: "user_id,product,role" },
          );
        if (roleErr) {
          log.error("v2_role_insert_failed", { product: e.product, role: e.role, error: String(roleErr) });
        }

        // Entitlement por empresa (Fase 2 TI-390): staff (role ≠ client) tem
        // bypass no gate e não precisa de entitlement; cliente ganha o
        // produto na empresa vinculada (ou numa empresa de fallback).
        if (e.role === "client") {
          const planId = e.product === "maestro" ? "maestro:pro" : `${e.product}:standard`;
          const err = company_id
            ? await grantEntitlement(supabaseAdmin, company_id, e.product, planId)
            : await grantUserProduct(
                supabaseAdmin,
                newUser.user.id,
                e.product,
                planId,
                `Empresa de ${full_name?.trim() || sanitizedEmail}`,
              );
          if (err) {
            log.error("company_entitlements_grant_failed", { product: e.product, error: err });
          }
        }
      }
    }

    log.info("success", { userId: newUser.user?.id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({
        success: true,
        user: {
          id: newUser.user?.id,
          email: newUser.user?.email
        }
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(JSON.stringify({ error: "Erro interno. Tente novamente." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
