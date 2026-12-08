/**
 * core-resend-leader-invite
 *
 * Reenvia (ou envia pela primeira vez, se o disparo original falhou) o link de
 * agendamento da entrevista de um líder. Acionado pelo botão "Reenviar convite"
 * no card do líder, no kanban da Imersão.
 *
 * Fluxo:
 *   1. mint de um token NOVO em `core.booking_tokens`;
 *   2. POST no Resend com o email (variant "resend");
 *   3. só depois do email confirmado, invalida os tokens anteriores não
 *      consumidos (`superseded_at` + `expires_at = now()`).
 *
 * A ordem importa: se o Resend falhar, apagamos o token novo e o líder
 * continua com o link antigo válido. Invalidar antes de enviar deixaria o
 * líder sem link nenhum quando o email não sai.
 *
 * Authorization: staff OR the engagement's owner. O engagement é resolvido a
 * partir do contato — nunca aceito do body.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  buildBookingEmail,
  generateBookingToken,
} from "../_shared/core-booking-invite.ts";

interface Payload {
  leader_contact_id: string;
}

/**
 * Janela mínima entre dois envios para o mesmo líder. Espelhada em
 * `RESEND_COOLDOWN_MINUTES` de `src/pages/core/engagements/fase1/imersaoModel.ts`
 * (Deno não importa de `src/`) — mudar aqui exige mudar lá.
 */
