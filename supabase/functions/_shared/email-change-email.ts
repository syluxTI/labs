// Helper compartilhado: e-mail de confirmação de TROCA DE EMAIL da conta
// (edge function request-email-change). Enviado SOMENTE para o email ATUAL
// (antigo) do usuário — decisão de produto BRL-202: é o dono da caixa atual
// quem autoriza a mudança.
//
// Mesma marca/cores e mesmo padrão de envio via Resend do welcome-email.ts.

const EMAIL_FROM =
  Deno.env.get("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

const SUPPORT_EMAIL = "contas@brleducacao.com.br";

export type EmailChangeEmailStatus = "sent" | "skipped" | "failed";

export interface EmailChangeEmailResult {
  status: EmailChangeEmailStatus;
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

export interface EmailChangeEmailParams {
  full_name: string;
  old_email: string;
  new_email: string;
  /** Link de confirmação (página /conta/confirmar-email?token=...). */
  confirm_url: string;
  /** Validade em minutos, só para o texto. */
  expires_minutes: number;
}

export function buildEmailChangeEmail(params: EmailChangeEmailParams): string {
  const firstName = escapeHtml(
    params.full_name.split(" ")[0] || params.full_name || "Olá",
  );
  const oldEmail = escapeHtml(params.old_email);
  const newEmail = escapeHtml(params.new_email);
  const confirmUrl = escapeHtml(params.confirm_url);
  const expires = Math.round(params.expires_minutes);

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
      <h1 style="margin:0 0 16px;font-size:21px;font-weight:800;color:#1f2733;line-height:1.3;">Confirme a troca do seu email, ${firstName}</h1>
      <p style="margin:0 0 20px;font-size:15px;color:#51606e;line-height:1.6;">Recebemos um pedido para alterar o email de acesso da sua conta na plataforma BRL:</p>
    </td></tr>

    <tr><td style="padding:0 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="background:#e9edf1;border-radius:8px;padding:20px 26px;">
          <p style="margin:0 0 8px;font-size:14px;color:#51606e;line-height:1.5;">Email atual</p>
          <p style="margin:0 0 16px;font-size:15px;font-weight:700;color:#2f3a4a;line-height:1.4;">${oldEmail}</p>
          <p style="margin:0 0 8px;font-size:14px;color:#51606e;line-height:1.5;">Novo email</p>
          <p style="margin:0;font-size:15px;font-weight:700;color:#2f3a4a;line-height:1.4;">${newEmail}</p>
        </td>
      </tr></table>
    </td></tr>

    <tr><td align="center" style="padding:32px 40px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" style="border-radius:6px;background:#2f3a4a;">
          <a href="${confirmUrl}" target="_blank" style="display:block;padding:14px 36px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Confirmar troca de email</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td style="padding:24px 40px 36px;">
      <p style="margin:0 0 12px;font-size:13px;color:#8593a1;line-height:1.6;">
        O link vale por ${expires} minutos. Depois de confirmar, use o novo email para entrar na plataforma — sua senha continua a mesma.
      </p>
      <p style="margin:0;font-size:13px;color:#8593a1;line-height:1.6;">
        Não foi você quem pediu? Ignore este email — nada muda na sua conta — ou fale com o suporte em
        <a href="mailto:${SUPPORT_EMAIL}" style="color:#2b6cb0;text-decoration:none;">${SUPPORT_EMAIL}</a>.
      </p>
    </td></tr>
  </table>

</td></tr></table>
</body></html>`;
}

// Envia via Resend. Diferente do welcome-email (best-effort), aqui o email É o
// fluxo: o caller precisa saber se falhou para avisar o usuário.
export async function sendEmailChangeEmail(
  params: EmailChangeEmailParams,
): Promise<EmailChangeEmailResult> {
  if (!RESEND_KEY) return { status: "skipped", error: "no_resend_key" };

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_KEY}`,
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [params.old_email],
        subject: "Confirme a troca do email da sua conta BRL",
        html: buildEmailChangeEmail(params),
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}
