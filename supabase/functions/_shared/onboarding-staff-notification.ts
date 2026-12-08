// E-mail interno de notificação de ação do cliente no onboarding pós-contrato
// ClickSign. Enviado ao time fixo abaixo pelo cron da clicksign-extract-contract
// ao processar a fila automations.onboarding_notifications.
//
// Eventos: email_visualizado (pixel) | form_preenchido | primeiro_login.
// Mesma marca e padrão Resend dos demais e-mails (onboarding-email.ts).

const EMAIL_FROM =
  Deno.env.get("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

export const STAFF_NOTIFICATION_RECIPIENTS = [
  "beatrizcavalcante@brleducacao.com.br",
  "julianoalves@brleducacao.com.br",
  "rafaelamaria@brleducacao.com.br",
  "nayaraalmeida@brleducacao.com.br",
  "mariaeduardasouza@brleducacao.com.br",
  "geisalopes@brleducacao.com.br",
];

const PRODUCT_LABEL: Record<string, string> = {
  iron: "IRON BUSINESS",
  vanguard: "Programa Vanguard I.E",
};

export type StaffNotificationEvent =
  | "email_visualizado"
  | "form_preenchido"
  | "primeiro_login";

const EVENT_LABEL: Record<StaffNotificationEvent, string> = {
  email_visualizado: "visualizou o e-mail de onboarding",
  form_preenchido: "preencheu o formulário de onboarding",
  primeiro_login: "entrou na plataforma pela primeira vez",
};

export interface StaffNotificationParams {
  event_type: StaffNotificationEvent;
  /** Quando o evento aconteceu (ISO). */
  event_at: string;
  produto: string;
  /** Nome do representante extraído do contrato. */
  cliente_nome: string | null;
  razao_social: string | null;
  /** E-mail do cliente no contrato. */
  cliente_email: string;
  document_key: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBrasilia(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function buildStaffNotificationSubject(
  params: StaffNotificationParams,
): string {
  const quem = params.razao_social ?? params.cliente_nome ?? params.cliente_email;
  return `Onboarding: ${EVENT_LABEL[params.event_type]} — ${quem}`;
}

export function buildStaffNotificationEmail(
  params: StaffNotificationParams,
): string {
  const evento = escapeHtml(EVENT_LABEL[params.event_type]);
  const nome = escapeHtml(params.cliente_nome ?? "—");
  const empresa = escapeHtml(params.razao_social ?? "—");
  const email = escapeHtml(params.cliente_email);
  const produto = escapeHtml(PRODUCT_LABEL[params.produto] ?? params.produto);
  const quando = escapeHtml(formatBrasilia(params.event_at));
  const doc = escapeHtml(params.document_key);

  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 14px 6px 0;font-size:14px;color:#8593a1;white-space:nowrap;">${label}</td><td style="padding:6px 0;font-size:14px;color:#1f2733;font-weight:600;">${value}</td></tr>`;

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><style>@media only screen and (max-width:480px){.card-pad{padding-left:20px !important;padding-right:20px !important;}}</style></head>
<body style="margin:0;padding:0;background-color:#eceef0;font-family:Arial,Helvetica,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eceef0;">
<tr><td align="center" style="padding:24px 16px 40px;">

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">
    <tr><td align="center" style="padding:20px 0 24px;">
      <span style="font-size:22px;font-weight:800;color:#2f3a4a;letter-spacing:-0.3px;">BRL Educação</span>
    </td></tr>
  </table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
    <tr><td class="card-pad" style="padding:36px 40px 8px;">
      <h1 style="margin:0 0 16px;font-size:19px;font-weight:800;color:#1f2733;line-height:1.35;">Ação do cliente: ${evento}</h1>
      <p style="margin:0 0 16px;font-size:14px;color:#51606e;line-height:1.6;">Atualização automática do onboarding pós-contrato:</p>
    </td></tr>

    <tr><td class="card-pad" style="padding:0 40px 8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f6f8;border-radius:8px;">
        <tr><td style="padding:16px 22px;">
          <table role="presentation" cellpadding="0" cellspacing="0">
            ${row("Cliente", nome)}
            ${row("Empresa", empresa)}
            ${row("E-mail", email)}
            ${row("Produto", produto)}
            ${row("Quando", quando)}
          </table>
        </td></tr>
      </table>
    </td></tr>

    <tr><td class="card-pad" style="padding:16px 40px 32px;">
      <p style="margin:0;font-size:12px;color:#8593a1;line-height:1.6;">
        E-mail automático da automação de onboarding — não precisa responder.
        Contrato ClickSign: <span style="font-family:Consolas,Menlo,monospace;">${doc}</span>
      </p>
    </td></tr>
  </table>

</td></tr></table>
</body></html>`;
}

export interface StaffNotificationResult {
  status: "sent" | "skipped" | "failed";
  error: string | null;
}

export async function sendStaffNotification(
  params: StaffNotificationParams,
): Promise<StaffNotificationResult> {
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
        to: STAFF_NOTIFICATION_RECIPIENTS,
        subject: buildStaffNotificationSubject(params),
        html: buildStaffNotificationEmail(params),
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}
