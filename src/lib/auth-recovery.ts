// Helpers for the password-recovery flow. Pure functions so the URL handling
// in ResetPassword/AuthConfirm can be unit-tested without a Supabase client.

import { PASSWORD_MIN_LENGTH } from "@/lib/password";

export type EmailOtpType = "recovery" | "email" | "signup" | "magiclink" | "invite";

/**
 * Every shape of URL a Supabase recovery email can land the user on:
 *  - `?code=...`                              → PKCE flow
 *  - `?token_hash=...&type=recovery`          → verifyOtp flow
 *  - `#access_token=...&refresh_token=...`    → implicit flow (GoTrue GET /verify redirect)
 *  - `#error=access_denied&error_code=otp_expired&error_description=...`
 *                                             → GoTrue rejected the token before redirecting
 *  - none of the above                        → user navigated here without a link
 */
export type RecoveryUrlResult =
  | { kind: "code"; code: string }
  | { kind: "token_hash"; tokenHash: string; type: EmailOtpType }
  | { kind: "implicit"; accessToken: string; refreshToken: string }
  | { kind: "error"; errorCode: string | null; errorDescription: string | null }
  | { kind: "none" };

export function parseRecoveryUrl(href: string): RecoveryUrlResult {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { kind: "none" };
  }
  const search = url.searchParams;
  const hash = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : url.hash);

  // GoTrue redirects failed verifications with error params (in the hash for
  // implicit flow, in the query for PKCE). Check both before anything else so
  // the UI can show "expired" immediately instead of waiting for a session
  // that will never arrive.
  const errorCode = hash.get("error_code") ?? search.get("error_code");
  const error = hash.get("error") ?? search.get("error");
  if (errorCode || error) {
    return {
      kind: "error",
      errorCode: errorCode ?? error,
      errorDescription: hash.get("error_description") ?? search.get("error_description"),
    };
  }

  const code = search.get("code");
  if (code) return { kind: "code", code };

  const tokenHash = search.get("token_hash");
  if (tokenHash) {
    const type = (search.get("type") ?? hash.get("type") ?? "recovery") as EmailOtpType;
    return { kind: "token_hash", tokenHash, type };
  }

  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  if (accessToken && refreshToken) {
    return { kind: "implicit", accessToken, refreshToken };
  }

  return { kind: "none" };
}

/** Maps GoTrue error messages/codes to user-facing pt-BR copy. */
export function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("different from the old password")) return "A nova senha deve ser diferente da senha atual.";
  // O GoTrue devolve a violação de complexidade e a de comprimento na MESMA
  // string, então a checagem de "each of" vem primeiro — senão a mensagem de
  // comprimento engoliria o requisito de maiúscula/minúscula/dígito.
  if (m.includes("at least one character of each")) {
    return `A senha deve ter no mínimo ${PASSWORD_MIN_LENGTH} caracteres, com maiúscula, minúscula e número.`;
  }
  if (m.includes("password should be at least") || m.includes("password is too short")) {
    return `A senha deve ter no mínimo ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  if (m.includes("password is too weak") || m.includes("weak password")) return "Senha muito fraca. Use letras, números e símbolos.";
  if (m.includes("password is known to be weak") || m.includes("compromised")) return "Essa senha aparece em vazamentos conhecidos. Escolha outra.";
  if (m.includes("same as the current") || m.includes("same password")) return "A nova senha deve ser diferente da senha atual.";
  if (m.includes("refresh token") || m.includes("session missing") || m.includes("auth session")) return "Sua sessão de recuperação expirou. Solicite um novo link.";
  if (m.includes("invalid") && m.includes("token")) return "Link de recuperação inválido ou expirado.";
  if (m.includes("otp_expired") || m.includes("expired")) return "Link de recuperação expirado. Solicite um novo.";
  if (m.includes("access_denied")) return "Link de recuperação inválido ou expirado.";
  if (m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
  return message;
}
