/**
 * core-manage-leader
 *
 * Gerenciamento pós-promoção de líderes definitivos do CORE. Três ações:
 *
 *   - `update`: atualiza nome, email e/ou senha. Usado quando o dono
 *     precisa corrigir cadastro do líder ou resetar acesso (esqueceu
 *     senha sem ter acesso ao email, por exemplo).
 *   - `block`: bloqueia o líder no engagement. Marca o
 *     `engagement_participants` como inativo e revoga
 *     `shared.product_access` do produto CORE. A conta `auth.users`
 *     continua viva — política do produto é "nunca excluir, só bloquear".
 *   - `unblock`: reverte o bloqueio. Reativa o participant e reativa
 *     `product_access` do CORE. Idempotente.
 *
 * Auth: staff OR engagement owner. Mesmo gate de
 * `core-promote-leader-to-platform`.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { checkPassword } from "../_shared/password.ts";

type Pilar = "gestao" | "pessoas" | "operacao" | "receita";

const VALID_PILARES: readonly Pilar[] = ["gestao", "pessoas", "operacao", "receita"];

const PILAR_LABELS: Record<Pilar, string> = {
  gestao: "Gestão",
  pessoas: "Pessoas",
  operacao: "Operação",
  receita: "Receita",
};

function normalizePilares(
  input: Pilar | Pilar[] | null | undefined,
): Pilar[] | null | undefined {
  if (input === undefined) return undefined;
  if (input === null) return null;
  const arr = Array.isArray(input) ? input : [input];
  const out: Pilar[] = [];
  for (const p of arr) {
    if (!(VALID_PILARES as readonly string[]).includes(p)) return undefined;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

interface BasePayload {
  engagement_id: string;
  user_id: string;
}

interface UpdatePayload extends BasePayload {
  action: "update";
  full_name?: string;
  email?: string;
  password?: string;
  /** Pilares pelos quais o líder é responsável. Single ou array. null limpa. */
  pilar_responsavel?: Pilar | Pilar[] | null;
}

interface BlockPayload extends BasePayload {
  action: "block";
}

interface UnblockPayload extends BasePayload {
  action: "unblock";
}

type Payload = UpdatePayload | BlockPayload | UnblockPayload;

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

/**
 * Core-themed transactional email for the password-setup link. Same layout
 * as `core-promote-leader-to-platform`; copied here so updating an email
 * (which invalidates the old set-password link) can re-issue a fresh one.
 */
