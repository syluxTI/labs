/**
 * Política de senha da plataforma (BRL-183).
 *
 * Fonte única da verdade para o frontend. O espelho server-side vive em
 * `supabase/functions/_shared/password.ts` e as MESMAS regras estruturais estão
 * configuradas no GoTrue via `[auth]` no `supabase/config.toml` — se você mudar
 * o mínimo ou as classes de caracteres aqui, mude nos três lugares, senão o
 * usuário passa na validação do formulário e leva um erro cru do Auth.
 */

import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;

/**
 * bcrypt trunca em 72 BYTES (não caracteres) e o GoTrue rejeita acima disso.
 * Validamos em bytes porque acentos e emoji ocupam mais de um byte — "á" são 2.
 */
export const PASSWORD_MAX_BYTES = 72;

/**
 * Senhas mais usadas / vazadas, mais as variantes brasileiras que a lista
 * global (anglófona) não cobre. Complementa — não substitui — a checagem no
 * Have I Been Pwned; serve pra barrar o óbvio sem depender da rede.
 */
const COMMON_PASSWORDS = new Set([
  "123456", "1234567", "12345678", "123456789", "1234567890", "12345678910",
  "password", "password1", "password123", "passw0rd", "senha", "senha123",
  "senha1234", "minhasenha", "abc123", "abcd1234", "a1b2c3", "qwerty",
  "qwerty123", "qwertyuiop", "asdfghjkl", "zxcvbnm", "1q2w3e4r", "1qaz2wsx",
  "admin", "admin123", "administrador", "root", "toor", "user", "usuario",
  "teste", "teste123", "testando", "test123", "mudar123", "trocar123",
  "iloveyou", "euteamo", "amovoce", "princesa", "princess", "sunshine",
  "monkey", "dragon", "master", "letmein", "welcome", "bemvindo", "login",
  "football", "baseball", "futebol", "flamengo", "corinthians", "palmeiras",
  "saopaulo", "gremio", "internacional", "cruzeiro", "atletico", "santos",
  "vasco", "botafogo", "fluminense", "brasil", "brazil", "brasil123",
  "saopaulo123", "riodejaneiro", "familia", "familia123", "deusefiel",
  "jesuscristo", "deusnocontrole", "felicidade", "liberdade", "trabalho",
  "empresa", "empresa123", "vendas", "financeiro", "marketing", "comercial",
  "michael", "jennifer", "jessica", "daniel", "matheus", "gabriel", "rafael",
  "juliana", "fernanda", "carolina", "leonardo", "eduardo", "ricardo",
  "superman", "batman", "pokemon", "starwars", "computer", "internet",
  "whatsapp", "facebook", "instagram", "google", "hotmail", "gmail",
  "brl", "brllabs", "vanguard", "brlvanguard", "brleducacao", "maestro",
  "atlas", "salus", "consultoria", "mentoria", "academia", "academiadogestor",
]);

const SEQUENCES = [
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "0123456789",
];

export interface PasswordRequirement {
  /** Identificador estável — usado como React key. */
  id: string;
  /** Texto mostrado ao usuário no checklist. */
  label: string;
  met: boolean;
}

/** Ids das regras cobertas pelo checklist de requisitos, na ordem de exibição. */
export type PasswordRequirementId = "length" | "lowercase" | "uppercase" | "digit";

export type PasswordIssueId =
  | PasswordRequirementId
  | "empty"
  | "max_length"
  | "whitespace"
  | "common"
  | "repeated"
  | "sequence"
  | "personal";

export interface PasswordIssue {
  id: PasswordIssueId;
  message: string;
}

export interface PasswordPolicyResult {
  valid: boolean;
  /** Erros em português, prontos pra exibir. O primeiro é o mais relevante. */
  errors: string[];
  /**
   * Os mesmos erros, identificados. Permite à UI separar o que já aparece no
   * checklist do que precisa virar mensagem própria, sem depender da ordem.
   */
  issues: PasswordIssue[];
  requirements: PasswordRequirement[];
}

