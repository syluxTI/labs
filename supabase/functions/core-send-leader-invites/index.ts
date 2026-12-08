/**
 * core-send-leader-invites
 *
 * Imersão wizard — Passo 1 "Confirmar líderes e enviar convites".
 *
 * For every `leader_contact` in the engagement's active cycle where
 * `invited_at IS NULL` and `removed_at IS NULL`:
 *   1. mint a `core.booking_tokens` row (purpose = `entrevista_lider`,
 *      host_user_id = engagements.cs_user_id → o CS conduz a entrevista);
 *   2. POST to Resend with the booking-link email;
 *   3. update `invited_at = now()`.
 *
 * Per-contact try/catch — one bad address doesn't block the rest. Failures
 * are returned to the caller so the UI can surface them.
 *
 * Authorization: staff OR the engagement's owner. Mirrors
 * core-add-leader-contact.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  buildBookingEmail,
  generateBookingToken,
} from "../_shared/core-booking-invite.ts";

interface Payload {
  engagement_id: string;
}

interface SendFailure {
  contact_id: string;
  email: string;
  message: string;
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
    // Prefer the CORE/Consultoria-specific key (sender domain wired up for
    // brl-labs consulting). Falls back to the legacy `RESEND_API_KEY` so
    // older deployments keep working until everyone migrates.
    const resendKey =
      Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
      Deno.env.get("RESEND_API_KEY");
    // Fallback aponta pro domínio prod — em local dev, set PUBLIC_APP_URL
    // ou SITE_URL no .env.local pra apontar pra http://localhost:8080.
    const publicAppUrl =
      Deno.env.get("PUBLIC_APP_URL") ??
      Deno.env.get("SITE_URL") ??
      "https://brllabs.com.br";
    // Default aponta pra `mail.brleducacao.com.br` — único domínio verificado
    // na conta Resend `ti.brl.edu` em 2026-05. Override via Secret
    // `CORE_EMAIL_FROM` quando o domínio principal `brleducacao.com.br` for
    // verificado (basta setar a Secret, sem precisar redeploy).
    const emailFrom =
      Deno.env.get("CORE_EMAIL_FROM") ??
      Deno.env.get("COMPANY_EMAIL_FROM") ??
      "BRL Labs CORE <noreply@mail.brleducacao.com.br>";

    if (!resendKey) {
      return jsonResponse(
        {
          error: "CONSULTORIA_RESEND_API_KEY (or RESEND_API_KEY) not configured",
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
    const { engagement_id } = payload;
    if (!engagement_id) {
      return jsonResponse({ error: "engagement_id é obrigatório." }, 400);
    }

    const [{ data: engagement, error: engErr }, { data: isStaff }] = await Promise.all([
      admin
        .schema("core")
        .from("engagements")
        .select("id, company_id, owner_user_id, cs_user_id")
        .eq("id", engagement_id)
        .maybeSingle(),
      admin.rpc("is_internal_staff", { _user_id: callerId }),
    ]);
    if (engErr) return jsonResponse({ error: engErr.message }, 500);
    if (!engagement) return jsonResponse({ error: "Engagement não encontrado." }, 404);
    const authorized = isStaff === true || engagement.owner_user_id === callerId;
    if (!authorized) {
      return jsonResponse(
        { error: "Apenas staff ou o dono do engagement podem enviar convites." },
        403,
      );
    }

    // O host das entrevistas de líder é o CS responsável pelo cliente
    // (engagements.cs_user_id). Sem CS atribuído não há agenda pra oferecer
    // no link público — recusa o envio com uma mensagem acionável em vez de
    // gerar links que abrem vazios.
    const csUserId = engagement.cs_user_id as string | null;
    if (!csUserId) {
      return jsonResponse(
        {
          error: "Atribua um CS ao cliente antes de enviar os convites dos líderes.",
          code: "cs_not_assigned",
        },
        409,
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

    const { data: pending, error: pendingErr } = await admin
      .schema("core")
      .from("leader_contacts")
      .select("id, full_name, email")
      .eq("engagement_id", engagement_id)
      .is("removed_at", null)
      .is("invited_at", null);
    if (pendingErr) return jsonResponse({ error: pendingErr.message }, 500);

    if (!pending || pending.length === 0) {
      return jsonResponse({
        success: true,
        invited: 0,
        failures: [],
        message: "Nenhum líder pendente para convidar.",
      });
    }

    let invited = 0;
    const failures: SendFailure[] = [];
    const baseAppUrl = publicAppUrl.replace(/\/$/, "");

    for (const contact of pending) {
      const bookingToken = generateBookingToken(24);

      const { data: tokenRow, error: tokenErr } = await admin
        .schema("core")
        .from("booking_tokens")
        .insert({
          token: bookingToken,
          purpose: "entrevista_lider",
          leader_contact_id: contact.id,
          engagement_id,
          cycle_id: cycle.id,
          // Rastreabilidade: grava o CS atual como host. A fonte de verdade
          // no booking é `engagements.cs_user_id` resolvido em runtime
          // (sobrevive a troca de CS), mas registrar aqui ajuda auditoria.
          host_user_id: csUserId,
        })
        // `expires_at` volta do default do banco (now() + 14 dias) e alimenta
        // o texto de validade do email — nada de literal do lado do código.
        .select("token, expires_at")
        .single();
      if (tokenErr) {
        failures.push({
          contact_id: contact.id,
          email: contact.email,
          message: tokenErr.message,
        });
        continue;
      }

      try {
        const bookingUrl = `${baseAppUrl}/core/book/${bookingToken}`;
        const { subject, html } = buildBookingEmail({
          full_name: contact.full_name,
          company_name: companyName,
          booking_url: bookingUrl,
          expires_at: tokenRow!.expires_at as string,
          variant: "first",
        });
        const resp = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: emailFrom,
            to: [contact.email],
            subject,
            html,
          }),
        });
        if (!resp.ok) {
          const msg = await resp.text();
          console.error("resend_failed", contact.id, msg);
          // Clean up the token so a retry can mint a fresh one.
          await admin
            .schema("core")
            .from("booking_tokens")
            .delete()
            .eq("token", bookingToken);
          failures.push({
            contact_id: contact.id,
            email: contact.email,
            message: msg.slice(0, 500),
          });
          continue;
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("resend_threw", contact.id, msg);
        await admin
          .schema("core")
          .from("booking_tokens")
          .delete()
          .eq("token", bookingToken);
        failures.push({
          contact_id: contact.id,
          email: contact.email,
          message: msg,
        });
        continue;
      }

      const { error: updateErr } = await admin
        .schema("core")
        .from("leader_contacts")
        .update({ invited_at: new Date().toISOString() })
        .eq("id", contact.id);
      if (updateErr) {
        // Email already went out — log the inconsistency but count it as
        // invited so the user doesn't get a double email on retry.
        console.error("invited_at_update_failed", contact.id, updateErr.message);
      }
      invited++;
    }

    return jsonResponse({
      success: true,
      invited,
      failures,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
