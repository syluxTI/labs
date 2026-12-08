// E-mail de confirmação de compra do checkout público.
//
// NÃO reusa o `welcome-email.ts`: aquele texto diz que a conta ficou pendente de
// aprovação manual da equipe (é o fluxo do register-company). Aqui o acesso já
// está liberado — o comprador pagou. Mandar "aguarde nossa análise" para quem
// acabou de pagar é a pior mensagem possível no pior momento possível.
//
// Mesmo padrão de envio das demais (Resend), e igualmente best-effort: nunca
// lança, sempre resolve com um status. Falha de e-mail não pode derrubar uma
// liberação de acesso que já aconteceu.

// Env lida de forma neutra a runtime: no edge é Deno.env; no vitest (que
// importa este módulo pra travar o contrato do e-mail) não existe Deno e os
// defaults valem. Sem isso o import quebra fora do Deno.
function env(name: string): string | undefined {
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (globalThis as any).Deno?.env?.get?.(name);
}

const EMAIL_FROM =
  env("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  env("CONSULTORIA_RESEND_API_KEY") ??
  env("RESEND_API_KEY") ??
  "";
const APP_URL =
  env("PUBLIC_APP_URL") ??
  env("SITE_URL") ??
  "https://brllabs.com.br";

const SUPPORT_EMAIL = "contas@brleducacao.com.br";

export type PurchaseEmailStatus = "sent" | "skipped" | "failed";

export interface PurchaseEmailResult {
  status: PurchaseEmailStatus;
  error: string | null;
}

export interface PurchaseEmailParams {
  full_name: string;
  /** Nome da oferta comprada, como aparece pro cliente. */
  offer_name: string;
  /** Valor pago, em centavos. */
  amount_cents: number;
  /**
   * Magic link de acesso (URL /auth/v1/verify). É por AQUI — e só por aqui —
   * que a credencial de acesso viaja: direto pra caixa de entrada do dono do
   * e-mail. O pedido não guarda o token e o polling não o devolve, senão pagar
   * R$ 1 com o e-mail de outra pessoa viraria takeover da conta dela.
   */
  access_url?: string;
  /** Link de fallback quando não há magic link. Default: APP_URL/login. */
  login_url?: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function buildPurchaseEmail(params: PurchaseEmailParams): string {
  const firstName = escapeHtml(params.full_name.split(" ")[0] ?? params.full_name);
  const offer = escapeHtml(params.offer_name);
  const value = escapeHtml(formatBrl(params.amount_cents));
  const hasMagic = Boolean(params.access_url);
  // O href sai ESCAPADO (& vira &amp;) — saída HTML segura, inclusive pro URL.
  const actionUrl = escapeHtml(
    params.access_url ?? params.login_url ?? `${APP_URL.replace(/\/$/, "")}/login`,
  );

  return `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr><td style="background:#0f1b2d;padding:24px 32px;">
            <p style="margin:0;color:#ffffff;font-size:18px;font-weight:700;">BRL Educação</p>
          </td></tr>
          <tr><td style="padding:32px;">
            <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#0f1b2d;">
              Pagamento confirmado, ${firstName}!
            </p>
            <p style="margin:0 0 20px;font-size:15px;color:#2f3a4a;line-height:1.6;">
              Recebemos o seu Pix e o seu acesso já está liberado. Não precisa aguardar
              nenhuma análise — é só entrar.
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;border-radius:8px;margin:0 0 24px;">
              <tr><td style="padding:16px 20px;">
                <p style="margin:0 0 6px;font-size:13px;color:#6b7787;">Compra</p>
                <p style="margin:0 0 12px;font-size:15px;font-weight:700;color:#0f1b2d;">${offer}</p>
                <p style="margin:0 0 6px;font-size:13px;color:#6b7787;">Valor</p>
                <p style="margin:0;font-size:15px;font-weight:700;color:#0f1b2d;">${value}</p>
              </td></tr>
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
              <tr><td style="background:#1c64f2;border-radius:8px;">
                <a href="${actionUrl}" style="display:inline-block;padding:13px 28px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">
                  Acessar a plataforma
                </a>
              </td></tr>
            </table>
            ${
              hasMagic
                ? `<p style="margin:0;font-size:13px;color:#6b7787;line-height:1.6;">
              O botão acima entra direto na sua conta — o link de acesso é pessoal,
              não repasse este e-mail. Qualquer dúvida, é só responder este e-mail ou
              falar com a gente em ${SUPPORT_EMAIL}.
            </p>`
                : `<p style="margin:0;font-size:13px;color:#6b7787;line-height:1.6;">
              Entre em ${escapeHtml(`${APP_URL.replace(/\/$/, "")}/login`)} com este
              e-mail e use "Esqueci minha senha" na primeira vez para definir a sua
              senha. Qualquer dúvida, é só responder este e-mail ou falar com a gente
              em ${SUPPORT_EMAIL}.
            </p>`
            }
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

/** Best-effort: nunca lança. `skipped` = sem chave Resend configurada. */
export async function sendPurchaseEmail(
  to: string,
  params: PurchaseEmailParams,
): Promise<PurchaseEmailResult> {
  if (!RESEND_KEY) return { status: "skipped", error: "no_resend_key" };

  const firstName = params.full_name.split(" ")[0] ?? params.full_name;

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
        subject: `${firstName}, seu acesso está liberado 🚀`,
        html: buildPurchaseEmail(params),
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}
