import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useScopedSubmissionTarget } from '../useScopedSubmissionTarget';
import {
  makeMaestroOwnership,
  makeMaestroBusiness,
  makeMaestroProduct,
} from '@/test/utils';

/* ─── Mocks ───────────────────────────────────────────────────────── */
/* Stub do escopo da atividade, do ownership e do escopo ativo da sessão —
   o teste exercita só a resolução do alvo de submissão. O
   useResolvedActiveTarget roda de verdade em cima dos mesmos mocks. */

const scopeState: { value: 'user' | 'business' | 'product' } = { value: 'product' };

vi.mock('@/hooks/maestro/useActivityDefinitions', () => ({
  useActivityScope: () => scopeState.value,
}));

const ownershipState: { data: ReturnType<typeof makeMaestroOwnership> | null; isLoading: boolean } = {
  data: makeMaestroOwnership(),
  isLoading: false,
};

vi.mock('@/hooks/maestro/useMaestroOwnership', () => ({
  useMaestroOwnership: () => ownershipState,
}));

vi.mock('@/contexts/MaestroActiveScopeContext', () => ({
  useMaestroActiveScope: () => ({
    businessId: null,
    productId: null,
    setBusinessId: () => {},
    setProductId: () => {},
  }),
}));

function wrapper({ children }: { children: ReactNode }) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

function renderScopedTarget() {
  return renderHook(() => useScopedSubmissionTarget('vendas-bloco-3-icp'), { wrapper });
}

beforeEach(() => {
  scopeState.value = 'product';
  ownershipState.data = makeMaestroOwnership();
  ownershipState.isLoading = false;
});

/* ─── Tests ───────────────────────────────────────────────────────── */

describe('useScopedSubmissionTarget — assinante sem produtos (TI-413)', () => {
  // Caso Flavio/TECT: empresa veio do Salus, zero linhas em maestro.products.
  // Antes do fix, atividades product-scoped resolviam target {} (submissão sem
  // tag, invisível para o gate) e isReady ficava false para sempre — o botão
  // "Não possuo esses dados" nem aparecia.
  it('product-scoped sem nenhum produto: tagueia com o negócio ativo e fica pronto', () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [makeMaestroBusiness({ id: 'biz-salus', is_primary: true, products: [] })],
    });

    const { result } = renderScopedTarget();
    expect(result.current.target).toEqual({ businessId: 'biz-salus' });
    expect(result.current.isReady).toBe(true);
    expect(result.current.needsPicker).toBe(false);
  });

  it('com produto cadastrado o alvo segue sendo o produto (sem fallback)', () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1', is_primary: true })],
        }),
      ],
    });

    const { result } = renderScopedTarget();
    expect(result.current.target).toEqual({ productId: 'p-1' });
    expect(result.current.isReady).toBe(true);
  });

  it('cohort evento segue submetendo sem tag', () => {
    ownershipState.data = makeMaestroOwnership({ cohort: 'event', businesses: [] });

    const { result } = renderScopedTarget();
    expect(result.current.target).toEqual({});
    expect(result.current.isReady).toBe(true);
  });

  it('enquanto o ownership carrega, não está pronto', () => {
    ownershipState.data = null;
    ownershipState.isLoading = true;

    const { result } = renderScopedTarget();
    expect(result.current.isReady).toBe(false);
    expect(result.current.target).toEqual({});
  });
});
