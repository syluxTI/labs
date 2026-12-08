/**
 * core-promote-leader-to-platform
 *
 * Promove um líder DEFINITIVO ao CORE depois da fase de Imersão. Distinto
 * do `core-send-leader-invites` (que manda convite pra agendar entrevista
 * a um *candidato* sem conta): aqui o líder vira usuário pleno da
 * plataforma, com acesso restrito ao produto CORE.
 *
 * Pipeline por contato:
 *   1. `bootstrapAccount` cria (ou reusa) auth.users + shared.profiles
 *      via `kind: 'password'` com senha aleatória — não dispara email
 *      do Supabase Auth, deixa a gente mandar email branded via Resend
 *      depois.
 *   2. UPSERT em `shared.product_access` (product='core') — reativa se
 *      tinha sido revogado, garante CORE-only sem Vanguard/Maestro.
 *   3. UPSERT em `core.engagement_participants` (active=true, pilar_responsavel)
 *      — torna o líder "ativo" no engagement com pilar atribuído.
 *   4. Se `leader_contact_id` foi passado, marca esse contato como
 *      `status='promoted'` linkando ao participant.
 *   5. `admin.auth.admin.generateLink({ type: 'recovery', email })` retorna
 *      `properties.hashed_token` sem disparar email — usamos como senha-
 *      reset link de "primeira definição" (semanticamente é primeira senha).
 *      Apontamos `next=/core/reset-password` (visual CORE), reservado para
 *      líderes definitivos; o `/reset-password` genérico fica com visual
 *      BRL Labs para todos os outros usuários.
 *   6. Envia email custom via Resend com botão "Definir senha →" apontando
 *      pra `${PUBLIC_APP_URL}/auth/confirm?token_hash=...&type=recovery&next=/core/reset-password`.
 *
 * Authorization: staff OR engagement owner. Espelha core-send-leader-invites.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  bootstrapAccount,
  isBootstrapError,
} from "../_shared/bootstrap-account.ts";

type Pilar = "gestao" | "pessoas" | "operacao" | "receita";

const VALID_PILARES: readonly Pilar[] = [
  "gestao",
  "pessoas",
  "operacao",
  "receita",
];

const PILAR_LABELS: Record<Pilar, string> = {
  gestao: "Gestão",
  pessoas: "Pessoas",
  operacao: "Operação",
  receita: "Receita",
};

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
  return out.length === 0 ? null : out;
}

interface Payload {
  engagement_id: string;
  full_name: string;
  email: string;
  /** Single Pilar or array — a leader can own multiple pilares. */
  pilar: Pilar | Pilar[];
  phone?: string | null;
  /** Opcional: se for promoção de um contato já existente, marca como promoted. */
  leader_contact_id?: string | null;
}

