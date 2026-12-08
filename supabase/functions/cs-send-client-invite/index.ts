import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { conviteE164, enviarConviteWhatsApp } from "../_shared/convite-whatsapp.ts";

// cs-send-client-invite: CS dispara um convite de cadastro pra um cliente
// FUTURO direto da aba /vanguard/cadastros (e do Hub).
//
// NÃO cria conta auth. Faz:
//   1. resolve a empresa do convidado: a existente que o CS escolheu
//      (company_id) ou uma nova com o nome informado (new_company_name; o
//      convidado vira o contato principal). Uma das duas é obrigatória.
//   2. grava uma linha em public.client_invites (empresa, produtos, quem enviou)
//   3. aplica o convite agora (aplicar_convite): libera os produtos marcados
//      na empresa e, se o e-mail JÁ tem conta, põe a pessoa nela. Sem conta,
//      ela entra na empresa ao se cadastrar (trigger em shared.profiles) e o
//      register-company tenta de novo o que exigia um membro (Core, Maestro).
//   4. manda um email branded com link de cadastro (botão → cs-invite-open,
//      que rastreia a abertura e redireciona pro /login?signup=1)
//
// Caller deve ser admin ou cs.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
// Marca BRL Educação (não herda COMPANY_EMAIL_FROM, que é "BRL Labs").
// Mesmo domínio verificado no Resend usado pelas outras functions.
const EMAIL_FROM =
  Deno.env.get("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

const PRODUCT_LABELS: Record<string, string> = {
  vanguard: "Vanguard",
  maestro: "Maestro",
  core: "Core",
  match: "Match",
  academia: "Academia Empresarial do Gestor",
};
const ALLOWED_PRODUCTS = Object.keys(PRODUCT_LABELS);

interface InvitePayload {
  email: string;
  full_name?: string | null;
  whatsapp?: string | null;
  products: string[];
  /** Plano do Maestro (obrigatório quando "maestro" está em products). */
  maestro_plan?: "pro" | "business" | null;
  /** Empresa existente à qual o convidado pertence... */
  company_id?: string | null;
  /** ...ou o nome de uma empresa nova, criada aqui com o convidado como contato. */
  new_company_name?: string | null;
}

const MAESTRO_PLANS = ["pro", "business"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/** Token URL-safe de 24 bytes (mesmo padrão de core-send-leader-invites). */
function makeToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const SUPPORT_EMAIL = "contas@brleducacao.com.br";

// Email no formato/cores da BRL Educação (ver mockup). Lista os conteúdos
// liberados num box; quando Vanguard está entre os produtos, deixa EXPLÍCITO
// que o cliente também terá acesso completo às Trilhas de capacitação
// (áreas reais vindas de trilha_modulos). Sem Vanguard, nada de trilhas.
function buildInviteEmail(params: {
  full_name: string;
  product_labels: string[];
  trilha_areas: string[]; // vazio quando Vanguard não foi marcado
  link_url: string;
}): string {
  const firstName = escapeHtml(
    params.full_name.split(" ")[0] ?? params.full_name,
  );
  const safeUrl = escapeHtml(params.link_url);

  const bullet = (text: string) =>
    `<p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#2f3a4a;line-height:1.4;">* ${escapeHtml(
      text,
    )}</p>`;

  const productBullets = params.product_labels.map(bullet).join("");

  let trilhasBlock = "";
  if (params.trilha_areas.length > 0) {
    const trilhaBullets = params.trilha_areas
      .map((a) => bullet(`Trilha de ${a}`))
      .join("");
    trilhasBlock = `
        <p style="margin:4px 0 12px;font-size:14px;font-weight:600;color:#51606e;line-height:1.5;">E acesso completo às Trilhas de capacitação:</p>
        ${trilhaBullets}
        ${bullet("... e muito mais!")}`;
  }

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#eceef0;font-family:Arial,Helvetica,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eceef0;">
<tr><td align="center" style="padding:24px 16px 40px;">

  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;">
    <tr><td align="center" style="padding:20px 0 24px;">
      <span style="font-size:22px;font-weight:800;color:#2f3a4a;letter-spacing:-0.3px;">BRL Educação</span>
    </td></tr>
  </table>

  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
    <tr><td style="padding:36px 40px 0;">
      <h1 style="margin:0 0 16px;font-size:21px;font-weight:800;color:#1f2733;line-height:1.3;">Oi, ${firstName}!</h1>
      <p style="margin:0 0 20px;font-size:15px;color:#51606e;line-height:1.6;">Você recebeu acesso ao(s) seguinte(s) conteúdo(s):</p>
    </td></tr>

    <tr><td style="padding:0 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="background:#e9edf1;border-radius:8px;padding:22px 26px 8px;">
          ${productBullets}${trilhasBlock}
        </td>
      </tr></table>
    </td></tr>

    <tr><td align="center" style="padding:32px 40px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" style="border-radius:6px;background:#2f3a4a;">
          <a href="${safeUrl}" target="_blank" style="display:block;padding:14px 36px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Acessar Agora</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td style="padding:24px 40px 36px;">
      <p style="margin:0;font-size:14px;color:#51606e;line-height:1.6;">
        Se você ficou alguma dúvida, envie um email para a nossa equipe de suporte ao cliente em
        <a href="mailto:${SUPPORT_EMAIL}" style="color:#2b6cb0;text-decoration:none;">${SUPPORT_EMAIL}</a>.
      </p>
    </td></tr>
  </table>

</td></tr></table>
</body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── Auth: caller deve ser admin OU cs ─────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization header" }, 401);
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Empty bearer token" }, 401);

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const [anonRes, adminRes] = await Promise.all([
      anonClient.auth.getUser(token),
      admin.auth.getUser(token),
    ]);
    const caller = anonRes.data.user ?? adminRes.data.user ?? null;
    if (!caller) return json({ error: "Unauthorized" }, 401);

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

    // ── Payload ───────────────────────────────────────────────────
    const payload = (await req.json()) as InvitePayload;
    const email = (payload.email ?? "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "E-mail inválido" }, 400);
    }
    const products = Array.isArray(payload.products) ? payload.products : [];
    if (products.length === 0) {
      return json({ error: "Selecione ao menos um produto" }, 400);
    }
    const invalid = products.filter((p) => !ALLOWED_PRODUCTS.includes(p));
    if (invalid.length > 0) {
      return json({ error: `Produto(s) inválido(s): ${invalid.join(", ")}` }, 400);
    }
    const maestroPlan = products.includes("maestro")
      ? (payload.maestro_plan ?? "pro")
      : null;
    if (maestroPlan && !MAESTRO_PLANS.includes(maestroPlan)) {
      return json({ error: "Plano do Maestro inválido" }, 400);
    }
    const fullName = (payload.full_name ?? "").trim() || email.split("@")[0];

    const whatsappRaw = (payload.whatsapp ?? "").trim();
    const whatsapp = whatsappRaw ? conviteE164(whatsappRaw) : null;
    if (whatsappRaw && !whatsapp) {
      return json({ error: "WhatsApp inválido: informe DDD + número" }, 400);
    }

    const companyIdParam = (payload.company_id ?? "").trim();
    const newCompanyName = (payload.new_company_name ?? "").trim().slice(0, 200);
    if (!companyIdParam && !newCompanyName) {
      return json({ error: "Escolha a empresa do cliente ou crie uma nova" }, 400);
    }
    if (companyIdParam && !UUID_RE.test(companyIdParam)) {
      return json({ error: "Empresa inválida" }, 400);
    }

    // ── Empresa do convidado ──────────────────────────────────────
    // Escolhida pelo CS, ou criada agora com o nome informado. A nova nasce
    // inativa e com o convidado como contato principal: é por esse contato
    // que a tela de Cadastros a mostra e que ele entra nela ao se cadastrar.
    let company: { id: string; name: string; created: boolean };
    if (companyIdParam) {
      const { data: found, error: findErr } = await admin
        .from("companies")
        .select("id, name")
        .eq("id", companyIdParam)
        .maybeSingle();
      if (findErr) return json({ error: `company lookup: ${findErr.message}` }, 500);
      if (!found) return json({ error: "Empresa não encontrada" }, 404);
      company = { id: found.id, name: found.name, created: false };
    } else {
      const { data: created, error: createErr } = await admin
        .from("companies")
        .insert({
          name: newCompanyName,
          source: "convite",
          journey_status: "client_registered",
          is_active: false,
        })
        .select("id, name")
        .single();
      if (createErr || !created) {
        return json({ error: `company insert: ${createErr?.message ?? "sem retorno"}` }, 500);
      }
      company = { id: created.id, name: created.name, created: true };
      const { error: contactErr } = await admin.from("company_contacts").insert({
        company_id: company.id,
        name: fullName,
        email,
        is_primary: true,
        is_decision_maker: true,
      });
      if (contactErr) {
        console.error("company_contacts insert falhou", contactErr.message);
      }
    }

    // ── Grava o convite ───────────────────────────────────────────
    const inviteToken = makeToken();
    const { data: invite, error: insErr } = await admin
      .from("client_invites")
      .insert({
        token: inviteToken,
        sent_by: caller.id,
        client_email: email,
        client_name: payload.full_name?.trim() || null,
        client_whatsapp: whatsapp,
        products,
        maestro_plan: maestroPlan,
        company_id: company.id,
      })
      .select("id")
      .single();
    if (insErr) return json({ error: `invite insert: ${insErr.message}` }, 500);

    // ── Aplica agora ──────────────────────────────────────────────
    // Produtos na empresa e, se o e-mail já tem conta, a pessoa dentro dela.
    // Produto que exige um membro (Core, Maestro pago) numa empresa ainda sem
    // ninguém fica em produtos_erro e é tentado de novo no cadastro.
    // Best-effort: o convite já está gravado e o e-mail sai de qualquer jeito.
    let productsGranted = false;
    let productsError: string | null = null;
    const { error: aplicarErr } = await admin.rpc("aplicar_convite", {
      p_invite_id: invite.id,
    });
    if (aplicarErr) {
      console.error("aplicar_convite falhou", aplicarErr.message);
      productsError = aplicarErr.message;
    } else {
      const { data: applied } = await admin
        .from("client_invites")
        .select("produtos_liberados_em, produtos_erro")
        .eq("id", invite.id)
        .maybeSingle();
      productsGranted = !!applied?.produtos_liberados_em;
      productsError = applied?.produtos_erro ?? null;
    }
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    // ── Manda o email branded ─────────────────────────────────────
    let emailStatus: "sent" | "skipped" | "failed" = "skipped";
    let emailError: string | null = null;

    const linkUrl = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/cs-invite-open?token=${encodeURIComponent(inviteToken)}`;

    if (RESEND_KEY) {
      // Trilhas só acompanham o Vanguard. Quando marcado, busca as áreas reais
      // de trilha_modulos (ex.: "Finanças | Módulo 1 — ..." → "Finanças"),
      // ignora as internas (BRL Onboarding) e mostra no email.
      let trilhaAreas: string[] = [];
      if (products.includes("vanguard")) {
        const { data: mods } = await admin
          .schema('vanguard')
          .from("trilha_modulos")
          .select("title")
          .order("sort_order", { ascending: true });
        const seen = new Set<string>();
        for (const m of mods ?? []) {
          const area = String((m as { title: string }).title)
            .split("|")[0]
            .trim();
          if (!area || /^brl/i.test(area)) continue;
          if (!seen.has(area)) seen.add(area);
        }
        trilhaAreas = [...seen].slice(0, 4);
        if (trilhaAreas.length === 0) {
          trilhaAreas = ["Finanças", "Marketing Digital"];
        }
      }

      const html = buildInviteEmail({
        full_name: fullName,
        product_labels: products.map((p) => PRODUCT_LABELS[p]),
        trilha_areas: trilhaAreas,
        link_url: linkUrl,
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
            subject: `${fullName.split(" ")[0]}, seu acesso aos conteúdos BRL Educação está liberado`,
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
    } else {
      emailError = "no_resend_key";
    }

    const whats = await enviarConviteWhatsApp(admin, {
      phone: whatsapp,
      vars: {
        nome: fullName,
        produtos: products.map((p) => PRODUCT_LABELS[p]).join(", "),
        empresa: company.name,
        link: linkUrl,
      },
      trackId: invite.id,
    });
    const { error: whatsUpdErr } = await admin
      .from("client_invites")
      .update({ whatsapp_status: whats.status, whatsapp_error: whats.error })
      .eq("id", invite.id);
    if (whatsUpdErr) {
      console.error("client_invites whatsapp_status update falhou", whatsUpdErr.message);
    }

    return json({
      success: true,
      invite_id: invite.id,
      company,
      whatsapp: whatsapp,
      whatsapp_status: whats.status,
      whatsapp_error: whats.error,
      // true = todos os produtos marcados estão ativos na empresa; false = algum
      // ficou pendente (products_error) para o cadastro do cliente.
      products_granted: productsGranted,
      products_error: productsError,
      account_exists: !!existingProfile?.id,
      email_status: emailStatus,
      email_error: emailError,
    });
  } catch (err) {
    console.error("cs-send-client-invite exception", err);
    return json({ error: (err as Error).message }, 500);
  }
});
