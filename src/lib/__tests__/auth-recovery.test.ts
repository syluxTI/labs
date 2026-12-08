import { describe, it, expect } from "vitest";
import { parseRecoveryUrl, translateAuthError } from "../auth-recovery";

describe("parseRecoveryUrl", () => {
  const BASE = "https://brllabs.com.br/reset-password";

  it("detects the PKCE ?code= flow", () => {
    expect(parseRecoveryUrl(`${BASE}?code=abc-123`)).toEqual({
      kind: "code",
      code: "abc-123",
    });
  });

  it("detects the ?token_hash= verifyOtp flow with explicit type", () => {
    expect(parseRecoveryUrl(`${BASE}?token_hash=pkce_xyz&type=recovery`)).toEqual({
      kind: "token_hash",
      tokenHash: "pkce_xyz",
      type: "recovery",
    });
  });

  it("defaults token_hash type to recovery when missing", () => {
    expect(parseRecoveryUrl(`${BASE}?token_hash=pkce_xyz`)).toEqual({
      kind: "token_hash",
      tokenHash: "pkce_xyz",
      type: "recovery",
    });
  });

  it("reads token_hash type from the hash when only there", () => {
    expect(parseRecoveryUrl(`${BASE}?token_hash=pkce_xyz#type=magiclink`)).toEqual({
      kind: "token_hash",
      tokenHash: "pkce_xyz",
      type: "magiclink",
    });
  });

  it("detects the implicit #access_token flow", () => {
    expect(
      parseRecoveryUrl(`${BASE}#access_token=at&refresh_token=rt&type=recovery`),
    ).toEqual({ kind: "implicit", accessToken: "at", refreshToken: "rt" });
  });

  it("does not report implicit when refresh_token is missing", () => {
    expect(parseRecoveryUrl(`${BASE}#access_token=at&type=recovery`)).toEqual({
      kind: "none",
    });
  });

  it("detects GoTrue error redirects in the hash (failed GET /verify)", () => {
    // Exact shape GoTrue produces when the email link token is expired/used:
    const href = `${BASE}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=`;
    expect(parseRecoveryUrl(href)).toEqual({
      kind: "error",
      errorCode: "otp_expired",
      errorDescription: "Email link is invalid or has expired",
    });
  });

  it("detects error params in the query string (PKCE error redirect)", () => {
    const href = `${BASE}?error=access_denied&error_code=otp_expired&error_description=expired`;
    expect(parseRecoveryUrl(href)).toEqual({
      kind: "error",
      errorCode: "otp_expired",
      errorDescription: "expired",
    });
  });

  it("prefers the error over tokens when both are present", () => {
    const href = `${BASE}?token_hash=x#error_code=otp_expired`;
    expect(parseRecoveryUrl(href).kind).toBe("error");
  });

  it("falls back to the bare error param when error_code is absent", () => {
    const href = `${BASE}#error=access_denied`;
    expect(parseRecoveryUrl(href)).toEqual({
      kind: "error",
      errorCode: "access_denied",
      errorDescription: null,
    });
  });

  it("returns none for a plain URL", () => {
    expect(parseRecoveryUrl(BASE)).toEqual({ kind: "none" });
  });

  it("returns none for an unparseable href", () => {
    expect(parseRecoveryUrl("not a url")).toEqual({ kind: "none" });
  });
});

describe("translateAuthError", () => {
  it.each([
    ["Email link is invalid or has expired", "Link de recuperação expirado. Solicite um novo."],
    ["otp_expired", "Link de recuperação expirado. Solicite um novo."],
    ["access_denied", "Link de recuperação inválido ou expirado."],
    ["invalid token", "Link de recuperação inválido ou expirado."],
    ["New password should be different from the old password.", "A nova senha deve ser diferente da senha atual."],
    ["Password should be at least 10 characters.", "A senha deve ter no mínimo 10 caracteres."],
    [
      "Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789.",
      "A senha deve ter no mínimo 10 caracteres, com maiúscula, minúscula e número.",
    ],
    ["Auth session missing!", "Sua sessão de recuperação expirou. Solicite um novo link."],
    ["Email rate limit exceeded", "Muitas tentativas. Aguarde alguns minutos e tente novamente."],
  ])("translates %j", (input, expected) => {
    expect(translateAuthError(input)).toBe(expected);
  });

  it("passes through unknown messages unchanged", () => {
    expect(translateAuthError("Something odd happened")).toBe("Something odd happened");
  });
});
