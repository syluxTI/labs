/**
 * Convite de agendamento da entrevista de líder (CORE): geração do token e
 * template do email.
 *
 * Compartilhado por `core-send-leader-invites` (primeiro envio) e
 * `core-resend-leader-invite` (reenvio). O prazo de validade sai sempre do
 * `expires_at` que o banco devolveu no INSERT do token — nunca de um literal
 * "14 dias", senão o email e o card da Imersão podem discordar.
 *
 * ⚠️ Deploy: `.github/workflows/deploy-supabase.yml` filtra `$3 != "_shared"`
 * ao montar a lista de funções mudadas. Editar SÓ este arquivo não deploya
 * nada — é preciso tocar o `index.ts` de algum consumidor no mesmo push.
 */

export type BookingEmailVariant = "first" | "resend";

/** url-safe base64 of `bytes` random bytes (no padding). */
export function generateBookingToken(bytes = 24): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let bin = "";
  for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Dias inteiros (arredondando para cima) até `expiresAt`. Mínimo 1. */
function daysUntil(expiresAt: string, now = new Date()): number {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  return Math.max(1, Math.ceil(ms / 86_400_000));
}

export interface BookingEmailParams {
  full_name: string;
  company_name: string;
  booking_url: string;
  /** `expires_at` do token recém-criado (ISO). */
  expires_at: string;
  variant: BookingEmailVariant;
}

/** Core-themed transactional email for the booking link. */
export function buildBookingEmail(
  params: BookingEmailParams,
): { subject: string; html: string } {
  const { full_name, company_name, booking_url, expires_at, variant } = params;
  const firstName = escapeHtml(full_name.split(" ")[0] ?? full_name);
  const safeCompany = escapeHtml(company_name);
  const safeUrl = escapeHtml(booking_url);
  const days = daysUntil(expires_at);
  const isResend = variant === "resend";

  const subject = isResend
    ? `${full_name.split(" ")[0]}, seu novo link para agendar a entrevista CORE — ${company_name}`
    : `${full_name.split(" ")[0]}, agende sua entrevista CORE — ${company_name}`;

  const heading = isResend
    ? "Seu novo link de agendamento."
    : "Agende sua entrevista CORE.";

  const intro = isResend
    ? `Reenviamos o link para você marcar a entrevista com o time CS da BRL Labs no programa CORE — <strong style="color:#0a0a0a;">${safeCompany}</strong>.
      Use este e-mail: <strong style="color:#0a0a0a;">o link enviado anteriormente não vale mais</strong>.`
    : `Você foi convidado(a) para uma entrevista com o time CS da BRL Labs no programa CORE — <strong style="color:#0a0a0a;">${safeCompany}</strong>.
      Escolha o melhor dia e horário no link abaixo.`;

  const html = `<!DOCTYPE html>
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
    <h1 style="margin:0;font-family:'Inter',sans-serif;font-size:26px;font-weight:800;color:#0a0a0a;line-height:1.2;letter-spacing:-0.5px;">${heading}</h1>
    <p style="margin:12px 0 0;font-family:'Inter',sans-serif;font-size:15px;color:#525252;line-height:1.6;">
      ${intro}
    </p>
  </td></tr>
  <tr><td style="padding:28px 40px 0;" align="center">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
      <td align="center" style="border-radius:14px;background:#E63534;">
        <a href="${safeUrl}" target="_blank" style="display:block;padding:18px 40px;font-family:'Inter',sans-serif;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.3px;text-align:center;">Escolher dia e horário &nbsp;&rarr;</a>
      </td>
    </tr></table>
    <p style="margin:14px 0 0;font-family:'Inter',sans-serif;font-size:11px;color:#a8a29e;text-align:center;">Este link expira em ${days} dia${days === 1 ? "" : "s"}.</p>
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
<p style="margin:20px 0 0;font-family:'Inter',sans-serif;font-size:11px;color:#a8a29e;text-align:center;">Você recebeu este email porque foi cadastrado(a) como contato no programa CORE — ${safeCompany}.</p>
</td></tr></table>
</body></html>`;

  return { subject, html };
}
