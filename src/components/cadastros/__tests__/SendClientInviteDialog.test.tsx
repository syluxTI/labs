import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import type { ConviteWhatsAppOverview } from "@/hooks/useConviteWhatsApp";

const { send, whats } = vi.hoisted(() => ({
  send: { mutate: vi.fn() },
  whats: { data: null as ConviteWhatsAppOverview | null },
}));

vi.mock("@/hooks/useClientInvites", () => ({
  useSendClientInvite: () => ({ mutate: send.mutate, isPending: false }),
}));

vi.mock("@/hooks/useCompaniesList", () => ({
  useCompaniesList: () => ({
    data: [{ id: "c1", name: "Padaria do Bairro", trading_name: null, cnpj: null }],
    isLoading: false,
  }),
}));

vi.mock("@/hooks/useConviteWhatsApp", () => ({
  useConviteWhatsAppSettings: () => ({ data: whats.data, isLoading: false, error: null }),
}));

import { SendClientInviteDialog } from "../SendClientInviteDialog";

const config: ConviteWhatsAppOverview = {
  enabled: true,
  instance_id: "i1",
  template: "Oi, {{primeiro_nome}}! {{link}}",
  default_template: "Oi, {{primeiro_nome}}! {{link}}",
  updated_at: null,
  instances: [],
  connection: null,
};

function abrir() {
  renderWithProviders(<SendClientInviteDialog />);
  fireEvent.click(screen.getByRole("button", { name: /Enviar convite/ }));
}

function preencher() {
  fireEvent.change(screen.getByLabelText("E-mail do cliente *"), {
    target: { value: "cliente@empresa.com" },
  });
  fireEvent.click(screen.getByRole("combobox", { name: "" }));
  fireEvent.click(screen.getByText("Padaria do Bairro"));
  fireEvent.click(screen.getByText("Vanguard"));
}

beforeEach(() => {
  send.mutate.mockReset();
  whats.data = { ...config };
});

describe("SendClientInviteDialog — WhatsApp", () => {
  it("integração ligada: avisa que o convite também vai por WhatsApp", () => {
    abrir();
    expect(screen.getByText(/também vai por WhatsApp/)).toBeInTheDocument();
  });

  it("integração desligada: avisa que o convite vai só por e-mail", () => {
    whats.data = { ...config, enabled: false };
    abrir();
    expect(screen.getByText(/vai só por e-mail/)).toBeInTheDocument();
  });

  it("aplica a máscara e manda o WhatsApp no envio", () => {
    abrir();
    const campo = screen.getByLabelText("WhatsApp (opcional)");
    fireEvent.change(campo, { target: { value: "61999990000" } });
    expect((campo as HTMLInputElement).value).toBe("(61) 99999-0000");
    preencher();
    fireEvent.click(screen.getAllByRole("button", { name: /Enviar convite/ }).at(-1)!);
    expect(send.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ whatsapp: "(61) 99999-0000", email: "cliente@empresa.com" }),
      expect.anything(),
    );
  });

  it("número incompleto bloqueia o envio", () => {
    abrir();
    preencher();
    fireEvent.change(screen.getByLabelText("WhatsApp (opcional)"), {
      target: { value: "6199" },
    });
    expect(screen.getByText(/DDD \+ número/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /Enviar convite/ }).at(-1)!);
    expect(send.mutate).not.toHaveBeenCalled();
  });

  it("sem WhatsApp o convite segue só por e-mail", () => {
    abrir();
    preencher();
    fireEvent.click(screen.getAllByRole("button", { name: /Enviar convite/ }).at(-1)!);
    expect(send.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ whatsapp: null }),
      expect.anything(),
    );
  });
});