function jsonResponse(body: unknown, status = 200) {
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
    .replace(/"/g, "&quot;");
}

/** Core-themed transactional email for the password-setup link. */
function buildSetPasswordEmail(params: {
  full_name: string;
  company_name: string;
  pilares: Pilar[];
  link_url: string;
}): string {
  const { full_name, company_name, pilares, link_url } = params;
  const firstName = escapeHtml(full_name.split(" ")[0] ?? full_name);
  const safeCompany = escapeHtml(company_name);
  const safePilar = escapeHtml(pilares.map((p) => PILAR_LABELS[p]).join(" e "));
  const safeUrl = escapeHtml(link_url);
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:'Inter',system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f4;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.04),0 8px 30px rgba(0,0,0,0.06);">
  <tr><td style="padding:32px 40px 24px;">
    <span style="font-family:'Inter',sans-serif;font-size:22px;font-weight:900;color:#0a0a0a;letter-spacing:-0.5px;">BRL Labs</span>
    <span style="font-family:'Inter',sans-serif;font-size:10px;font-weight:700;color:#E63534;letter-spacing:2px;text-transform:uppercase;margin-left:8px;">CORE</span>
  </td></tr>
  <tr><td style="padding:0 40px;"><div style="height:1px;background:linear-gradient(90deg,#E63534,#f87171,#E63534);"></div></td></tr>
  <tr><td style="padding:32px 40px 0;">
    <p style="margin:0 0 4px;font-family:'Inter',sans-serif;font-size:14px;font-weight:600;color:#E63534;">Olá, ${firstName}</p>
    <h1 style="margin:0;font-family:'Inter',sans-serif;font-size:26px;font-weight:800;color:#0a0a0a;line-height:1.2;letter-spacing:-0.5px;">Você é o líder de ${safePilar} no CORE.</h1>
    <p style="margin:12px 0 0;font-family:'Inter',sans-serif;font-size:15px;color:#525252;line-height:1.6;">
      O time da <strong style="color:#0a0a0a;">${safeCompany}</strong> confirmou você como líder responsável pelo pilar
      <strong style="color:#0a0a0a;">${safePilar}</strong> no programa CORE. Defina sua senha pra acessar a plataforma e
      começar a acompanhar a execução do seu pilar.
    </p>
  </td></tr>
  <tr><td style="padding:28px 40px 0;" align="center">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
      <td align="center" style="border-radius:14px;background:#E63534;">
        <a href="${safeUrl}" target="_blank" style="display:block;padding:18px 40px;font-family:'Inter',sans-serif;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.3px;text-align:center;">Definir minha senha &nbsp;&rarr;</a>
      </td>
    </tr></table>
    <p style="margin:14px 0 0;font-family:'Inter',sans-serif;font-size:11px;color:#a8a29e;text-align:center;">Este link expira em 24 horas. Caso expire, peça ao dono pra reenviar.</p>
  </td></tr>
  <tr><td style="padding:24px 40px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="background:#fafaf9;border:1px solid #e7e5e4;border-radius:12px;padding:14px 18px;">
        <p style="margin:0;font-family:'Inter',sans-serif;font-size:13px;color:#525252;line-height:1.6;">
          Caso o botão não funcione, copie e cole esta URL no navegador:<br>
          <span style="word-break:break-all;color:#0a0a0a;font-size:12px;">${safeUrl}</span>
        </p>
      </td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:32px 40px 0;"><div style="height:1px;background:#e7e5e4;"></div></td></tr>
  <tr><td style="padding:20px 40px 28px;">
    <span style="font-family:'Inter',sans-serif;font-size:14px;font-weight:900;color:#0a0a0a;">BRL Labs</span>
    <span style="font-family:'Inter',sans-serif;font-size:11px;font-weight:500;color:#a8a29e;margin-left:6px;">Consultoria empresarial</span>
  </td></tr>
</table>
<p style="margin:20px 0 0;font-family:'Inter',sans-serif;font-size:11px;color:#a8a29e;text-align:center;">Você recebeu este email porque foi confirmado(a) como líder de pilar no programa CORE — ${safeCompany}.</p>
</td></tr></table>
</body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    // Same key precedence as core-send-leader-invites: prefer the CORE-specific
    // Resend key, fall back to the legacy generic one.
    const resendKey =
      Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
      Deno.env.get("RESEND_API_KEY");
    // Fallback aponta pro domínio prod — em local dev, set PUBLIC_APP_URL
    // ou SITE_URL no .env.local pra apontar pra http://localhost:8080.
    const publicAppUrl =
      Deno.env.get("PUBLIC_APP_URL") ??
      Deno.env.get("SITE_URL") ??
      "https://brllabs.com.br";
    const emailFrom =
      Deno.env.get("CORE_EMAIL_FROM") ??
      Deno.env.get("COMPANY_EMAIL_FROM") ??
      "BRL Labs CORE <noreply@mail.brleducacao.com.br>";

    if (!resendKey) {
      return jsonResponse(
        {
          error:
            "CONSULTORIA_RESEND_API_KEY (or RESEND_API_KEY) not configured",
          code: "config_missing",
          message:
            "Serviço de e-mail indisponível. Avise o time interno para configurar o Resend antes de enviar convites.",
        },
        503,
      );
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Auth: Bearer token + role check (staff OR engagement owner).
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
    const {
      engagement_id,
      full_name,
      email,
      pilar,
      phone,
      leader_contact_id,
    } = payload;

    if (!engagement_id || !full_name || !email || !pilar) {
      return jsonResponse(
        { error: "engagement_id, full_name, email e pilar são obrigatórios." },
        400,
      );
    }
    const pilares = normalizePilares(pilar);
    if (!pilares || pilares.length === 0) {
      return jsonResponse(
        {
          error: `Pilar inválido. Use um ou mais de: ${VALID_PILARES.join(", ")}.`,
        },
        400,
      );
    }

    const [
      { data: engagement, error: engErr },
      { data: isStaff },
    ] = await Promise.all([
      admin
        .schema("core")
        .from("engagements")
        .select("id, company_id, owner_user_id")
        .eq("id", engagement_id)
        .maybeSingle(),
      admin.rpc("is_internal_staff", { _user_id: callerId }),
    ]);
    if (engErr) return jsonResponse({ error: engErr.message }, 500);
    if (!engagement) {
      return jsonResponse({ error: "Engagement não encontrado." }, 404);
    }
    const authorized =
      isStaff === true || engagement.owner_user_id === callerId;
    if (!authorized) {
      return jsonResponse(
        {
          error:
            "Apenas staff ou o dono do engagement podem promover líderes ao CORE.",
        },
        403,
      );
    }

    // Active cycle (needed for participant insert).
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

    // Company name pra usar no email (best-effort).
    let companyName = "CORE";
    if (engagement.company_id) {
      const { data: company } = await admin
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", engagement.company_id)
        .maybeSingle();
      if (company?.name) companyName = company.name;
    }

    // Step 1 — bootstrap account (idempotent: reuses existing email).
    // `kind: 'password'` com senha aleatória cria a row sem disparar email
    // do Supabase Auth. O link real vem do `generateLink` depois.
    const randomPassword = crypto.randomUUID() + crypto.randomUUID();
    const bootResult = await bootstrapAccount(admin, {
      email,
      full_name,
      phone: phone ?? null,
      company_id: engagement.company_id,
      auth: { kind: "password", password: randomPassword },
      user_metadata: {
        invited_for: "core",
        engagement_id,
        pilar_responsavel: pilares,
        ...(leader_contact_id ? { promoted_from_contact_id: leader_contact_id } : {}),
      },
      on_existing: "reuse",
    });
    if (isBootstrapError(bootResult)) {
      return jsonResponse(
        {
          error: bootResult.error,
          code: bootResult.code,
          message: bootResult.error,
        },
        500,
      );
    }
    const newUserId = bootResult.user_id;

    // Step 2 — pertença na empresa do engagement (Fase 3 TI-390): o líder
    // herda o CORE via users_companies ⋈ company_entitlements da empresa.
    if (engagement.company_id) {
      const { error: paErr } = await admin
        .schema("shared")
        .from("users_companies")
        .upsert(
          { company_id: engagement.company_id, user_id: newUserId },
          { onConflict: "company_id,user_id", ignoreDuplicates: true },
        );
      if (paErr) {
        return jsonResponse({ error: `users_companies: ${paErr.message}` }, 500);
      }
    }

    // Step 3 — engagement_participant (active + pilar atribuído).
    const { data: existingPart } = await admin
      .schema("core")
      .from("engagement_participants")
      .select("id")
      .eq("engagement_id", engagement_id)
      .eq("user_id", newUserId)
      .maybeSingle();

    let participantId: string;
    if (existingPart) {
      const { error: updErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .update({
          active: true,
          removed_at: null,
          pilar_responsavel: pilares,
          cargo: pilares.map((p) => PILAR_LABELS[p]).join(" / "),
        })
        .eq("id", existingPart.id);
      if (updErr) {
        return jsonResponse(
          { error: `participants update: ${updErr.message}` },
          500,
        );
      }
      participantId = existingPart.id;
    } else {
      const { data: inserted, error: insErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .insert({
          engagement_id,
          user_id: newUserId,
          pilar_responsavel: pilares,
          cargo: pilares.map((p) => PILAR_LABELS[p]).join(" / "),
        })
        .select("id")
        .single();
      if (insErr) {
        return jsonResponse(
          { error: `participants insert: ${insErr.message}` },
          500,
        );
      }
      participantId = inserted.id;
    }

    // Step 4 — leader_contacts (opcional): se promovendo um contato existente.
    if (leader_contact_id) {
      const { error: lcErr } = await admin
        .schema("core")
        .from("leader_contacts")
        .update({
          status: "promoted",
          promoted_participant_id: participantId,
          invited_at: new Date().toISOString(),
        })
        .eq("id", leader_contact_id);
      if (lcErr) {
        // Log mas não bloqueia — o líder já foi promovido.
        console.warn("leader_contact update failed:", lcErr.message);
      }
    }

    // Step 5 — gera link de "recovery" (= set-password). Não dispara email.
    // O link aponta DIRETO para /core/reset-password (visual CORE), que já
    // consome o token_hash sozinho. Evitamos o hop por /auth/confirm porque o
    // PasswordRecoveryRedirect global (App.tsx) sequestra a navegação pós-evento
    // PASSWORD_RECOVERY pra /reset-password genérico — e a sessão de recovery
    // não sobrevive esse hop, derrubando o líder num "link inválido/expirado".
    // /core/reset-password é explicitamente isento daquele redirect.
    const base = publicAppUrl.replace(/\/$/, "");
    const redirectTo = `${base}/core/reset-password`;
    const { data: linkData, error: linkErr } = await admin.auth.admin
      .generateLink({
        type: "recovery",
        email,
        options: { redirectTo },
      });
    if (linkErr || !linkData?.properties?.hashed_token) {
      return jsonResponse(
        {
          error: linkErr?.message ?? "Falha ao gerar link de set-password.",
          code: "link_failed",
        },
        500,
      );
    }
    const hashedToken = linkData.properties.hashed_token;
    const setPasswordUrl = `${base}/core/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`;

    // Step 6 — envia email custom via Resend.
    const html = buildSetPasswordEmail({
      full_name,
      company_name: companyName,
      pilares,
      link_url: setPasswordUrl,
    });
    try {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [email],
          subject: `${full_name.split(" ")[0]}, defina sua senha pra acessar o CORE — ${companyName}`,
          html,
        }),
      });
      if (!resp.ok) {
        const msg = await resp.text();
        console.error("resend_failed", msg);
        return jsonResponse(
          {
            success: true,
            user_id: newUserId,
            participant_id: participantId,
            email_sent: false,
            email_error: msg.slice(0, 500),
            message:
              "Líder promovido mas o e-mail não foi enviado. Confira a configuração do Resend.",
          },
          200,
        );
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("resend_threw", msg);
      return jsonResponse(
        {
          success: true,
          user_id: newUserId,
          participant_id: participantId,
          email_sent: false,
          email_error: msg,
          message:
            "Líder promovido mas o e-mail não foi enviado. Confira a configuração do Resend.",
        },
        200,
      );
    }

    return jsonResponse({
      success: true,
      user_id: newUserId,
      participant_id: participantId,
      email_sent: true,
      message: "Líder promovido e email de definição de senha enviado.",
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
