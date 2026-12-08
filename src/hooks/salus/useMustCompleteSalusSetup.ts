import { useSalusProfile } from './useSalusProfile';

// Setup gate for Salus users.
//
// Returns `mustCompleteSetup = true` when the user has a profile row but
// hasn't filled in the required identity fields yet (company_name or
// main_product). salus.ensure_user_role() seeds an empty row on first
// login, so a missing row simply means we're still loading.
//
// SalusLayout uses this to redirect first-time users to /salus/editar-dados
// and lock them on the cadastro form until they save valid data.

export function useMustCompleteSalusSetup() {
  const profileQuery = useSalusProfile();

  const isResolving = profileQuery.isLoading;
  const profile = profileQuery.data;

  const mustCompleteSetup =
    !isResolving &&
    !!profile &&
    (!profile.company_name?.trim() || !profile.main_product?.trim());

  return { isResolving, mustCompleteSetup };
}