/** Comprimento em bytes UTF-8, que é o que o bcrypt enxerga. */
function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Desfaz o "leetspeak" mais comum pra que S3nh@123 caia na mesma peneira que
 * senha123. Sem isso a lista de senhas comuns é trivial de contornar.
 */
function undoLeet(value: string): string {
  return normalize(value)
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t");
}

/** Remove dígitos/pontuação nas pontas: "senha123!" -> "senha". */
function stripAffixes(value: string): string {
  return value.replace(/^[^a-z]+/, "").replace(/[^a-z]+$/, "");
}

function isCommon(password: string): boolean {
  const candidates = new Set<string>();
  for (const base of [normalize(password), undoLeet(password)]) {
    candidates.add(base);
    candidates.add(stripAffixes(base));
  }
  for (const candidate of candidates) {
    if (candidate.length >= 3 && COMMON_PASSWORDS.has(candidate)) return true;
  }
  return false;
}

/** Detecta "aaaaaa" e qualquer corrida de 5+ do mesmo caractere. */
function hasLongRepeat(password: string): boolean {
  return /(.)\1{4,}/.test(password);
}

/** Detecta 6+ caracteres em sequência de teclado/alfabeto, em qualquer direção. */
function hasLongSequence(password: string): boolean {
  const lower = normalize(password);
  for (const sequence of SEQUENCES) {
    const reversed = [...sequence].reverse().join("");
    for (const source of [sequence, reversed]) {
      for (let i = 0; i + 6 <= source.length; i++) {
        if (lower.includes(source.slice(i, i + 6))) return true;
      }
    }
  }
  return false;
}

/**
 * Fragmentos de 4+ caracteres tirados do email/nome do usuário. Uma senha que
 * contém o próprio identificador é adivinhável mesmo sendo longa e complexa.
 */
function personalTokens(context: PasswordContext): string[] {
  const raw: string[] = [];
  if (context.email) raw.push(context.email.split("@")[0] ?? "");
  if (context.name) raw.push(...context.name.split(/\s+/));
  if (context.company) raw.push(...context.company.split(/\s+/));

  return raw
    .flatMap((part) => normalize(part).split(/[^a-z0-9]+/))
    .filter((token) => token.length >= 4);
}

export interface PasswordContext {
  email?: string | null;
  name?: string | null;
  company?: string | null;
}

/**
 * Valida a senha contra a política estrutural. NÃO consulta o HIBP — pra isso
 * use `checkPasswordLeaked`, que é assíncrono e falha em aberto.
 */
export function validatePassword(
  password: string,
  context: PasswordContext = {},
): PasswordPolicyResult {
  const value = password ?? "";

  const requirements: PasswordRequirement[] = [
    {
      id: "length",
      label: `Pelo menos ${PASSWORD_MIN_LENGTH} caracteres`,
      met: value.length >= PASSWORD_MIN_LENGTH,
    },
    { id: "lowercase", label: "Uma letra minúscula", met: /\p{Ll}/u.test(value) },
    { id: "uppercase", label: "Uma letra maiúscula", met: /\p{Lu}/u.test(value) },
    { id: "digit", label: "Um número", met: /\d/.test(value) },
  ];

  const issues: PasswordIssue[] = [];
  const fail = (id: PasswordIssueId, message: string) => issues.push({ id, message });

  if (!value) {
    fail("empty", "Informe uma senha.");
    return { valid: false, errors: issues.map((i) => i.message), issues, requirements };
  }

  if (value.length < PASSWORD_MIN_LENGTH) {
    fail("length", `A senha deve ter no mínimo ${PASSWORD_MIN_LENGTH} caracteres.`);
  }
  if (byteLength(value) > PASSWORD_MAX_BYTES) {
    fail("max_length", `A senha deve ter no máximo ${PASSWORD_MAX_BYTES} caracteres.`);
  }
  if (!/\p{Ll}/u.test(value)) fail("lowercase", "A senha deve conter uma letra minúscula.");
  if (!/\p{Lu}/u.test(value)) fail("uppercase", "A senha deve conter uma letra maiúscula.");
  if (!/\d/.test(value)) fail("digit", "A senha deve conter um número.");
  if (value.trim() !== value) {
    fail("whitespace", "A senha não pode começar nem terminar com espaço.");
  }

  if (isCommon(value)) {
    fail("common", "Essa senha é muito comum e fácil de adivinhar. Escolha outra.");
  }
  if (hasLongRepeat(value)) {
    fail("repeated", "Evite repetir o mesmo caractere várias vezes seguidas.");
  }
  if (hasLongSequence(value)) {
    fail("sequence", "Evite sequências óbvias como \"123456\" ou \"abcdef\".");
  }

  const lower = normalize(value);
  if (personalTokens(context).some((token) => lower.includes(token))) {
    fail("personal", "A senha não pode conter seu nome, email ou o nome da empresa.");
  }

  return {
    valid: issues.length === 0,
    errors: issues.map((i) => i.message),
    issues,
    requirements,
  };
}

