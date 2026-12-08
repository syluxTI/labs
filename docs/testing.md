# Testing — guide

This file is the source of truth for how we write tests in this repo. New tests should follow the patterns below; existing tests that don't will be migrated as they're touched.

## Test pyramid

| Layer | Runner | Where | When to use |
|---|---|---|---|
| **Unit** | Vitest + jsdom + RTL | `src/**/*.test.{ts,tsx}` | Pure functions, single components, single hooks. The default. Fast and deterministic. |
| **Integration** | Vitest + jsdom + live local Supabase | `src/__tests__/integration/**` | Anything that depends on RLS, triggers, helper SQL functions, or cross-table contracts. Requires `npm run supabase:start`. Run via `npm run test:integration`. |
| **Edge function** | Deno test | `supabase/functions/*/index.test.ts` | Anything inside an edge function — auth check, validation, branching, AI prompt assembly. Run via `deno test` (or the same wrapper script the existing tests use). |

When in doubt, prefer the cheapest layer that exercises the rule. Don't reach for integration when a unit-level mock will do, and don't reach for an edge function test when the validation lives in a shared helper.

## Shared test utilities

`src/test/utils.tsx` is the only blessed entry point for component and hook tests. Use it.

### `renderWithProviders(ui, options)`

```tsx
import { renderWithProviders } from '@/test/utils';

const { container } = renderWithProviders(<MyComponent />);
const { container } = renderWithProviders(<MyComponent />, {
  initialEntries: ['/admin/users'],
  withClientContext: true,
});
```

Wraps in `QueryClientProvider` (retries off) + `MemoryRouter`. Optionally wraps in `ClientProvider`. **Does not wrap in `AuthProvider`** — to control auth state, do this at the top of the test file:

```ts
vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => ({ user: { id: 'test-user-id' }, isAdmin: true, ... }),
}));
```

This is the same pattern `src/test/AuthContext.test.tsx` uses with `vi.hoisted`.

### `makeQueryClient()`

Returns a fresh `QueryClient` with retries disabled and infinite GC. Use this when you need to seed cache state before render:

```ts
const qc = makeQueryClient();
qc.setQueryData(['my-key'], mockData);
renderWithProviders(<MyComponent />, { queryClient: qc });
```

### Factories

Every domain object has a factory in `src/test/utils.tsx`. Each takes `Partial<T>` and merges over sane defaults — declare only the fields that matter to the case:

```ts
import { makeMaestroOwnership, makeMaestroBusiness, makeMaestroProduct } from '@/test/utils';

// Default: 1 paid business with 1 primary product
const ownership = makeMaestroOwnership();

// 2 businesses, 2 products each
const multi = makeMaestroOwnership({
  cohort: 'paid',
  businesses: [
    makeMaestroBusiness({ id: 'biz-1', products: [
      makeMaestroProduct({ id: 'p-1' }),
      makeMaestroProduct({ id: 'p-2' }),
    ]}),
    makeMaestroBusiness({ id: 'biz-2', products: [
      makeMaestroProduct({ id: 'p-3' }),
    ]}),
  ],
});
```

Available: `makeUser`, `makeCompany`, `makeMaestroOwnership`, `makeMaestroBusiness`, `makeMaestroProduct`, `makeActivitySubmission`, `makeActivityDefinition`. Add more as needed — keep them next to the existing ones.

## The triage rubric (when augmenting old tests)

Existing tests sit on a four-rung ladder. Use this to decide what to do with a test you encounter:

