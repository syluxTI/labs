import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import type { PlanActionProgress } from "@/hooks/core/usePlanProgress";

/**
 * PLANO DE EXECUÇÃO do cliente (dono): o quadro sem o Backlog do consultor,
 * em que ele move qualquer cartão — arrastando ou pelo status no cartão.
 * Sincronizar e revisar provas são do time BRL e não aparecem aqui.
 */

const { estado, mover } = vi.hoisted(() => ({
  estado: {
    isOwner: true,
    isLeader: false,
    pilares: [] as string[],
    rows: [] as unknown[],
  },
  mover: vi.fn(),
}));

const linhasPadrao = [
  { id: "t1", title: "Tarefa no backlog", status: "pending", pilar: "pessoas", week_number: 1 },
  { id: "t2", title: "Tarefa a fazer", status: "in_review", pilar: "pessoas", week_number: 2 },
  { id: "t3", title: "Tarefa concluída", status: "done", pilar: "pessoas", week_number: 3 },
] as unknown as PlanActionProgress[];

const mutacao = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });

vi.mock("@/hooks/core/useCoreRole", () => ({
  useCoreRole: () => ({
    isOwner: estado.isOwner,
    isStaff: false,
    isLeader: estado.isLeader,
    pilaresResponsaveis: estado.pilares,
  }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ user: { id: "u1" }, isCS: false }),
}));
vi.mock("@/hooks/core/useCycles", () => ({
  useActiveCycle: () => ({
    data: {
      id: "cyc-1",
      pilar_principal: "pessoas",
      pilar_secundario: null,
      started_at: new Date().toISOString(),
    },
    isLoading: false,
  }),
}));
vi.mock("@/hooks/core/usePlanProgress", () => ({
  usePlanProgress: () => ({ data: estado.rows, isLoading: false }),
  useUpdatePlanAction: () => ({ mutate: mover, isPending: false }),
  useSubmitTaskEvidence: mutacao,
  useReviewTaskEvidence: mutacao,
  useEvidenceRejections: () => ({ data: undefined }),
}));
vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifactByType: () => ({ data: null }),
}));
vi.mock("@/lib/core-document-upload", () => ({
  uploadCoreFile: vi.fn(),
  getCoreDocumentSignedUrl: vi.fn(),
}));

const { PlanoDoCliente } = await import("../PlanoDoCliente");

const montar = () => renderWithProviders(<PlanoDoCliente engagementId="eng-1" />);
const cartao = (titulo: string) => screen.getByText(titulo).closest("li") as HTMLElement;
const coluna = (nome: string) => screen.getByRole("region", { name: nome });

function arrastar(titulo: string, destino: string) {
  fireEvent.dragStart(cartao(titulo), {
    dataTransfer: { setData: vi.fn(), effectAllowed: "" },
  });
  fireEvent.dragOver(coluna(destino));
  fireEvent.drop(coluna(destino));
}

beforeEach(() => {
  estado.isOwner = true;
  estado.isLeader = false;
  estado.pilares = [];
  estado.rows = linhasPadrao;
  mover.mockClear();
});

describe("Plano do cliente — o que aparece", () => {
  it("quatro colunas, sem o Backlog nem os cartões dele", () => {
    montar();
    for (const nome of ["A fazer", "Em execução", "Concluídas", "Recusadas"]) {
      expect(coluna(nome)).toBeInTheDocument();
    }
    expect(screen.queryByText("Backlog")).toBeNull();
    expect(screen.queryByText("Tarefa no backlog")).toBeNull();
    expect(within(coluna("A fazer")).getByText("Tarefa a fazer")).toBeInTheDocument();
  });

  it("o progresso conta só o que o cliente vê", () => {
    montar();
    expect(screen.getByText("1 de 2 concluídas")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Tarefas concluídas" })).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
  });

  it("não oferece as ferramentas do time BRL", () => {
    montar();
    expect(screen.queryByRole("button", { name: /Sincronizar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Ver prova enviada/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Enviar prova/ })).toBeNull();
  });

  it("sem tarefas liberadas, explica em vez de mostrar colunas vazias", () => {
    estado.rows = [linhasPadrao[0]];
    montar();
    expect(screen.getByText("Ainda não há tarefas liberadas")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "A fazer" })).toBeNull();
  });
});

