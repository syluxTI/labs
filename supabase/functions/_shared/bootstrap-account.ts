/**
 * Single source of truth for "create or reuse a BRL Labs account": the
 * auth.users row + the shared.profiles row + (optionally) a magic-link
 * session token. Each product signup flow (Vanguard register-company,
 * Maestro maestro-enroll, Core invite-core-leader) calls this helper
 * before doing its own product-specific tail (company creation,
 * business_profiles, engagement_participants, etc.).
 *
 * The three Supabase Auth credential-setup methods (password, magic-link,
 * invite-by-email) are all surfaced here, so each flow keeps its own UX
 * pattern without re-implementing the auth-creation + profile-bootstrap
 * scaffolding.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { toE164BrPhone } from "../_shared/br-phone.ts";

export type AuthMethod =
  /** Standard password signup (Vanguard pattern). */
  | { kind: "password"; password: string }
  /** Random password + magic-link login (Maestro event pattern). */
  | { kind: "magic_link"; password_fallback?: string }
  /** inviteUserByEmail — Supabase sends an email; user sets password on first
   *  click (Core pattern). redirectTo controls where the email link lands. */
  | { kind: "invite"; redirect_to?: string };

export interface BootstrapInput {
  email: string;
  full_name: string;
  phone?: string | null;
  /** Vanguard / Core flows know this upfront; Maestro doesn't (B2C user-tenant).
   *  Desde a Fase 3 (TI-390) vira uma linha de pertença em
   *  shared.users_companies — profiles não tem mais company_id. */
  company_id?: string | null;
  auth: AuthMethod;
  /** Extra user_metadata fields on the auth.users row (e.g. {invited_for: 'core'}). */
  user_metadata?: Record<string, unknown>;
  /**
   * What to do if an auth.users row with this email already exists.
   *  - "reuse": return the existing user_id and update the profile.
   *  - "reject": return an "email_taken" error.
   *
   * Defaults to "reuse" — most flows are idempotent (re-invite, re-enroll).
   * register-company sets "reject" because Vanguard signup is a fresh
   * commercial commit and CS shouldn't accidentally re-bind an existing
   * account to a new company.
   */
  on_existing?: "reuse" | "reject";
}

export interface BootstrapSuccess {
  user_id: string;
  created: boolean;
  /**
   * Present only when auth.kind === "magic_link".
   *  - hashed_token: para verifyOtp no MESMO browser (fluxos em que quem
   *    submete É o dono do e-mail, p.ex. enroll).
   *  - action_link: URL clicável de login, para ENVIAR POR E-MAIL. É o único
   *    caminho seguro quando quem dispara o fluxo pode não ser o dono do
   *    e-mail (checkout público) — a credencial só chega na caixa de entrada.
   */
  magic_link?: { hashed_token: string; action_link?: string };
}

export type BootstrapError = {
  error: string;
  code: "email_taken" | "auth_failed" | "profile_failed" | "magic_link_failed";
};

export type BootstrapResult = BootstrapSuccess | BootstrapError;

export function isBootstrapError(r: BootstrapResult): r is BootstrapError {
  return typeof (r as BootstrapError).code === "string";
}

export async function bootstrapAccount(
  admin: SupabaseClient,
  input: BootstrapInput,
): Promise<BootstrapResult> {
  const email = input.email.trim().toLowerCase();
  const phone = toE164BrPhone(input.phone); // canoniza p/ E.164 (BRL-207)
  const onExisting = input.on_existing ?? "reuse";

  const existingId = await findAuthUserIdByEmail(admin, email);

  if (existingId) {
    if (onExisting === "reject") {
      return { error: "Este e-mail já possui cadastro.", code: "email_taken" };
    }
    const profileErr = await upsertProfile(admin, {
      id: existingId,
      email,
      full_name: input.full_name,
      phone,
    });
    if (profileErr) return profileErr;

    const memberErr = await linkCompany(admin, existingId, input.company_id);
    if (memberErr) return memberErr;

    if (input.auth.kind === "magic_link") {
      const link = await generateMagicLink(admin, email);
      if ("error" in link) return link;
      return { user_id: existingId, created: false, magic_link: link };
    }
    return { user_id: existingId, created: false };
  }

  // New user — dispatch to the right Auth method.
  let userId: string;
  try {
    userId = await createAuthUser(admin, email, input);
  } catch (err) {
    return { error: (err as Error).message, code: "auth_failed" };
  }

  // Wait briefly for the auth → profiles trigger, then upsert to overwrite
  // the bare row with the fields the caller supplied.
  await waitForProfileTrigger(admin, userId);
  const profileErr = await upsertProfile(admin, {
    id: userId,
    email,
    full_name: input.full_name,
    phone,
  });
  if (profileErr) return profileErr;

  const memberErr = await linkCompany(admin, userId, input.company_id);
  if (memberErr) return memberErr;

  if (input.auth.kind === "magic_link") {
    const link = await generateMagicLink(admin, email);
    if ("error" in link) return link;
    return { user_id: userId, created: true, magic_link: link };
  }
  return { user_id: userId, created: true };
}