function buildSetPasswordEmail(params: {
  full_name: string;
  company_name: string;
  pilares: Pilar[];
  link_url: string;
}): string {
  const { full_name, company_name, pilares, link_url } = params;
  const firstName = escapeHtml(full_name.split(" ")[0] ?? full_name);
  const safeCompany = escapeHtml(company_name);
  const safePilar = escapeHtml(
    pilares.length > 0
      ? pilares.map((p) => PILAR_LABELS[p]).join(" e ")
      : "do programa",
  );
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
    <h1 style="margin:0;font-family:'Inter',sans-serif;font-size:26px;font-weight:800;color:#0a0a0a;line-height:1.2;letter-spacing:-0.5px;">Seu novo email do CORE.</h1>
    <p style="margin:12px 0 0;font-family:'Inter',sans-serif;font-size:15px;color:#525252;line-height:1.6;">
      O dono da <strong style="color:#0a0a0a;">${safeCompany}</strong> atualizou o email de acesso da sua conta como líder de
      <strong style="color:#0a0a0a;">${safePilar}</strong> no programa CORE. Clique abaixo pra definir uma senha nova e continuar acessando.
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
<p style="margin:20px 0 0;font-family:'Inter',sans-serif;font-size:11px;color:#a8a29e;text-align:center;">Você recebeu este email porque o dono da ${safeCompany} alterou o email de acesso da sua conta CORE.</p>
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

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Auth gate: Bearer token + role check (staff OR engagement owner).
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
    const { engagement_id, user_id, action } = payload;

    if (!engagement_id || !user_id || !action) {
      return jsonResponse(
        { error: "engagement_id, user_id e action são obrigatórios." },
        400,
      );
    }
    if (action !== "update" && action !== "block" && action !== "unblock") {
      return jsonResponse(
        { error: "action inválida — use 'update', 'block' ou 'unblock'." },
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
        .select("id, owner_user_id, company_id")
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
            "Apenas staff ou o dono do engagement podem gerenciar líderes.",
        },
        403,
      );
    }

    // Sanity: o user_id alvo realmente é participant deste engagement.
    const { data: participant, error: partErr } = await admin
      .schema("core")
      .from("engagement_participants")
      .select("id, user_id, pilar_responsavel")
      .eq("engagement_id", engagement_id)
      .eq("user_id", user_id)
      .maybeSingle();
    if (partErr) return jsonResponse({ error: partErr.message }, 500);
    if (!participant) {
      return jsonResponse(
        { error: "Líder não encontrado neste engagement." },
        404,
      );
    }

    if (action === "block") {
      // Desativa participação no engagement.
      const { error: blockErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .update({
          active: false,
          removed_at: new Date().toISOString(),
        })
        .eq("id", participant.id);
      if (blockErr) {
        return jsonResponse(
          { error: `block participant: ${blockErr.message}` },
          500,
        );
      }

      // Fase 3 TI-390: o acesso do líder vem da PERTENÇA na empresa do
      // engagement (users_companies ⋈ company_entitlements). Bloquear =
      // remover a pertença desta empresa — participações em outros
      // engagements têm pertença própria e não são afetadas. Best-effort.
      if (engagement.company_id) {
        const { error: revokeErr } = await admin
          .schema("shared")
          .from("users_companies")
          .delete()
          .eq("company_id", engagement.company_id)
          .eq("user_id", user_id);
        if (revokeErr) {
          console.warn(
            "users_companies delete failed (non-fatal):",
            revokeErr.message,
          );
        }
      }

      // Arquiva o leader_contact correspondente nesse engagement pra liberar
      // o pilar no dialog "Adicionar líder" da Imersão. Best-effort.
      const { data: profile } = await admin
        .schema("shared")
        .from("profiles")
        .select("email")
        .eq("id", user_id)
        .maybeSingle();
      const targetEmail = (profile as { email?: string } | null)?.email;
      if (targetEmail) {
        const { error: archiveErr } = await admin
          .schema("core")
          .from("leader_contacts")
          .update({
            removed_at: new Date().toISOString(),
            status: "archived",
          })
          .eq("engagement_id", engagement_id)
          .ilike("email", targetEmail)
          .is("removed_at", null);
        if (archiveErr) {
          console.warn(
            "leader_contact archive failed (non-fatal):",
            archiveErr.message,
          );
        }
      }

      return jsonResponse({
        success: true,
        action: "block",
        user_id,
        message:
          "Líder bloqueado. A conta continua existindo mas não tem mais acesso a este engagement.",
      });
    }

    if (action === "unblock") {
      // Reativa participação no engagement.
      const { error: unblockErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .update({
          active: true,
          removed_at: null,
        })
        .eq("id", participant.id);
      if (unblockErr) {
        return jsonResponse(
          { error: `unblock participant: ${unblockErr.message}` },
          500,
        );
      }

      // Reativa a pertença na empresa do engagement (Fase 3 TI-390).
      // Idempotente: se a linha já existe, no-op.
      const { error: regrantErr } = engagement.company_id
        ? await admin
            .schema("shared")
            .from("users_companies")
            .upsert(
              { company_id: engagement.company_id, user_id },
              { onConflict: "company_id,user_id", ignoreDuplicates: true },
            )
        : { error: null };

      // Restaura leader_contact arquivado no block (mesma engagement+email).
      // Best-effort — se não havia, no-op.
      const { data: unblockProfile } = await admin
        .schema("shared")
        .from("profiles")
        .select("email")
        .eq("id", user_id)
        .maybeSingle();
      const unblockEmail = (unblockProfile as { email?: string } | null)?.email;
      if (unblockEmail) {
        const { error: unarchiveErr } = await admin
          .schema("core")
          .from("leader_contacts")
          .update({ removed_at: null, status: "active" })
          .eq("engagement_id", engagement_id)
          .ilike("email", unblockEmail)
          .eq("status", "archived");
        if (unarchiveErr) {
          console.warn(
            "leader_contact unarchive failed (non-fatal):",
            unarchiveErr.message,
          );
        }
      }

      if (regrantErr) {
        console.warn(
          "users_companies regrant failed (non-fatal):",
          regrantErr.message,
        );
      }

      return jsonResponse({
        success: true,
        action: "unblock",
        user_id,
        message:
          "Líder desbloqueado. Acesso à plataforma e ao engagement reativado.",
      });
    }

    // action === "update"
    const updatePayload = payload as UpdatePayload;
    const { full_name, email, password } = updatePayload;
    const pilarInput = updatePayload.pilar_responsavel;
    const pilaresNormalized = normalizePilares(pilarInput);
    if (pilarInput !== undefined && pilaresNormalized === undefined) {
      return jsonResponse({ error: "Pilar inválido." }, 400);
    }

    const wantsPilarUpdate = pilarInput !== undefined;
    if (
      !full_name &&
      !email &&
      !password &&
      !wantsPilarUpdate
    ) {
      return jsonResponse(
        {
          error:
            "Informe pelo menos um campo: full_name, email, password ou pilar_responsavel.",
        },
        400,
      );
    }
    // Senha é opcional no update — só validamos quando veio uma.
    if (password) {
      const passwordError = await checkPassword(password, { email, full_name });
      if (passwordError) {
        return jsonResponse({ error: passwordError }, 400);
      }
    }

    // Look up the current email so we can detect a real email change and
    // know when to re-issue the set-password invite.
    const { data: currentUser } = await admin.auth.admin.getUserById(user_id);
    const currentEmail = currentUser?.user?.email?.toLowerCase() ?? null;
    const newEmail = email && email.trim() ? email.trim().toLowerCase() : null;
    const emailChanged = !!newEmail && newEmail !== currentEmail;

    // Update auth.users (email + password) via admin API.
    const authUpdates: { email?: string; password?: string; email_confirm?: boolean } = {};
    if (newEmail) {
      authUpdates.email = newEmail;
      authUpdates.email_confirm = true; // não força reverificação por email
    }
    if (password) {
      authUpdates.password = password;
    }
    if (Object.keys(authUpdates).length > 0) {
      const { error: authUpErr } = await admin.auth.admin.updateUserById(
        user_id,
        authUpdates,
      );
      if (authUpErr) {
        return jsonResponse(
          { error: `auth update: ${authUpErr.message}` },
          500,
        );
      }
    }

    // Update shared.profiles (full_name + email mirror).
    const profileUpdates: { full_name?: string; email?: string } = {};
    if (full_name && full_name.trim()) {
      profileUpdates.full_name = full_name.trim();
    }
    if (newEmail) {
      profileUpdates.email = newEmail;
    }
    if (Object.keys(profileUpdates).length > 0) {
      const { error: profUpErr } = await admin
        .schema("shared")
        .from("profiles")
        .update(profileUpdates)
        .eq("id", user_id);
      if (profUpErr) {
        // Auth já foi atualizado; logamos a inconsistência mas retornamos
        // sucesso pra não dar a impressão de que nada mudou.
        console.warn(
          "profile update failed (auth already updated):",
          profUpErr.message,
        );
      }
    }

    // Update engagement_participants.pilar_responsavel (array). cargo
    // re-syncs to the joined pilar labels when the dono swaps pilares —
    // matches the convention used by promote-leader-to-platform.
    if (wantsPilarUpdate) {
      const participantUpdates: {
        pilar_responsavel: Pilar[] | null;
        cargo?: string;
      } = { pilar_responsavel: pilaresNormalized ?? null };
      if (pilaresNormalized && pilaresNormalized.length > 0) {
        participantUpdates.cargo = pilaresNormalized
          .map((p) => PILAR_LABELS[p])
          .join(" / ");
      }
      const { error: partUpErr } = await admin
        .schema("core")
        .from("engagement_participants")
        .update(participantUpdates)
        .eq("id", participant.id);
      if (partUpErr) {
        return jsonResponse(
          { error: `participant update: ${partUpErr.message}` },
          500,
        );
      }
    }

    // Re-issue the set-password invite when the email changed — the old
    // link points at the old email and will fail on confirm. Best-effort:
    // failures don't roll back the update, we just surface them.
    let inviteSent = false;
    let inviteError: string | null = null;
    if (emailChanged) {
      const resendKey =
        Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
        Deno.env.get("RESEND_API_KEY");
      // Fallback aponta pro domínio prod — em local dev, set
      // PUBLIC_APP_URL ou SITE_URL no .env.local pra http://localhost:8080.
      const publicAppUrl =
        Deno.env.get("PUBLIC_APP_URL") ??
        Deno.env.get("SITE_URL") ??
        "https://brllabs.com.br";
      const emailFrom =
        Deno.env.get("CORE_EMAIL_FROM") ??
        Deno.env.get("COMPANY_EMAIL_FROM") ??
        "BRL Labs CORE <noreply@mail.brleducacao.com.br>";

      if (!resendKey) {
        inviteError = "Resend não configurado (CONSULTORIA_RESEND_API_KEY).";
      } else {
        // Pillar list for the email (post-update if dono set new ones,
        // otherwise the participant's existing array).
        const pilaresForEmail: Pilar[] = (() => {
          if (pilaresNormalized && pilaresNormalized.length > 0) {
            return pilaresNormalized;
          }
          const existing = (participant.pilar_responsavel ?? []) as string[];
          return existing.filter((p): p is Pilar =>
            (VALID_PILARES as readonly string[]).includes(p),
          );
        })();

        // Company name for the email subject/body.
        let companyName = "CORE";
        if (engagement) {
          const { data: eng } = await admin
            .schema("core")
            .from("engagements")
            .select("company_id")
            .eq("id", engagement_id)
            .maybeSingle();
          if (eng?.company_id) {
            const { data: company } = await admin
              .schema("shared")
              .from("companies")
              .select("name")
              .eq("id", eng.company_id)
              .maybeSingle();
            if (company?.name) companyName = company.name;
          }
        }

        const fullNameForEmail =
          (full_name && full_name.trim()) ||
          currentUser?.user?.user_metadata?.full_name ||
          newEmail;

        // Líderes do CORE — link DIRETO para visual CORE (/core/reset-password),
        // que já consome o token_hash sozinho. Não passa por /auth/confirm pra
        // evitar o PasswordRecoveryRedirect global (App.tsx) sequestrar a
        // navegação pra /reset-password genérico e derrubar a sessão de recovery
        // ("link inválido/expirado"). /core/reset-password é isento daquele redirect.
        const base = publicAppUrl.replace(/\/$/, "");
        const redirectTo = `${base}/core/reset-password`;
        const { data: linkData, error: linkErr } = await admin.auth.admin
          .generateLink({
            type: "recovery",
            email: newEmail!,
            options: { redirectTo },
          });
        if (linkErr || !linkData?.properties?.hashed_token) {
          inviteError = linkErr?.message ?? "Falha ao gerar link de set-password.";
        } else {
          const hashedToken = linkData.properties.hashed_token;
          const setPasswordUrl = `${base}/core/reset-password?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`;
          const html = buildSetPasswordEmail({
            full_name: fullNameForEmail,
            company_name: companyName,
            pilares: pilaresForEmail,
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
                to: [newEmail!],
                subject: `${fullNameForEmail.split(" ")[0]}, defina sua senha no novo email do CORE — ${companyName}`,
                html,
              }),
            });
            if (!resp.ok) {
              inviteError = (await resp.text()).slice(0, 500);
            } else {
              inviteSent = true;
            }
          } catch (e) {
            inviteError = e instanceof Error ? e.message : String(e);
          }
        }
      }
    }

    return jsonResponse({
      success: true,
      action: "update",
      user_id,
      updated: {
        full_name: !!full_name,
        email: !!email,
        password: !!password,
        pilar_responsavel: wantsPilarUpdate,
      },
      email_changed: emailChanged,
      invite_sent: inviteSent,
      invite_error: inviteError,
      message: emailChanged
        ? inviteSent
          ? "Líder atualizado. Email novo recebeu link pra definir senha."
          : "Líder atualizado, mas o reenvio do link falhou. Avise o líder e tente reenviar."
        : "Líder atualizado.",
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
