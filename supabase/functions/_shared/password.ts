/**
 * Server-side password policy (BRL-183) — the enforcement copy.
 *
 * Mirrors `src/lib/password.ts` (browser) and the `[auth]` block in
 * `supabase/config.toml` (GoTrue). The browser copy is UX; THIS is the one that
 * actually protects the account, because every admin/enroll function can be
 * called directly with a crafted body. Change one, change all three.
 *
 * Kept dependency-free on purpose so any edge function can import it without
 * pulling esm.sh at cold start.
 */

export const PASSWORD_MIN_LENGTH = 10;

/** bcrypt truncates at 72 BYTES; GoTrue rejects longer. Count bytes, not chars. */
export const PASSWORD_MAX_BYTES = 72;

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
  "atlas", "salus", "consultoria", "mentoria",
]);

const SEQUENCES = [
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "0123456789",
];

export interface PasswordContext {
  email?: string | null;
  full_name?: string | null;
  company?: string | null;
}

export interface PasswordPolicyResult {
  valid: boolean;
  /** Portuguese messages, safe to return to the client verbatim. */
  errors: string[];
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function undoLeet(value: string): string {
  return normalize(value)
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t");
}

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

function hasLongRepeat(password: string): boolean {
  return /(.)\1{4,}/.test(password);
}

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

function personalTokens(context: PasswordContext): string[] {
  const raw: string[] = [];
  if (context.email) raw.push(context.email.split("@")[0] ?? "");
  if (context.full_name) raw.push(...context.full_name.split(/\s+/));
  if (context.company) raw.push(...context.company.split(/\s+/));

  return raw
    .flatMap((part) => normalize(part).split(/[^a-z0-9]+/))
    .filter((token) => token.length >= 4);
}

/** Structural policy check. Does not hit the network — see `isPasswordLeaked`. */
export function validatePassword(
  password: unknown,
  context: PasswordContext = {},
): PasswordPolicyResult {
  const errors: string[] = [];

  if (typeof password !== "string" || password.length === 0) {
    return { valid: false, errors: ["Informe uma senha."] };
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(`A senha deve ter no mínimo ${PASSWORD_MIN_LENGTH} caracteres.`);
  }
  if (byteLength(password) > PASSWORD_MAX_BYTES) {
    errors.push(`A senha deve ter no máximo ${PASSWORD_MAX_BYTES} caracteres.`);
  }
  if (!/\p{Ll}/u.test(password)) errors.push("A senha deve conter uma letra minúscula.");
  if (!/\p{Lu}/u.test(password)) errors.push("A senha deve conter uma letra maiúscula.");
  if (!/\d/.test(password)) errors.push("A senha deve conter um número.");
  if (password.trim() !== password) {
    errors.push("A senha não pode começar nem terminar com espaço.");
  }
  if (isCommon(password)) {
    errors.push("Essa senha é muito comum e fácil de adivinhar. Escolha outra.");
  }
  if (hasLongRepeat(password)) {
    errors.push("Evite repetir o mesmo caractere várias vezes seguidas.");
  }
  if (hasLongSequence(password)) {
    errors.push('Evite sequências óbvias como "123456" ou "abcdef".');
  }

  const lower = normalize(password);
  if (personalTokens(context).some((token) => lower.includes(token))) {
    errors.push("A senha não pode conter seu nome, email ou o nome da empresa.");
  }

  return { valid: errors.length === 0, errors };
}

export const LEAKED_PASSWORD_MESSAGE =
  "Essa senha apareceu em vazamentos de dados públicos. Escolha uma senha diferente.";

async function sha1Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/**
 * Have I Been Pwned via k-anonymity — only the first 5 hash chars leave this
 * function; the suffix match happens locally, so the password is never sent.
 *
 * FAILS OPEN: a HIBP outage must not block account creation, so any network
 * error or non-200 resolves to `false`. The structural policy above is the
 * guarantee we always keep.
 */
export async function isPasswordLeaked(
  password: string,
  timeoutMs = 2500,
): Promise<boolean> {
  if (!password) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const hash = await sha1Hex(password);
    const response = await fetch(
      `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`,
      { signal: controller.signal, headers: { "Add-Padding": "true" } },
    );
    if (!response.ok) return false;

    const suffix = hash.slice(5);
    for (const line of (await response.text()).split("\n")) {
      const [candidate, rawCount] = line.trim().split(":");
      // Padding lines come back with count 0 — ignore them.
      if (candidate === suffix) return (Number(rawCount) || 0) > 0;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Full gate: structural policy + breach list. Returns the first error message,
 * or `null` when the password is acceptable — so call sites read as:
 *
 *   const error = await checkPassword(password, { email });
 *   if (error) return json({ error }, 400);
 */
export async function checkPassword(
  password: unknown,
  context: PasswordContext = {},
  { skipLeakCheck = false }: { skipLeakCheck?: boolean } = {},
): Promise<string | null> {
  const { valid, errors } = validatePassword(password, context);
  if (!valid) return errors[0];
  if (skipLeakCheck) return null;
  return (await isPasswordLeaked(password as string)) ? LEAKED_PASSWORD_MESSAGE : null;
}
