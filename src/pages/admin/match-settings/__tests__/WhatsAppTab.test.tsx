import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import type { MatchWhatsAppOverview } from "@/hooks/match/useMatchWhatsApp";

// Match › Configurações › WhatsApp: a instância uazapi dos avisos do Match.

const { state, update, test } = vi.hoisted(() => ({
  state: { data: null as MatchWhatsAppOverview | null, isLoading: false },
  update: vi.fn(),
  test: vi.fn(),
}));

vi.mock("@/hooks/match/useMatchWhatsApp", () => ({
  useMatchWhatsAppSettings: () => ({ data: state.data, isLoading: state.isLoading, error: null }),
  useUpdateMatchWhatsApp: () => ({ mutateAsync: update, isPending: false }),
  useSendMatchWhatsAppTest: () => ({ mutateAsync: test, isPending: false }),
}));

import { WhatsAppTab } from "../WhatsAppTab";

const base: MatchWhatsAppOverview = {
  instance_id: null,
  updated_at: null,
  instances: [
    { id: "i1", name: "Comercial - Automação", status: "connected", api_url: "https://brl.uazapi.com" },
    { id: "i2", name: "Comercial - Auditorio", status: "connected", api_url: "https://brl.uazapi.com" },
  ],
  connection: null,
  webhook: null,
  templates: [
    { key: "match_received", enabled: true },
    { key: "new_company_interest", enabled: false },
  ],
};

beforeEach(() => {
  state.isLoading = false;
  state.data = { ...base };
  update.mockReset().mockResolvedValue(base);
  test.mockReset().mockResolvedValue({ ok: true });
});

describe("WhatsAppTab", () => {
  it("sem instância: avisa que o WhatsApp do Match está desligado", () => {
    renderWithProviders(<WhatsAppTab canEdit />);
    expect(screen.getByText(/O WhatsApp do Match está desligado/)).toBeInTheDocument();
    expect(screen.queryByText("Respostas dos botões")).not.toBeInTheDocument();
  });

  it("lista as mensagens de WhatsApp com o estado de cada uma", () => {
    renderWithProviders(<WhatsAppTab canEdit />);
    expect(screen.getByText("Match recebido")).toBeInTheDocument();
    expect(screen.getByText("Nova empresa do interesse")).toBeInTheDocument();
    expect(screen.getByText("Ligada")).toBeInTheDocument();
    expect(screen.getByText("Desligada")).toBeInTheDocument();
  });

  it("instância escolhida: mostra a conexão e ativa o webhook dos botões", async () => {
    state.data = {
      ...base,
      instance_id: "i1",
      connection: { connected: true, state: "connected", number: "5561911112222", profileName: "BRL Match", error: null },
      webhook: { url: "https://x/functions/v1/match-whatsapp-webhook", registered: false, ok: false, problems: ["O webhook do Match não está cadastrado na instância."] },
    };
    renderWithProviders(<WhatsAppTab canEdit />);
    expect(screen.getByText(/Conectado/)).toBeInTheDocument();
    expect(screen.getByText("O webhook do Match não está cadastrado na instância.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ativar webhook" }));
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith({ action: "register_webhook" }));
  });

  it("instância desconectada aparece como erro", () => {
    state.data = {
      ...base,
      instance_id: "i2",
      connection: { connected: false, state: "disconnected", number: null, profileName: null, error: null },
      webhook: { url: "u", registered: true, ok: true, problems: [] },
    };
    renderWithProviders(<WhatsAppTab canEdit />);
    expect(screen.getByText(/Instância desconectada/)).toBeInTheDocument();
    expect(screen.getByText(/Webhook ativo/)).toBeInTheDocument();
  });

  it("cadastrar instância manda nome, URL e token", async () => {
    renderWithProviders(<WhatsAppTab canEdit />);
    fireEvent.click(screen.getByRole("button", { name: /Cadastrar outra instância/ }));
    fireEvent.change(screen.getByLabelText("URL do servidor uazapi"), { target: { value: "https://novo.uazapi.com" } });
    fireEvent.change(screen.getByLabelText("Token da instância"), { target: { value: "tok" } });
    fireEvent.click(screen.getByRole("button", { name: "Testar e salvar" }));
    await vi.waitFor(() =>
      expect(update).toHaveBeenCalledWith({ action: "create_instance", name: "BRL Match", api_url: "https://novo.uazapi.com", api_key: "tok" }),
    );
  });

  it("mensagem de teste para o número informado", async () => {
    state.data = { ...base, instance_id: "i1", connection: null, webhook: { url: "u", registered: true, ok: true, problems: [] } };
    renderWithProviders(<WhatsAppTab canEdit />);
    fireEvent.change(screen.getByLabelText("WhatsApp para o teste"), { target: { value: "(61) 99999-0000" } });
    fireEvent.click(screen.getByRole("button", { name: /Enviar teste/ }));
    await vi.waitFor(() => expect(test).toHaveBeenCalledWith("(61) 99999-0000"));
  });

  it("sem permissão: só leitura", () => {
    renderWithProviders(<WhatsAppTab canEdit={false} />);
    expect(screen.queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cadastrar outra instância/ })).not.toBeInTheDocument();
    expect(screen.getByText("Só admins do Match alteram a instância.")).toBeInTheDocument();
  });

  it("carregando: skeleton, não lista vazia", () => {
    state.isLoading = true;
    state.data = null;
    renderWithProviders(<WhatsAppTab canEdit />);
    expect(screen.getAllByLabelText("Carregando a configuração do WhatsApp").length).toBeGreaterThan(0);
  });
});
