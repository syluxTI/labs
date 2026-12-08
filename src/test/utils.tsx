import { type ReactElement, type ReactNode } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ClientProvider } from '@/contexts/ClientContext';

/* ─── QueryClient ─────────────────────────────────────────────────── */

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

/* ─── renderWithProviders ─────────────────────────────────────────── */

interface RenderWithProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  queryClient?: QueryClient;
  initialEntries?: string[];
  withClientContext?: boolean;
}

/**
 * Standard wrapper for component tests. Provides QueryClient + Router
 * and optionally ClientContext. AuthContext is NOT wrapped here — tests
 * that need a specific auth state should `vi.mock('@/contexts/AuthContext')`
 * at the top of the file (the established pattern in this repo).
 */
export function renderWithProviders(ui: ReactElement, options: RenderWithProvidersOptions = {}) {
  const {
    queryClient = makeQueryClient(),
    initialEntries = ['/'],
    withClientContext = false,
    ...renderOptions
  } = options;

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={initialEntries}>
          {withClientContext ? <ClientProvider>{children}</ClientProvider> : children}
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  return {
    queryClient,
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
  };
}

/* ─── Domain factories ────────────────────────────────────────────── */
/* Each factory takes Partial<T> and merges over sane defaults so tests
   only declare the fields that matter to the case at hand. */

export interface FactoryUser {
  id: string;
  email: string;
  user_metadata: Record<string, unknown>;
  app_metadata: Record<string, unknown>;
}

export function makeUser(overrides: Partial<FactoryUser> = {}): FactoryUser {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'test@example.com',
    user_metadata: {},
    app_metadata: {},
    ...overrides,
  };
}

export function makeCompany(overrides: Partial<{ id: string; name: string; is_active: boolean }> = {}) {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Test Company',
    is_active: true,
    ...overrides,
  };
}

/* ─── Maestro factories ───────────────────────────────────────────── */

export interface FactoryMaestroProduct {
  id: string;
  name: string;
  is_primary: boolean;
}

export interface FactoryMaestroBusiness {
  id: string;
  name: string;
  is_primary: boolean;
  company_id: string | null;
  products: FactoryMaestroProduct[];
}

export function makeMaestroProduct(overrides: Partial<FactoryMaestroProduct> = {}): FactoryMaestroProduct {
  return {
    id: 'product-1',
    name: 'Test Product',
    is_primary: true,
    ...overrides,
  };
}

export function makeMaestroBusiness(overrides: Partial<FactoryMaestroBusiness> = {}): FactoryMaestroBusiness {
  return {
    id: 'business-1',
    name: 'Test Business',
    is_primary: true,
    company_id: null,
    products: [makeMaestroProduct()],
    ...overrides,
  };
}

export interface FactoryMaestroOwnership {
  owner: { user_id: string; full_name: string; email: string };
  cohort: 'event' | 'paid';
  businesses: FactoryMaestroBusiness[];
}

export function makeMaestroOwnership(overrides: Partial<FactoryMaestroOwnership> = {}): FactoryMaestroOwnership {
  return {
    owner: {
      user_id: '00000000-0000-0000-0000-000000000001',
      full_name: 'Test User',
      email: 'test@example.com',
    },
    cohort: 'paid',
    businesses: [makeMaestroBusiness()],
    ...overrides,
  };
}

export interface FactoryActivitySubmission {
  id: string;
  user_id: string;
  activity_key: string;
  company_id: string | null;
  product_id: string | null;
  day: number;
  bloco_id: number;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  model: string | null;
  created_at: string;
}

export function makeActivitySubmission(
  overrides: Partial<FactoryActivitySubmission> = {},
): FactoryActivitySubmission {
  return {
    id: 'sub-1',
    user_id: '00000000-0000-0000-0000-000000000001',
    activity_key: 'bloco-3-missao',
    company_id: 'business-1',
    product_id: null,
    day: 2,
    bloco_id: 3,
    input: {},
    output: {},
    model: 'claude-haiku-4-5-20251001',
    created_at: '2026-05-01T00:00:00Z',
    ...overrides,
  };
}

export interface FactoryActivityDefinition {
  activity_key: string;
  scope: 'user' | 'business' | 'product';
}

export function makeActivityDefinition(
  overrides: Partial<FactoryActivityDefinition> = {},
): FactoryActivityDefinition {
  return {
    activity_key: 'bloco-3-missao',
    scope: 'business',
    ...overrides,
  };
}