describe("Plano do cliente — mover cartões", () => {
  it("arrastar até Concluídas conclui a tarefa", () => {
    montar();
    arrastar("Tarefa a fazer", "Concluídas");
    expect(mover).toHaveBeenCalledWith({ id: "t2", status: "done" });
  });

  it("dá para tirar um cartão de Concluídas", () => {
    montar();
    arrastar("Tarefa concluída", "Em execução");
    expect(mover).toHaveBeenCalledWith({ id: "t3", status: "in_progress" });
  });

  it("soltar na própria coluna não muda nada", () => {
    montar();
    arrastar("Tarefa a fazer", "A fazer");
    expect(mover).not.toHaveBeenCalled();
  });

  it("todo cartão tem o status como seletor — o jeito de mover no celular", () => {
    montar();
    for (const titulo of ["Tarefa a fazer", "Tarefa concluída"]) {
      expect(
        within(cartao(titulo)).getByRole("combobox", { name: "Status da tarefa" }),
      ).toBeInTheDocument();
    }
  });
});

describe("Plano do cliente — o líder", () => {
  const comOutroPilar = () => [
    ...linhasPadrao,
    { id: "t4", title: "Tarefa de outro pilar", status: "in_review", pilar: "operacao", week_number: 2 },
  ];

  it("vê o quadro inteiro da empresa e move os cartões do pilar dele", () => {
    estado.isOwner = false;
    estado.isLeader = true;
    estado.pilares = ["pessoas"];
    estado.rows = comOutroPilar();
    montar();
    expect(screen.getByText("Tarefa de outro pilar")).toBeInTheDocument();
    expect(screen.getByText("1 de 3 concluídas")).toBeInTheDocument();
    arrastar("Tarefa a fazer", "Concluídas");
    expect(mover).toHaveBeenCalledWith({ id: "t2", status: "done" });
  });

  it("o cartão de outro pilar é só para acompanhar: não arrasta nem tem seletor", () => {
    estado.isOwner = false;
    estado.isLeader = true;
    estado.pilares = ["pessoas"];
    estado.rows = comOutroPilar();
    montar();
    const alheio = cartao("Tarefa de outro pilar");
    expect(alheio).not.toHaveAttribute("draggable", "true");
    expect(within(alheio).queryByRole("combobox", { name: "Status da tarefa" })).toBeNull();
    expect(within(alheio).getByText("A fazer")).toBeInTheDocument();
    expect(within(alheio).queryByRole("button", { name: /Enviar prova/ })).toBeNull();
    arrastar("Tarefa de outro pilar", "Concluídas");
    expect(mover).not.toHaveBeenCalled();
  });

  it("líder sem pilar atribuído vê o quadro inteiro, só para acompanhar", () => {
    estado.isOwner = false;
    estado.isLeader = true;
    estado.pilares = [];
    estado.rows = comOutroPilar();
    montar();
    expect(screen.queryByText("Ainda não há tarefas liberadas")).toBeNull();
    expect(screen.getByText("Tarefa a fazer")).toBeInTheDocument();
    expect(screen.getByText("Tarefa de outro pilar")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Status da tarefa" })).toBeNull();
    expect(screen.queryByText(/você lidera \(\)/)).toBeNull();
  });

  it("envia a prova nos cartões dele", () => {
    estado.isOwner = false;
    estado.isLeader = true;
    estado.pilares = ["pessoas"];
    montar();
    expect(
      within(cartao("Tarefa a fazer")).getByRole("button", { name: /Enviar prova/ }),
    ).toBeInTheDocument();
  });

  it("o dono vê o quadro inteiro, mesmo liderando um pilar", () => {
    estado.isLeader = true;
    estado.pilares = ["pessoas"];
    estado.rows = comOutroPilar();
    montar();
    expect(screen.getByText("Tarefa de outro pilar")).toBeInTheDocument();
  });
});

describe("Plano do cliente — dono que também lidera um pilar", () => {
  it("ganha o Enviar prova nos cartões do pilar dele", () => {
    estado.isLeader = true;
    estado.pilares = ["pessoas"];
    montar();
    expect(
      within(cartao("Tarefa a fazer")).getByRole("button", { name: /Enviar prova/ }),
    ).toBeInTheDocument();
  });
});

describe("Plano do cliente — o texto do cartão dá para copiar", () => {
  it("o cartão só fica arrastável enquanto a alça está pressionada", () => {
    montar();
    const alvo = cartao("Tarefa a fazer");
    expect(alvo).not.toHaveAttribute("draggable", "true");
    fireEvent.pointerDown(within(alvo).getByTitle("Arraste para mover"));
    expect(alvo).toHaveAttribute("draggable", "true");
    fireEvent.pointerUp(window);
    expect(alvo).not.toHaveAttribute("draggable", "true");
  });

  it("arrastar um texto selecionado do cartão não move a tarefa", () => {
    montar();
    fireEvent.dragStart(screen.getByText("Tarefa a fazer"), {
      dataTransfer: { setData: vi.fn(), effectAllowed: "" },
    });
    fireEvent.dragOver(coluna("Concluídas"));
    fireEvent.drop(coluna("Concluídas"));
    expect(mover).not.toHaveBeenCalled();
  });
});