/** Ids que o checklist de requisitos já comunica visualmente. */
export const REQUIREMENT_ISSUE_IDS: ReadonlySet<PasswordIssueId> = new Set<PasswordIssueId>([
  "length",
  "lowercase",
  "uppercase",
  "digit",
  "empty",
]);

export type PasswordStrengthLabel = "muito fraca" | "fraca" | "razoável" | "forte" | "excelente";

export interface PasswordStrength {
  /** 0-4. Só chega a 3+ se a senha já cumpre a política. */
  score: 0 | 1 | 2 | 3 | 4;
  label: PasswordStrengthLabel;
  /** 0-100, pra largura da barra. */
  percent: number;
}

const STRENGTH_LABELS: PasswordStrengthLabel[] = [
  "muito fraca",
  "fraca",
  "razoável",
  "forte",
  "excelente",
];

/**
 * Heurística de força pro feedback visual. Deliberadamente simples: o veto de
 * verdade é `validatePassword`; isto só orienta o usuário a ir além do mínimo.
 */
export function getPasswordStrength(
  password: string,
  context: PasswordContext = {},
): PasswordStrength {
  const value = password ?? "";
  if (!value) return { score: 0, label: STRENGTH_LABELS[0], percent: 0 };

  const { valid } = validatePassword(value, context);

  let points = 0;
  if (value.length >= PASSWORD_MIN_LENGTH) points += 1;
  if (value.length >= 14) points += 1;
  if (value.length >= 20) points += 1;

  const classes = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((re) => re.test(value)).length;
  if (classes >= 3) points += 1;
  if (classes === 4) points += 1;

  // Variedade real de caracteres — "AbAbAb1212" tem 4 classes mas pouca entropia.
  if (new Set(value).size >= value.length * 0.6) points += 1;

  const score = Math.min(4, valid ? Math.max(2, points - 1) : Math.min(1, points)) as 0 | 1 | 2 | 3 | 4;

  return { score, label: STRENGTH_LABELS[score], percent: (score / 4) * 100 };
}

/** SHA-1 hex em maiúsculas — formato exigido pela API do HIBP. */
async function sha1Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export interface LeakedPasswordResult {
  leaked: boolean;
  /** Quantas vezes a senha aparece em vazamentos conhecidos. */
  count: number;
  /** true quando a consulta não pôde ser feita (offline, timeout, bloqueio). */
  unavailable: boolean;
}

/**
 * Consulta o Have I Been Pwned pelo modelo de k-anonimato: só os 5 primeiros
 * caracteres do hash SHA-1 saem do navegador, e a comparação do sufixo acontece
 * localmente — a senha em si nunca é transmitida.
 *
 * Falha EM ABERTO de propósito: se o HIBP estiver fora do ar, o usuário não
 * pode ficar impedido de definir a senha. `unavailable: true` sinaliza isso pra
 * quem chama, que decide se avisa na UI.
 */
