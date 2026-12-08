// Helper compartilhado: e-mail de boas-vindas disparado logo após o cadastro
// self-service da empresa (edge function register-company).
//
// Autocontido de propósito — não depende de match.notification_templates nem
// de nenhuma outra tabela — pra que o envio seja o mais confiável possível
// (critério de aceite da BRL-182). Usa a mesma marca/cores da BRL Educação e
// o mesmo padrão de envio via Resend das demais functions
// (ver cs-send-client-invite).

const EMAIL_FROM =
  Deno.env.get("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";
const APP_URL =
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br";

const SUPPORT_EMAIL = "contas@brleducacao.com.br";

export type WelcomeEmailStatus = "sent" | "skipped" | "failed";

export interface WelcomeEmailResult {
  status: WelcomeEmailStatus;
  error: string | null;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface WelcomeEmailParams {
  full_name: string;
  company_name: string;
  /** Link pro login da plataforma. Default: APP_URL/login. */
  login_url?: string;
}

// E-mail no formato/cores da BRL Educação (mesmo template do convite de
// cliente). A conta nasce PENDENTE de aprovação manual (register-company grava
// company com is_active=false / journey_status=client_pending_approval), então
// o texto confirma o recebimento do cadastro e explica o próximo passo — a
// liberação de acesso após análise da nossa equipe.
export function buildWelcomeEmail(params: WelcomeEmailParams): string {
  const firstName = escapeHtml(
    params.full_name.split(" ")[0] ?? params.full_name,
  );
  const company = escapeHtml(params.company_name);
  const loginUrl = escapeHtml(
    params.login_url ?? `${APP_URL.replace(/\/$/, "")}/login`,
  );

  const step = (text: string) =>
    `<p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#2f3a4a;line-height:1.4;">* ${escapeHtml(
      text,
    )}</p>`;

  const steps = [
    step("Nossa equipe vai analisar e aprovar o seu cadastro."),
    step("Assim que liberado, você recebe a confirmação de acesso."),
    step("Aí é só entrar na plataforma e começar o seu diagnóstico."),
  ].join("");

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
      <h1 style="margin:0 0 16px;font-size:21px;font-weight:800;color:#1f2733;line-height:1.3;">Bem-vindo(a), ${firstName}!</h1>
      <p style="margin:0 0 20px;font-size:15px;color:#51606e;line-height:1.6;">${company ? `Recebemos o cadastro da <strong>${company}</strong> na plataforma BRL.` : `Recebemos o seu cadastro na plataforma BRL.`} Que bom ter você com a gente! 🎉</p>
      <p style="margin:0 0 20px;font-size:15px;color:#51606e;line-height:1.6;">Veja os próximos passos:</p>
    </td></tr>

    <tr><td style="padding:0 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="background:#e9edf1;border-radius:8px;padding:22px 26px 8px;">
          ${steps}
        </td>
      </tr></table>
    </td></tr>

    <tr><td align="center" style="padding:32px 40px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" style="border-radius:6px;background:#2f3a4a;">
          <a href="${loginUrl}" target="_blank" style="display:block;padding:14px 36px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Acessar a plataforma</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td style="padding:24px 40px 36px;">
      <p style="margin:0;font-size:14px;color:#51606e;line-height:1.6;">
        Ficou com alguma dúvida? Fale com a nossa equipe de suporte em
        <a href="mailto:${SUPPORT_EMAIL}" style="color:#2b6cb0;text-decoration:none;">${SUPPORT_EMAIL}</a>.
      </p>
    </td></tr>
  </table>

</td></tr></table>
</body></html>`;
}

// Envia o e-mail de boas-vindas via Resend. Best-effort: NUNCA lança — sempre
// resolve com um status pra que o caller (register-company) registre em log
// sem jamais bloquear o cadastro. `skipped` = sem chave Resend configurada.
export async function sendWelcomeEmail(
  to: string,
  params: WelcomeEmailParams,
): Promise<WelcomeEmailResult> {
  if (!RESEND_KEY) return { status: "skipped", error: "no_resend_key" };

  const firstName = params.full_name.split(" ")[0] ?? params.full_name;
  const html = buildWelcomeEmail(params);

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_KEY}`,
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [to],
        subject: `${firstName}, recebemos o seu cadastro na BRL 🚀`,
        html,
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}
