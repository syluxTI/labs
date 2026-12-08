// E-mails de aviso do chat do Vanguard: mensagem que continua NÃO LIDA 15 min
// depois de enviada (fila em public.claim_vanguard_chat_email_batch).
//
//   • aviso ao CLIENTE (a equipe escreveu): sem o conteúdo das mensagens — o
//     e-mail vai para caixa externa e pode ser encaminhado; o que ele faz é
//     levar o cliente de volta ao chat.
//   • aviso à EQUIPE (o cliente escreveu): com prévia das mensagens, para a
//     triagem já começar pelo e-mail. É caixa interna.
//
// Mesma marca e padrão Resend dos demais e-mails (onboarding-staff-notification).

const EMAIL_FROM =
  Deno.env.get("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

const VANGUARD_RED = "#93000E";
/** Prévias por e-mail da equipe; o resto vira "e mais N". */
export const MAX_PREVIAS = 5;
const MAX_PREVIA_CHARS = 280;

export interface MensagemDoAviso {
  content: string | null;
  attachment_type: string | null;
  attachment_path: string | null;
  created_at: string;
}

export interface AvisoClienteParams {
  /** Primeiro nome (ou nome) de quem recebe. */
  nome: string;
  empresa: string;
  /** Quem da equipe escreveu, sem repetição. */
  remetentes: string[];
  quantidade: number;
  link: string;
}

export interface AvisoEquipeParams {
  nome: string;
  empresa: string;
  /** Quem do cliente escreveu, sem repetição. */
  remetentes: string[];
  mensagens: MensagemDoAviso[];
  link: string;
}

export interface EmailMontado {
  subject: string;
  html: string;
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

/** "Ana", "Ana e Bruno", "Ana, Bruno e Carla". */
export function juntarNomes(nomes: string[]): string {
  const unicos = [...new Set(nomes.filter((n) => n.trim()))];
  if (unicos.length <= 1) return unicos[0] ?? "";
  return `${unicos.slice(0, -1).join(", ")} e ${unicos[unicos.length - 1]}`;
}

/** Texto da mensagem (cortado) ou o tipo do anexo — mesma regra do toaster. */
export function previaDaMensagem(m: MensagemDoAviso): string {
  const texto = m.content?.trim();
  if (texto) {
    return texto.length > MAX_PREVIA_CHARS
      ? `${texto.slice(0, MAX_PREVIA_CHARS)}…`
      : texto;
  }
  if (m.attachment_type?.startsWith("image/")) return "[Imagem]";
  if (m.attachment_type?.startsWith("audio/")) return "[Áudio]";
  if (m.attachment_path) return "[Arquivo]";
  return "[Mensagem]";
}

function layout(corpo: string, rodape: string): string {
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
    ${corpo}
    <tr><td class="card-pad" style="padding:8px 40px 32px;">
      <p style="margin:0;font-size:12px;color:#8593a1;line-height:1.6;">${rodape}</p>
    </td></tr>
  </table>

</td></tr></table>
</body></html>`;
}

function botao(rotulo: string, link: string): string {
  return `<tr><td class="card-pad" style="padding:8px 40px 24px;">
      <a href="${escapeHtml(link)}" style="display:inline-block;background-color:${VANGUARD_RED};color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 22px;border-radius:8px;">${rotulo}</a>
    </td></tr>`;
}

export function buildAvisoClienteEmail(p: AvisoClienteParams): EmailMontado {
  const plural = p.quantidade > 1;
  const quem = juntarNomes(p.remetentes) || "A equipe BRL";
  const verbo = p.remetentes.length > 1 ? "enviaram" : "enviou";
  const oQue = plural ? `${p.quantidade} mensagens` : "uma mensagem";

  const corpo = `<tr><td class="card-pad" style="padding:36px 40px 8px;">
      <h1 style="margin:0 0 16px;font-size:19px;font-weight:800;color:#1f2733;line-height:1.35;">${plural ? "Você tem novas mensagens" : "Você tem uma nova mensagem"} no chat do Vanguard</h1>
      <p style="margin:0 0 12px;font-size:14px;color:#51606e;line-height:1.6;">Olá, ${escapeHtml(p.nome)}.</p>
      <p style="margin:0 0 16px;font-size:14px;color:#51606e;line-height:1.6;"><strong style="color:#1f2733;">${escapeHtml(quem)}</strong>, da equipe BRL, ${verbo} ${oQue} para você no chat do Programa Vanguard (${escapeHtml(p.empresa)}). Abra a plataforma para ler e responder.</p>
    </td></tr>
    ${botao("Abrir o chat", p.link)}`;

  return {
    subject: plural
      ? `Você tem ${p.quantidade} novas mensagens da equipe BRL no Vanguard`
      : "Nova mensagem da equipe BRL no Vanguard",
    html: layout(
      corpo,
      "Aviso automático: há mensagens não lidas no seu chat do Vanguard. Por segurança, o conteúdo das mensagens fica só na plataforma.",
    ),
  };
}

export function buildAvisoEquipeEmail(p: AvisoEquipeParams): EmailMontado {
  const total = p.mensagens.length;
  const quem = juntarNomes(p.remetentes) || "O cliente";
  const previas = p.mensagens.slice(-MAX_PREVIAS);
  const ocultas = total - previas.length;

  const itens = previas
    .map(
      (m) => `<tr><td style="padding:10px 0;border-top:1px solid #e3e6ea;">
          <p style="margin:0 0 4px;font-size:12px;color:#8593a1;">${escapeHtml(formatBrasilia(m.created_at))}</p>
          <p style="margin:0;font-size:14px;color:#1f2733;line-height:1.55;white-space:pre-wrap;">${escapeHtml(previaDaMensagem(m))}</p>
        </td></tr>`,
    )
    .join("");

  const corpo = `<tr><td class="card-pad" style="padding:36px 40px 8px;">
      <h1 style="margin:0 0 16px;font-size:19px;font-weight:800;color:#1f2733;line-height:1.35;">${escapeHtml(p.empresa)} escreveu no chat do Vanguard</h1>
      <p style="margin:0 0 12px;font-size:14px;color:#51606e;line-height:1.6;">Olá, ${escapeHtml(p.nome)}.</p>
      <p style="margin:0 0 16px;font-size:14px;color:#51606e;line-height:1.6;"><strong style="color:#1f2733;">${escapeHtml(quem)}</strong> mandou ${total > 1 ? `${total} mensagens` : "uma mensagem"} e ninguém da equipe leu ainda:</p>
    </td></tr>
    <tr><td class="card-pad" style="padding:0 40px 8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f6f8;border-radius:8px;">
        <tr><td style="padding:6px 22px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itens}</table>
          ${ocultas > 0 ? `<p style="margin:4px 0 10px;font-size:12px;color:#8593a1;">e mais ${ocultas} ${ocultas > 1 ? "mensagens anteriores" : "mensagem anterior"} no chat.</p>` : ""}
        </td></tr>
      </table>
    </td></tr>
    ${botao("Responder no Inbox", p.link)}`;

  return {
    subject:
      total > 1
        ? `${total} mensagens de ${p.empresa} no chat do Vanguard`
        : `Mensagem de ${p.empresa} no chat do Vanguard`,
    html: layout(
      corpo,
      "Aviso automático: mensagem de cliente sem leitura há 15 minutos no chat do Vanguard. Quem abrir a conversa primeiro marca como lida para toda a equipe.",
    ),
  };
}

export interface EnvioResultado {
  status: "sent" | "skipped" | "failed";
  error: string | null;
}

export async function enviarAviso(
  to: string,
  email: EmailMontado,
): Promise<EnvioResultado> {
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
        to: [to],
        subject: email.subject,
        html: email.html,
      }),
    });
    if (resp.ok) return { status: "sent", error: null };
    return { status: "failed", error: (await resp.text()).slice(0, 300) };
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}
