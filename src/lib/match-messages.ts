// Templates e builders de URL pras mensagens pré-preenchidas que o usuário
// dispara após dar match no BRL Match. O usuário envia pelo próprio
// WhatsApp/email — aqui só montamos o texto e a URL.

interface BuildMessageParams {
  /** Nome do usuário logado (ex.: "Khaled Junior"). Pode vir null. */
  senderName: string | null;
  /** Empresa do usuário logado (ex.: "BRL Labs"). Pode vir null. */
  senderCompany: string | null;
  /** Empresa-alvo do match (ex.: "Tech Distribuidora"). */
  targetCompany: string;
  /** Produto principal da empresa-alvo, se houver. */
  targetProduct?: string | null;
}

export interface MatchMessageTemplate {
  whatsappText: string;
  emailSubject: string;
  emailBody: string;
}

function firstName(name: string | null): string | null {
  if (!name) return null;
  const first = name.trim().split(/\s+/)[0];
  return first || null;
}

export function buildMatchMessage(p: BuildMessageParams): MatchMessageTemplate {
  const sender = firstName(p.senderName);
  const fromCompany = p.senderCompany?.trim() || null;
  const target = p.targetCompany.trim();
  const product = p.targetProduct?.trim() || null;

  // ---- WhatsApp (curto, casual) ----
  const senderClause = sender
    ? fromCompany
      ? `${sender}, da ${fromCompany}`
      : sender
    : fromCompany
      ? `da ${fromCompany}`
      : "membro do BRL Match";

  const subject = product
    ? `sobre ${product}`
    : `sobre o que vocês fazem na ${target}`;

  const whatsappText =
    `Olá! Sou ${senderClause}. Demos match no BRL Match e queria trocar uma ideia ` +
    `${subject}. Quando você consegue conversar?`;

  // ---- Email subject ----
  const emailSubject = `Conexão via BRL Match — ${fromCompany ?? sender ?? "BRL Match"}`;

  // ---- Email body (mais formal) ----
  const greeting = `Olá, time da ${target}!`;
  const intro = sender
    ? fromCompany
      ? `Sou ${sender}, da ${fromCompany}.`
      : `Sou ${sender}.`
    : fromCompany
      ? `Sou da ${fromCompany}.`
      : `Sou um membro do BRL Match.`;
  const productLine = product
    ? `explorar uma possível conversa sobre ${product}.`
    : `explorar uma possível conversa sobre o que vocês oferecem.`;

  const emailBody =
    `${greeting}\n\n` +
    `${intro} Demos match no BRL Match — a plataforma de conexões entre empresas Vanguard — ` +
    `e estou entrando em contato pra ${productLine}\n\n` +
    `Aguardo seu retorno!\n\n` +
    `Abs`;

  return { whatsappText, emailSubject, emailBody };
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  const params = new URLSearchParams({ subject, body });
  // mailto não aceita query string com `+` (espaço); URLSearchParams usa `+` pra
  // espaço, então convertemos pra %20 que clientes de email todos entendem.
  const qs = params.toString().replace(/\+/g, "%20");
  return `mailto:${email}?${qs}`;
}
