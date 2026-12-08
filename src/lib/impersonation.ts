// Staff "Acessar como cliente" (BRL-46).
//
// We let internal staff (admin, consultant or cs) briefly become a real
// authenticated client session in their own browser (the only way to
// faithfully reproduce client bugs, since all client data is RLS-gated on
// auth.uid()). Before swapping sessions we stash the staff member's tokens
// here; on exit we restore them and return to wherever they came from
// (`returnPath` — admin and consultant company pages live on different routes).
// The `vanguard-impersonate` edge function gates this server-side (admin /
// consultant / cs only) and returns a one-time magic-link token for the client.
//
// Session swaps use a hard reload so React Query / AuthContext fully reset and
// no admin-cached data leaks into the client view (or vice-versa).

import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY = "vanguard_impersonation";

export interface ImpersonationState {
  /** Staff tokens to restore on exit. */
  adminAccessToken: string;
  adminRefreshToken: string;
  /** Company we came from (kept for back-compat / fallback return path). */
  companyId: string;
  /** Where the return button sends the staff member back to (their own portal). */
  returnPath: string;
  /** Label for the return button, e.g. "Voltar ao Admin" / "Voltar ao Painel". */
  returnLabel: string;
  /** Human label for the banner, e.g. the client/company name. */
  clientLabel: string;
  startedAt: string;
}

export function getImpersonation(): ImpersonationState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ImpersonationState;
    if (!parsed?.adminAccessToken || !parsed?.adminRefreshToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isImpersonating(): boolean {
  return getImpersonation() !== null;
}

/**
 * Enter a client account. Saves the current (admin) session, establishes the
 * client session from the magic-link token, then hard-redirects into the
 * client portal. Throws if there is no admin session or verifyOtp fails (the
 * admin session is left untouched in that case).
 */
export async function startImpersonation(params: {
  tokenHash: string;
  companyId: string;
  clientLabel: string;
  /** Where "exit" returns the staff member (defaults to the admin company page). */
  returnPath?: string;
  /** Label for the return button (defaults to "Voltar ao Admin"). */
  returnLabel?: string;
}): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token || !session?.refresh_token) {
    throw new Error("Sessão não encontrada. Faça login novamente.");
  }

  // Stash the staff session BEFORE verifyOtp overwrites the auth storage.
  const state: ImpersonationState = {
    adminAccessToken: session.access_token,
    adminRefreshToken: session.refresh_token,
    companyId: params.companyId,
    returnPath: params.returnPath ?? `/vanguard/empresas/${params.companyId}`,
    returnLabel: params.returnLabel ?? "Voltar ao Admin",
    clientLabel: params.clientLabel,
    startedAt: new Date().toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  const { error } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: params.tokenHash,
  });
  if (error) {
    // Roll back: we never actually switched, so drop the stash.
    localStorage.removeItem(STORAGE_KEY);
    throw new Error(`Não foi possível iniciar a sessão: ${error.message}`);
  }

  // Hard reload to fully reset app state as the client. Land on the product
  // picker (not straight into Vanguard) so staff can choose which of the
  // client's products to investigate — the picker now reflects the client's
  // own entitlements.
  window.location.href = "/produtos";
}

async function readEdgeError(error: unknown): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  try {
    if (ctx?.json) {
      const body = (await ctx.json()) as { error?: unknown } | null;
      if (body && typeof body.error === "string" && body.error) return body.error;
    }
  } catch {
    // body wasn't JSON; fall through to raw message
  }
  return (error as Error)?.message || "Erro desconhecido";
}

/**
 * Full "enter client account" flow: mints the one-time token via the
 * `vanguard-impersonate` edge function, then swaps into the client session
 * (hard-redirects on success). Throws with a user-facing message on failure.
 * `companyId` is optional — event accounts (Pulso/Atlas/Maestro) have none.
 */
export async function impersonateUser(params: {
  userId: string;
  clientLabel: string;
  companyId?: string | null;
  returnPath?: string;
  returnLabel?: string;
}): Promise<void> {
  const { data, error } = await supabase.functions.invoke("vanguard-impersonate", {
    body: { user_id: params.userId },
  });
  if (error) throw new Error(await readEdgeError(error));
  if (data?.error) throw new Error(data.error);
  const tokenHash: string | undefined = data?.token_hash;
  if (!tokenHash) throw new Error("Resposta inesperada do servidor.");

  await startImpersonation({
    tokenHash,
    companyId: params.companyId ?? "",
    clientLabel: params.clientLabel,
    returnPath: params.returnPath,
    returnLabel: params.returnLabel,
  });
}

/**
 * Leave the client account and restore the staff session. Hard-redirects back
 * to wherever the staff member started (their own portal's company page). Falls
 * back to /login if the staff session can't be restored.
 */
export async function exitImpersonation(): Promise<void> {
  const state = getImpersonation();
  localStorage.removeItem(STORAGE_KEY);

  if (!state) {
    window.location.href = "/vanguard";
    return;
  }

  const { error } = await supabase.auth.setSession({
    access_token: state.adminAccessToken,
    refresh_token: state.adminRefreshToken,
  });

  if (error) {
    // Staff tokens expired/invalid — safest is to send them through login.
    window.location.href = "/login";
    return;
  }

  // `returnPath` may be absent on stashes written before this field existed.
  window.location.href =
    state.returnPath || (state.companyId ? `/vanguard/empresas/${state.companyId}` : "/vanguard");
}