| Label | What it looks like | Action |
|---|---|---|
| **strong** | Asserts the actual rule with meaningful inputs/outputs; would fail if the rule were broken (vanguard-methodology, brand-audit-scoring, unlock-utils). | Keep. Consider adding to the Stryker target list. |
| **happy-path-only** | Asserts the typical case but not boundaries / nulls / error paths. | Augment in place — add adversarial cases. Don't rewrite. |
| **structure-only** | Counts items, asserts existence of keys, checks shapes — no behavior under varied input. | Augment with content-shape checks (`describe.each` over the data, assert per-item invariants like "id is kebab-case" or "obrigatorio is a boolean"). |
| **tautological** | Mocks return X; test expects X. Or asserts a literal that's just the test data echoed back. | Rewrite or delete. Replace with cases that vary input and verify computed output. |
| **overmocked** | Every dependency stubbed → no real code exercised. | Rewrite using `renderWithProviders` + per-test `vi.mock` on the specific upstream calls. Don't mock the entire hook surface. |

Concrete examples in the repo (post-PR):
- `src/hooks/__tests__/areMaterialsResolved.test.ts` — happy-path-only → augmented with adversarial inputs (malformed status entries, unrecognized types, stale extra entries).
- `src/data/__tests__/materiais-validacao.test.ts` — structure-only → replaced literal counts with `describe.each` content-shape checks (every material has non-empty id/categoria/nome, ids are kebab-case slugs).
- `src/test/AuthContext.test.tsx` — happy-path-only → augmented with a 5×6 role-classification matrix and edge cases (null role, profile error, explicit `client` role).

## What we test, what we don't

**Test:**
- Business logic with rule-of-record (`src/lib/`, `src/data/`).
- Hook state machines and effect coordination (`src/hooks/`, `src/contexts/`).
- Component behavior driven by user input + props.
- Source-lint invariants when consistency matters more than coverage (e.g. `playbook-sources.test.ts` regex-extracts the Deno duplicate and diffs it).

**Don't test:**
- shadcn primitives (excluded from coverage).
- Static data shape — use Zod or a `describe.each` content-shape check instead of "has N items".
- Tailwind class strings.
- Sentry / analytics calls (they have their own SDK tests).

## Running

```bash
npm run test               # all unit tests, no coverage
npm run test:watch         # interactive
npm run test:coverage      # v8 coverage report (HTML in coverage/index.html)
npm run test:integration   # integration suite (needs npm run supabase:start)

# Single file
npx vitest run src/lib/__tests__/utils.test.ts

# Single describe / it
npx vitest run -t "useCompletedActivities"
```

## Coverage today

Coverage targets `src/lib`, `src/data`, `src/hooks`, `src/contexts` (excludes `src/components/ui` shadcn primitives). No enforced thresholds yet — they'll be added once the rewrite ratchet has settled. When adding them, set them at current_value + small margin per directory; ratchet up after each round of cleanup, never down.

## Reference: the Reveal bug as a test case

`src/components/maestro/__tests__/ContentRenderer-reveal.test.tsx` shows the recommended pattern for regressing a bug where the symptom is hard to assert on directly. The bug:

> `viewport={{ amount: 0.15 }}` on framer-motion's `whileInView` is unreachable for elements taller than `viewport_height / 0.15` — they stay at opacity 0 forever.

A naive RTL test ("render the activity, assert it's visible") would have passed *with the bug present* because:
- `IntersectionObserver` is polyfilled to no-op in `src/test/setup.ts`,
- jsdom doesn't compute layout, so opacity-based invisibility is silent,
- the element is in the DOM either way.

Instead, the regression test reads the source as text and rejects any numeric `amount` value:

```ts
const numericAmount = revealBody.match(/amount:\s*([\d.]+)/);
expect(numericAmount).toBeNull();
```

Source-lint tests like this aren't a substitute for behavior tests — but they're the right tool when the bug class is structural (a value that must not be set) rather than behavioral (a function that must produce X).

## Adding a new test

1. Identify the layer (unit / integration / edge).
2. Pick the closest existing test as a pattern starting point.
3. Use `renderWithProviders` and the factories — don't rebuild the provider stack.
4. Drive *behavior*, not implementation: vary input, assert on output. The test should still pass when the implementation is rewritten with the same external contract.
5. Run it. Then break the implementation deliberately and confirm the test fails. If it doesn't, the test is tautological — fix the assertion.
