import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ── mocks ───────────────────────────────────────────────────────
const mocks = vi.hoisted(() => ({
  useAuthContext: vi.fn(),
  useActiveCompany: vi.fn(),
  engagement: { data: null as { id: string; owner_user_id: string } | null, error: null },
  participations: { data: [] as { engagement_id: string; pilar_responsavel: string[] }[], error: null },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => mocks.useAuthContext(),
}));
vi.mock("@/hooks/useActiveCompany", () => ({
  useActiveCompany: () => mocks.useActiveCompany(),
}));
// engagements: .select().eq().maybeSingle() · engagement_participants: .select().eq().eq()
vi.mock("@/integrations/supabase/core-client", () => ({
  coreClient: {
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "engagements"
            ? { maybeSingle: async () => mocks.engagement }
            : { eq: async () => mocks.participations },
      }),
    }),
  },
}));

import { useCoreRole } from "../useCoreRole";

const USER = "user-1";
const COMPANY = "company-1";
const ENG = "eng-1";

function setup({
  isStaff = false,
  ownerUserId = "outro-dono",
  leads = false,
  linked = true,
}: { isStaff?: boolean; ownerUserId?: string; leads?: boolean; linked?: boolean } = {}) {
  mocks.useAuthContext.mockReturnValue({ user: { id: USER }, isStaff, isLoading: false });
  mocks.useActiveCompany.mockReturnValue({ activeCompanyId: linked ? COMPANY : null, isLoading: false });
  mocks.engagement = { data: linked ? { id: ENG, owner_user_id: ownerUserId } : null, error: null };
  mocks.participations = {
    data: leads ? [{ engagement_id: "eng-outro", pilar_responsavel: ["gestao"] }, { engagement_id: ENG, pilar_responsavel: ["receita"] }] : [],
    error: null,
  };
}

function renderRole() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(() => useCoreRole(), { wrapper });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useCoreRole", () => {
  it("líder promovido (vinculado à empresa) fica com visão de líder", async () => {
    setup({ leads: true });
    const { result } = renderRole();
    await waitFor(() => expect(result.current.role).toBe("leader"));
    expect(result.current.isOwner).toBe(false);
    expect(result.current.ownedEngagementId).toBeNull();
    // O engajamento da empresa ativa vem primeiro, com os pilares dele.
    expect(result.current.leaderEngagementIds).toEqual([ENG, "eng-outro"]);
    expect(result.current.pilaresResponsaveis).toEqual(["receita"]);
  });

  it("dono primário continua dono mesmo cadastrado como líder do próprio engajamento", async () => {
    setup({ leads: true, ownerUserId: USER });
    const { result } = renderRole();
    await waitFor(() => expect(result.current.role).toBe("owner"));
    expect(result.current.ownedEngagementId).toBe(ENG);
  });

  it("sócio vinculado sem participação de líder é dono", async () => {
    setup();
    const { result } = renderRole();
    await waitFor(() => expect(result.current.role).toBe("owner"));
  });

  it("líder sem vínculo de empresa é líder", async () => {
    setup({ leads: true, linked: false });
    const { result } = renderRole();
    await waitFor(() => expect(result.current.role).toBe("leader"));
  });

  it("staff sempre vence", async () => {
    setup({ isStaff: true, leads: true });
    const { result } = renderRole();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.role).toBe("staff");
  });
});