export async function checkPasswordLeaked(
  password: string,
  { timeoutMs = 3000, signal }: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<LeakedPasswordResult> {
  if (!password) return { leaked: false, count: 0, unavailable: false };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  signal?.addEventListener("abort", () => controller.abort(), { once: true });

  try {
    const hash = await sha1Hex(password);
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      signal: controller.signal,
      // Padding faz o HIBP devolver hashes falsos junto, escondendo o tamanho
      // real da resposta de quem observa o tráfego.
      headers: { "Add-Padding": "true" },
    });
    if (!response.ok) return { leaked: false, count: 0, unavailable: true };

    const body = await response.text();
    for (const line of body.split("\n")) {
      const [candidate, rawCount] = line.trim().split(":");
      if (candidate === suffix) {
        const count = Number(rawCount) || 0;
        // Linhas de padding vêm com count 0 e devem ser ignoradas.
        return { leaked: count > 0, count, unavailable: false };
      }
    }
    return { leaked: false, count: 0, unavailable: false };
  } catch {
    return { leaked: false, count: 0, unavailable: true };
  } finally {
    clearTimeout(timer);
  }
}

export const LEAKED_PASSWORD_MESSAGE =
  "Essa senha apareceu em vazamentos de dados públicos. Escolha uma senha diferente.";

/**
 * Schema zod pra política de senha, pros formulários que já usam
 * react-hook-form + zodResolver. Só a primeira violação vira mensagem — o
 * checklist do `<PasswordStrengthMeter>` mostra o resto em tempo real.
 *
 * O contexto (nome/email/empresa) não está disponível dentro do schema, então
 * a checagem de dado pessoal fica com o componente de UI; aqui vale o núcleo
 * estrutural, que é o que o servidor também exige.
 */
export function passwordSchema(message?: string) {
  return z.string().superRefine((value, ctx) => {
    const { errors } = validatePassword(value);
    if (errors.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: message ?? errors[0] });
    }
  });
}

/**
 * Gera uma senha aleatória que CUMPRE a política — para os fluxos em que o
 * operador não define senha (convite, magic link, criação em massa) e o usuário
 * vai trocá-la no primeiro acesso.
 *
 * Existe porque um gerador ingênuo (`crypto.randomUUID()`, hex minúsculo) não
 * tem maiúscula e passa a ser recusado pelas edge functions e pelo GoTrue.
 *
 * Usa `crypto.getRandomValues` — `Math.random()` não é criptograficamente
 * seguro e não deve gerar credencial.
 */
export function generateStrongPassword(length = 20): string {
  const size = Math.max(length, PASSWORD_MIN_LENGTH);
  // Sem caracteres ambíguos (O/0, l/1/I) — essas senhas às vezes são ditadas.
  const LOWER = "abcdefghijkmnopqrstuvwxyz";
  const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const DIGITS = "23456789";
  const SYMBOLS = "!@#$%&*-_=+?";
  const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

  const pick = (alphabet: string, count = 1): string[] => {
    const bytes = new Uint32Array(count);
    crypto.getRandomValues(bytes);
    return [...bytes].map((n) => alphabet[n % alphabet.length]);
  };

  // Garante uma de cada classe exigida antes de completar o resto.
  const chars = [
    ...pick(LOWER),
    ...pick(UPPER),
    ...pick(DIGITS),
    ...pick(SYMBOLS),
    ...pick(ALL, size - 4),
  ];

  // Embaralha (Fisher-Yates com fonte segura) para que as classes obrigatórias
  // não fiquem sempre nas primeiras posições.
  const order = new Uint32Array(chars.length);
  crypto.getRandomValues(order);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = order[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}
