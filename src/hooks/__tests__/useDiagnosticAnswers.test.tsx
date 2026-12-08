import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";

const mockUpsert = vi.fn();
const mockSelectList = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: any[]) => mockFrom(...args),
    schema: () => ({ from: (...args: any[]) => mockFrom(...args) }),
  },
}));

vi.mock("@/lib/sentry", () => ({ captureError: vi.fn() }));

const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (...a: any[]) => toastError(...a) } }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ company: { id: "company-1" } }),
}));

vi.mock("@/lib/vanguardCompanyData", () => ({ upsertVanguardCompanyData: vi.fn() }));

import { useDiagnosticAnswers } from "../useDiagnosticFlow";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

/** Existing answers returned by the list query for a session. */
function setupMock(existing: any[] = [], upsertResult?: { data?: any; error?: any }) {
  mockSelectList.mockReturnValue({
    eq: vi.fn().mockResolvedValue({ data: existing, error: null }),
  });
  mockUpsert.mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue(
        upsertResult ?? {
          data: {
            id: "answer-1",
            session_id: "session-1",
            question_id: "q1",
            value: 4,
            raw_score: 4,
          },
          error: null,
        }
      ),
    }),
  });
  mockFrom.mockReturnValue({ select: mockSelectList, upsert: mockUpsert });
}

describe("useDiagnosticAnswers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("isReady só é true depois que a sessão existe e as respostas chegaram", async () => {
    setupMock([]);
    const { result, rerender } = renderHook(
      ({ sessionId }: { sessionId: string | null }) => useDiagnosticAnswers(sessionId),
      { wrapper: createWrapper(), initialProps: { sessionId: null as string | null } }
    );

    // Sessão ainda não resolveu: a query fica desabilitada e isLoading é false
    // no React Query v5 — isReady é quem impede o form de inicializar cedo.
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isReady).toBe(false);

    rerender({ sessionId: "session-1" });
    await waitFor(() => expect(result.current.isReady).toBe(true));
  });

  it("grava a resposta com upsert atômico na unique (session_id, question_id)", async () => {
    setupMock([]);
    const { result } = renderHook(() => useDiagnosticAnswers("session-1"), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      await result.current.saveAnswer.mutateAsync({ questionId: "q1", value: 4, rawScore: 4 });
    });

    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const [payload, options] = mockUpsert.mock.calls[0];
    expect(payload).toMatchObject({ session_id: "session-1", question_id: "q1", value: 4, raw_score: 4 });
    expect(payload.answered_at).toEqual(expect.any(String));
    expect(options).toEqual({ onConflict: "session_id,question_id" });
  });

  it("omite raw_score quando não é calculável, para não zerar o score salvo", async () => {
    setupMock([]);
    const { result } = renderHook(() => useDiagnosticAnswers("session-1"), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      await result.current.saveAnswer.mutateAsync({ questionId: "q1", value: "texto livre" });
    });

    expect(mockUpsert.mock.calls[0][0]).not.toHaveProperty("raw_score");
  });

  it("reflete a resposta no answersMap antes da confirmação do servidor", async () => {
    let resolveUpsert: (v: any) => void = () => {};
    setupMock([]);
    mockUpsert.mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockReturnValue(new Promise((r) => { resolveUpsert = r; })),
      }),
    });

    const { result } = renderHook(() => useDiagnosticAnswers("session-1"), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isReady).toBe(true));

    act(() => {
      result.current.saveAnswer.mutate({ questionId: "q1", value: 4, rawScore: 4 });
    });

    // Progresso do formulário não espera a rede.
    await waitFor(() => expect(result.current.answersMap["q1"]).toBe(4));

    await act(async () => {
      resolveUpsert({
        data: { id: "answer-1", session_id: "session-1", question_id: "q1", value: 4, raw_score: 4 },
        error: null,
      });
    });
  });

  // A mutation tem retry próprio (3 tentativas, backoff exponencial até 8s),
  // que vence o `mutations: { retry: false }` do QueryClient do teste — por
  // isso o timeout generoso: o cenário exercitado é justamente "insistiu e
  // ainda assim falhou".
  it("insiste e avisa o usuário quando o banco recusa a gravação", async () => {
    setupMock([], { data: null, error: { message: "new row violates row-level security policy" } });
    const { result } = renderHook(() => useDiagnosticAnswers("session-1"), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      await result.current.saveAnswer
        .mutateAsync({ questionId: "q1", value: 4, rawScore: 4 })
        .catch(() => {});
    });

    await waitFor(() => expect(toastError).toHaveBeenCalled(), { timeout: 5000 });
    // 1 tentativa + 3 retries: a resposta do cliente não se perde por rede ruim.
    expect(mockUpsert).toHaveBeenCalledTimes(4);
  }, 30000);
});