// ---------------------------------------------------------------------------

export async function findAuthUserIdByEmail(
  admin: SupabaseClient,
  email: string,
): Promise<string | null> {
  // Prefer the Maestro SECURITY DEFINER RPC — single index lookup, no pagination.
  // Fall back to listUsers if the RPC isn't available in this environment.
  try {
    const { data, error } = await admin
      .schema("maestro")
      .rpc("find_user_id_by_email", { p_email: email });
    if (!error && data) return data as string;
    if (!error && data === null) return null;
  } catch {
    // RPC missing — fall through to the slow path.
  }

  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users) return null;
    const match = data.users.find(
      (u) => (u.email ?? "").toLowerCase() === email,
    );
    if (match) return match.id;
    if (data.users.length < 200) return null;
    page++;
    if (page > 25) return null; // safety cap (~5k users)
  }
}

async function createAuthUser(
  admin: SupabaseClient,
  email: string,
  input: BootstrapInput,
): Promise<string> {
  const meta = { full_name: input.full_name, ...(input.user_metadata ?? {}) };

  switch (input.auth.kind) {
    case "password": {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: input.auth.password,
        email_confirm: true,
        user_metadata: meta,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "createUser returned no user");
      }
      return data.user.id;
    }
    case "magic_link": {
      const password =
        input.auth.password_fallback ||
        crypto.randomUUID() + crypto.randomUUID();
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: meta,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "createUser returned no user");
      }
      return data.user.id;
    }
    case "invite": {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        data: meta,
        redirectTo: input.auth.redirect_to,
      });
      if (error || !data?.user) {
        throw new Error(error?.message ?? "inviteUserByEmail returned no user");
      }
      return data.user.id;
    }
  }
}

async function waitForProfileTrigger(
  admin: SupabaseClient,
  userId: string,
  attempts = 10,
  intervalMs = 300,
): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    await new Promise((r) => setTimeout(r, intervalMs));
    const { data } = await admin
      .schema("shared")
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    if (data) return true;
  }
  return false;
}

async function upsertProfile(
  admin: SupabaseClient,
  row: {
    id: string;
    email: string;
    full_name: string;
    phone: string | null;
  },
): Promise<BootstrapError | null> {
  const { error } = await admin
    .schema("shared")
    .from("profiles")
    .upsert(row, { onConflict: "id" });
  if (error) {
    return {
      error: `profile upsert failed: ${error.message}`,
      code: "profile_failed",
    };
  }
  return null;
}

// Pertença usuário↔empresa (Fase 3 TI-390) — substitui profiles.company_id.
async function linkCompany(
  admin: SupabaseClient,
  userId: string,
  companyId: string | null | undefined,
): Promise<BootstrapError | null> {
  if (!companyId) return null;
  const { error } = await admin
    .schema("shared")
    .from("users_companies")
    .upsert(
      { company_id: companyId, user_id: userId },
      { onConflict: "company_id,user_id", ignoreDuplicates: true },
    );
  if (error) {
    return {
      error: `users_companies upsert failed: ${error.message}`,
      code: "profile_failed",
    };
  }
  return null;
}

async function generateMagicLink(
  admin: SupabaseClient,
  email: string,
): Promise<{ hashed_token: string; action_link?: string } | BootstrapError> {
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error || !data?.properties?.hashed_token) {
    return {
      error: "Não foi possível criar a sessão.",
      code: "magic_link_failed",
    };
  }
  return {
    hashed_token: data.properties.hashed_token,
    action_link: data.properties.action_link,
  };
}
