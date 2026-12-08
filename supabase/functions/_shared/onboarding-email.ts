// Helper compartilhado: e-mail com o magic link do formulário de onboarding
// pós-contrato ClickSign (fase 4). Enviado pela clicksign-extract-contract ao
// processar a fila pending_send. Mesma marca e padrão Resend dos demais
// e-mails (email-change-email.ts / welcome-email.ts).
//
// O link contém o token em claro — este módulo recebe a URL pronta e NUNCA a
// loga; quem chama também não deve logar.

const EMAIL_FROM =
  Deno.env.get("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

const SUPPORT_EMAIL = "contas@brleducacao.com.br";

const PRODUCT_LABEL: Record<string, string> = {
  iron: "IRON BUSINESS",
  vanguard: "Programa Vanguard I.E",
};

export type OnboardingEmailStatus = "sent" | "skipped" | "failed";

export interface OnboardingEmailResult {
  status: OnboardingEmailStatus;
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

export interface OnboardingEmailParams {
  /** Nome do representante extraído do contrato (para a saudação). */
  nome: string;
  /** iron | vanguard — vira o nome do programa no texto. */
  produto: string;
  /** E-mail do contrato (destinatário e resposta do desafio). */
  to: string;
  /** URL completa /onboarding/<token>. Não logar. */
  form_url: string;
  /** Validade em dias, só para o texto. */
  expires_days: number;
  /**
   * URL do pixel de visualização (onboarding-track?l=<link_id>) — notifica o
   * time quando o cliente abre o e-mail. Carrega o UUID do link, nunca o
   * token secreto. Opcional: sem ela o e-mail sai sem rastreio.
   */
  track_url?: string;
}

export function buildOnboardingEmail(params: OnboardingEmailParams): string {
  const firstName = escapeHtml(params.nome.split(" ")[0] || params.nome || "Olá");
  const productLabel = escapeHtml(PRODUCT_LABEL[params.produto] ?? params.produto);
  const formUrl = escapeHtml(params.form_url);
  const days = Math.round(params.expires_days);
  const trackPixel = params.track_url
    ? `<img src="${escapeHtml(params.track_url)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;">`
    : "";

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
    <tr><td class="card-pad" style="padding:36px 40px 0;">
      <h1 style="margin:0 0 16px;font-size:21px;font-weight:800;color:#1f2733;line-height:1.3;">Bem-vindo ao ${productLabel}, ${firstName}!</h1>
      <p style="margin:0 0 20px;font-size:15px;color:#51606e;line-height:1.6;">Seu contrato foi assinado com sucesso. Para começarmos, precisamos de algumas informações suas e da sua empresa — leva poucos minutos:</p>
    </td></tr>

    <tr><td align="center" class="card-pad" style="padding:16px 40px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" style="border-radius:6px;background:#2f3a4a;">
          <a href="${formUrl}" target="_blank" style="display:block;padding:14px 36px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Preencher formulário</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td class="card-pad" style="padding:24px 40px 36px;">
      <p style="margin:0 0 12px;font-size:13px;color:#8593a1;line-height:1.6;">
        Este link é pessoal e vale por ${days} dias. Ao abrir, confirme o seu e-mail (este mesmo endereço) para acessar o formulário.
      </p>
      <p style="margin:0;font-size:13px;color:#8593a1;line-height:1.6;">
        Dúvidas? Fale com a gente em
        <a href="mailto:${SUPPORT_EMAIL}" style="color:#2b6cb0;text-decoration:none;">${SUPPORT_EMAIL}</a>.
      </p>
    </td></tr>
  </table>

</td></tr></table>
${trackPixel}
</body></html>`;
}

// ─── E-mail de credenciais (fase 5: conta criada na submissão do form) ──────
//
// Contém a senha temporária em claro — este módulo NUNCA a loga; quem chama
// também não deve logar. A senha só existe em memória e neste e-mail.

export interface CredentialsEmailParams {
  /** Nome do cliente (saudação). */
  nome: string;
  /** iron | vanguard — vira o nome do programa no texto. */
  produto: string;
  /** E-mail de login (destinatário). */
  to: string;
  /** URL da página de login. */
  login_url: string;
  /** Senha temporária. Não logar. */
  temp_password: string;
}

export function buildCredentialsEmail(params: CredentialsEmailParams): string {
  const firstName = escapeHtml(params.nome.split(" ")[0] || params.nome || "Olá");
  const productLabel = escapeHtml(PRODUCT_LABEL[params.produto] ?? params.produto);
  const loginUrl = escapeHtml(params.login_url);
  const email = escapeHtml(params.to);
  const password = escapeHtml(params.temp_password);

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
    <tr><td class="card-pad" style="padding:36px 40px 0;">
      <h1 style="margin:0 0 16px;font-size:21px;font-weight:800;color:#1f2733;line-height:1.3;">Seu acesso à BRL Labs está pronto, ${firstName}!</h1>
      <p style="margin:0 0 20px;font-size:15px;color:#51606e;line-height:1.6;">Recebemos suas informações do ${productLabel} e criamos a sua conta na plataforma BRL Labs. Use as credenciais abaixo para entrar:</p>
    </td></tr>

    <tr><td class="card-pad" style="padding:0 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f6f8;border-radius:8px;">
        <tr><td style="padding:18px 22px;">
          <p style="margin:0 0 8px;font-size:14px;color:#51606e;">E-mail: <strong style="color:#1f2733;">${email}</strong></p>
          <p style="margin:0;font-size:14px;color:#51606e;">Senha temporária: <strong style="color:#1f2733;font-family:Consolas,Menlo,monospace;">${password}</strong></p>
        </td></tr>
      </table>
    </td></tr>

    <tr><td align="center" class="card-pad" style="padding:24px 40px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" style="border-radius:6px;background:#2f3a4a;">
          <a href="${loginUrl}" target="_blank" style="display:block;padding:14px 36px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Acessar a plataforma</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td class="card-pad" style="padding:24px 40px 36px;">
      <p style="margin:0 0 12px;font-size:13px;color:#8593a1;line-height:1.6;">
        Por segurança, troque a senha temporária no primeiro acesso (em Conta → Segurança).
      </p>
      <p style="margin:0;font-size:13px;color:#8593a1;line-height:1.6;">
        Dúvidas? Fale com a gente em
        <a href="mailto:${SUPPORT_EMAIL}" style="color:#2b6cb0;text-decoration:none;">${SUPPORT_EMAIL}</a>.
      </p>
    </td></tr>
  </table>

</td></tr></table>
</body></html>`;
}

export interface ProductAccessEmailParams {
  /** Nome do cliente (saudação). */
  nome: string;
  /** iron | vanguard — vira o nome do programa no texto. */
  produto: string;
  /** E-mail de login (destinatário). */
  to: string;
  /** URL da página de login. */
  login_url: string;
}

/**
 * Cliente recorrente: a conta já existia, então NÃO há senha temporária —
 * mandar uma seria mentira (o provisionamento nunca troca a senha de quem já
 * tem conta). O e-mail avisa que o produto novo já está liberado no acesso de
 * sempre e aponta a recuperação de senha para quem não lembra.
 */
export function buildProductAccessEmail(params: ProductAccessEmailParams): string {
  const firstName = escapeHtml(params.nome.split(" ")[0] || params.nome || "Olá");
  const productLabel = escapeHtml(PRODUCT_LABEL[params.produto] ?? params.produto);
  const loginUrl = escapeHtml(params.login_url);
  const email = escapeHtml(params.to);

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
    <tr><td class="card-pad" style="padding:36px 40px 0;">
      <h1 style="margin:0 0 16px;font-size:21px;font-weight:800;color:#1f2733;line-height:1.3;">Seu acesso ao ${productLabel} está liberado, ${firstName}!</h1>
      <p style="margin:0 0 20px;font-size:15px;color:#51606e;line-height:1.6;">Recebemos suas informações e liberamos o ${productLabel} na conta que você já tem na BRL Labs. Entre com o seu acesso de sempre:</p>
    </td></tr>

    <tr><td class="card-pad" style="padding:0 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f6f8;border-radius:8px;">
        <tr><td style="padding:18px 22px;">
          <p style="margin:0;font-size:14px;color:#51606e;">E-mail: <strong style="color:#1f2733;">${email}</strong></p>
          <p style="margin:8px 0 0;font-size:14px;color:#51606e;">Senha: a mesma que você já usa na plataforma.</p>
        </td></tr>
      </table>
    </td></tr>

    <tr><td align="center" class="card-pad" style="padding:24px 40px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" style="border-radius:6px;background:#2f3a4a;">
          <a href="${loginUrl}" target="_blank" style="display:block;padding:14px 36px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Acessar a plataforma</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td class="card-pad" style="padding:24px 40px 36px;">
      <p style="margin:0 0 12px;font-size:13px;color:#8593a1;line-height:1.6;">
        Esqueceu a senha? Use "Esqueci minha senha" na tela de login para criar uma nova.
      </p>
      <p style="margin:0;font-size:13px;color:#8593a1;line-height:1.6;">
        Dúvidas? Fale com a gente em
        <a href="mailto:${SUPPORT_EMAIL}" style="color:#2b6cb0;text-decoration:none;">${SUPPORT_EMAIL}</a>.
      </p>
    </td></tr>
  </table>

</td></tr></table>
</body></html>`;
}

export async function sendProductAccessEmail(
  params: ProductAccessEmailParams,
): Promise<OnboardingEmailResult> {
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
        to: [params.to],
        subject: `Seu acesso ao ${PRODUCT_LABEL[params.produto] ?? "programa"} está liberado`,
        html: buildProductAccessEmail(params),
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}

export async function sendCredentialsEmail(
  params: CredentialsEmailParams,
): Promise<OnboardingEmailResult> {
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
        to: [params.to],
        subject: "Seu acesso à BRL Labs — credenciais de entrada",
        html: buildCredentialsEmail(params),
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}

// Envia via Resend. O e-mail É o fluxo (sem ele o cliente nunca recebe o
// link): "skipped" (sem key) e "failed" são tratados como falha pelo caller,
// que re-tenta pela fila.
export async function sendOnboardingEmail(
  params: OnboardingEmailParams,
): Promise<OnboardingEmailResult> {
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
        to: [params.to],
        subject: `Bem-vindo ao ${PRODUCT_LABEL[params.produto] ?? "programa"} — complete seu cadastro`,
        html: buildOnboardingEmail(params),
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}
