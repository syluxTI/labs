import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import type { ConviteWhatsAppOverview } from "@/hooks/useConviteWhatsApp";

const { state, update, test, check } = vi.hoisted(() => ({
  state: { data: null as ConviteWhatsAppOverview | null, isLoading: false },
  update: vi.fn(),
  test: vi.fn(),
  check: vi.fn(),
}));

vi.mock("@/hooks/useConviteWhatsApp", () => ({
  useConviteWhatsAppSettings: () => ({ data: state.data, isLoading: state.isLoading, error: null }),
  useUpdateConviteWhatsApp: () => ({ mutateAsync: update, isPending: false }),
  useSendConviteWhatsAppTest: () => ({ mutateAsync: test, isPending: false }),
  useCheckConviteWhatsAppInstance: () => ({ mutateAsync: check, isPending: false }),
}));

import { ConviteWhatsAppCard } from "../ConviteWhatsAppCard";

const DEFAULT_TEMPLATE = "Oi, {{primeiro_nome}}! Acesse: {{link}}";

const base: ConviteWhatsAppOverview = {
  enabled: false,
  instance_id: null,
  template: DEFAULT_TEMPLATE,
  default_template: DEFAULT_TEMPLATE,
  updated_at: null,
  instances: [
    {
      id: "i1",
      name: "Comercial",
      status: "connected",
      api_url: "https://brl.uazapi.com",
      key_hint: "••••9abc",
      used_by: [],
    },
    {
      id: "i2",
      name: "Suporte",
      status: "disconnected",
      api_url: "https://brl.uazapi.com",
      key_hint: "••••1234",
      used_by: ["match"],
    },
  ],
  connection: null,
};

beforeEach(() => {
  state.isLoading = false;
  state.data = { ...base };
  update.mockReset().mockResolvedValue(base);
  test.mockReset().mockResolvedValue({ ok: true });
  check.mockReset().mockResolvedValue({
    id: "i1",
    connection: { connected: true, state: "connected", number: "5561999990000", profileName: "BRL", error: null },
  });
});

describe("ConviteWhatsAppCard", () => {
  it("desligada: diz que o convite sai só por e-mail e esconde o teste", () => {
    renderWithProviders(<ConviteWhatsAppCard />);
    expect(screen.getByText(/o convite sai só por e-mail/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("WhatsApp para o teste")).not.toBeInTheDocument();
  });

  it("ligar o envio chama o save com enabled", () => {
    renderWithProviders(<ConviteWhatsAppCard />);
    fireEvent.click(screen.getByLabelText("Enviar convite por WhatsApp"));
    expect(update).toHaveBeenCalledWith({ action: "save", enabled: true });
  });

  it("ligada sem instância: avisa que nenhum convite sai", () => {
    state.data = { ...base, enabled: true };
    renderWithProviders(<ConviteWhatsAppCard />);
    expect(screen.getByText(/Escolha uma instância/)).toBeInTheDocument();
  });

  it("instância escolhida mostra a conexão e libera o teste", () => {
    state.data = {
      ...base,
      enabled: true,
      instance_id: "i1",
      connection: { connected: true, state: "connected", number: "5561999990000", profileName: "BRL", error: null },
    };
    renderWithProviders(<ConviteWhatsAppCard />);
    expect(screen.getByText(/Conectado/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("WhatsApp para o teste"), {
      target: { value: "61999990000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Enviar teste/ }));
    expect(test).toHaveBeenCalledWith("(61) 99999-0000");
  });

  it("lista as instâncias com o token mascarado e quem usa cada uma", () => {
    renderWithProviders(<ConviteWhatsAppCard />);
    expect(screen.getByText("Comercial")).toBeInTheDocument();
    expect(screen.getByText(/token ••••9abc/)).toBeInTheDocument();
    expect(screen.getByText("Match")).toBeInTheDocument();
  });

  it("testar conexão de uma instância mostra o resultado na linha", async () => {
    renderWithProviders(<ConviteWhatsAppCard />);
    fireEvent.click(screen.getByLabelText("Testar conexão de Comercial"));
    expect(check).toHaveBeenCalledWith("i1");
    expect(await screen.findByText(/Conectado/)).toBeInTheDocument();
  });

  it("editar manda só os campos mudados e mantém o token quando vazio", async () => {
    renderWithProviders(<ConviteWhatsAppCard />);
    fireEvent.click(screen.getByLabelText("Editar Comercial"));
    const nome = await screen.findByLabelText("Nome");
    fireEvent.change(nome, { target: { value: "Comercial 2" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar instância/ }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        action: "update_instance",
        id: "i1",
        name: "Comercial 2",
        api_url: "https://brl.uazapi.com",
      }),
    );
  });

  it("editar com token novo envia a api_key", async () => {
    renderWithProviders(<ConviteWhatsAppCard />);
    fireEvent.click(screen.getByLabelText("Editar Comercial"));
    fireEvent.change(await screen.findByLabelText("Token da instância"), { target: { value: "tok-novo" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar instância/ }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(expect.objectContaining({ action: "update_instance", api_key: "tok-novo" })),
    );
  });

  it("apagar avisa quando a instância está em uso e confirma a exclusão", async () => {
    renderWithProviders(<ConviteWhatsAppCard />);
    fireEvent.click(screen.getByLabelText("Apagar Suporte"));
    expect(await screen.findByText(/está em uso \(Match\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({ action: "delete_instance", id: "i2", confirm: true }),
    );
  });

  it("salva instância e mensagem juntas depois da edição", () => {
    state.data = { ...base, enabled: true, instance_id: "i1" };
    renderWithProviders(<ConviteWhatsAppCard />);
    fireEvent.change(screen.getByLabelText("Mensagem do convite"), {
      target: { value: "Oi! Entre por {{link}}" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(update).toHaveBeenCalledWith({
      action: "save",
      instance_id: "i1",
      template: "Oi! Entre por {{link}}",
    });
  });
});
