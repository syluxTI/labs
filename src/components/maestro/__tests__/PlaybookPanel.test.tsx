import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { PlaybookPanel } from '../playbook/PlaybookPanel';
import { PLAYBOOK_SOURCE_KEYS, PLAYBOOK_SOURCE_COUNT } from '@/lib/maestro/playbook-sources';
import {
  makeMaestroOwnership,
  makeMaestroBusiness,
  makeMaestroProduct,
  makeQueryClient,
} from '@/test/utils';

/* ─── Mocks ───────────────────────────────────────────────────────── */
/* The panel's unlock gate is what we exercise. Since BRL-318 the panel
   consumes useCompletedActivities (the same source as the home cadeado and
   Planejamento) instead of an inline query, so the gate inherits the
   status='completed' filter, workspace member submissions and the active
   session target. The real hook runs here against a filtering fake of
   maestroClient — regressions in any of those filters fail these tests.

   Cohort nuance (prod bug, jul/2026): event users carry a synthetic
   business/product pair in ownership (mind-map rendering) whose ids don't
   exist in the DB — if the gate treats them as real products it demands
   product-tagged submissions event users can never have, and the Playbook
   stays locked at 0/N even with every activity done. */

const TEST_USER_ID = '00000000-0000-0000-0000-000000000001';
const PARTNER_USER_ID = '00000000-0000-0000-0000-000000000002';
const SYNTHETIC_BUSINESS_ID = `synthetic-business-${TEST_USER_ID}`;
const SYNTHETIC_PRODUCT_ID = `synthetic-product-${TEST_USER_ID}`;

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => ({ user: { id: TEST_USER_ID } }),
}));

vi.mock('@/hooks/maestro/useMaestroRole', () => ({
  useMaestroRole: () => ({ isMaestroAdmin: false }),
}));

const ownershipState: { data: ReturnType<typeof makeMaestroOwnership> | null } = {
  data: null,
};

vi.mock('@/hooks/maestro/useMaestroOwnership', () => ({
  useMaestroOwnership: () => ownershipState,
}));

const workspaceState = { memberIds: [TEST_USER_ID] };

vi.mock('@/hooks/maestro/useMaestroWorkspace', () => ({
  useMaestroWorkspaceMembers: () => workspaceState,
}));

const activeScopeState = {
  businessId: null as string | null,
  productId: null as string | null,
};

vi.mock('@/contexts/MaestroActiveScopeContext', () => ({
  useMaestroActiveScope: () => ({
    businessId: activeScopeState.businessId,
    productId: activeScopeState.productId,
    setBusinessId: () => {},
    setProductId: () => {},
  }),
}));

vi.mock('@/hooks/maestro/useActivitySubmission', () => ({
  useActivitySubmission: () => ({
    latest: null,
    isLoading: false,
    submit: () => {},
    submitAsync: async () => {},
    isSubmitting: false,
    error: null,
  }),
}));

// Submission rows visible to useCompletedActivities. The fake client applies
// the chained .in()/.eq() filters for real, so the hook's user_id/status
// filtering is exercised, not bypassed.
type SubmissionRow = {
  user_id: string;
  status: string;
  activity_key: string;
  company_id: string | null;
  product_id: string | null;
};
const supabaseState: { rows: SubmissionRow[] } = { rows: [] };

function filteringQuery(rowsProvider: () => Record<string, unknown>[]) {
  const filters: Array<(r: Record<string, unknown>) => boolean> = [];
  const builder = {
    select: () => builder,
    in: (col: string, vals: unknown[]) => {
      filters.push((r) => !(col in r) || vals.includes(r[col]));
      return builder;
    },
    eq: (col: string, val: unknown) => {
      filters.push((r) => !(col in r) || r[col] === val);
      return builder;
    },
    order: () => builder,
    limit: () => builder,
    then: (
      resolve: (v: { data: unknown[]; error: null }) => unknown,
      reject?: (e: unknown) => unknown,
    ) =>
      Promise.resolve({
        data: rowsProvider().filter((r) => filters.every((f) => f(r))),
        error: null,
      }).then(resolve, reject),
  };
  return builder;
}

