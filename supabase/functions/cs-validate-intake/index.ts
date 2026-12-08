import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { bootstrapAccount, isBootstrapError } from "../_shared/bootstrap-account.ts";

// cs-validate-intake: CS valida um contato staged do BRL Mail.
//
// Caminhos:
//   - link: vincula a uma empresa existente
//   - create: cria nova empresa + vincula
//   - discard: arquiva (não cria nada)
//
// Side effects no caminho link/create:
//   1. Cria/usa shared.companies
//   2. bootstrapAccount silencioso (auth.users + shared.profiles)
//   3. INSERT em public.company_contacts (preserva custom_fields)
//   4. generateLink({type:'recovery'}) → email branded Resend "Defina sua senha"
//   5. Marca staging row reviewed_at/reviewed_by/conversion_*
//
// Caller deve ser admin (ou cs role). Auth via bearer token.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PUBLIC_APP_URL =
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br";
const EMAIL_FROM =
  Deno.env.get("COMPANY_EMAIL_FROM") ??
  "BRL Labs <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

interface ValidatePayload {
  intake_id: string;
  mode: "link" | "create" | "discard";
  existing_company_id?: string;
  new_company?: {
    name: string;
    cnpj?: string | null;
    segment?: string | null;
    number_employees?: string | null;
    current_monthly_revenue?: number | null;
    projected_annual_revenue?: number | null;
    average_ticket?: number | null;
    services_description?: string | null;
    main_pain_points?: string | null;
    vanguard_expectations?: string | null;
    years_in_business?: number | null;
    has_partners?: boolean | null;
    instagram_handle?: string | null;
    business_units?: number | null;
  };
  discard_note?: string;
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildWelcomeEmail(params: {
  full_name: string;
  company_name: string;
  link_url: string;
}): string {
  const firstName = escapeHtml(params.full_name.split(" ")[0] ?? params.full_name);
  const safeCompany = escapeHtml(params.company_name);
  const safeUrl = escapeHtml(params.link_url);
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f4;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.04),0 8px 30px rgba(0,0,0,0.06);">
  <tr><td style="padding:32px 40px 24px;">
    <span style="font-size:22px;font-weight:900;color:#0a0a0a;letter-spacing:-0.5px;">BRL Labs</span>
  </td></tr>
  <tr><td style="padding:0 40px;"><div style="height:1px;background:linear-gradient(90deg,#93000E,#b8001a,#93000E);"></div></td></tr>
  <tr><td style="padding:32px 40px 0;">
    <p style="margin:0 0 4px;font-size:14px;font-weight:600;color:#93000E;">Olá, ${firstName}</p>
    <h1 style="margin:0;font-size:26px;font-weight:800;color:#0a0a0a;line-height:1.2;letter-spacing:-0.5px;">Sua conta na plataforma BRL Labs está pronta.</h1>
    <p style="margin:12px 0 0;font-size:15px;color:#525252;line-height:1.6;">
      Identificamos a <strong style="color:#0a0a0a;">${safeCompany}</strong> como sua empresa.
      Defina sua senha pra acessar a plataforma e começar.
    </p>
  </td></tr>
  <tr><td style="padding:28px 40px 0;" align="center">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
      <td align="center" style="border-radius:14px;background:#93000E;">
        <a href="${safeUrl}" target="_blank" style="display:block;padding:18px 40px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.3px;text-align:center;">Definir minha senha &nbsp;&rarr;</a>
      </td>
    </tr></table>
    <p style="margin:14px 0 0;font-size:11px;color:#a8a29e;text-align:center;">Este link expira em 24 horas. Caso expire, peça pra equipe BRL reenviar.</p>
  </td></tr>
  <tr><td style="padding:24px 40px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="background:#fafaf9;border:1px solid #e7e5e4;border-radius:12px;padding:14px 18px;">
        <p style="margin:0;font-size:13px;color:#525252;line-height:1.6;">
          Caso o botão não funcione, copie e cole esta URL no navegador:<br>
          <span style="word-break:break-all;color:#0a0a0a;font-size:12px;">${safeUrl}</span>
        </p>
      </td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:32px 40px 0;"><div style="height:1px;background:#e7e5e4;"></div></td></tr>
  <tr><td style="padding:20px 40px 28px;">
    <span style="font-size:14px;font-weight:900;color:#0a0a0a;">BRL Labs</span>
    <span style="font-size:11px;font-weight:500;color:#a8a29e;margin-left:6px;">Consultoria empresarial</span>
  </td></tr>
</table>
<p style="margin:20px 0 0;font-size:11px;color:#a8a29e;text-align:center;">Você recebeu este email porque sua conta foi habilitada na plataforma BRL Labs.</p>
</td></tr></table>
</body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── Auth: caller deve ser admin ────────────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization header" }, 401);
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Empty bearer token" }, 401);

