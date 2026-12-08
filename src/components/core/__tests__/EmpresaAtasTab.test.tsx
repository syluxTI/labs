import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

/**
 * Aba "Atas" da empresa (visão da equipe): além das atas geradas da
 * transcrição, "Adicionar ata" abre uma ata em branco para reunião feita fora
 * da plataforma — sem reunião na agenda, só tipo e data.
 */

const { estado, criar } = vi.hoisted(() => ({
  estado: { atas: [] as unknown[], isLoading: false, isCS: false },
  criar: vi.fn(),
}));

vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifacts: () => ({ data: estado.atas, isLoading: estado.isLoading }),
  useCreateManualAta: () => ({ mutate: criar, isPending: false }),
  useSignArtifact: () => ({ mutate: vi.fn(), isPending: false }),
  useReopenArtifact: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/core/useRegenerateCoreAta", () => ({
  useRegenerateCoreAta: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isCS: estado.isCS }),
}));

vi.mock("@/components/core/CoreAtaReviewDialog", () => ({
  CoreAtaReviewDialog: ({ ataId }: { ataId: string }) => <div>revisando {ataId}</div>,
}));

const { EmpresaAtasTab } = await import("../EmpresaAtasTab");

const reuniao = {
  id: "m1",
  kind: "entrevista_lider",
  session_date: "2026-07-30",
  cycle_id: "y1",
  transcript_status: "ready",
  status: "completed",
};

const ataDaTranscricao = {
  id: "a1",
  cycle_id: "y1",
  title: "Ata — Entrevista — Líder — 2026-07-30",
  status: "signed",
  source_meeting_id: "m1",
  content: { data_reuniao: "2026-07-30", ai_original: {} },
  created_at: "2026-10-01T12:00:00Z",
};

const ataExterna = {
  id: "a2",
  cycle_id: "y1",
  title: "Ata — Devolutiva — 2026-10-15",
  status: "draft",
  source_meeting_id: null,
  content: { data_reuniao: "2026-10-15", tipo_reuniao: "devolutiva" },
  created_at: "2026-09-01T12:00:00Z",
};

const montar = () =>
  renderWithProviders(<EmpresaAtasTab engagementId="e1" cycleId="y1" meetings={[reuniao]} />);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-29T12:00:00"));
  estado.atas = [];
  estado.isLoading = false;
  estado.isCS = false;
  criar.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Atas — lista", () => {
  it("ordena pela data da reunião e identifica a ata de reunião fora da plataforma", () => {
    estado.atas = [ataDaTranscricao, ataExterna];
    montar();
    const titulos = screen.getAllByText(/^Ata — /).map((el) => el.textContent);
    expect(titulos).toEqual(["Ata — Devolutiva — 2026-10-15", "Ata — Entrevista — Líder — 2026-07-30"]);
    expect(screen.getByText("Devolutiva · 15/10/2026 · fora da plataforma")).toBeInTheDocument();
    expect(screen.getByText("Entrevista — Líder · 30/07/2026")).toBeInTheDocument();
  });

  it("ata sem reunião de origem não oferece Regenerar (não há transcrição)", () => {
    estado.atas = [ataExterna];
    montar();
    expect(screen.queryByRole("button", { name: /Regenerar/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Aprovar/ })).toBeInTheDocument();
  });

  it("sem atas, ainda oferece adicionar uma", () => {
    montar();
    expect(screen.getByText("Nenhuma ata ainda")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Adicionar ata/ })).toBeInTheDocument();
  });

  it("CS não vê Adicionar ata (o editor é somente-leitura para CS)", () => {
    estado.isCS = true;
    montar();
    expect(screen.queryByRole("button", { name: /Adicionar ata/ })).not.toBeInTheDocument();
  });
});

describe("Atas — adicionar manualmente", () => {
  function abrirFormulario() {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Adicionar ata/ }));
    return screen.getByRole("dialog", { name: "Adicionar ata" });
  }

  it("cria a ata em branco sem reunião, com tipo e data, e abre o editor", () => {
    const dialogo = abrirFormulario();
    fireEvent.change(within(dialogo).getByLabelText("Data da reunião"), { target: { value: "2026-10-20" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: /Criar e escrever/ }));

    expect(criar).toHaveBeenCalledWith(
      {
        cycle_id: "y1",
        meeting_id: null,
        session_date: "2026-10-20",
        kind: "reuniao_quinzenal",
        kind_label: "Quinzenal",
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    act(() => criar.mock.calls[0][1].onSuccess({ id: "a9" }));
    expect(screen.queryByRole("dialog", { name: "Adicionar ata" })).not.toBeInTheDocument();
    expect(screen.getByText("revisando a9")).toBeInTheDocument();
  });

  it("recusa data no futuro", () => {
    const dialogo = abrirFormulario();
    fireEvent.change(within(dialogo).getByLabelText("Data da reunião"), { target: { value: "2026-11-02" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: /Criar e escrever/ }));
    expect(within(dialogo).getByRole("alert")).toHaveTextContent(/futuro/);
    expect(criar).not.toHaveBeenCalled();
  });
});
