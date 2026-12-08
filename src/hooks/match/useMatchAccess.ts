import { useAuthContext } from "@/contexts/AuthContext";
import { useEffectiveProductAccess } from "@/hooks/useEffectiveProductAccess";

/**
 * Returns whether the current user has entitlement to the MATCH product.
 *
 * O acesso é o EFETIVO (useEffectiveProductAccess): product_access do próprio
 * usuário OU herdado do dono da empresa ativa — um sócio/membro da empresa
 * selecionada entra com o mesmo alcance do dono. Internal staff
 * (admin/director/consultant/cs) bypass the entitlement check, mirroring
 * the /produtos selector tile which already shows MATCH for staff.
 */
export function useMatchAccess() {
  const { isStaff } = useAuthContext();
  const { hasProductAccess, isLoading } = useEffectiveProductAccess();
  return {
    hasMatchAccess: isStaff || hasProductAccess("match"),
    isLoading,
  };
}
