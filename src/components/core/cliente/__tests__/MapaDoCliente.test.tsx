import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { estadosDasFases } from "@/lib/core/journey";
import type { Fase, Pilar } from "@/lib/core-methodology";
import type { Cycle } from "@/hooks/core/useCycles";

/**
 * MAPA DO CORE do cliente: onde ele está, o que é desta semana e o que já
 * pode baixar — sem link para as fases conduzidas pelo time BRL.
 */

const { dados } = vi.hoisted(() => ({
  dados: {
    rows: [] as unknown[],
    relatorios: [] as unknown[],
  },
}));

vi.mock("@/hooks/core/usePlanProgress", async () => {
  const real = await vi.importActual<typeof import("@/hooks/core/usePlanProgress")>(
    "@/hooks/core/usePlanProgress",
  );
  return {
    summarizeProgress: real.summarizeProgress,
    usePlanProgress: () => ({ data: dados.rows, isLoading: false }),
  };
});
vi.mock("@/hooks/core/useKpiMeasurements", () => ({
  useKpiMeasurements: () => ({ data: [], isLoading: false }),
}));
vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifacts: () => ({ data: [], isLoading: false }),
}));
vi.mock("@/hooks/core/useDocumentosDoCiclo", () => ({
  useDocumentosDoCiclo: () => ({
    linhas: dados.relatorios,
    isLoading: false,
    baixando: null,
    baixar: vi.fn(),
  }),
}));
vi.mock("@/hooks/core/useAtasAprovadas", () => ({
  useAtasAprovadas: () => ({ aprovadas: [], isLoading: false, baixando: null, baixar: vi.fn() }),
}));

const { MapaDoCliente } = await import("../MapaDoCliente");

// Começou há 15 dias: semana 3 do plano.
const cycle = {
  id: "cyc-1",
  cycle_number: 1,
  pilar_principal: "pessoas",
  pilar_secundario: null,
  ciclo_maturidade: null,
  started_at: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString(),
  priorizacao_published_at: null,
  arquitetura_published_at: null,
} as unknown as Cycle;

function montar(fase: Fase, pilaresDoLider?: Pilar[]) {
  renderWithProviders(
    <MapaDoCliente
      engagementId="eng-1"
      primeiroNome="Karine"
      empresa="Inovar estética"
      cycle={cycle}
      phaseStates={estadosDasFases(fase)}
      currentFase={fase}
      time={[{ id: "l1", name: "Ana Souza", detail: null, pilares: ["pessoas"] }]}
      pilaresDoLider={pilaresDoLider}
    />,
  );
}

beforeEach(() => {
  dados.rows = [
    { id: "t1", title: "Rotina de 1:1", status: "in_progress", pilar: "pessoas", week_number: 3 },
    { id: "t2", title: "Do backlog", status: "pending", pilar: "pessoas", week_number: 3 },
    { id: "t3", title: "Atrasada", status: "in_review", pilar: "pessoas", week_number: 1 },
    { id: "t4", title: "Feita", status: "done", pilar: "pessoas", week_number: 2 },
  ];
  dados.relatorios = [
    { key: "a", titulo: "Diagnóstico Estrutural", faseLabel: "Diagnóstico", disponivel: { atualizadoEm: null } },
    { key: "b", titulo: "Relatório Final", faseLabel: "Consolidação", disponivel: null },
  ];
});

describe("Mapa do cliente — onde estou", () => {
  it("saúda pelo nome e mostra a fase atual por extenso", () => {
    montar("arquitetura");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Karine");
    const jornada = screen.getByRole("region", { name: "Sua jornada" });
    expect(within(jornada).getByText("Fase 4 de 6 · Etapa atual")).toBeInTheDocument();
    expect(within(jornada).getByRole("heading", { name: "Arquitetura" })).toBeInTheDocument();
  });

  it("a trilha tem uma fase atual e nenhum link", () => {
    montar("arquitetura");
    const trilha = screen.getByRole("navigation", { name: "Jornada do ciclo CORE" });
    expect(trilha.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(within(trilha).getAllByText("Você está aqui")).toHaveLength(1);
    expect(within(trilha).queryAllByRole("link")).toHaveLength(0);
  });

  it("antes da Execução não há painel do plano — só o foco do ciclo", () => {
    montar("arquitetura");
    expect(screen.queryByRole("heading", { name: "Andamento do plano" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Foco do ciclo" })).toBeInTheDocument();
  });
});

describe("Mapa do cliente — na Execução", () => {
  it("mostra o andamento e leva ao plano", () => {
    montar("execucao_guiada");
    expect(screen.getByRole("heading", { name: "Andamento do plano" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Abrir plano de execução/ })).toHaveAttribute(
      "href",
      "/core/engagements/eng-1/kanban",
    );
  });

  it("a semana lista o que o quadro do cliente mostra — o Backlog fica de fora", () => {
    montar("execucao_guiada");
    const semana = screen.getByRole("region", { name: "Tarefas desta semana" });
    expect(within(semana).getByText("Rotina de 1:1")).toBeInTheDocument();
    expect(within(semana).getByText("Em execução")).toBeInTheDocument();
    expect(within(semana).queryByText("Do backlog")).toBeNull();
  });

  it("aponta a tarefa atrasada", () => {
    montar("execucao_guiada");
    const atencao = screen.getByRole("region", { name: "Precisa da sua atenção" });
    expect(within(atencao).getByText("1 tarefa atrasada")).toBeInTheDocument();
  });
});

describe("Mapa do cliente — lido pelo líder", () => {
  it("a semana e os atrasos ficam nos pilares dele", () => {
    dados.rows = [
      ...dados.rows,
      { id: "t5", title: "Do outro pilar", status: "in_review", pilar: "operacao", week_number: 3 },
      { id: "t6", title: "Atrasada do outro", status: "in_review", pilar: "operacao", week_number: 1 },
    ];
    montar("execucao_guiada", ["pessoas"]);
    const semana = screen.getByRole("region", { name: "Tarefas desta semana" });
    expect(within(semana).getByText("Rotina de 1:1")).toBeInTheDocument();
    expect(within(semana).queryByText("Do outro pilar")).toBeNull();
    const atencao = screen.getByRole("region", { name: "Precisa da sua atenção" });
    expect(within(atencao).getByText("1 tarefa atrasada")).toBeInTheDocument();
  });

  it("o cabeçalho diz o que ele lidera", () => {
    montar("execucao_guiada", ["pessoas"]);
    expect(screen.getByText("Você lidera · Pessoas")).toBeInTheDocument();
  });
});

describe("Mapa do cliente — documentos e time", () => {
  it("cada relatório ou baixa ou está em desenvolvimento", () => {
    montar("execucao_guiada");
    const relatorios = screen.getByRole("region", { name: "Relatórios do ciclo" });
    expect(within(relatorios).getAllByRole("button", { name: /Baixar/ })).toHaveLength(1);
    expect(within(relatorios).getByText("Em desenvolvimento")).toBeInTheDocument();
    expect(within(relatorios).getByText("1 de 2 prontos para baixar")).toBeInTheDocument();
  });

  it("mostra os líderes com os pilares", () => {
    montar("execucao_guiada");
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
  });
});
