import { useAuthContext } from "@/contexts/AuthContext";
import { useMyMatchProfile } from "./useMatchProfiles";

// Onboarding gate for Match clients.
//
// Returns `mustCreate = true` when:
//   - the user is a client (non-staff)
//   - AND they belong to a company (has company_id)
//   - AND their company has zero rows in match.profiles
//
// MatchLayout uses this to redirect first-access clients to /match/perfil,
// where MatchProfile shows the "Criar perfil" call-to-action.
//
// `isResolving` is true while the my-profile query hasn't returned for the
// first time — callers should hold the redirect until then so we don't
// bounce a slow-network user mid-load. Staff is never gated (they don't
// need a Match profile to use the admin panel).

export function useMustCreateMatchProfile() {
  const { isStaff, company } = useAuthContext();
  const myProfile = useMyMatchProfile();

  const isResolving = !!company?.id && myProfile.isLoading;
  const hasNoProfile = !!company?.id && !myProfile.data;

  return {
    isResolving,
    mustCreate: !isResolving && !isStaff && hasNoProfile,
  };
}
