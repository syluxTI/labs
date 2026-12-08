import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useMaestroOwnership } from '../useMaestroOwnership';
import { makeQueryClient } from '@/test/utils';

/* ─── Mocks ───────────────────────────────────────────────────────── */
/* Dois cenários de prod:
   - BRL-297 (cliente.teste@vanguard.com.br): usuário SEM assinatura paga
     (cohort event), empresa primária "Tech Distribuidora", vinculado também
     à "Gaby Marketing" — o business sintético segue a empresa ATIVA global.
   - BRL-318 (beatriz_pooz@yahoo.com.br): assinante paga cuja empresa
     primária do perfil é a empresa-CONTA do CORE (source null, sem
     produtos) e cujo negócio Maestro real nasceu no enroll como empresa
     adicional (source='maestro'). A empresa-conta não pode aparecer como
     segundo negócio, e a primária efetiva deve ser o negócio real. */

const TEST_USER_ID = '00000000-0000-0000-0000-000000000001';
const TECH_ID = 'c0000000-0000-0000-0000-000000000001';
const GABY_ID = 'faf1b697-bab6-46f4-ac87-279465d348a8';
const ENCORE_ID = 'a0000000-0000-0000-0000-00000000000a';
const LEBEN_ID = 'b0000000-0000-0000-0000-00000000000b';

type CompanyFixture = {
  name: string;
  trading_name?: string | null;
  source?: string | null;
  services_description?: string | null;
};

const dbState: {
  profileCompanyId: string | null;
  paid: boolean;
  products: Array<{ id: string; name: string; is_primary: boolean; company_id: string }>;
  companyProducts: Array<{ company_id: string }>;
  companies: Record<string, CompanyFixture>;
} = {
  profileCompanyId: TECH_ID,
  paid: false,
  products: [],
  companyProducts: [],
  companies: {},
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => ({
    user: { id: TEST_USER_ID, email: 'cliente.teste@vanguard.com.br' },
  }),
}));

vi.mock('@/hooks/maestro/useMaestroWorkspace', () => ({
  useMaestroWorkspaceMembers: () => ({ memberIds: [TEST_USER_ID], isLoading: false }),
}));

const activeCompanyState: { activeCompanyId: string | null } = { activeCompanyId: null };

vi.mock('@/hooks/useActiveCompany', () => ({
  useActiveCompany: () => activeCompanyState,
}));

// Builder chainable + awaitable no estilo PostgREST: responde por tabela.
// `eq('id', …)` / `in('id', …)` capturam filtros pra devolver as companies
// certas tanto no maybeSingle (branch event) quanto no await direto (paid).
function makeBuilder(table: string) {
  let idFilter: string | null = null;
  let idInFilter: string[] | null = null;
  const listData = (): unknown[] => {
    if (table === 'products') return dbState.products;
    if (table === 'users_companies')
      return dbState.companyProducts.map((r) => ({ ...r }));
    if (table === 'companies') {
      const ids = idInFilter ?? Object.keys(dbState.companies);
      return ids
        .filter((id) => dbState.companies[id])
        .map((id) => ({
          id,
          name: dbState.companies[id].name,
          trading_name: dbState.companies[id].trading_name ?? null,
          source: dbState.companies[id].source ?? null,
        }));
    }
    return [];
  };
  const builder = {
    select: () => builder,
    in: (col: string, vals: string[]) => {
      if (col === 'id') idInFilter = vals;
      return builder;
    },
    limit: () => builder,
    eq: (col: string, val: string) => {
      if (col === 'id') idFilter = val;
      return builder;
    },
    maybeSingle: async (): Promise<{ data: unknown }> => {
      if (table === 'profiles') {
        return {
          data: {
            full_name: 'Cliente Teste',
            email: 'cliente.teste@vanguard.com.br',
            company_id: dbState.profileCompanyId,
          },
        };
      }
      if (table === 'paid_subscriptions') {
        return { data: dbState.paid ? { user_id: TEST_USER_ID } : null };
      }
      if (table === 'companies') {
        const c = idFilter ? dbState.companies[idFilter] : null;
        return {
          data: c
            ? { name: c.name, services_description: c.services_description ?? null }
            : null,
        };
      }
      return { data: null };
    },
    then: (
      resolve: (v: { data: unknown[]; error: null }) => unknown,
      reject?: (e: unknown) => unknown,
    ) => Promise.resolve({ data: listData(), error: null }).then(resolve, reject),
  };
  return builder;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => makeBuilder(table),
    schema: () => ({ from: (table: string) => makeBuilder(table) }),
  },
}));

vi.mock('@/integrations/supabase/maestro-client', () => ({
  maestroClient: {
    from: (table: string) => makeBuilder(table),
  },
}));

