import { Navigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useProductVisibility,
  type ProductSlug,
} from "@/hooks/useProductVisibility";

interface ProductVisibilityGateProps {
  product: ProductSlug;
  children: React.ReactNode;
}

// Guard de URL direta — quando o admin desabilitou o produto, cliente que
// tenta acessar via URL é redirecionado pra /produtos. Staff bypassa.
// Enquanto a visibility query carrega, deixa passar pra não piscar redirect.
export function ProductVisibilityGate({
  product,
  children,
}: ProductVisibilityGateProps) {
  const { isStaff } = useAuthContext();
  const { data, isLoading } = useProductVisibility();

  if (isStaff) return <>{children}</>;
  if (isLoading || !data) return <>{children}</>;

  const enabled = data[product]?.is_enabled ?? true;
  if (!enabled) return <Navigate to="/produtos" replace />;
  return <>{children}</>;
}
