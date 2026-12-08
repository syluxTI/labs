import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { renderWithProviders, makeMaestroOwnership, makeMaestroBusiness } from '@/test/utils';
import MeusNegociosPage from '@/pages/maestro/MeusNegociosPage';

/* ─── Mocks ───────────────────────────────────────────────────────── */
/* A página decide entre três caminhos: pago (card editável), event com
   maestro via empresa (card read-only do negócio sintético) e event sem
   vínculo (redirect ao dashboard). Mockamos os hooks upstream e testamos
   só essa decisão + o conteúdo de cada caminho. */

const GABY_ID = 'faf1b697-bab6-46f4-ac87-279465d348a8';

const state = {
  subscription: null as null | { plan: { name: string }; at_product_limit: boolean },
  ownership: null as ReturnType<typeof makeMaestroOwnership> | null,
  maestroCompanyIds: new Set<string>(),
  activeCompanyId: null as string | null,
  scopeBusinessId: null as string | null,
  businesses: [] as Array<{ id: string; name: string; is_primary: boolean }>,
  products: [] as Array<{ id: string; name: string; is_primary: boolean; business_id: string }>,
};

vi.mock('@/hooks/maestro/useMySubscription', () => ({
  useMySubscription: () => ({ data: state.subscription, isLoading: false }),
}));

vi.mock('@/hooks/maestro/useMaestroOwnership', () => ({
  useMaestroOwnership: () => ({ data: state.ownership, isLoading: false }),
}));

// Fase 2 TI-390: o modo leitura vem dos produtos da EMPRESA ativa
// (get_company_products) — state.maestroCompanyIds marca quais empresas têm
// o entitlement maestro no cenário.
vi.mock('@/hooks/useCompanyProducts', () => ({
  useCompanyProducts: (companyId: string | null | undefined) => ({
    data: companyId && state.maestroCompanyIds.has(companyId) ? ['maestro'] : [],
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useActiveCompany', () => ({
  useActiveCompany: () => ({ activeCompanyId: state.activeCompanyId, isLoading: false }),
}));

vi.mock('@/contexts/MaestroActiveScopeContext', () => ({
  useMaestroActiveScope: () => ({
    businessId: state.scopeBusinessId,
    productId: null,
    setBusinessId: () => {},
    setProductId: () => {},
  }),
}));

vi.mock('@/hooks/maestro/useBusinessesAndProducts', () => ({
  useMyBusinesses: () => ({ data: state.businesses, isLoading: false }),
  useMyProducts: () => ({ data: state.products, isLoading: false }),
  useCreateProduct: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateProduct: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteProduct: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/maestro/meus-negocios" element={<MeusNegociosPage />} />
      <Route path="/maestro" element={<div>page-dashboard</div>} />
    </Routes>,
    { initialEntries: ['/maestro/meus-negocios'] },
  );
}

describe('MeusNegociosPage — caminhos por cohort', () => {
  beforeEach(() => {
    state.subscription = null;
    state.ownership = null;
    state.maestroCompanyIds = new Set();
    state.activeCompanyId = null;
    state.scopeBusinessId = null;
    state.businesses = [];
    state.products = [];
  });

  it('pago: card editável com Adicionar produto', () => {
    state.subscription = { plan: { name: 'Business' }, at_product_limit: false };
    state.businesses = [{ id: 'b1', name: 'Padaria Central', is_primary: true }];
    state.scopeBusinessId = 'b1';
    renderPage();
    expect(screen.getByText('Padaria Central')).toBeInTheDocument();
    expect(screen.getByText('Adicionar produto')).toBeInTheDocument();
    expect(screen.getByText(/Plano Business/)).toBeInTheDocument();
  });

  it('event com maestro via empresa: card read-only do negócio sintético, sem mutações', () => {
    state.activeCompanyId = GABY_ID;
    state.maestroCompanyIds = new Set([GABY_ID]);
    state.ownership = makeMaestroOwnership({
      cohort: 'event',
      businesses: [
        makeMaestroBusiness({
          id: 'synthetic-business-1',
          name: 'Gaby Marketing',
          company_id: GABY_ID,
        }),
      ],
    });
    renderPage();
    expect(screen.getByText('Gaby Marketing')).toBeInTheDocument();
    expect(screen.getByText('Editar em Minha conta')).toBeInTheDocument();
    expect(screen.queryByText('Adicionar produto')).not.toBeInTheDocument();
    expect(screen.queryByText(/Plano/)).not.toBeInTheDocument();
  });

  it('event sem vínculo maestro na empresa ativa: redirect ao dashboard', () => {
    state.activeCompanyId = GABY_ID;
    state.maestroCompanyIds = new Set();
    renderPage();
    expect(screen.getByText('page-dashboard')).toBeInTheDocument();
  });
});