/* ─── Helpers ─────────────────────────────────────────────────────── */

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={makeQueryClient()}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  activeCompanyState.activeCompanyId = null;
  dbState.profileCompanyId = TECH_ID;
  dbState.paid = false;
  dbState.products = [];
  dbState.companyProducts = [];
  dbState.companies = {
    [TECH_ID]: {
      name: 'Tech Distribuidora',
      services_description: 'Distribuição de eletrônicos',
    },
    [GABY_ID]: {
      name: 'Gaby Marketing',
      services_description: 'Consultoria de marketing',
    },
  };
});

/* ─── Tests ───────────────────────────────────────────────────────── */

describe('useMaestroOwnership — cohort event (BRL-297)', () => {
  it('business sintético segue a empresa ativa global, não a primária do perfil', async () => {
    activeCompanyState.activeCompanyId = GABY_ID;
    const { result } = renderHook(() => useMaestroOwnership(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(result.current.data!.cohort).toBe('event');
    expect(result.current.data!.businesses).toHaveLength(1);
    expect(result.current.data!.businesses[0].name).toBe('Gaby Marketing');
    expect(result.current.data!.businesses[0].company_id).toBe(GABY_ID);
  });

  it('sem empresa ativa, cai na empresa primária do perfil', async () => {
    const { result } = renderHook(() => useMaestroOwnership(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(result.current.data!.businesses[0].name).toBe('Tech Distribuidora');
    expect(result.current.data!.businesses[0].company_id).toBe(TECH_ID);
  });
});

describe('useMaestroOwnership — cohort paid, empresa-conta fora do discovery (BRL-318)', () => {
  beforeEach(() => {
    dbState.paid = true;
    dbState.companies = {
      [ENCORE_ID]: { name: 'Encore administração de imóvel próprio ltda' },
      [LEBEN_ID]: { name: 'LEBEN 225', source: 'maestro' },
    };
  });

  it('empresa-conta some quando existe negócio Maestro real, que vira o primário', async () => {
    // Fixture Beatriz: primária do perfil = empresa-conta (sem produtos,
    // source null); negócio real criado no enroll com o único produto.
    dbState.profileCompanyId = ENCORE_ID;
    dbState.products = [
      { id: 'p-1', name: 'Locação de imóvel próprio', is_primary: true, company_id: LEBEN_ID },
    ];
    dbState.companyProducts = [{ company_id: ENCORE_ID }, { company_id: LEBEN_ID }];

    const { result } = renderHook(() => useMaestroOwnership(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(result.current.data!.cohort).toBe('paid');
    expect(result.current.data!.businesses).toHaveLength(1);
    expect(result.current.data!.businesses[0].id).toBe(LEBEN_ID);
    expect(result.current.data!.businesses[0].is_primary).toBe(true);
    expect(result.current.data!.businesses[0].products.map((p) => p.id)).toEqual(['p-1']);
  });

  it('empresa primária do perfil continua quando ela É o negócio Maestro (regressão BRL-295)', async () => {
    dbState.profileCompanyId = ENCORE_ID;
    dbState.companies = {
      [ENCORE_ID]: { name: 'Meu negócio Maestro' },
      [LEBEN_ID]: { name: 'Outra empresa vinculada' },
    };
    // O negócio primário qualifica por ter produto, mesmo com source null
    // (empresas backfilladas do BRL-295 não nasceram no enroll).
    dbState.products = [
      { id: 'p-1', name: 'Produto principal', is_primary: true, company_id: ENCORE_ID },
    ];
    dbState.companyProducts = [{ company_id: ENCORE_ID }, { company_id: LEBEN_ID }];

    const { result } = renderHook(() => useMaestroOwnership(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(result.current.data!.businesses).toHaveLength(1);
    expect(result.current.data!.businesses[0].id).toBe(ENCORE_ID);
    expect(result.current.data!.businesses[0].is_primary).toBe(true);
  });

  it('sem nenhuma empresa qualificada, mantém a descoberta atual (lista nunca esvazia)', async () => {
    // Assinante recém-inscrito: ainda sem produto e sem empresa do enroll.
    dbState.profileCompanyId = ENCORE_ID;
    dbState.companies = { [ENCORE_ID]: { name: 'Encore administração de imóvel próprio ltda' } };
    dbState.companyProducts = [{ company_id: ENCORE_ID }];

    const { result } = renderHook(() => useMaestroOwnership(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeTruthy());

    expect(result.current.data!.businesses).toHaveLength(1);
    expect(result.current.data!.businesses[0].id).toBe(ENCORE_ID);
    expect(result.current.data!.businesses[0].is_primary).toBe(true);
  });
});
