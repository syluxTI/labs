import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useMaestroOwnership } from '@/hooks/maestro/useMaestroOwnership';
import { useActiveCompany } from '@/hooks/useActiveCompany';

// ── Active scope: which empresa + produto is the user currently working on?
//
// Maestro's UI is scope-aware (per-business and per-product activities,
// Playbook/Planejamento per produto), so most pages need to know who the
// active target is. Solution: lift "active business + active product" into a
// shared context, mounted at the MaestroLayout level, persisted to
// localStorage so the same selection survives reloads and route changes.
//
// Desde 13/07 (BRL-223) a TROCA de empresa acontece só no switcher global de
// /produtos: a empresa ativa (useActiveCompany) é casada com o business via
// businesses.company_id e passa a mandar no escopo — o header do Maestro
// apenas exibe em qual empresa se está trabalhando.
//
// Source-of-truth resolution order in `useScopedSubmissionTarget`:
//   1. `?product=` / `?business=` URL search params (PersonaPanel deep-links)
//   2. This context's selection (dirigida pela empresa ativa global)
//   3. The user's primary business / product (legacy auto-pick)
//
// Event users keep working unchanged: ownership.businesses is empty, the
// effect short-circuits, and consumers see businessId / productId = null.

const STORAGE_BUSINESS_KEY = 'maestro:active_business';
const STORAGE_PRODUCT_KEY = 'maestro:active_product';

interface MaestroActiveScope {
  businessId: string | null;
  productId: string | null;
  setBusinessId: (id: string | null) => void;
  setProductId: (id: string | null) => void;
}

const Ctx = createContext<MaestroActiveScope | null>(null);

function readStored(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function persist(key: string, value: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* private mode / quota — silently ignore, in-memory state still works */
  }
}

export function MaestroActiveScopeProvider({ children }: { children: ReactNode }) {
  const { data: ownership } = useMaestroOwnership();
  const { activeCompanyId } = useActiveCompany();

  const [businessId, setBusinessIdState] = useState<string | null>(() =>
    readStored(STORAGE_BUSINESS_KEY),
  );
  const [productId, setProductIdState] = useState<string | null>(() =>
    readStored(STORAGE_PRODUCT_KEY),
  );

  const setBusinessId = useCallback((id: string | null) => {
    setBusinessIdState(id);
    persist(STORAGE_BUSINESS_KEY, id);
    // Switching business invalidates the active product — products belong to
    // a single business. The ownership-validating effect below will pick the
    // primary product of the new business on the next render.
    setProductIdState(null);
    persist(STORAGE_PRODUCT_KEY, null);
  }, []);

  const setProductId = useCallback((id: string | null) => {
    setProductIdState(id);
    persist(STORAGE_PRODUCT_KEY, id);
  }, []);

  // A empresa ativa global (switcher de /produtos) manda no escopo: quando um
  // business está vinculado a ela (businesses.company_id), ele vira a seleção.
  // Empresa ativa sem business correspondente (ex.: empresa Vanguard de um
  // usuário que também tem negócio Maestro próprio) mantém a seleção atual —
  // o efeito de validação abaixo garante um default são.
  useEffect(() => {
    if (!ownership || !activeCompanyId) return;
    const match = ownership.businesses.find((b) => b.company_id === activeCompanyId);
    if (match && match.id !== businessId) {
      setBusinessId(match.id);
    }
  }, [ownership, activeCompanyId, businessId, setBusinessId]);

  // Validate selections against the current ownership tree. Auto-defaults to
  // the user's primary business and primary product so paid users with one
  // business / one product never need to interact with the selectors.
  useEffect(() => {
    if (!ownership) return;
    const businesses = ownership.businesses;
    if (businesses.length === 0) {
      // Event-only users: nothing to pick. Reset any stale localStorage values.
      if (businessId !== null) {
        setBusinessIdState(null);
        persist(STORAGE_BUSINESS_KEY, null);
      }
      if (productId !== null) {
        setProductIdState(null);
        persist(STORAGE_PRODUCT_KEY, null);
      }
      return;
    }

    const currentBusiness = businesses.find((b) => b.id === businessId) ?? null;
    if (!currentBusiness) {
      const primary = businesses.find((b) => b.is_primary) ?? businesses[0];
      setBusinessIdState(primary.id);
      persist(STORAGE_BUSINESS_KEY, primary.id);
      const primaryProduct =
        primary.products.find((p) => p.is_primary) ?? primary.products[0] ?? null;
      setProductIdState(primaryProduct?.id ?? null);
      persist(STORAGE_PRODUCT_KEY, primaryProduct?.id ?? null);
      return;
    }

    const currentProduct = currentBusiness.products.find((p) => p.id === productId) ?? null;
    if (currentProduct) return;
    const primaryProduct =
      currentBusiness.products.find((p) => p.is_primary) ??
      currentBusiness.products[0] ??
      null;
    if (primaryProduct?.id !== productId) {
      setProductIdState(primaryProduct?.id ?? null);
      persist(STORAGE_PRODUCT_KEY, primaryProduct?.id ?? null);
    }
  }, [ownership, businessId, productId]);

  return (
    <Ctx.Provider value={{ businessId, productId, setBusinessId, setProductId }}>
      {children}
    </Ctx.Provider>
  );
}

/**
 * Read the user's active empresa + produto. Always safe to call: if the
 * provider isn't mounted (e.g. a non-Maestro page) the hook returns nulls and
 * no-op setters, matching the behavior of an event user with no ownership.
 */
export function useMaestroActiveScope(): MaestroActiveScope {
  const ctx = useContext(Ctx);
  if (!ctx) {
    return {
      businessId: null,
      productId: null,
      setBusinessId: () => {},
      setProductId: () => {},
    };
  }
  return ctx;
}
