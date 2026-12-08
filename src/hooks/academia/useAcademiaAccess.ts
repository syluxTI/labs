import { useAuthContext } from "@/contexts/AuthContext";
import { useEffectiveProductAccess } from "@/hooks/useEffectiveProductAccess";

/**
 * Acesso ao produto Academia do Gestor.
 *
 * O acesso é o EFETIVO (useEffectiveProductAccess): entitlement do próprio
 * usuário OU da empresa ativa. A Academia é vendida por empresa
 * (shared.company_entitlements), então um sócio entra com o mesmo alcance do
 * dono. Staff interno bypassa, espelhando o card em /produtos.
 */
export function useAcademiaAccess() {
  const { isStaff } = useAuthContext();
  const { hasProductAccess, isLoading } = useEffectiveProductAccess();
  return {
    hasAcademiaAccess: isStaff || hasProductAccess("academia"),
    isLoading,
  };
}
