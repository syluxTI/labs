import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import type { PlanActionProgress } from "@/hooks/core/usePlanProgress";

/**
 * CHECKLISTS DE TAREFAS — quem anexa arquivos.
 *
 * Consultor e dono editam tudo. O líder anexa em qualquer tarefa, como o dono
 * (inclusive fora do pilar dele), e remove só o que ele mesmo enviou; critério
 * e conclusão seguem com consultor/dono.
 *
 * Toda gravação parte do conteúdo atual do banco: um anexo que outra pessoa
 * enviou depois de a página abrir não pode sumir.
 */

const { papel, banco, upsert, upload } = vi.hoisted(() => ({
  papel: { isStaff: false, isOwner: false, isLeader: false, isCS: false },
  banco: { content: {} as Record<string, unknown> },
  upsert: vi.fn(),
  upload: vi.fn(),
}));

const rows = [
  { id: "t1", title: "Tarefa de pessoas", status: "in_progress", pilar: "pessoas", week_number: 1 },
  { id: "t2", title: "Tarefa de receita", status: "in_progress", pilar: "receita", week_number: 2 },
] as unknown as PlanActionProgress[];

const arquivo = (path: string, name: string) => ({
  path,
  name,
  size: 1024,
  uploaded_at: "2026-10-01T00:00:00Z",
});

/** O que a página carregou ao abrir. */
const carregado = {
  byTask: {
    t1: {
      criterio_conclusao: "Critério original",
      files: [
        arquivo("dono-1/eng-1/task-checklists/t1/1-do-dono.pdf", "do-dono.pdf"),
        arquivo("lider-1/eng-1/task-checklists/t1/2-do-lider.pdf", "do-lider.pdf"),
      ],
    },
  },
};

vi.mock("@/hooks/core/useCoreRole", () => ({
  useCoreRole: () => ({
    isStaff: papel.isStaff,
    isOwner: papel.isOwner,
    isLeader: papel.isLeader,
    pilaresResponsaveis: papel.isLeader ? ["pessoas"] : [],
  }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({
    isCS: papel.isCS,
    user: { id: papel.isLeader ? "lider-1" : "dono-1" },
  }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/core/useCycles", () => ({
  useActiveCycle: () => ({ data: { id: "cyc-1" }, isLoading: false }),
}));
vi.mock("@/hooks/core/usePlanProgress", () => ({
  usePlanProgress: () => ({ data: rows, isLoading: false }),
  useUpdatePlanAction: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifactByType: () => ({
    data: { id: "art-1", content: carregado },
    isLoading: false,
  }),
  fetchArtifactByType: async () => ({ id: "art-1", content: banco.content }),
  useUpsertArtifact: () => ({ mutateAsync: upsert, isPending: false }),
}));
vi.mock("@/lib/core-document-upload", () => ({
  uploadCoreFile: upload,
  getCoreDocumentSignedUrl: vi.fn(),
}));

const { default: ChecklistsPage } = await import("../ChecklistsPage");

function montar() {
  renderWithProviders(
    <Routes>
      <Route
        path="/core/engagements/:engagementId/checklists"
        element={<ChecklistsPage />}
      />
    </Routes>,
    { initialEntries: ["/core/engagements/eng-1/checklists"] },
  );
}

/** Abre o acordeão da tarefa e devolve o conteúdo dele. */
function item(titulo: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(titulo) }));
  return screen.getByRole("region", { name: new RegExp(titulo) });
}

function anexar(regiao: HTMLElement, nome: string) {
  const input = regiao.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File(["x"], nome, { type: "application/pdf" });
  fireEvent.change(input, { target: { files: [file] } });
}

/** Conteúdo gravado na última chamada ao upsert. */
const gravado = () =>
  upsert.mock.calls.at(-1)?.[0].content as typeof carregado;

