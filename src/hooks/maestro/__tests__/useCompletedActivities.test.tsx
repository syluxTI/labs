import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useCompletedActivities } from '../useCompletedActivities';
import {
  makeMaestroOwnership,
  makeMaestroBusiness,
  makeMaestroProduct,
  makeActivityDefinition,
  makeQueryClient,
} from '@/test/utils';

/* ─── Mocks ───────────────────────────────────────────────────────── */
/* We stub the three upstream hooks + the supabase query so the test
   exercises ONLY the scope/cohort reconciliation logic in
   useCompletedActivities. The hook reads:
     - useAuthContext() for the user.id (to scope the submissions query)
     - useMaestroOwnership() for cohort + businesses+products
     - useActivityDefinitions() for activity_key → scope
     - maestroClient.from('activity_submissions') for the user's rows
*/

const TEST_USER_ID = '00000000-0000-0000-0000-000000000001';

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => ({ user: { id: TEST_USER_ID } }),
}));

const ownershipState: { data: ReturnType<typeof makeMaestroOwnership> | null; isLoading: boolean } = {
  data: makeMaestroOwnership(),
  isLoading: false,
};

vi.mock('@/hooks/maestro/useMaestroOwnership', () => ({
  useMaestroOwnership: () => ownershipState,
}));

// Escopo ativo da sessão (BRL-297): nulls = fora do provider / seleção ainda
// não resolvida → o hook cai no negócio/produto primário.
const activeScopeState: { businessId: string | null; productId: string | null } = {
  businessId: null,
  productId: null,
};

vi.mock('@/contexts/MaestroActiveScopeContext', () => ({
  useMaestroActiveScope: () => ({
    businessId: activeScopeState.businessId,
    productId: activeScopeState.productId,
    setBusinessId: () => {},
    setProductId: () => {},
  }),
}));

const definitionsState: { data: ReturnType<typeof makeActivityDefinition>[] } = {
  data: [],
};

vi.mock('@/hooks/maestro/useActivityDefinitions', () => ({
  useActivityDefinitions: () => ({
    data: definitionsState.data,
    isLoading: false,
    isPending: false,
    error: null,
  }),
}));

const supabaseState: {
  rows: Array<{
    activity_key: string;
    company_id: string | null;
    product_id: string | null;
    // BRL-340: omitir = 'completed', igual ao DEFAULT da coluna no banco. Os
    // testes que só falam de escopo/cohort não precisam saber que status
    // existe; os de skip passam 'skipped' explicitamente.
    status?: string;
  }>;
} = {
  rows: [],
};

vi.mock('@/integrations/supabase/maestro-client', () => ({
  maestroClient: {
    from: () => {
      // Chainable + thenable, like the real PostgREST builder — the hook now
      // chains .in('user_id', memberIds).in('status', ['completed','skipped'])
      // before awaiting (BRL-223 Fase 2b + status de background generation +
      // BRL-340).
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        then: (resolve: (v: { data: unknown; error: null }) => unknown) =>
          resolve({
            data: supabaseState.rows.map((r) => ({ status: 'completed', ...r })),
            error: null,
          }),
      };
      return builder;
    },
  },
}));

// Workspace compartilhado (BRL-223 Fase 2b): nos testes o workspace é só o
// próprio usuário — as regras de cohort/escopo não dependem de sócios.
vi.mock('@/hooks/maestro/useMaestroWorkspace', () => ({
  useMaestroWorkspaceMembers: () => ({ memberIds: [TEST_USER_ID], isLoading: false }),
}));

/* ─── Helpers ─────────────────────────────────────────────────────── */