    // Tenta auth.getUser com ANON e ADMIN clients em paralelo. Alguns
    // setups do auth API são sensíveis a qual client key faz a chamada;
    // um dos dois sempre funciona.
    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const [anonRes, adminRes] = await Promise.all([
      anonClient.auth.getUser(token),
      admin.auth.getUser(token),
    ]);
    const caller = anonRes.data.user ?? adminRes.data.user ?? null;
    if (!caller) {
      return json({
        error: "Unauthorized",
        details: {
          anon_error: anonRes.error?.message ?? null,
          admin_error: adminRes.error?.message ?? null,
          token_prefix: token.slice(0, 30),
          token_length: token.length,
        },
      }, 401);
    }

    // Checa role admin OR cs via shared.user_roles_v2
    const { data: roleRows } = await admin
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", caller.id)
      .eq("product", "vanguard")
      .in("role", ["admin", "cs"]);
    if (!roleRows || roleRows.length === 0) {
      return json({ error: "Admin ou CS role required" }, 403);
    }

    const payload = (await req.json()) as ValidatePayload;
    const { intake_id, mode } = payload;
    if (!intake_id) return json({ error: "intake_id is required" }, 400);
    if (!["link", "create", "discard"].includes(mode)) {
      return json({ error: "mode must be link|create|discard" }, 400);
    }

    // ── Carrega intake row ────────────────────────────────────────
    const { data: intake, error: intakeErr } = await admin
      .schema('vanguard')
      .from("contacts_intake_pending")
      .select("*")
      .eq("id", intake_id)
      .maybeSingle();
    if (intakeErr || !intake) {
      return json({ error: "intake not found" }, 404);
    }
    if (intake.reviewed_at) {
      return json({ error: "intake já foi revisado" }, 409);
    }

    // ── Caminho 1: DISCARD ────────────────────────────────────────
    if (mode === "discard") {
      const { error } = await admin
        .schema('vanguard')
        .from("contacts_intake_pending")
        .update({
          reviewed_at: new Date().toISOString(),
          reviewed_by: caller.id,
          notes: payload.discard_note ?? "discarded by CS",
        })
        .eq("id", intake_id);
      if (error) return json({ error: error.message }, 500);
      return json({ success: true, mode: "discard" });
    }

    // ── Resolve company_id ────────────────────────────────────────
    let companyId: string;
    let companyName: string;

    if (mode === "link") {
      if (!payload.existing_company_id) {
        return json({ error: "existing_company_id is required for mode=link" }, 400);
      }
      const { data: c, error: cErr } = await admin
        .schema("shared")
        .from("companies")
        .select("id, name, trading_name")
        .eq("id", payload.existing_company_id)
        .maybeSingle();
      if (cErr || !c) return json({ error: "company not found" }, 404);
      companyId = c.id;
      companyName = c.trading_name || c.name || "Empresa";
    } else {
      // mode === "create"
      if (!payload.new_company?.name) {
        return json({ error: "new_company.name is required for mode=create" }, 400);
      }
      const nc = payload.new_company;
      const companyInsert: Record<string, unknown> = {
        name: nc.name.trim(),
        cnpj: nc.cnpj ? nc.cnpj.replace(/\D/g, "") : null,
        segment: nc.segment ?? null,
        number_employees: nc.number_employees ?? null,
        current_monthly_revenue: nc.current_monthly_revenue ?? null,
        projected_annual_revenue: nc.projected_annual_revenue ?? null,
        average_ticket: nc.average_ticket ?? null,
        services_description: nc.services_description ?? null,
        years_in_business: nc.years_in_business ?? null,
        has_partners: nc.has_partners ?? null,
        instagram_handle: nc.instagram_handle ?? null,
        business_units: nc.business_units ?? null,
        is_active: false, // CS libera produto depois, na tab "Sem produtos"
        journey_status: "client_pending_approval",
        source: "brl_mail_intake",
      };
      const { data: newComp, error: ncErr } = await admin
        .schema("shared")
        .from("companies")
        .insert(companyInsert)
        .select("id, name, trading_name")
        .single();
      if (ncErr) {
        // Unique CNPJ violation → mensagem mais amigável
        if (ncErr.code === "23505") {
          return json({ error: "Já existe uma empresa com esse CNPJ. Use 'Vincular' em vez de 'Adicionar'." }, 409);
        }
        return json({ error: `company insert: ${ncErr.message}` }, 500);
      }
      companyId = newComp.id;
      companyName = newComp.trading_name || newComp.name || "Empresa";

      // Dores/expectativas são dado do produto (BRL-295): vivem em
      // vanguard.company_data, não em shared.companies.
      if (nc.main_pain_points || nc.vanguard_expectations) {
        const { error: vpErr } = await admin
          .schema("vanguard")
          .from("company_data")
          .insert({
            company_id: companyId,
            main_pain_points: nc.main_pain_points ?? null,
            vanguard_expectations: nc.vanguard_expectations ?? null,
          });
        if (vpErr) return json({ error: `company profile insert: ${vpErr.message}` }, 500);
      }
    }