beforeEach(() => {
  papel.isStaff = false;
  papel.isOwner = false;
  papel.isLeader = false;
  papel.isCS = false;
  banco.content = structuredClone(carregado);
  upsert.mockReset().mockResolvedValue({});
  upload.mockReset().mockImplementation(async (_f: File, path: string) => ({
    path,
    signedUrl: null,
  }));
});

describe("Checklists — o líder anexa arquivos", () => {
  it("anexa em qualquer tarefa, inclusive fora do pilar dele", () => {
    papel.isLeader = true;
    montar();
    expect(
      within(item("Tarefa de pessoas")).getByText("Anexar arquivo"),
    ).toBeInTheDocument();
    expect(
      within(item("Tarefa de receita")).getByText("Anexar arquivo"),
    ).toBeInTheDocument();
  });

  it("não edita o critério nem conclui a tarefa", () => {
    papel.isLeader = true;
    montar();
    const regiao = item("Tarefa de pessoas");
    expect(within(regiao).getByRole("textbox")).toBeDisabled();
    expect(within(regiao).queryByText(/Concluir tarefa/)).toBeNull();
    expect(screen.queryByText("Salvar checklists")).toBeNull();
  });

  it("remove só o anexo que ele mesmo enviou", () => {
    papel.isLeader = true;
    montar();
    const regiao = item("Tarefa de pessoas");
    const linha = (nome: string) =>
      within(regiao).getByText(nome).closest("li") as HTMLElement;
    expect(within(linha("do-lider.pdf")).getByText("Remover")).toBeInTheDocument();
    expect(within(linha("do-dono.pdf")).queryByText("Remover")).toBeNull();
  });

  it("sobe na pasta dele e grava sem perder o que chegou depois de abrir", async () => {
    papel.isLeader = true;
    montar();
    const regiao = item("Tarefa de pessoas");
    // Depois de a página abrir, o dono anexou outro arquivo.
    const tarde = arquivo("dono-1/eng-1/task-checklists/t1/3-tarde.pdf", "tarde.pdf");
    (banco.content as typeof carregado).byTask.t1.files.push(tarde);

    anexar(regiao, "prova.pdf");

    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(upload.mock.calls[0][1]).toMatch(
      /^lider-1\/eng-1\/task-checklists\/t1\/\d+-prova\.pdf$/,
    );
    expect(gravado().byTask.t1.files.map((f) => f.name)).toEqual([
      "do-dono.pdf",
      "do-lider.pdf",
      "tarde.pdf",
      "prova.pdf",
    ]);
    expect(gravado().byTask.t1.criterio_conclusao).toBe("Critério original");
    expect(await within(regiao).findByText("tarde.pdf")).toBeInTheDocument();
  });
});

describe("Checklists — o dono salva critérios", () => {
  it("leva o critério digitado e mantém os anexos que estão no banco", async () => {
    papel.isOwner = true;
    montar();
    const regiao = item("Tarefa de pessoas");
    // Enquanto o dono digitava, o líder anexou um arquivo.
    const doLider = arquivo("lider-1/eng-1/task-checklists/t1/4-novo.pdf", "novo.pdf");
    (banco.content as typeof carregado).byTask.t1.files.push(doLider);

    fireEvent.change(within(regiao).getByRole("textbox"), {
      target: { value: "Critério novo" },
    });
    fireEvent.click(screen.getByText("Salvar checklists"));

    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(gravado().byTask.t1.criterio_conclusao).toBe("Critério novo");
    expect(gravado().byTask.t1.files.map((f) => f.name)).toContain("novo.pdf");
  });

  it("o dono anexa em qualquer tarefa e remove qualquer anexo", () => {
    papel.isOwner = true;
    montar();
    const pessoas = item("Tarefa de pessoas");
    expect(within(pessoas).getAllByText("Remover")).toHaveLength(2);
    expect(
      within(item("Tarefa de receita")).getByText("Anexar arquivo"),
    ).toBeInTheDocument();
  });
});