function wrapper({ children }: { children: ReactNode }) {
  const client: QueryClient = makeQueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

async function renderCompletedActivities() {
  const view = renderHook(() => useCompletedActivities(), { wrapper });
  await waitFor(() => expect(view.result.current.isLoading).toBe(false));
  return view;
}

beforeEach(() => {
  ownershipState.data = makeMaestroOwnership();
  ownershipState.isLoading = false;
  definitionsState.data = [];
  supabaseState.rows = [];
  activeScopeState.businessId = null;
  activeScopeState.productId = null;
});

/* ─── Tests ───────────────────────────────────────────────────────── */

describe('useCompletedActivities — cohort + scope rules', () => {
  it('event cohort: one submission marks an activity complete regardless of scope', async () => {
    ownershipState.data = makeMaestroOwnership({ cohort: 'event' });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-3-missao', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'bloco-3-missao', company_id: null, product_id: null },
    ];

    const { result } = await renderCompletedActivities();
    const completion = result.current.getCompletion('bloco-3-missao');

    expect(completion.isComplete).toBe(true);
    expect(completion.total).toBe(1);
    expect(completion.done).toBe(1);
  });

  it('paid + scope=user: one submission is enough even with multiple products', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1' }), makeMaestroProduct({ id: 'p-2' })],
        }),
      ],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-8-perfil-pessoal', scope: 'user' }),
    ];
    supabaseState.rows = [
      { activity_key: 'bloco-8-perfil-pessoal', company_id: null, product_id: null },
    ];

    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('bloco-8-perfil-pessoal')).toBe(true);
    expect(result.current.completed.has('bloco-8-perfil-pessoal')).toBe(true);
  });

  it('paid + scope=business: completion follows the ACTIVE business, not every discovered company', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({ id: 'biz-1', is_primary: false }),
        makeMaestroBusiness({ id: 'biz-2', is_primary: false }),
      ],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-3-missao', scope: 'business' }),
    ];
    // Only biz-1 has a submission.
    supabaseState.rows = [
      { activity_key: 'bloco-3-missao', company_id: 'biz-1', product_id: null },
    ];

    activeScopeState.businessId = 'biz-1';
    const { result } = await renderCompletedActivities();
    const c1 = result.current.getCompletion('bloco-3-missao');
    expect(c1.total).toBe(1);
    expect(c1.done).toBe(1);
    expect(c1.isComplete).toBe(true);
    // Per-target consumers (PersonaPanel/mind map) still see the full set.
    expect(c1.doneTargetIds.has('biz-1')).toBe(true);
    expect(c1.doneTargetIds.has('biz-2')).toBe(false);

    // Switch the session to biz-2: same activity now reads as pending.
    activeScopeState.businessId = 'biz-2';
    const next = await renderCompletedActivities();
    const c2 = next.result.current.getCompletion('bloco-3-missao');
    expect(c2.done).toBe(0);
    expect(c2.isComplete).toBe(false);
  });

  it('regressão BRL-295: empresa-conta sem produtos no ownership não trava a conclusão do negócio real', async () => {
    // Espelho do caso gustavolacerda: profiles.company_id aponta para a
    // empresa-conta (primária, sem produtos Maestro) e o negócio real vive
    // em outra empresa. A sessão está no negócio real — as atividades
    // respondidas nele devem contar como concluídas.
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({ id: 'conta-shell', is_primary: true, products: [] }),
        makeMaestroBusiness({
          id: 'negocio-real',
          is_primary: false,
          products: [makeMaestroProduct({ id: 'p-real' })],
        }),
      ],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-3-missao', scope: 'business' }),
      makeActivityDefinition({ activity_key: 'bloco-4-posicionamento', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'bloco-3-missao', company_id: 'negocio-real', product_id: null },
      { activity_key: 'bloco-4-posicionamento', company_id: null, product_id: 'p-real' },
    ];

    activeScopeState.businessId = 'negocio-real';
    activeScopeState.productId = 'p-real';
    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('bloco-3-missao')).toBe(true);
    expect(result.current.isCompleted('bloco-4-posicionamento')).toBe(true);
  });

  it('paid + scope=product: completion follows the ACTIVE product', async () => {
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
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-7-calendario-conteudo', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'bloco-7-calendario-conteudo', company_id: null, product_id: 'p-1' },
    ];

    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'p-1';
    const { result } = await renderCompletedActivities();
    const c = result.current.getCompletion('bloco-7-calendario-conteudo');
    expect(c.total).toBe(1);
    expect(c.done).toBe(1);
    expect(c.isComplete).toBe(true);

    // Session moves to the sibling product without a submission → pending.
    activeScopeState.productId = 'p-2';
    const next = await renderCompletedActivities();
    expect(next.result.current.isCompleted('bloco-7-calendario-conteudo')).toBe(false);
  });

  it('sem seleção de sessão: cai no negócio/produto primário', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-primario',
          is_primary: true,
          products: [makeMaestroProduct({ id: 'p-primario', is_primary: true })],
        }),
        makeMaestroBusiness({
          id: 'biz-outro',
          is_primary: false,
          products: [makeMaestroProduct({ id: 'p-outro', is_primary: false })],
        }),
      ],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-3-missao', scope: 'business' }),
    ];
    supabaseState.rows = [
      { activity_key: 'bloco-3-missao', company_id: 'biz-primario', product_id: null },
    ];

    // activeScopeState fica em nulls (provider ausente / ainda resolvendo).
    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('bloco-3-missao')).toBe(true);
  });

  it('paid + scope=product + zero products: submissão tagueada com produto fantasma não conta', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [makeMaestroBusiness({ id: 'biz-1', products: [] })],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-7-calendario-conteudo', scope: 'product' }),
    ];
    // O fallback TI-413 (negócio sem produtos) só aceita submissões SEM
    // product_id; uma tag de produto que o usuário não possui pertence a
    // outro alvo e segue fora.
    supabaseState.rows = [
      { activity_key: 'bloco-7-calendario-conteudo', company_id: null, product_id: 'p-ghost' },
    ];

    const { result } = await renderCompletedActivities();
    const c = result.current.getCompletion('bloco-7-calendario-conteudo');
    expect(c.total).toBe(1); // Math.max(1, 0)
    expect(c.done).toBe(0);
    expect(c.isComplete).toBe(false);
  });

  it('paid + scope=product: submissions for products the user no longer owns are ignored', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-current' })],
        }),
      ],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-7-calendario-conteudo', scope: 'product' }),
    ];
    supabaseState.rows = [
      // Submission against an old product that's no longer in ownership.
      { activity_key: 'bloco-7-calendario-conteudo', company_id: null, product_id: 'p-old' },
    ];

    const { result } = await renderCompletedActivities();
    const c = result.current.getCompletion('bloco-7-calendario-conteudo');
    expect(c.total).toBe(1);
    expect(c.done).toBe(0);
    expect(c.isComplete).toBe(false);
  });

  it('returns DEFAULT_COMPLETION for activities the user has never touched', async () => {
    definitionsState.data = [];
    supabaseState.rows = [];

    const { result } = await renderCompletedActivities();
    const c = result.current.getCompletion('not-in-catalog-not-submitted');
    expect(c.isComplete).toBe(false);
    expect(c.done).toBe(0);
    expect(c.total).toBe(1);
    expect(c.scope).toBe('user');
    expect(c.doneTargetIds.size).toBe(0);
  });

  it('activity not in the scope catalog defaults to scope=user (any submission = complete)', async () => {
    ownershipState.data = makeMaestroOwnership({ cohort: 'paid' });
    definitionsState.data = []; // empty catalog
    supabaseState.rows = [
      { activity_key: 'unknown-activity-key', company_id: null, product_id: null },
    ];

    const { result } = await renderCompletedActivities();
    const c = result.current.getCompletion('unknown-activity-key');
    expect(c.scope).toBe('user');
    expect(c.isComplete).toBe(true);
  });

  it('completed set reflects only activities complete for the active session', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({ id: 'biz-1', is_primary: true }),
        makeMaestroBusiness({ id: 'biz-2', is_primary: false }),
      ],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'other-business-activity', scope: 'business' }),
      makeActivityDefinition({ activity_key: 'full-user-activity', scope: 'user' }),
    ];
    supabaseState.rows = [
      // Submission belongs to biz-2, but the session is on biz-1.
      { activity_key: 'other-business-activity', company_id: 'biz-2', product_id: null },
      // Any single submission marks user-scope complete.
      { activity_key: 'full-user-activity', company_id: null, product_id: null },
    ];

    activeScopeState.businessId = 'biz-1';
    const { result } = await renderCompletedActivities();
    expect(result.current.completed.has('other-business-activity')).toBe(false);
    expect(result.current.completed.has('full-user-activity')).toBe(true);
  });
});