vi.mock('@/integrations/supabase/maestro-client', () => ({
  maestroClient: {
    from: (table: string) =>
      filteringQuery(() =>
        // activity_definitions returns [] → useActivityDefinitions falls back
        // to the static ACTIVITY_SCOPES catalog.
        table === 'activity_submissions' ? supabaseState.rows : [],
      ),
  },
}));

// PDF stack is irrelevant to the gate — stub it out of the JSDOM run.
vi.mock('../playbook/PlaybookPdf', () => ({ PlaybookPdf: () => null }));
vi.mock('@/components/core/pdf/pdf-base', () => ({ downloadPdf: async () => {} }));

/* ─── Helpers ─────────────────────────────────────────────────────── */

function renderPanel() {
  return render(
    <QueryClientProvider client={makeQueryClient()}>
      <MemoryRouter>
        <PlaybookPanel />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function submissions(
  keys: readonly string[],
  overrides: Partial<SubmissionRow> = {},
): SubmissionRow[] {
  return keys.map((k) => ({
    user_id: TEST_USER_ID,
    status: 'completed',
    activity_key: k,
    company_id: null,
    product_id: null,
    ...overrides,
  }));
}

beforeEach(() => {
  ownershipState.data = makeMaestroOwnership();
  workspaceState.memberIds = [TEST_USER_ID];
  activeScopeState.businessId = null;
  activeScopeState.productId = null;
  supabaseState.rows = [];
});

/* ─── Tests ───────────────────────────────────────────────────────── */

describe('PlaybookPanel — unlock gate vs cohort', () => {
  it('event cohort: untagged submissions count even when ownership carries a synthetic product', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'event',
      businesses: [
        makeMaestroBusiness({
          id: SYNTHETIC_BUSINESS_ID,
          products: [makeMaestroProduct({ id: SYNTHETIC_PRODUCT_ID })],
        }),
      ],
    });
    // The real MaestroActiveScopeContext auto-picks the synthetic pair.
    activeScopeState.businessId = SYNTHETIC_BUSINESS_ID;
    activeScopeState.productId = SYNTHETIC_PRODUCT_ID;
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS.slice(0, 22));

    renderPanel();

    await waitFor(() =>
      expect(screen.getByText(`22 / ${PLAYBOOK_SOURCE_COUNT}`)).toBeInTheDocument(),
    );
    expect(screen.getByText(/Atividades pendentes \(16\)/)).toBeInTheDocument();
  });

  it('event cohort: all activities done unlocks generation', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'event',
      businesses: [
        makeMaestroBusiness({
          id: SYNTHETIC_BUSINESS_ID,
          products: [makeMaestroProduct({ id: SYNTHETIC_PRODUCT_ID })],
        }),
      ],
    });
    activeScopeState.productId = SYNTHETIC_PRODUCT_ID;
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS);

    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Gerar meu Playbook/ })).toBeInTheDocument(),
    );
  });

  it('paid cohort: untagged submissions do NOT satisfy product/business-scoped sources', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1', is_primary: true })],
        }),
      ],
    });
    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'p-1';
    // Every source submitted, but none tagged to p-1/biz-1: only the two
    // user-scoped sources (perfil-pessoal, zmot) may count.
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS);

    renderPanel();

    await waitFor(() =>
      expect(screen.getByText(`2 / ${PLAYBOOK_SOURCE_COUNT}`)).toBeInTheDocument(),
    );
  });

  it('paid cohort: correctly tagged submissions unlock generation', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1', is_primary: true })],
        }),
      ],
    });
    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'p-1';
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS, {
      company_id: 'biz-1',
      product_id: 'p-1',
    });

    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Gerar meu Playbook/ })).toBeInTheDocument(),
    );
  });
});

