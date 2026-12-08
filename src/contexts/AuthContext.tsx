import { createContext, useContext, useEffect, ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useProfile, useUserCompany, useUserRole } from "@/hooks/useCompany";
import { useProductAccess, type ProductName } from "@/hooks/useProductAccess";
import { Sentry, addBreadcrumb } from "@/lib/sentry";
import { supabase } from "@/integrations/supabase/client";
import { isImpersonating } from "@/lib/impersonation";

type AppRole = 'admin' | 'director' | 'consultant' | 'cs' | 'client';

interface AuthContextType {
  // Auth state
  isAuthenticated: boolean;
  isLoading: boolean;
  user: any;
  // Profile
  profile: any;
  company: any;
  role: AppRole | null;
  // Helpers
  isClient: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  isDirector: boolean;
  isConsultant: boolean;
  isCS: boolean;
  // Product access
  productAccess: ProductName[];
  hasProduct: (name: ProductName) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading, error: profileError } = useProfile();
  const { company, isLoading: companyLoading } = useUserCompany();
  const { data: role, isLoading: roleLoading, error: roleError } = useUserRole();

  // Product access
  const {
    products: productAccess,
    data: productAccessData,
    hasProduct,
    isLoading: productAccessLoading,
    error: productAccessError,
  } = useProductAccess(user);

  // Once auth resolves, downstream queries are *expected* to populate before
  // consumers (ClientLayout, SelectProduct) make redirect/gate decisions.
  // Without this guard, a render where `isLoading: false` but `data: undefined`
  // collapses every check to "no access" and bounces the user to /produtos
  // with all cards locked. The error checks prevent infinite spinner if a
  // query fails permanently — fall through and let consumers handle empty data.
  const downstreamIncomplete =
    isAuthenticated &&
    ((profile === undefined && !profileError) ||
      (role === undefined && !roleError) ||
      (productAccessData === undefined && !productAccessError));

  const isLoading = authLoading || profileLoading || companyLoading || roleLoading
    || productAccessLoading || downstreamIncomplete;

  const isAdmin = role === 'admin';
  const isDirector = role === 'director';
  const isConsultant = role === 'consultant';
  const isCS = role === 'cs';
  const isStaff = role !== null && role !== 'client';
  const isClient = role === 'client' || (!isStaff && isAuthenticated);

  useEffect(() => {
    if (user) {
      Sentry.setUser({
        id: user.id,
        email: user.email,
        role: role ?? undefined,
      });
      addBreadcrumb("auth", "User authenticated", { role: role ?? "unknown" });
    } else {
      Sentry.setUser(null);
    }
  }, [user, role]);

  // Carimba o acesso GENUÍNO do cliente (BRL-71). O pipeline do CS lê esse
  // carimbo para mostrar "tempo sem entrar". Só grava quando é o cliente de
  // verdade — durante impersonation de staff, isImpersonating() é true e
  // pulamos, evitando contaminar a métrica (auth.users.last_sign_in_at é
  // sobrescrito pelo verifyOtp da impersonation, mas este carimbo não).
  useEffect(() => {
    if (role === "client" && user && !isImpersonating()) {
      supabase.rpc("record_client_self_access" as any).then(({ error }) => {
        if (error) addBreadcrumb("auth", "record_client_self_access failed", { error: error.message });
      });
    }
  }, [role, user]);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading,
        user,
        profile,
        company,
        role: role as AppRole | null,
        isClient,
        isStaff,
        isAdmin,
        isDirector,
        isConsultant,
        isCS,
        productAccess,
        hasProduct,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuthContext must be used within an AuthProvider");
  }
  return context;
}