    // ── Bootstrap auth user silencioso ────────────────────────────
    const email = (intake.email as string).toLowerCase();
    const fullName = [intake.name, intake.last_name].filter(Boolean).join(" ").trim()
      || (intake.name as string | null)
      || email.split("@")[0];
    const randomPassword = crypto.randomUUID() + crypto.randomUUID();
    const boot = await bootstrapAccount(admin, {
      email,
      full_name: fullName,
      phone: intake.phone ?? null,
      company_id: companyId,
      auth: { kind: "password", password: randomPassword },
      user_metadata: {
        invited_from: "brl_mail_intake",
        intake_id,
      },
      on_existing: "reuse",
    });
    if (isBootstrapError(boot)) {
      return json({ error: boot.error, code: boot.code }, 500);
    }
    const userId = boot.user_id;

    // user_roles_v2: garante 'client' no produto vanguard
    await admin
      .schema("shared")
      .from("user_roles_v2")
      .upsert(
        { user_id: userId, product: "vanguard", role: "client" },
        { onConflict: "user_id,product,role" },
      );

    // ── Cria/atualiza company_contact ─────────────────────────────
    // Idempotente: se já existe (email + company) faz nada agressivo;
    // se mudou de empresa, cria novo (preserva histórico).
    const { data: existingContact } = await admin
      .from("company_contacts")
      .select("id")
      .eq("company_id", companyId)
      .eq("email", email)
      .maybeSingle();

    let contactId: string;
    if (existingContact) {
      contactId = existingContact.id as string;
      await admin
        .from("company_contacts")
        .update({
          last_name: intake.last_name ?? null,
          phone: intake.phone ?? null,
          custom_fields: intake.custom_fields ?? {},
          updated_at: new Date().toISOString(),
        })
        .eq("id", contactId);
    } else {
      const { data: newContact, error: ccErr } = await admin
        .from("company_contacts")
        .insert({
          company_id: companyId,
          name: intake.name ?? email,
          last_name: intake.last_name ?? null,
          email,
          phone: intake.phone ?? null,
          is_primary: false,
          is_decision_maker: false,
          custom_fields: intake.custom_fields ?? {},
        })
        .select("id")
        .single();
      if (ccErr) return json({ error: `company_contact insert: ${ccErr.message}` }, 500);
      contactId = newContact.id as string;
    }

    // ── Gera recovery link + envia email branded ──────────────────
    let emailStatus: "sent" | "skipped" | "failed" = "skipped";
    let emailError: string | null = null;

    if (RESEND_KEY) {
      const redirectTo = `${PUBLIC_APP_URL.replace(/\/$/, "")}/auth/confirm?next=/reset-password`;
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo },
      });
      if (linkErr || !linkData?.properties?.hashed_token) {
        emailStatus = "failed";
        emailError = linkErr?.message ?? "generateLink returned no token";
      } else {
        const setPasswordUrl = `${PUBLIC_APP_URL.replace(/\/$/, "")}/auth/confirm?token_hash=${encodeURIComponent(
          linkData.properties.hashed_token,
        )}&type=recovery&next=${encodeURIComponent("/reset-password")}`;
        const html = buildWelcomeEmail({
          full_name: fullName,
          company_name: companyName,
          link_url: setPasswordUrl,
        });
        try {
          const resp = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${RESEND_KEY}`,
            },
            body: JSON.stringify({
              from: EMAIL_FROM,
              to: [email],
              subject: `${fullName.split(" ")[0]}, defina sua senha — BRL Labs`,
              html,
            }),
          });
          if (resp.ok) {
            emailStatus = "sent";
          } else {
            emailStatus = "failed";
            emailError = (await resp.text()).slice(0, 300);
          }
        } catch (e) {
          emailStatus = "failed";
          emailError = (e as Error).message;
        }
      }
    } else {
      emailError = "no_resend_key";
    }

    // ── Marca staging como reviewed ───────────────────────────────
    await admin
      .schema('vanguard')
      .from("contacts_intake_pending")
      .update({
        reviewed_at: new Date().toISOString(),
        reviewed_by: caller.id,
        conversion_company_id: companyId,
        conversion_contact_id: contactId,
        notes: emailStatus === "failed" ? `email_failed: ${emailError}` : null,
      })
      .eq("id", intake_id);

    return json({
      success: true,
      mode,
      user_id: userId,
      company_id: companyId,
      contact_id: contactId,
      email_status: emailStatus,
      email_error: emailError,
    });
  } catch (err) {
    console.error("cs-validate-intake exception", err);
    return json({ error: (err as Error).message }, 500);
  }
});