/* ─── TI-413: assinante sem nenhum produto cadastrado ─────────────── */

describe('useCompletedActivities — negócio ativo sem produtos (TI-413)', () => {
  // Caso Flavio/TECT: empresa nasceu no Salus, nunca ganhou linha em
  // maestro.products. As submissões product-scoped nascem sem tag (não havia
  // produto para escolher) e, sem o fallback, as ~25 atividades product-scoped
  // ficavam pendentes para sempre — progresso preso em ~12/38.
  const productlessOwnership = () =>
    makeMaestroOwnership({
      cohort: 'paid',
      businesses: [makeMaestroBusiness({ id: 'biz-salus', is_primary: true, products: [] })],
    });

  it('submissão sem tag nenhuma conta como concluída', async () => {
    ownershipState.data = productlessOwnership();
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'bloco-7-calendario-conteudo', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'bloco-7-calendario-conteudo', company_id: null, product_id: null },
    ];

    const { result } = await renderCompletedActivities();
    const c = result.current.getCompletion('bloco-7-calendario-conteudo');
    expect(c.isComplete).toBe(true);
    expect(c.done).toBe(1);
    expect(result.current.completed.has('bloco-7-calendario-conteudo')).toBe(true);
  });

  it('submissão tagueada com o NEGÓCIO ativo conta (tag pós-fix do useScopedSubmissionTarget)', async () => {
    ownershipState.data = productlessOwnership();
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'vendas-bloco-3-icp', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'vendas-bloco-3-icp', company_id: 'biz-salus', product_id: null },
    ];

    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('vendas-bloco-3-icp')).toBe(true);
  });

  it('submissão tagueada com OUTRO negócio não conta', async () => {
    ownershipState.data = productlessOwnership();
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'vendas-bloco-3-icp', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'vendas-bloco-3-icp', company_id: 'biz-outro', product_id: null },
    ];

    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('vendas-bloco-3-icp')).toBe(false);
  });

  it('skip sem tag resolve o gate no negócio sem produtos', async () => {
    ownershipState.data = productlessOwnership();
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'mkt-bloco-3-swot', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'mkt-bloco-3-swot', company_id: null, product_id: null, status: 'skipped' },
    ];

    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('mkt-bloco-3-swot')).toBe(false);
    expect(result.current.isSkipped('mkt-bloco-3-swot')).toBe(true);
    expect(result.current.isResolved('mkt-bloco-3-swot')).toBe(true);
  });

  it('negócio COM produto não usa o fallback: submissão sem tag segue pendente', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          products: [makeMaestroProduct({ id: 'p-1', is_primary: true })],
        }),
      ],
    });
    definitionsState.data = [
      makeActivityDefinition({ activity_key: 'vendas-bloco-3-icp', scope: 'product' }),
    ];
    supabaseState.rows = [
      { activity_key: 'vendas-bloco-3-icp', company_id: null, product_id: null },
    ];

    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('vendas-bloco-3-icp')).toBe(false);
  });
});

