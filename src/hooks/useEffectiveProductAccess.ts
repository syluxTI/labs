import { useAuthContext } from "@/contexts/AuthContext";
import { useActiveCompany } from "./useActiveCompany";
import { useCompanyProducts } from "./useCompanyProducts";
import type { ProductName } from "./useProductAccess";

// Acesso EFETIVO a um produto = acesso próprio (shared.product_access, via
// get_my_products) ∪ acesso herdado da empresa ATIVA (get_company_products =
// produtos do DONO da empresa, o perfil cujo shared.profiles.company_id é a
// empresa). Um sócio/membro da empresa selecionada entra nos produtos com o
// mesmo alcance do dono — mesma regra que o RLS já aplica via
// shared.user_in_company (que aceita membros de shared.company_products).
// Usado pelos gates de ENTRADA dos produtos (ClientLayout, useCoreAccess,
// useMatchAccess); o grid de /produtos continua estritamente escopado à
// empresa ativa para exibição.
export function useEffectiveProductAccess() {
  const { hasProduct, isLoading: authLoading } = useAuthContext();
  const { activeCompanyId, isLoading: companyLoading } = useActiveCompany();
  const {
    data: companyProducts,
    isLoading: productsLoading,
    error: productsError,
  } = useCompanyProducts(activeCompanyId);

  // Enquanto a lista da empresa ativa não chegou, os gates não podem decidir —
  // um render com data=undefined colapsaria para "sem acesso" e devolveria o
  // sócio a /produtos (mesmo padrão do downstreamIncomplete do AuthContext).
  // Erro na RPC cai para o acesso por usuário em vez de travar o loading.
  const companyProductsPending =
    !!activeCompanyId && companyProducts === undefined && !productsError;

  const hasProductAccess = (name: ProductName) =>
    hasProduct(name) || (companyProducts ?? []).includes(name);

  return {
    hasProductAccess,
    isLoading:
      authLoading || companyLoading || productsLoading || companyProductsPending,
  };
}
