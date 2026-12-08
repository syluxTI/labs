import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import type { PlanActionProgress } from "@/hooks/core/usePlanProgress";

/**
 * PLANO DE EXECUÇÃO (KANBAN) — o que cada perfil vê e move.
 *
 * O Backlog é a fila de preparo do consultor: na visão do cliente (dono e
 * líder) a coluna não aparece, e os cards dela também não.
 *
 * O cliente MOVE os cards (05/10/2026): o dono, todos; o líder, os do pilar
 * dele. Vale arrastar e o seletor de status, para qualquer coluna que ele vê —
 * inclusive Concluído. Sincronizar com o plano e revisar provas seguem com a
 * equipe; a CS só olha.
 */

const { papel, mover } = vi.hoisted(() => ({
  papel: { isStaff: false, isOwner: false, isLeader: false, isCS: false },
  mover: vi.fn(),
}));

const rows = [
  { id: "t1", title: "Tarefa no backlog", status: "pending", pilar: "pessoas", week_number: 1 },
  { id: "t2", title: "Tarefa a fazer", status: "in_review", pilar: "pessoas", week_number: 2 },
  { id: "t3", title: "Tarefa concluída", status: "done", pilar: "pessoas", week_number: 3 },
] as unknown as PlanActionProgress[];

const mutacao = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });

vi.mock("@/hooks/core/useCoreRole", () => ({
  useCoreRole: () => ({
    isStaff: papel.isStaff,
    isOwner: papel.isOwner,
    isLeader: papel.isLeader,
    pilaresResponsaveis: papel.isLeader ? ["pessoas"] : [],
  }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isCS: papel.isCS }),
}));
vi.mock("@/hooks/core/useCycles", () => ({
  useActiveCycle: () => ({
    data: { id: "cyc-1", pilar_principal: "pessoas", pilar_secundario: null },
    isLoading: false,
  }),
}));
vi.mock("@/hooks/core/usePlanProgress", () => ({
  usePlanProgress: () => ({ data: rows, isLoading: false }),
  useSyncPlanoKanban: mutacao,
  useUpdatePlanAction: () => ({ mutate: mover, isPending: false }),
  useSubmitTaskEvidence: mutacao,
  useReviewTaskEvidence: mutacao,
  useEvidenceRejections: () => ({ data: undefined }),
}));
// Com um plano aprovado, para o "Sincronizar com o plano" poder aparecer.
vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifactByType: (_cycleId: string, tipo: string) => ({
    data: tipo === "plano_16_semanas" ? { pilar: "pessoas", content: { weeks: [] } } : null,
  }),
}));
vi.mock("@/hooks/core/useParticipants", () => ({
  useParticipants: () => ({ data: [] }),
}));
vi.mock("@/lib/core-document-upload", () => ({
  uploadCoreFile: vi.fn(),
  getCoreDocumentSignedUrl: vi.fn(),
}));

const { KanbanBody } = await import("../KanbanPage");

const montar = (props: { readOnly?: boolean } = {}) =>
  renderWithProviders(<KanbanBody engagementId="eng-1" {...props} />);

const card = (titulo: string) => screen.getByText(titulo).closest("li") as HTMLElement;

/** Arrasta o card até a coluna, como o navegador faz. */
function arrastar(titulo: string, coluna: string) {
  fireEvent.dragStart(card(titulo), {
    dataTransfer: { setData: vi.fn(), effectAllowed: "" },
  });
  const alvo = screen
    .getByRole("heading", { name: coluna })
    .closest("div.rounded-xl") as HTMLElement;
  fireEvent.dragOver(alvo);
  fireEvent.drop(alvo);
}

beforeEach(() => {
  papel.isStaff = false;
  papel.isOwner = false;
  papel.isLeader = false;
  papel.isCS = false;
  mover.mockClear();
});

describe("Plano de Execução — coluna Backlog", () => {
  it("o cliente dono não vê a coluna Backlog nem os cards dela", () => {
    papel.isOwner = true;
    montar();
    expect(screen.queryByText("Backlog")).toBeNull();
    expect(screen.queryByText("Tarefa no backlog")).toBeNull();
    expect(screen.getByRole("heading", { name: "A fazer" })).toBeInTheDocument();
    expect(screen.getByText("Tarefa a fazer")).toBeInTheDocument();
  });

  it("o líder do cliente também não vê o Backlog", () => {
    papel.isLeader = true;
    montar();
    expect(screen.queryByText("Backlog")).toBeNull();
    expect(screen.queryByText("Tarefa no backlog")).toBeNull();
  });

  it("o contador de concluídas do cliente ignora o Backlog", () => {
    papel.isOwner = true;
    montar();
    expect(screen.getByText("1/2 concluídas")).toBeInTheDocument();
  });

  it("a equipe interna continua vendo o Backlog", () => {
    papel.isStaff = true;
    montar();
    expect(screen.getAllByText("Backlog").length).toBeGreaterThan(0);
    expect(screen.getByText("Tarefa no backlog")).toBeInTheDocument();
    expect(screen.getByText("1/3 concluídas")).toBeInTheDocument();
  });
});

