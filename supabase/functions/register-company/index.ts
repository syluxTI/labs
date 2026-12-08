import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { bootstrapAccount, isBootstrapError } from "../_shared/bootstrap-account.ts";
import { formatPhone, sendWhatsApp } from "../_shared/uazapi.ts";
import { loadMatchWhatsAppInstance } from "../_shared/match-whatsapp.ts";
import { loadAndRenderTemplate } from "../_shared/match-templates.ts";
import { sendWelcomeEmail } from "../_shared/welcome-email.ts";
import { toE164BrPhone } from "../_shared/br-phone.ts";
import { checkPassword } from "../_shared/password.ts";

const APP_URL =
  Deno.env.get("PUBLIC_APP_URL") ?? Deno.env.get("SITE_URL") ?? "https://brllabs.com.br";
const REFERRAL_EMAIL_FROM =
  Deno.env.get("MATCH_EMAIL_FROM") ??
  Deno.env.get("COMPANY_EMAIL_FROM") ??
  "BRL Match <noreply@mail.brleducacao.com.br>";
const REFERRAL_RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ?? Deno.env.get("RESEND_API_KEY") ?? "";

async function sendReferralEmail(to: string, subject: string, html: string) {
  if (!REFERRAL_RESEND_KEY) return;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${REFERRAL_RESEND_KEY}`,
      },
      body: JSON.stringify({ from: REFERRAL_EMAIL_FROM, to: [to], subject, html }),
    });
    if (!r.ok) console.error("referral email failed", await r.text());
  } catch (e) {
    console.error("referral email exception", e);
  }
}

const FN = "register-company";
const log = createLogger(FN);

const VALID_ROLES = ["admin", "director", "consultant", "cs", "client"];

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateCNPJ(cnpj: string): boolean {
  return /^\d{14}$/.test(cnpj.replace(/[.\-\/]/g, ""));
}

interface RegisterRequest {
  /**
   * Empresa OPCIONAL desde o BRL-310: a página /cadastro cria só a conta do
   * usuário (a empresa nasce depois, em /selecionar-empresa, via
   * create_my_company). Fluxos que já mandam a empresa (scripts, integrações)
   * seguem funcionando — com ela vêm o pipeline CS (pending approval), o CS
   * auto-atribuído e o contato principal.
   */
  company?: {
    name: string;
    cnpj: string;
  };
  contact: {
    full_name: string;
    email: string;
    /** Cargo do contato na empresa (company_contacts.role) — só faz sentido com company. */
    role?: string;
    phone: string;
    password: string;
    // Campos opcionais de shared.profiles (BRL-310).
    instagram_personal?: string | null;
    linkedin_personal?: string | null;
    tiktok_personal?: string | null;
    /** Aceite da Política de Privacidade — grava profiles.accepted_terms_at. */
    accepted_terms?: boolean;
  };
  /** Código de indicação BRL Match (?ref=CODE no link de cadastro). Opcional. */
  referral_code?: string;
  /**
   * Default true. O onboarding pós-contrato (onboarding-form-submit) passa
   * false: ele envia o próprio e-mail de credenciais e o welcome genérico
   * viraria ruído duplicado.
   */
  send_welcome_email?: boolean;
  /**
   * Default false. Com true, CNPJ e e-mail já cadastrados deixam de ser 400 e
   * passam a ser REAPROVEITADOS: a empresa existente vira a empresa do
   * cadastro e o usuário existente é vinculado a ela (pertença em
   * users_companies). Opt-in do cliente recorrente do onboarding pós-contrato
   * — o CNPJ e o e-mail vêm de um contrato assinado, então "já existe" é o
   * caso esperado (renovação, segundo produto), não uma colisão.
   *
   * Cuidado: vincular alguém a uma empresa existente dá acesso a TUDO que ela
   * já tem (pertença = co-titularidade dinâmica). A senha de um usuário que já
   * existe NUNCA é trocada — por isso a resposta devolve `created` em user e
   * company, para o caller saber se pode mandar credenciais.
   *
   * A trava de staff interno (BRL-300) continua valendo mesmo com true.
   */
  allow_existing?: boolean;
}

// Saneamento leniente dos campos OPCIONAIS: valor ausente/malformado vira null
// (nunca 400 — os obrigatórios continuam com as validações estritas abaixo).
function optStr(v: unknown, max = 500): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s.length > 0 ? s.slice(0, max) : null;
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

    const body: RegisterRequest = await req.json();
    const { company, contact } = body;

    // Input validation — bloco da empresa só quando ela vem no payload
    // (cadastro só de usuário, BRL-310, não cria empresa).
    if (company) {
      if (!company.name || typeof company.name !== "string" || company.name.trim().length < 2 || company.name.length > 200) {
        return new Response(
          JSON.stringify({ error: "Nome da empresa inválido (2-200 caracteres)" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!company.cnpj || !validateCNPJ(company.cnpj)) {
        return new Response(
          JSON.stringify({ error: "CNPJ inválido (14 dígitos)" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    if (!contact?.email || !validateEmail(contact.email)) {
      return new Response(
        JSON.stringify({ error: "E-mail inválido" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const passwordError = await checkPassword(contact?.password, {
      email: contact?.email,
      full_name: contact?.full_name,
      company: company?.name,
    });
    if (passwordError) {
      return new Response(
        JSON.stringify({ error: passwordError }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!contact?.full_name || typeof contact.full_name !== "string" || contact.full_name.trim().length < 2 || contact.full_name.length > 200) {
      return new Response(
        JSON.stringify({ error: "Nome completo inválido (2-200 caracteres)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Sanitize inputs
    const sanitizedCompanyName = company?.name.trim() ?? null;
    const sanitizedCNPJ = company?.cnpj.replace(/[.\-\/]/g, "") ?? null;
    const sanitizedEmail = contact.email.trim().toLowerCase();
    const sanitizedFullName = contact.full_name.trim();
    const sanitizedPhone = toE164BrPhone(contact.phone); // E.164 canônico (BRL-207)
    const sanitizedRole = contact.role?.trim() || null;

    const allowExisting = body.allow_existing === true;

    // Check if CNPJ already exists. Com allow_existing a empresa encontrada é
    // reaproveitada (cliente recorrente) em vez de barrar o cadastro.
    let existingCompany: { id: string; name: string } | null = null;
    if (sanitizedCNPJ) {
      const { data } = await supabaseAdmin
        .from("companies")
        .select("id, name")
        .eq("cnpj", sanitizedCNPJ)
        .maybeSingle();
      existingCompany = (data as { id: string; name: string } | null) ?? null;

      if (existingCompany && !allowExisting) {
        return new Response(
          JSON.stringify({ error: "Este CNPJ já possui cadastro na plataforma. Se você não consegue acessar, entre em contato com nosso suporte." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Reject if a fully-registered profile already exists for this email
    // (i.e. the user has an associated company). Profiles without a
    // company_id are treated as recoverable — bootstrap_account will reuse
    // the existing auth.users row and re-bind the profile to the new company.
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, company_id")
      .eq("email", sanitizedEmail)
      .maybeSingle();

    if (existingProfile?.company_id && !allowExisting) {
      return new Response(
        JSON.stringify({ error: "Este e-mail já possui cadastro. Tente fazer login ou recuperar sua senha." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // BRL-300 guard: an account that already holds a non-client role (internal
    // staff) must never be reused as the client contact of a new company —
    // bootstrap would overwrite the staff profile and bind it to the company.
    if (existingProfile) {
      const { data: existingRole } = await supabaseAdmin
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", existingProfile.id)
        .eq("product", "vanguard")
        .neq("role", "client")
        .limit(1)
        .maybeSingle();
      if (existingRole) {
        log.warn("staff_email_rejected", { userId: existingProfile.id, role: existingRole.role });
        return new Response(
          JSON.stringify({ error: "Este e-mail já possui cadastro. Tente fazer login ou recuperar sua senha." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Empresa nova só quando ela veio no payload E ainda não existe (com
    // allow_existing, CNPJ conhecido = empresa reaproveitada).
    const willCreateCompany = !!company && !existingCompany;

    // Auto-assign CS with fewest companies (load-balanced round-robin).
    // Só faz sentido quando o cadastro cria empresa — o CS é atribuído a ela.
    let assignedCSUserId: string | null = null;

    // 1. Get all CS user IDs from user_roles_v2
    const { data: csRoles } = willCreateCompany
      ? await supabaseAdmin
          .schema("shared")
          .from("user_roles_v2")
          .select("user_id")
          .eq("product", "vanguard")
          .eq("role", "cs")
      : { data: [] as Array<{ user_id: string }> };

    const csUserIds = (csRoles || []).map((r: { user_id: string }) => r.user_id);

    if (csUserIds.length > 0) {
      // 2. Filter to only active, non-test CS users
      const { data: csProfiles } = await supabaseAdmin
        .from("profiles")
        .select("id, email")
        .in("id", csUserIds)
        .eq("is_active", true);

      const activeCS = (csProfiles || []).filter(
        (p: { id: string; email: string }) =>
          !p.email?.endsWith(".teste@vanguard.com.br") &&
          !p.email?.endsWith(".test@vanguard.com.br")
      );

      if (activeCS.length > 0) {
        // 3. Count current CS assignments per user
        const activeCSIds = activeCS.map((c: { id: string }) => c.id);
        const { data: assignments } = await supabaseAdmin
          .from("company_team_members")
          .select("user_id")
          .in("user_id", activeCSIds)
          .eq("role", "cs");

        const countMap = new Map<string, number>();
        for (const id of activeCSIds) countMap.set(id, 0);
        for (const a of assignments || []) {
          countMap.set(a.user_id, (countMap.get(a.user_id) || 0) + 1);
        }

        // 4. Pick the CS with the fewest assignments
        activeCSIds.sort((a: string, b: string) => (countMap.get(a) || 0) - (countMap.get(b) || 0));
        assignedCSUserId = activeCSIds[0];
        log.info("cs_auto_assigned", { csUserId: assignedCSUserId, companyCount: countMap.get(assignedCSUserId!) });
      }
    }

    // Fallback to env default if no active CS found
    if (willCreateCompany && !assignedCSUserId) {
      const fallbackId = Deno.env.get("DEFAULT_CS_USER_ID") || "f0e8e289-3f0b-47d6-9dff-5ea7cf5df3d1";
      const { data: csUser } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", fallbackId)
        .single();
      if (csUser) assignedCSUserId = fallbackId;
      log.warn("cs_fallback_used", { csUserId: assignedCSUserId });
    }

    // 1. Create the company (quando veio no payload e ainda não existe)
    let newCompany: { id: string; name: string } | null = existingCompany;
    if (willCreateCompany) {
      const companyInsert: Record<string, unknown> = {
        name: sanitizedCompanyName,
        cnpj: sanitizedCNPJ,
        journey_status: "client_pending_approval",
        is_active: false, // Aguarda aprovação manual pelo CS/Admin
      };

      if (assignedCSUserId) {
        companyInsert.chat_recipient_user_id = assignedCSUserId;
      }

      const { data: created, error: companyError } = await supabaseAdmin
        .from("companies")
        .insert(companyInsert)
        .select()
        .single();

      if (companyError) {
        log.error("company_creation_failed", { error: String(companyError) });
        return new Response(
          JSON.stringify({ error: "Erro ao criar empresa. Tente novamente." }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      newCompany = created as { id: string; name: string };

      // 1.1 Add auto-assigned CS to company_team_members
      if (assignedCSUserId) {
        await supabaseAdmin.from("company_team_members").insert({
          company_id: newCompany.id,
          user_id: assignedCSUserId,
          role: "cs",
          is_primary: true,
        });
      }
    }

    // 2. Bootstrap the account (auth.users + shared.profiles).
    //    Profiles without a company_id are treated as recoverable orphans —
    //    we reuse the existing auth row and bind the profile to the new company.
    const bootstrap = await bootstrapAccount(supabaseAdmin, {
      email: sanitizedEmail,
      full_name: sanitizedFullName,
      phone: sanitizedPhone,
      company_id: newCompany?.id ?? null,
      auth: { kind: "password", password: contact.password },
      on_existing: "reuse",
    });
    if (isBootstrapError(bootstrap)) {
      // Rollback: delete the company we just created (nunca uma preexistente)
      if (willCreateCompany && newCompany) {
        await supabaseAdmin.from("companies").delete().eq("id", newCompany.id);
      }
      log.error("bootstrap_account_failed", { code: bootstrap.code, error: bootstrap.error });
      const msg = bootstrap.code === "email_taken"
        ? "Este e-mail já possui cadastro. Tente fazer login ou recuperar sua senha."
        : "Não foi possível criar sua conta. Verifique os dados e tente novamente.";
      return new Response(
        JSON.stringify({ error: msg }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const newUserId = bootstrap.user_id;

    // 2.1 Campos opcionais do perfil (BRL-310): redes pessoais + aceite de
    //     termos. bootstrapAccount cobre full_name/phone/company_id; aqui só
    //     complementamos o que a página /cadastro coleta. Best-effort.
    const profilePatch: Record<string, unknown> = {};
    const igPersonal = optStr(contact.instagram_personal, 120)?.replace(/^@+/, "") ?? null;
    const liPersonal = optStr(contact.linkedin_personal, 300);
    const ttPersonal = optStr(contact.tiktok_personal, 120)?.replace(/^@+/, "") ?? null;
    if (igPersonal) profilePatch.instagram_personal = igPersonal;
    if (liPersonal) profilePatch.linkedin_personal = liPersonal;
    if (ttPersonal) profilePatch.tiktok_personal = ttPersonal;
    if (contact.accepted_terms === true) profilePatch.accepted_terms_at = new Date().toISOString();
    if (Object.keys(profilePatch).length > 0) {
      const { error: profilePatchError } = await supabaseAdmin
        .from("profiles")
        .update(profilePatch)
        .eq("id", newUserId);
      if (profilePatchError) {
        log.error("profile_patch_failed", { error: String(profilePatchError) });
      }
    }

    // 3. Add client role if the user has no vanguard role yet. Na v2 a PK é
    //    (user_id, product, role), então um upsert cego criaria uma linha
    //    'client' AO LADO de um role existente (ex.: cs) — por isso o check
    //    explícito: um órfão recuperado mantém o role que já tinha.
    const { data: existingRole, error: roleCheckError } = await supabaseAdmin
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", newUserId)
      .eq("product", "vanguard")
      .limit(1)
      .maybeSingle();

    if (roleCheckError) {
      log.error("role_check_failed", { error: String(roleCheckError) });
    } else if (!existingRole) {
      const { error: roleError } = await supabaseAdmin
        .schema("shared")
        .from("user_roles_v2")
        .insert({ user_id: newUserId, product: "vanguard", role: "client" });

      if (roleError) {
        log.error("role_insert_failed", { error: String(roleError) });
      }
    }

    // 4. Convidado pelo CS que se cadastrou sem empresa (o /cadastro do
    //    BRL-310 cria só a conta): ganha uma empresa com o próprio nome, senão
    //    não aparece em "Sem produtos" e o CS não tem onde liberar o produto.
    //    A função só age se o e-mail tem convite em client_invites, a conta
    //    não tem empresa e não é da equipe. Best-effort: nunca barra o cadastro.
    if (!newCompany) {
      const { data: conviteCompanyId, error: conviteErr } = await supabaseAdmin.rpc(
        "garantir_empresa_do_convidado",
        { p_user_id: newUserId },
      );
      if (conviteErr) {
        log.error("invitee_company_failed", { userId: newUserId, error: String(conviteErr.message ?? conviteErr) });
      } else if (conviteCompanyId) {
        log.info("invitee_company_created", { userId: newUserId, companyId: conviteCompanyId });
      }
    }

    // 4.1 Produtos marcados no convite do CS: liberados agora, para o cliente
    //     já entrar com acesso no primeiro login. A função não faz nada sem
    //     convite pendente para este e-mail. Best-effort.
    {
      const { data: convitesAplicados, error: aplicarErr } = await supabaseAdmin.rpc(
        "aplicar_convites_do_usuario",
        { p_user_id: newUserId },
      );
      if (aplicarErr) {
        log.error("invite_products_failed", { userId: newUserId, error: String(aplicarErr.message ?? aplicarErr) });
      } else if (convitesAplicados) {
        log.info("invite_products_granted", { userId: newUserId, invites: convitesAplicados });
      }
    }

    // 5. Create company contact record (só na empresa que acabamos de criar —
    //    numa empresa preexistente o contato principal já é de alguém)
    if (willCreateCompany && newCompany) {
      const { error: contactError } = await supabaseAdmin
        .from("company_contacts")
        .insert({
          company_id: newCompany.id,
          name: sanitizedFullName,
          email: sanitizedEmail,
          phone: sanitizedPhone,
          role: sanitizedRole,
          is_primary: true,
          is_decision_maker: true,
        });

      if (contactError) {
        log.error("contact_insert_failed", { error: String(contactError) });
      }
    }

    // 6. Match referral capture — só registra se o código veio na request E
    //    bate com um match.profiles existente. Falhas aqui não bloqueiam o
    //    cadastro (best-effort).
    const refCode = typeof body.referral_code === "string" ? body.referral_code.trim() : "";
    if (refCode) {
      try {
        const matchSchema = supabaseAdmin.schema("match");
        const { data: referrerProfile } = await matchSchema
          .from("profiles")
          .select("id, company_id")
          .eq("referral_code", refCode)
          .maybeSingle();
        const referrerCompanyId = (referrerProfile as { company_id?: string } | null)?.company_id;
        if (referrerCompanyId && referrerCompanyId !== newCompany?.id) {
          // Acha o "dono" do código (qualquer membro da company referrer —
          // pertença em users_companies, Fase 3 TI-390)
          const { data: ownerRow } = await supabaseAdmin
            .schema("shared")
            .from("users_companies")
            .select("user_id")
            .eq("company_id", referrerCompanyId)
            .order("granted_at", { ascending: true })
            .limit(1)
            .maybeSingle();
          const referrerUserId = (ownerRow as { user_id?: string } | null)?.user_id;
          if (referrerUserId) {
            await matchSchema.from("referrals").insert({
              referrer_user_id: referrerUserId,
              referral_code: refCode,
              invited_email: sanitizedEmail,
              invited_user_id: newUserId,
              status: "joined",
              joined_at: new Date().toISOString(),
            });
            log.info("match_referral_captured", {
              referrerCompanyId,
              invitedUserId: newUserId,
            });

            // Notifica o referrer (email + WhatsApp). Best-effort.
            try {
              const { data: referrerInfo } = await supabaseAdmin
                .from("profiles")
                .select("email, phone, full_name")
                .eq("id", referrerUserId)
                .maybeSingle();
              const referrerEmail = (referrerInfo as { email?: string } | null)?.email;
              const referrerPhone = (referrerInfo as { phone?: string } | null)?.phone;
              const referrerName =
                (referrerInfo as { full_name?: string } | null)?.full_name ?? "Você";

              const perfilUrl = `${APP_URL.replace(/\/$/, "")}/match/perfil`;
              const tplVars = {
                referrer_name: referrerName,
                invited_name: sanitizedFullName,
                invited_company: sanitizedCompanyName ?? "",
                invited_email: sanitizedEmail,
                perfil_url: perfilUrl,
              };

              const emailTpl = await loadAndRenderTemplate(
                supabaseAdmin,
                "referral_joined",
                "email",
                tplVars,
              );
              if (referrerEmail && emailTpl) {
                await sendReferralEmail(referrerEmail, emailTpl.subject ?? "", emailTpl.body);
              }

              const waTpl = await loadAndRenderTemplate(
                supabaseAdmin,
                "referral_joined",
                "whatsapp",
                tplVars,
              );
              if (referrerPhone && waTpl) {
                // A instância do Match (Match › Configurações › WhatsApp); sem ela, não envia.
                const wa = await loadMatchWhatsAppInstance(supabaseAdmin);
                if (wa) await sendWhatsApp(wa, formatPhone(referrerPhone), waTpl.body);
              }
            } catch (notifyErr) {
              log.error("referrer_notification_failed", { error: String(notifyErr) });
            }
          }
        } else if (!referrerProfile) {
          log.info("match_referral_code_invalid", { code: refCode });
        }
      } catch (refErr) {
        log.error("match_referral_capture_failed", { error: String(refErr) });
      }
    }

    // 7. E-mail de boas-vindas (BRL-182). Best-effort: uma falha aqui NUNCA
    //    bloqueia o cadastro — sendWelcomeEmail nunca lança e só logamos o
    //    resultado. A conta nasce pendente de aprovação, então o e-mail
    //    confirma o recebimento e explica os próximos passos.
    if (body.send_welcome_email !== false) {
      try {
        const welcome = await sendWelcomeEmail(sanitizedEmail, {
          full_name: sanitizedFullName,
          company_name: sanitizedCompanyName ?? "",
          login_url: `${APP_URL.replace(/\/$/, "")}/login`,
        });
        if (welcome.status === "failed") {
          log.error("welcome_email_failed", { error: welcome.error });
        } else {
          log.info("welcome_email", { status: welcome.status });
        }
      } catch (welcomeErr) {
        log.error("welcome_email_exception", { error: String(welcomeErr) });
      }
    }

    log.info("success", {
      companyId: newCompany?.id ?? null,
      userId: newUserId,
      companyCreated: willCreateCompany,
      userCreated: bootstrap.created,
      durationMs: performance.now() - t0,
    });
    // `created` diz ao caller se isto é conta nova (pode mandar senha
    // temporária) ou reaproveitada (a senha do payload NÃO foi aplicada).
    return new Response(
      JSON.stringify({
        success: true,
        company: newCompany
          ? { id: newCompany.id, name: newCompany.name, created: willCreateCompany }
          : null,
        user: { id: newUserId, email: sanitizedEmail, created: bootstrap.created },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Erro interno. Tente novamente mais tarde." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
