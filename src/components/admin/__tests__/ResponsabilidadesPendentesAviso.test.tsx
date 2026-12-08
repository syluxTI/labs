import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderWithProviders } from "@/test/utils";

/**
 * Admin › Carteiras: quem saiu da equipe (sem papel ou inativo) e ainda
 * responde por empresas aparece num aviso; "Reatribuir" abre o modal de quem
 * herda — só gente ativa, do mesmo papel, admin ou gestor(a) da consultoria.
 */

const { estado, reatribuir, toastMock } = vi.hoisted(() => ({
  estado: { pendentes: [] as unknown[], isLoading: false, gestores: [] as string[] },
  reatribuir: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: toastMock }));

vi.mock("@/hooks/useHerancaResponsabilidades", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useHerancaResponsabilidades")>()),
  useResponsabilidadesPendentes: () => ({ data: estado.pendentes, isLoading: estado.isLoading }),
  useResponsabilidades: (id: string | null) => ({
    data: id
      ? {
          papel: "cs",
          empresas: [{ id: "c1", nome: "Clínica Sorriso", papeis: ["cs"], principal: true, reunioes: 0 }],
          chat_empresas: 0,
          core_engajamentos: 1,
          core_ciclos: 0,
          academia_matriculas: 0,
          tarefas: 0,
          reunioes_futuras: 0,
          tem_responsabilidades: true,
        }
      : undefined,
    isLoading: false,
  }),
  useReatribuirResponsabilidades: () => ({ mutateAsync: reatribuir, isPending: false }),
}));

vi.mock("@/hooks/useTransferirAgendas", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useTransferirAgendas")>()),
  useDestinosTransferencia: () => ({
    data: [
      { id: "rafaela", full_name: "Rafaela Maria", email: null, papel: "cs", ativo: false },
      { id: "carla", full_name: "Carla CS", email: null, papel: "cs", ativo: true },
      { id: "bruna", full_name: "Bruna CS inativa", email: null, papel: "cs", ativo: false },
      { id: "marcos", full_name: "Marcos Consultor", email: null, papel: "consultant", ativo: true },
      { id: "ana", full_name: "Ana Gestora", email: null, papel: "consultant", ativo: true },
      { id: "gestao", full_name: "Conta da gestão", email: null, papel: "admin", ativo: true },
    ],
    isLoading: false,
  }),
  usePreviaTransferencia: () => ({ data: [], isLoading: false }),
  useTransferirAgendas: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/useConsultoriaGestores", () => ({
  useConsultoriaGestores: () => ({ data: estado.gestores }),
}));

// Radix Select não abre no jsdom; um <select> nativo testa a mesma escolha.
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }: { value?: string; onValueChange: (v: string) => void; children: ReactNode }) => (
    <select aria-label="Quem fica com tudo" value={value ?? ""} onChange={(e) => onValueChange(e.target.value)}>
      <option value="" />
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}));

import { ResponsabilidadesPendentesAviso } from "../ResponsabilidadesPendentesAviso";

const RAFAELA = {
  user_id: "rafaela",
  nome: "Rafaela Maria",
  email: "rafaela@brl.com.br",
  situacao: "inativo",
  empresas: 19,
  reunioes_futuras: 0,
};

beforeEach(() => {
  estado.pendentes = [];
  estado.isLoading = false;
  estado.gestores = [];
  reatribuir.mockReset().mockResolvedValue({ herdeiro: "Carla CS", empresas: 19, core_engajamentos: 1 });
  toastMock.success.mockReset();
});

describe("Aviso de carteiras de quem saiu", () => {
  it("sem pendência, não aparece", () => {
    renderWithProviders(<ResponsabilidadesPendentesAviso enabled />);
    expect(screen.queryByRole("region", { name: "Carteiras de quem saiu" })).not.toBeInTheDocument();
  });

  it("lista quem saiu com a situação e quantas empresas", () => {
    estado.pendentes = [
      RAFAELA,
      { ...RAFAELA, user_id: "luiza", nome: "Luiza Coutinho", situacao: "sem_acesso", empresas: 1, reunioes_futuras: 2 },
    ];
    renderWithProviders(<ResponsabilidadesPendentesAviso enabled />);
    const aviso = screen.getByRole("region", { name: "Carteiras de quem saiu" });
    expect(within(aviso).getByText(/2 pessoas que saíram da equipe/)).toBeInTheDocument();
    expect(within(aviso).getByText(/inativo\(a\) · 19 empresas/)).toBeInTheDocument();
    expect(within(aviso).getByText(/sem acesso · 1 empresa · 2 reunião\(ões\) futura\(s\)/)).toBeInTheDocument();
  });

  it("só oferece como herdeiro gente ativa do mesmo papel, admin ou gestor(a)", () => {
    estado.pendentes = [RAFAELA];
    estado.gestores = ["ana"];
    renderWithProviders(<ResponsabilidadesPendentesAviso enabled />);
    fireEvent.click(screen.getByRole("button", { name: "Reatribuir Rafaela Maria" }));
    const opcoes = within(screen.getByLabelText("Quem fica com tudo"))
      .getAllByRole("option")
      .map((o) => o.textContent)
      .filter(Boolean);
    expect(opcoes).toEqual(["Carla CS", "Ana Gestora · gestor(a) da consultoria", "Conta da gestão"]);
  });

  it("reatribui para quem foi escolhido e avisa quem ficou com o quê", async () => {
    estado.pendentes = [RAFAELA];
    renderWithProviders(<ResponsabilidadesPendentesAviso enabled />);
    fireEvent.click(screen.getByRole("button", { name: "Reatribuir Rafaela Maria" }));
    const dialogo = screen.getByRole("alertdialog");
    expect(within(dialogo).getByText("Clínica Sorriso")).toBeInTheDocument();
    expect(within(dialogo).getByRole("button", { name: "Reatribuir" })).toBeDisabled();

    fireEvent.change(within(dialogo).getByLabelText("Quem fica com tudo"), { target: { value: "carla" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Reatribuir" }));

    await waitFor(() => expect(reatribuir).toHaveBeenCalledWith({ userId: "rafaela", successorId: "carla" }));
    await waitFor(() =>
      expect(toastMock.success).toHaveBeenCalledWith("Carla CS ficou com 19 empresas e 1 engajamento do CORE"),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("erro da reatribuição fica no modal", async () => {
    estado.pendentes = [RAFAELA];
    reatribuir.mockRejectedValue(new Error("A pessoa ainda atende 1 reunião(ões) futura(s). Transfira as agendas futuras antes."));
    renderWithProviders(<ResponsabilidadesPendentesAviso enabled />);
    fireEvent.click(screen.getByRole("button", { name: "Reatribuir Rafaela Maria" }));
    const dialogo = screen.getByRole("alertdialog");
    fireEvent.change(within(dialogo).getByLabelText("Quem fica com tudo"), { target: { value: "carla" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Reatribuir" }));
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent(/reunião\(ões\) futura\(s\)/);
    expect(toastMock.success).not.toHaveBeenCalled();
  });
});
