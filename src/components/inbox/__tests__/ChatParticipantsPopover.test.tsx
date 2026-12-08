import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";

// ─── Mocks ──────────────────────────────────────────────────────

const mockAddConsultant = vi.fn();
const mockRemoveConsultant = vi.fn();

vi.mock("@/hooks/useChatParticipants", () => ({
  useChatParticipants: vi.fn(() => ({
    participants: [],
    addConsultant: mockAddConsultant,
    removeConsultant: mockRemoveConsultant,
    isRemoving: false,
  })),
}));

vi.mock("@/hooks/useConsultantOptions", () => ({
  useConsultantOptions: vi.fn(() => ({ data: [], isLoading: false })),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: vi.fn(() => ({
    user: { id: "cs-user-id" },
  })),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            order: vi.fn(() => ({
              limit: vi.fn(() => ({
                maybeSingle: vi.fn().mockResolvedValue({ data: null }),
              })),
            })),
          })),
        })),
      })),
    })),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { useChatParticipants } from "@/hooks/useChatParticipants";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import { useAuthContext } from "@/contexts/AuthContext";
import { ChatParticipantsPopover } from "../ChatParticipantsPopover";

const mockedUseChatParticipants = vi.mocked(useChatParticipants);
const mockedUseConsultantOptions = vi.mocked(useConsultantOptions);
const mockedUseAuthContext = vi.mocked(useAuthContext);

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function renderComponent(props: Partial<Parameters<typeof ChatParticipantsPopover>[0]> = {}) {
  const Wrapper = createWrapper();
  return render(
    <Wrapper>
      <ChatParticipantsPopover companyId="company-1" {...props} />
    </Wrapper>
  );
}

// ─── Tests ──────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  mockedUseChatParticipants.mockReturnValue({
    participants: [],
    addConsultant: mockAddConsultant,
    removeConsultant: mockRemoveConsultant,
    isAdding: false,
    isRemoving: false,
    isLoading: false,
  });
  mockedUseConsultantOptions.mockReturnValue({
    data: [],
    isLoading: false,
  } as any);
  mockedUseAuthContext.mockReturnValue({
    user: { id: "cs-user-id" },
  } as any);
});

