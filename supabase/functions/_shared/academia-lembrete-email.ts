const EMAIL_FROM =
  Deno.env.get("BRL_EDU_EMAIL_FROM") ??
  "BRL Educação <noreply@mail.brleducacao.com.br>";
const RESEND_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") ??
  Deno.env.get("RESEND_API_KEY") ??
  "";

const VERDE = "#233f26";
const OFFSET_BR = "-03:00";

export const JANELA_MIN_H = 20;
export const JANELA_MAX_H = 26;

const DIAS = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function primeiroNome(nome: string): string {
  const limpo = (nome ?? "").trim();
  return limpo.split(/\s+/)[0] || limpo;
}

export function inicioDaReuniao(sessionDate: string, startTime: string): Date {
  const hora = startTime.length === 5 ? `${startTime}:00` : startTime;
  return new Date(`${sessionDate}T${hora}${OFFSET_BR}`);
}

export function horasAte(inicio: Date, agora: Date): number {
  return (inicio.getTime() - agora.getTime()) / 3_600_000;
}

export function naJanelaDeLembrete(
  inicio: Date,
  agora: Date,
  minH = JANELA_MIN_H,
  maxH = JANELA_MAX_H,
): boolean {
  const h = horasAte(inicio, agora);
  return h >= minH && h <= maxH;
}

export function formatarDataExtenso(sessionDate: string): string {
  const d = new Date(`${sessionDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return sessionDate;
  return `${DIAS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

export function formatarHora(time: string): string {
  return (time ?? "").slice(0, 5);
}

export function rotuloDoTipo(kind: string | null | undefined): string {
  switch (kind) {
    case "devolutiva":
      return "devolutiva do diagnóstico";
    case "conclusao":
      return "conversa de conclusão";
    case "cs":
      return "reunião de acompanhamento";
    default:
      return "reunião";
  }
}

export interface LembreteParams {
  nome: string;
  alunoNome: string;
  empresa: string;
  kind?: string | null;
  sessionDate: string;
  startTime: string;
  endTime: string;
  meetingUrl: string | null;
  linkAgenda: string;
}

export interface EmailMontado {
  subject: string;
  html: string;
}

export function buildLembreteEmail(params: LembreteParams): EmailMontado {
  const {
    nome,
    alunoNome,
    empresa,
    kind,
    sessionDate,
    startTime,
    endTime,
    meetingUrl,
    linkAgenda,
  } = params;

  const primeiro = escapeHtml(primeiroNome(nome));
  const aluno = escapeHtml(alunoNome || "o aluno");
  const safeEmpresa = escapeHtml(empresa || "Cliente");
  const data = formatarDataExtenso(sessionDate);
  const hora = formatarHora(startTime);
  const fim = formatarHora(endTime);
  const safeMeet = meetingUrl ? escapeHtml(meetingUrl) : null;
  const safeAgenda = escapeHtml(linkAgenda);

  const rotulo = rotuloDoTipo(kind);
  const subject = `Amanhã às ${hora}: ${rotulo} com ${alunoNome || empresa || "o aluno"}`;

  const botao = safeMeet
    ? `<tr><td style="padding:28px 40px 0;">
        <a href="${safeMeet}" style="display:inline-block;background-color:${VERDE};color:#ffffff;font-family:'Inter',system-ui,sans-serif;font-size:15px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">Entrar na sala do Meet</a>
      </td></tr>`
    : `<tr><td style="padding:28px 40px 0;">
        <p style="margin:0;font-family:'Inter',system-ui,sans-serif;font-size:14px;color:#b45309;">Esta reunião ainda não tem link do Meet. Avise a equipe antes do horário.</p>
      </td></tr>`;

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:'Inter',system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f4;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.04),0 8px 30px rgba(0,0,0,0.06);">
  <tr><td style="padding:32px 40px 24px;">
    <span style="font-size:22px;font-weight:900;color:#0a0a0a;letter-spacing:-0.5px;">BRL Labs</span>
    <span style="font-size:10px;font-weight:700;color:${VERDE};letter-spacing:2px;text-transform:uppercase;margin-left:8px;">Academia do Gestor</span>
  </td></tr>
  <tr><td style="padding:0 40px;"><div style="height:1px;background:linear-gradient(90deg,${VERDE},#6b9c70,${VERDE});"></div></td></tr>
  <tr><td style="padding:32px 40px 0;">
    <p style="margin:0 0 4px;font-size:14px;font-weight:600;color:${VERDE};">Olá, ${primeiro}</p>
    <h1 style="margin:0;font-size:26px;font-weight:800;color:#0a0a0a;line-height:1.2;letter-spacing:-0.5px;">Sua ${rotulo} é amanhã.</h1>
    <p style="margin:12px 0 0;font-size:15px;color:#525252;line-height:1.6;">
      Faltam menos de 24 horas para a ${rotulo} com
      <strong style="color:#0a0a0a;">${aluno}</strong> (${safeEmpresa}).
    </p>
  </td></tr>
  <tr><td style="padding:24px 40px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8faf8;border:1px solid #e3eae4;border-radius:16px;">
      <tr><td style="padding:20px 24px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#6b7280;letter-spacing:1px;text-transform:uppercase;">Quando</p>
        <p style="margin:0;font-size:17px;font-weight:700;color:#0a0a0a;">${data}, das ${hora} às ${fim}</p>
        <p style="margin:12px 0 0;font-size:13px;color:#6b7280;">Horário de Brasília</p>
      </td></tr>
    </table>
  </td></tr>
  ${botao}
  <tr><td style="padding:24px 40px 36px;">
    <p style="margin:0;font-size:13px;color:#6b7280;line-height:1.6;">
      Precisa remarcar ou conferir os detalhes? Acesse a
      <a href="${safeAgenda}" style="color:${VERDE};font-weight:600;">sua agenda na plataforma</a>.
    </p>
  </td></tr>
  <tr><td style="padding:0 40px 32px;">
    <div style="height:1px;background-color:#e5e5e5;margin-bottom:16px;"></div>
    <p style="margin:0;font-size:12px;color:#a3a3a3;">Este é um aviso automático da Academia Empresarial do Gestor. Não responda a este e-mail.</p>
  </td></tr>
</table>
</td></tr>
</table>
</body></html>`;

  return { subject, html };
}

export interface EnvioResultado {
  status: "sent" | "failed" | "skipped";
  error: string | null;
}

export async function enviarLembrete(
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