/* ─── BRL-340: "Não possuo esses dados" ───────────────────────────── */

describe('useCompletedActivities — atividades puladas (BRL-340)', () => {
  it('pulada resolve o gate mas NÃO conta como concluída', async () => {
    definitionsState.data = [makeActivityDefinition({ activity_key: 'a', scope: 'user' })];
    supabaseState.rows = [
      { activity_key: 'a', company_id: null, product_id: null, status: 'skipped' },
    ];

    const { result } = await renderCompletedActivities();
    // A distinção que sustenta todo o resto: `completed` é progresso real
    // (sidebar, mind map), `resolved` é o que destrava Playbook/Planejamento.
    expect(result.current.isCompleted('a')).toBe(false);
    expect(result.current.isSkipped('a')).toBe(true);
    expect(result.current.isResolved('a')).toBe(true);
    expect(result.current.completed.has('a')).toBe(false);
    expect(result.current.resolved.has('a')).toBe(true);
    expect(result.current.skipped.has('a')).toBe(true);
  });

  it('resposta real ganha do skip (cliente pulou e depois respondeu)', async () => {
    definitionsState.data = [makeActivityDefinition({ activity_key: 'a', scope: 'user' })];
    supabaseState.rows = [
      { activity_key: 'a', company_id: null, product_id: null, status: 'skipped' },
      { activity_key: 'a', company_id: null, product_id: null, status: 'completed' },
    ];

    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('a')).toBe(true);
    expect(result.current.isSkipped('a')).toBe(false);
    expect(result.current.isResolved('a')).toBe(true);
  });

  it('skip é por alvo: pular no produto A não pula no produto B', async () => {
    ownershipState.data = makeMaestroOwnership({
      cohort: 'paid',
      businesses: [
        makeMaestroBusiness({
          id: 'biz-1',
          is_primary: true,
          products: [
            makeMaestroProduct({ id: 'prod-a', is_primary: true }),
            makeMaestroProduct({ id: 'prod-b', is_primary: false }),
          ],
        }),
      ],
    });
    definitionsState.data = [makeActivityDefinition({ activity_key: 'a', scope: 'product' })];
    supabaseState.rows = [
      { activity_key: 'a', company_id: 'biz-1', product_id: 'prod-a', status: 'skipped' },
    ];

    activeScopeState.businessId = 'biz-1';
    activeScopeState.productId = 'prod-a';
    const onA = await renderCompletedActivities();
    expect(onA.result.current.isSkipped('a')).toBe(true);
    expect(onA.result.current.isResolved('a')).toBe(true);

    activeScopeState.productId = 'prod-b';
    const onB = await renderCompletedActivities();
    expect(onB.result.current.isSkipped('a')).toBe(false);
    expect(onB.result.current.isResolved('a')).toBe(false);
  });

  it('event user: skip resolve sem depender de alvo', async () => {
    ownershipState.data = makeMaestroOwnership({ cohort: 'event' });
    definitionsState.data = [makeActivityDefinition({ activity_key: 'a', scope: 'business' })];
    supabaseState.rows = [
      { activity_key: 'a', company_id: null, product_id: null, status: 'skipped' },
    ];

    const { result } = await renderCompletedActivities();
    expect(result.current.isCompleted('a')).toBe(false);
    expect(result.current.isResolved('a')).toBe(true);
  });

  it('atividade sem submissão nenhuma não é pulada nem resolvida', async () => {
    definitionsState.data = [makeActivityDefinition({ activity_key: 'a', scope: 'user' })];
    supabaseState.rows = [];

    const { result } = await renderCompletedActivities();
    expect(result.current.isSkipped('a')).toBe(false);
    expect(result.current.isResolved('a')).toBe(false);
  });
});