describe("Plano de Execução — o cliente move os cards", () => {
  it("o dono arrasta um card até Concluído", () => {
    papel.isOwner = true;
    montar();
    arrastar("Tarefa a fazer", "Concluído");
    expect(mover).toHaveBeenCalledWith({ id: "t2", status: "done" });
  });

  it("o dono tira um card de Concluído", () => {
    papel.isOwner = true;
    montar();
    arrastar("Tarefa concluída", "Em execução");
    expect(mover).toHaveBeenCalledWith({ id: "t3", status: "in_progress" });
  });

  it("o líder conclui um card do pilar dele", () => {
    papel.isLeader = true;
    montar();
    arrastar("Tarefa a fazer", "Concluído");
    expect(mover).toHaveBeenCalledWith({ id: "t2", status: "done" });
  });

  it("o dono e o líder ganham o seletor de status em cada card", () => {
    for (const perfil of ["isOwner", "isLeader"] as const) {
      papel[perfil] = true;
      const { unmount } = montar();
      expect(card("Tarefa a fazer").querySelector('[role="combobox"]')).not.toBeNull();
      expect(card("Tarefa concluída").querySelector('[role="combobox"]')).not.toBeNull();
      unmount();
      papel[perfil] = false;
    }
  });

  it("o cliente não sincroniza o quadro com o plano — isso é da equipe", () => {
    papel.isOwner = true;
    montar();
    expect(screen.queryByRole("button", { name: /Sincronizar com o plano/ })).toBeNull();
  });

  it("a equipe interna sincroniza o quadro com o plano", () => {
    papel.isStaff = true;
    montar();
    expect(screen.getByRole("button", { name: /Sincronizar com o plano/ })).toBeInTheDocument();
  });

  it("com o quadro somente-leitura, o cliente não move", () => {
    papel.isOwner = true;
    montar({ readOnly: true });
    expect(card("Tarefa a fazer").getAttribute("draggable")).toBe("false");
    expect(card("Tarefa a fazer").querySelector('[role="combobox"]')).toBeNull();
    arrastar("Tarefa a fazer", "Concluído");
    expect(mover).not.toHaveBeenCalled();
  });

  it("a CS continua só olhando", () => {
    papel.isStaff = true;
    papel.isCS = true;
    montar();
    expect(card("Tarefa a fazer").getAttribute("draggable")).toBe("false");
    expect(card("Tarefa a fazer").querySelector('[role="combobox"]')).toBeNull();
  });
});

describe("Plano de Execução — o texto do card dá para copiar", () => {
  it("o card só fica arrastável enquanto a alça está pressionada", () => {
    papel.isOwner = true;
    montar();
    const alvo = card("Tarefa a fazer");
    // Fora da alça, clicar e arrastar seleciona o texto (o card não é draggable).
    expect(alvo.getAttribute("draggable")).toBe("false");
    fireEvent.pointerDown(within(alvo).getByTitle("Arraste para mover"));
    expect(alvo.getAttribute("draggable")).toBe("true");
    fireEvent.pointerUp(window);
    expect(alvo.getAttribute("draggable")).toBe("false");
  });

  it("arrastar um texto selecionado do card não move a tarefa", () => {
    papel.isOwner = true;
    montar();
    fireEvent.dragStart(screen.getByText("Tarefa a fazer"), {
      dataTransfer: { setData: vi.fn(), effectAllowed: "" },
    });
    const concluido = screen.getByRole("heading", { name: "Concluído" }).closest("div.rounded-xl") as HTMLElement;
    fireEvent.dragOver(concluido);
    fireEvent.drop(concluido);
    expect(mover).not.toHaveBeenCalled();
  });

  it("quem só acompanha não tem alça", () => {
    papel.isStaff = true;
    papel.isCS = true;
    montar();
    expect(within(card("Tarefa a fazer")).queryByTitle("Arraste para mover")).toBeNull();
  });
});