const COOLDOWN_MINUTES = 10;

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
    const resendKey =
      Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
      Deno.env.get("RESEND_API_KEY");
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
          error: "CONSULTORIA_RESEND_API_KEY (or RESEND_API_KEY) not configured",
          code: "config_missing",
          message:
            "Serviço de e-mail indisponível. Avise o time interno para reenviar o convite.",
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
    const { data: userRes, error: userErr } = await admin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (userErr || !userRes.user) {
      return jsonResponse({ error: "Invalid token" }, 401);
    }
    const callerId = userRes.user.id;

    const { leader_contact_id } = (await req.json()) as Payload;
    if (!leader_contact_id) {
      return jsonResponse({ error: "leader_contact_id é obrigatório." }, 400);
    }

    // ── 1. Contato + engagement ───────────────────────────────────────────
    const { data: contact, error: contactErr } = await admin
      .schema("core")
      .from("leader_contacts")
      .select("id, engagement_id, full_name, email, removed_at, invited_at")
      .eq("id", leader_contact_id)
      .maybeSingle();
    if (contactErr) return jsonResponse({ error: contactErr.message }, 500);
    if (!contact) {
      return jsonResponse({ error: "Líder não encontrado.", code: "contact_missing" }, 404);
    }
    if (contact.removed_at) {
      return jsonResponse(
        {
          error: "Esse líder foi removido do acompanhamento.",
          code: "contact_removed",
        },
        409,
      );
    }

    const engagementId = contact.engagement_id as string;

    const [{ data: engagement, error: engErr }, { data: isStaff }] =
      await Promise.all([
        admin
          .schema("core")
          .from("engagements")
          .select("id, company_id, owner_user_id, cs_user_id")
          .eq("id", engagementId)
          .maybeSingle(),
        admin.rpc("is_internal_staff", { _user_id: callerId }),
      ]);
    if (engErr) return jsonResponse({ error: engErr.message }, 500);
    if (!engagement) return jsonResponse({ error: "Engagement não encontrado." }, 404);
    if (isStaff !== true && engagement.owner_user_id !== callerId) {
      return jsonResponse(
        { error: "Apenas staff ou o dono do engagement podem reenviar convites." },
        403,
      );
    }

    // ── 2. Guardas ────────────────────────────────────────────────────────
    // Já agendou? A checagem é por reunião ATIVA, não por `consumed_at`: quando
    // uma entrevista é cancelada o token continua consumido, e é justamente o
    // caso em que o dono mais precisa reenviar.
    const { data: activeMeetings, error: meetingsErr } = await admin
      .schema("core")
      .from("meetings")
      .select("id, status")
      .eq("leader_contact_id", leader_contact_id)
      .eq("kind", "entrevista_lider")
      .neq("status", "cancelled")
      .limit(1);
    if (meetingsErr) return jsonResponse({ error: meetingsErr.message }, 500);
    if (activeMeetings && activeMeetings.length > 0) {
      return jsonResponse(
        {
          error: "Esse líder já tem entrevista agendada.",
          code: "already_booked",
        },
        409,
      );
    }

    const csUserId = engagement.cs_user_id as string | null;
    if (!csUserId) {
      return jsonResponse(
        {
          error: "Atribua um CS ao cliente antes de reenviar o convite.",
          code: "cs_not_assigned",
        },
        409,
      );
    }

    const { data: cycle, error: cycleErr } = await admin
      .schema("core")
      .from("cycles")
      .select("id")
      .eq("engagement_id", engagementId)
      .eq("status", "active")
      .maybeSingle();
    if (cycleErr) return jsonResponse({ error: cycleErr.message }, 500);
    if (!cycle) return jsonResponse({ error: "Ciclo ativo não encontrado." }, 409);

    const cooldownStart = new Date(
      Date.now() - COOLDOWN_MINUTES * 60_000,
    ).toISOString();

    const { data: recent, error: recentErr } = await admin
      .schema("core")
      .from("booking_tokens")
      .select("id, created_at")
      .eq("leader_contact_id", leader_contact_id)
      .gt("created_at", cooldownStart)
      .order("created_at", { ascending: false })
      .limit(1);
    if (recentErr) return jsonResponse({ error: recentErr.message }, 500);
    if (recent && recent.length > 0) {
      const elapsed = Date.now() - new Date(recent[0].created_at).getTime();
      return jsonResponse(
        {
          error: "Convite enviado há pouco. Aguarde antes de reenviar.",
          code: "cooldown",
          retry_after_seconds: Math.max(
            1,
            Math.ceil((COOLDOWN_MINUTES * 60_000 - elapsed) / 1000),
          ),
        },
        429,
      );
    }

    // ── 3. Token novo ─────────────────────────────────────────────────────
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

    const bookingToken = generateBookingToken(24);
    const { data: tokenRow, error: tokenErr } = await admin
      .schema("core")
      .from("booking_tokens")
      .insert({
        token: bookingToken,
        purpose: "entrevista_lider",
        leader_contact_id,
        engagement_id: engagementId,
        cycle_id: cycle.id,
        host_user_id: csUserId,
      })
      .select("id, token, expires_at")
      .single();
    if (tokenErr || !tokenRow) {
      return jsonResponse({ error: tokenErr?.message ?? "Falha ao criar o link." }, 500);
    }

    // Corrida de cooldown: dois cliques simultâneos passam os dois pela leitura
    // acima. Depois de inserir, quem encontrar outro token recente que não seja
    // o seu desiste — pior caso sem isso é um email duplicado.
    const { data: concurrent } = await admin
      .schema("core")
      .from("booking_tokens")
      .select("id")
      .eq("leader_contact_id", leader_contact_id)
      .gt("created_at", cooldownStart)
      .neq("id", tokenRow.id)
      .limit(1);
    if (concurrent && concurrent.length > 0) {
      await admin
        .schema("core")
        .from("booking_tokens")
        .delete()
        .eq("id", tokenRow.id);
      return jsonResponse(
        {
          error: "Convite enviado há pouco. Aguarde antes de reenviar.",
          code: "cooldown",
          retry_after_seconds: COOLDOWN_MINUTES * 60,
        },
        429,
      );
    }

    // ── 4. Email ──────────────────────────────────────────────────────────
    const baseAppUrl = publicAppUrl.replace(/\/$/, "");
    const bookingUrl = `${baseAppUrl}/core/book/${bookingToken}`;
    const { subject, html } = buildBookingEmail({
      full_name: contact.full_name,
      company_name: companyName,
      booking_url: bookingUrl,
      expires_at: tokenRow.expires_at as string,
      // Primeiro envio que falhou lá atrás não deve chegar como "reenvio" —
      // para o líder, é a primeira vez que ele vê o convite.
      variant: contact.invited_at ? "resend" : "first",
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
          to: [contact.email],
          subject,
          html,
        }),
      });
      if (!resp.ok) {
        const msg = await resp.text();
        console.error("resend_failed", leader_contact_id, msg);
        await admin
          .schema("core")
          .from("booking_tokens")
          .delete()
          .eq("id", tokenRow.id);
        return jsonResponse(
          {
            error: msg.slice(0, 500),
            code: "delivery_failed",
            message:
              "Não conseguimos entregar o e-mail para esse endereço. Verifique se está escrito corretamente.",
          },
          502,
        );
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("resend_threw", leader_contact_id, msg);
      await admin
        .schema("core")
        .from("booking_tokens")
        .delete()
        .eq("id", tokenRow.id);
      return jsonResponse({ error: msg, code: "unreachable" }, 502);
    }

    // ── 5. Invalida os links antigos (só agora) ───────────────────────────
    const nowIso = new Date().toISOString();
    const { error: supersedeErr } = await admin
      .schema("core")
      .from("booking_tokens")
      .update({ superseded_at: nowIso, expires_at: nowIso })
      .eq("leader_contact_id", leader_contact_id)
      .is("consumed_at", null)
      .is("superseded_at", null)
      .neq("id", tokenRow.id);
    if (supersedeErr) {
      // Email já saiu. Os dois links funcionarem por 14 dias é ruim, mas menos
      // ruim do que falhar a operação inteira — o token novo é o que a UI mostra.
      console.error("supersede_failed", leader_contact_id, supersedeErr.message);
    }

    if (!contact.invited_at) {
      const { error: invitedErr } = await admin
        .schema("core")
        .from("leader_contacts")
        .update({ invited_at: nowIso })
        .eq("id", leader_contact_id);
      if (invitedErr) {
        console.error("invited_at_update_failed", leader_contact_id, invitedErr.message);
      }
    }

    return jsonResponse({
      success: true,
      expires_at: tokenRow.expires_at,
      email: contact.email,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro inesperado";
    console.error("core-resend-leader-invite", message);
    return jsonResponse({ error: message }, 500);
  }
});
