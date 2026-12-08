import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import AuthConfirm from "../AuthConfirm";

const mocks = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { verifyOtp: mocks.verifyOtp },
  },
}));

function renderAt(url: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/auth/confirm" element={<AuthConfirm />} />
      <Route path="/login" element={<div>login-page</div>} />
      <Route path="/reset-password" element={<div>reset-password-page</div>} />
      <Route path="/core/reset-password" element={<div>core-reset-page</div>} />
      <Route path="/" element={<div>home-page</div>} />
    </Routes>,
    { initialEntries: [url] },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AuthConfirm", () => {
  it("verifies a recovery token and lands on /reset-password", async () => {
    mocks.verifyOtp.mockResolvedValue({ error: null });
    renderAt("/auth/confirm?token_hash=tok-recovery-1&type=recovery");

    expect(await screen.findByText("reset-password-page")).toBeInTheDocument();
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      token_hash: "tok-recovery-1",
      type: "recovery",
    });
  });

  it("honors the ?next= param (CORE-branded reset screen)", async () => {
    mocks.verifyOtp.mockResolvedValue({ error: null });
    renderAt("/auth/confirm?token_hash=tok-core-1&type=recovery&next=/core/reset-password");

    expect(await screen.findByText("core-reset-page")).toBeInTheDocument();
  });

  it("redirects non-recovery confirmations to the root", async () => {
    mocks.verifyOtp.mockResolvedValue({ error: null });
    renderAt("/auth/confirm?token_hash=tok-signup-1&type=signup");

    expect(await screen.findByText("home-page")).toBeInTheDocument();
  });

  it("shows a translated error and a retry link when the token is expired", async () => {
    mocks.verifyOtp.mockResolvedValue({
      error: { message: "Email link is invalid or has expired" },
    });
    renderAt("/auth/confirm?token_hash=tok-expired-1&type=recovery");

    expect(
      await screen.findByText("Link de recuperação expirado. Solicite um novo."),
    ).toBeInTheDocument();
    expect(screen.getByText("Solicitar novo link")).toBeInTheDocument();
  });

  it("verifies a single-use token only once even if the effect re-runs (StrictMode)", async () => {
    mocks.verifyOtp.mockResolvedValue({ error: null });
    const { unmount } = renderAt("/auth/confirm?token_hash=tok-strict-1&type=recovery");
    await screen.findByText("reset-password-page");
    unmount();
    // Second mount with the same token (what StrictMode does in dev) must not
    // re-call verifyOtp — the token was already consumed by the first call.
    renderAt("/auth/confirm?token_hash=tok-strict-1&type=recovery");
    expect(await screen.findByText("reset-password-page")).toBeInTheDocument();
    expect(mocks.verifyOtp).toHaveBeenCalledTimes(1);
  });

  it("bounces to /login when no token is present", async () => {
    renderAt("/auth/confirm");
    expect(await screen.findByText("login-page")).toBeInTheDocument();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });
});
