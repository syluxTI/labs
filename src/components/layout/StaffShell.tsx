import { type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { ProductTopbar } from "./hub-shell/ProductTopbar";
import { inferActiveProduct, type StaffRole } from "./hub-shell/types";

function deriveInitials(fullName: string | undefined | null, email: string | undefined | null): string {
  const source = fullName?.trim() || email || "U";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

/**
 * Chrome de produto para a EQUIPE INTERNA: adiciona a topbar BRL (com o
 * launcher de produtos) por cima dos portais de produto (Vanguard/Core/Maestro)
 * para que o staff troque de produto a qualquer momento.
 *
 * - É ADITIVO: o layout próprio de cada produto (sidebar/abas) continua intacto
 *   logo abaixo da topbar. Nada é removido.
 * - O CLIENTE não é envolvido: para qualquer não-staff, é passthrough puro
 *   ({children}/<Outlet/>) — o produto renderiza exatamente como antes.
 * - Altura: a topbar fica fixa (56px) e o conteúdo preenche o resto. O wrapper
 *   `.brl-staff-frame` (ver index.css) cria um containing block via `transform`
 *   para que a sidebar fixa (shadcn, position:fixed/h-svh) se ancore na área de
 *   conteúdo abaixo da topbar — e reescopa as utilidades de altura de viewport.
 *   Modais Radix usam portal no body, então não são afetados pelo transform.
 */
export function StaffShell({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const { profile, user, role } = useAuthContext();

  const staffRole: StaffRole | null =
    role === "admin" || role === "director" || role === "consultant" || role === "cs"
      ? role
      : null;

  // Não-staff (cliente, líder Core, visitante): portal de produto intocado.
  if (!staffRole) return <>{children ?? <Outlet />}</>;

  const activeProduct = inferActiveProduct(location.pathname);
  const userInitials = deriveInitials(profile?.full_name, user?.email);

  return (
    <div className="brl-chrome flex h-screen w-full flex-col">
      <ProductTopbar activeProduct={activeProduct} role={staffRole} userInitials={userInitials} />
      <div className="brl-staff-frame relative flex min-h-0 flex-1 flex-col">
        {children ?? <Outlet />}
      </div>
    </div>
  );
}
