import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";

// Chat do Match (PWA e web): no computador Enter envia (Shift+Enter quebra a
// linha); no celular Enter é quebra. Foto entra em prévia e sai com a legenda.

const { state, sendMock, uploadMock } = vi.hoisted(() => ({
  state: { finePointer: true },
  sendMock: vi.fn(async () => ({})),
  uploadMock: vi.fn(async () => ({ path: "t1/foto.jpg", type: "image/jpeg", name: "foto.jpg", size: 10 })),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuthContext: () => ({ user: { id: "eu" } }) }));
vi.mock("@/hooks/match/useMatchDm", () => ({
  useMatchDmThreads: () => ({
    data: [{ id: "t1", partner_company_id: "c2", partner_name: "Parceira", partner_avatar: null }],
  }),
  useMatchDmMessages: () => ({ data: [], isLoading: false }),
  useSendMatchDm: () => ({ mutateAsync: sendMock, isPending: false }),
  useMarkDmRead: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/lib/match-dm-upload", () => ({
  uploadMatchDmAttachment: uploadMock,
  getMatchDmAttachmentUrl: vi.fn(),
}));
vi.mock("@/components/chat/AudioRecorder", () => ({ AudioRecorder: () => <button type="button">Gravar áudio</button> }));
vi.mock("@/components/chat/AudioPlayer", () => ({ AudioPlayer: () => null }));
vi.mock("../../hooks/useMatchActions", () => ({ notifyNewMessage: vi.fn() }));

import { ChatScreen } from "../ChatScreen";

function abrir() {
  return renderWithProviders(
    <Routes>
      <Route path="/conversas/:threadId" element={<ChatScreen />} />
    </Routes>,
    { initialEntries: ["/conversas/t1"] },
  );
}

beforeEach(() => {
  sendMock.mockClear();
  uploadMock.mockClear();
  state.finePointer = true;
  window.matchMedia = ((query: string) => ({
    matches: query === "(pointer: fine)" ? state.finePointer : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  URL.createObjectURL = vi.fn(() => "blob:foto");
  URL.revokeObjectURL = vi.fn();
});

describe("ChatScreen", () => {
  it("teclado físico: Enter envia; Shift+Enter não", async () => {
    abrir();
    const box = screen.getByPlaceholderText("Mensagem");
    fireEvent.change(box, { target: { value: "Olá!" } });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(sendMock).not.toHaveBeenCalled();

    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(sendMock).toHaveBeenCalledWith({ threadId: "t1", body: "Olá!", attachment: undefined }));
  });

  it("celular: Enter não envia (é quebra de linha)", () => {
    state.finePointer = false;
    abrir();
    const box = screen.getByPlaceholderText("Mensagem");
    fireEvent.change(box, { target: { value: "Olá!" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("foto fica em prévia, pode ser removida e sai com a legenda", async () => {
    const { container } = abrir();
    const file = new File(["x"], "foto.jpg", { type: "image/jpeg" });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByAltText("Foto a enviar")).toBeInTheDocument();
    expect(uploadMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Remover foto" }));
    expect(screen.queryByAltText("Foto a enviar")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.change(screen.getByPlaceholderText("Legenda (opcional)"), { target: { value: "Nosso catálogo" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));

    await waitFor(() => expect(uploadMock).toHaveBeenCalledWith("t1", file));
    await waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith({
        threadId: "t1",
        body: "Nosso catálogo",
        attachment: { path: "t1/foto.jpg", type: "image/jpeg", name: "foto.jpg", size: 10 },
      }),
    );
    expect(screen.queryByAltText("Foto a enviar")).not.toBeInTheDocument();
  });
});