describe("ChatParticipantsPopover", () => {
  describe("Add consultant trigger", () => {
    it("always renders the add-consultant button", () => {
      renderComponent();
      expect(screen.getByRole("button", { name: /consultor/i })).toBeInTheDocument();
    });

    it("opens the picker when clicked", () => {
      renderComponent();
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));
      expect(screen.getByText(/Adicionar consultor ao chat/)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/Buscar consultor/i)).toBeInTheDocument();
    });
  });

  describe("Empty state", () => {
    it("shows empty message when no consultants are available", () => {
      renderComponent();
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));
      expect(screen.getByText(/Nenhum consultor disponível/i)).toBeInTheDocument();
    });

    it("does not show the misleading Insight 360 message anymore", () => {
      renderComponent();
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));
      expect(screen.queryByText(/Insight 360/i)).not.toBeInTheDocument();
    });
  });

  describe("Consultant picker list", () => {
    it("lists all active consultants returned by useConsultantOptions", () => {
      mockedUseConsultantOptions.mockReturnValue({
        data: [
          { id: "c-1", full_name: "Ana Souza", avatar_url: null, is_active: true },
          { id: "c-2", full_name: "Bruno Lima", avatar_url: null, is_active: true },
        ],
        isLoading: false,
      } as any);

      renderComponent();
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));

      expect(screen.getByText("Ana Souza")).toBeInTheDocument();
      expect(screen.getByText("Bruno Lima")).toBeInTheDocument();
    });

    it("marks the AI-recommended consultant with a 'Sugestão da IA' badge", () => {
      mockedUseConsultantOptions.mockReturnValue({
        data: [
          { id: "c-1", full_name: "Ana Souza", avatar_url: null, is_active: true },
          { id: "c-2", full_name: "Bruno Lima", avatar_url: null, is_active: true },
        ],
        isLoading: false,
      } as any);

      renderComponent({
        recommendedConsultantId: "c-2",
        recommendedConsultantName: "Bruno Lima",
      });
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));

      expect(screen.getByText(/Sugestão da IA/i)).toBeInTheDocument();
    });

    it("filters consultants by search term", () => {
      mockedUseConsultantOptions.mockReturnValue({
        data: [
          { id: "c-1", full_name: "Ana Souza", avatar_url: null, is_active: true },
          { id: "c-2", full_name: "Bruno Lima", avatar_url: null, is_active: true },
        ],
        isLoading: false,
      } as any);

      renderComponent();
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));

      fireEvent.change(screen.getByPlaceholderText(/Buscar consultor/i), {
        target: { value: "Bruno" },
      });

      expect(screen.queryByText("Ana Souza")).not.toBeInTheDocument();
      expect(screen.getByText("Bruno Lima")).toBeInTheDocument();
    });

    it("hides consultants already participating in the chat", () => {
      mockedUseConsultantOptions.mockReturnValue({
        data: [
          { id: "c-1", full_name: "Ana Souza", avatar_url: null, is_active: true },
          { id: "c-2", full_name: "Bruno Lima", avatar_url: null, is_active: true },
        ],
        isLoading: false,
      } as any);

      mockedUseChatParticipants.mockReturnValue({
        participants: [
          {
            id: "p-1",
            company_id: "company-1",
            user_id: "c-1",
            added_by: "cs-user-id",
            role: "consultant",
            joined_at: "2026-01-01",
            left_at: null,
            profile: { full_name: "Ana Souza", email: "ana@test.com", avatar_url: null, is_active: true },
          },
        ],
        addConsultant: mockAddConsultant,
        removeConsultant: mockRemoveConsultant,
        isAdding: false,
        isRemoving: false,
        isLoading: false,
      });

      renderComponent();
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));

      // Ana is already participating — shown as chip but not in the picker list.
      const dialog = screen.getByRole("dialog");
      expect(dialog).not.toHaveTextContent("Ana Souza");
      expect(dialog).toHaveTextContent("Bruno Lima");
    });

    it("calls addConsultant when a consultant is selected", async () => {
      mockAddConsultant.mockResolvedValue({});
      const onConsultantAdded = vi.fn();

      mockedUseConsultantOptions.mockReturnValue({
        data: [{ id: "c-1", full_name: "Ana Souza", avatar_url: null, is_active: true }],
        isLoading: false,
      } as any);

      renderComponent({ onConsultantAdded });
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));
      fireEvent.click(screen.getByText("Ana Souza"));

      await waitFor(() => {
        expect(mockAddConsultant).toHaveBeenCalledWith("c-1");
        expect(onConsultantAdded).toHaveBeenCalled();
      });
    });

    it("shows an 'Inativo' badge for inactive consultants and still allows adding them", async () => {
      mockAddConsultant.mockResolvedValue({});
      mockedUseConsultantOptions.mockReturnValue({
        data: [
          { id: "c-1", full_name: "Ana Souza", avatar_url: null, is_active: true },
          { id: "c-2", full_name: "Carlos Ex-Consultor", avatar_url: null, is_active: false },
        ],
        isLoading: false,
      } as any);

      renderComponent();
      fireEvent.click(screen.getByRole("button", { name: /consultor/i }));

      expect(screen.getByText("Carlos Ex-Consultor")).toBeInTheDocument();
      expect(screen.getByText(/Inativo/i)).toBeInTheDocument();

      fireEvent.click(screen.getByText("Carlos Ex-Consultor"));
      await waitFor(() => {
        expect(mockAddConsultant).toHaveBeenCalledWith("c-2");
      });
    });
  });

  describe("consultant self-leave", () => {
    it("shows leave dialog when consultant clicks their own avatar chip", () => {
      const consultantId = "consultant-1";
      mockedUseAuthContext.mockReturnValue({
        user: { id: consultantId },
      } as any);
      mockedUseChatParticipants.mockReturnValue({
        participants: [
          {
            id: "participant-1",
            company_id: "company-1",
            user_id: consultantId,
            added_by: "cs-user-id",
            role: "consultant",
            joined_at: "2026-01-01",
            left_at: null,
            profile: { full_name: "João Silva", email: "joao@test.com", avatar_url: null, is_active: true },
          },
        ],
        addConsultant: mockAddConsultant,
        removeConsultant: mockRemoveConsultant,
        isAdding: false,
        isRemoving: false,
        isLoading: false,
      });

      renderComponent();

      fireEvent.click(screen.getByText("João Silva"));

      expect(screen.getByText("Sair da conversa?")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /sair/i })).toBeInTheDocument();
    });

    it("calls removeConsultant when confirming leave", async () => {
      mockRemoveConsultant.mockResolvedValue({});
      const consultantId = "consultant-1";
      mockedUseAuthContext.mockReturnValue({
        user: { id: consultantId },
      } as any);
      mockedUseChatParticipants.mockReturnValue({
        participants: [
          {
            id: "participant-1",
            company_id: "company-1",
            user_id: consultantId,
            added_by: "cs-user-id",
            role: "consultant",
            joined_at: "2026-01-01",
            left_at: null,
            profile: { full_name: "João Silva", email: "joao@test.com", avatar_url: null, is_active: true },
          },
        ],
        addConsultant: mockAddConsultant,
        removeConsultant: mockRemoveConsultant,
        isAdding: false,
        isRemoving: false,
        isLoading: false,
      });

      renderComponent();

      fireEvent.click(screen.getByText("João Silva"));
      fireEvent.click(screen.getByRole("button", { name: /sair/i }));

      await waitFor(() => {
        expect(mockRemoveConsultant).toHaveBeenCalledWith("participant-1");
      });
    });

    it("does not show leave option for other participants", () => {
      mockedUseAuthContext.mockReturnValue({
        user: { id: "cs-user-id" },
      } as any);
      mockedUseChatParticipants.mockReturnValue({
        participants: [
          {
            id: "participant-1",
            company_id: "company-1",
            user_id: "consultant-1",
            added_by: "cs-user-id",
            role: "consultant",
            joined_at: "2026-01-01",
            left_at: null,
            profile: { full_name: "João Silva", email: "joao@test.com", avatar_url: null, is_active: true },
          },
        ],
        addConsultant: mockAddConsultant,
        removeConsultant: mockRemoveConsultant,
        isAdding: false,
        isRemoving: false,
        isLoading: false,
      });

      renderComponent();

      const chip = screen.getByText("João Silva");
      expect(chip.closest("div[class*='cursor-pointer']")).not.toBeInTheDocument();
    });
  });
});