describe('PlaybookPanel — unified gate filters (BRL-318)', () => {
  it("rows with status='generating' do not count as done", async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1', is_primary: true })],
        }),
      ],
    });
    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'p-1';
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS, {
      company_id: 'biz-1',
      product_id: 'p-1',
      status: 'generating',
    });

    renderPanel();

    await waitFor(() =>
      expect(screen.getByText(`0 / ${PLAYBOOK_SOURCE_COUNT}`)).toBeInTheDocument(),
    );
  });

  it("workspace partners' submissions count toward the gate", async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1', is_primary: true })],
        }),
      ],
    });
    workspaceState.memberIds = [TEST_USER_ID, PARTNER_USER_ID];
    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'p-1';
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS, {
      user_id: PARTNER_USER_ID,
      company_id: 'biz-1',
      product_id: 'p-1',
    });

    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Gerar meu Playbook/ })).toBeInTheDocument(),
    );
  });
});

describe('PlaybookPanel — atividades puladas (BRL-340)', () => {
  function paidOnProduct() {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1', is_primary: true })],
        }),
      ],
    });
    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'p-1';
  }

  // O coração do BRL-340: o cliente destrava sem ter respondido tudo.
  it('destrava com 37 concluídas + 1 pulada', async () => {
    paidOnProduct();
    const [skippedKey, ...doneKeys] = PLAYBOOK_SOURCE_KEYS;
    supabaseState.rows = [
      ...submissions(doneKeys, { company_id: 'biz-1', product_id: 'p-1' }),
      ...submissions([skippedKey], {
        company_id: 'biz-1',
        product_id: 'p-1',
        status: 'skipped',
      }),
    ];

    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Gerar meu Playbook/ })).toBeInTheDocument(),
    );
  });

  it('destrava mesmo com TODAS puladas (sem mínimo obrigatório)', async () => {
    paidOnProduct();
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS, {
      company_id: 'biz-1',
      product_id: 'p-1',
      status: 'skipped',
    });

    renderPanel();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Gerar meu Playbook/ })).toBeInTheDocument(),
    );
  });

  it('pulada não é contada como concluída no progresso', async () => {
    paidOnProduct();
    const [skippedKey, secondKey] = PLAYBOOK_SOURCE_KEYS;
    supabaseState.rows = [
      ...submissions([secondKey], { company_id: 'biz-1', product_id: 'p-1' }),
      ...submissions([skippedKey], {
        company_id: 'biz-1',
        product_id: 'p-1',
        status: 'skipped',
      }),
    ];

    renderPanel();

    // 1 concluída de verdade, 1 pulada — o denominador não muda e as duas
    // parcelas aparecem separadas.
    await waitFor(() =>
      expect(screen.getByText(`1 / ${PLAYBOOK_SOURCE_COUNT}`)).toBeInTheDocument(),
    );
    expect(screen.getByText(/1 pulada/)).toBeInTheDocument();
  });

  it('lista as puladas em grupo próprio, separado das pendentes', async () => {
    paidOnProduct();
    const [skippedKey] = PLAYBOOK_SOURCE_KEYS;
    supabaseState.rows = submissions([skippedKey], {
      company_id: 'biz-1',
      product_id: 'p-1',
      status: 'skipped',
    });

    renderPanel();

    await waitFor(() => expect(screen.getByText(/Puladas \(1\)/)).toBeInTheDocument());
    expect(
      screen.getByText(new RegExp(`Atividades pendentes \\(${PLAYBOOK_SOURCE_COUNT - 1}\\)`)),
    ).toBeInTheDocument();
  });

  it('skip de outro produto não destrava o produto ativo', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [
            makeMaestroProduct({ id: 'p-1', is_primary: true }),
            makeMaestroProduct({ id: 'p-2', is_primary: false }),
          ],
        }),
      ],
    });
    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'p-1';
    // Tudo pulado, mas no produto irmão.
    supabaseState.rows = submissions(PLAYBOOK_SOURCE_KEYS, {
      company_id: 'biz-1',
      product_id: 'p-2',
      status: 'skipped',
    });

    renderPanel();

    await waitFor(() =>
      expect(screen.getByText(`0 / ${PLAYBOOK_SOURCE_COUNT}`)).toBeInTheDocument(),
    );
  });
});
