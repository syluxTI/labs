import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

const mockUseConsultantNps = vi.fn();
const mockNames = vi.fn();

vi.mock("@/hooks/useAdminDashboard", () => ({
  useConsultantNps: () => mockUseConsultantNps(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: () => Promise.resolve({ data: mockNames() }),
      }),
    }),
  },
}));

import ConsultantNps from "../ConsultantNps";

/** Amostra fiel ao que existe em produção (2026-07-30). */
const PROD_SAMPLE = [
  ...Array(20).fill(0).map(() => ({ program_indication: 10, consultant_id: "luiza" })),
  { program_indication: 8, consultant_id: "luiza" },
  { program_indication: 8, consultant_id: "luiza" },
  { program_indication: 10, consultant_id: "laine" },
  { program_indication: 7, consultant_id: "laine" },
  { program_indication: 9, consultant_id: "laine" },
  { program_indication: 10, consultant_id: "laine" },
  { program_indication: 10, consultant_id: "laine" },
  { program_indication: 7, consultant_id: "gabryella" },
  { program_indication: 6, consultant_id: "marcia" },
];

describe("ConsultantNps", () => {
  beforeEach(() => {
    mockUseConsultantNps.mockReturnValue({ data: PROD_SAMPLE, isLoading: false });
    mockNames.mockReturnValue([
      { id: "luiza", full_name: "Luiza Coutinho" },
      { id: "laine", full_name: "Laine Scarcela" },
      { id: "gabryella", full_name: "Gabryella Braga" },
      { id: "marcia", full_name: "Marcia Rejane Da Silva Barreira" },
    ]);
  });

  it("não publica -100 para um consultor com uma única resposta", () => {
    renderWithProviders(<ConsultantNps />);
    expect(screen.queryByText("-100")).not.toBeInTheDocument();
    expect(screen.queryByText("−100")).not.toBeInTheDocument();
  });

  it("diz que não há dados suficientes na linha de cada consultor sem NPS", () => {
    renderWithProviders(<ConsultantNps />);
    expect(screen.getAllByText("Sem dados suficientes para o NPS")).toHaveLength(2);
  });

  it("mantém o NPS de quem tem amostra e expõe o volume de respostas", () => {
    renderWithProviders(<ConsultantNps />);
    expect(screen.getAllByText("100").length).toBe(2); // Luiza e Laine
    expect(screen.getByText("22 resp.")).toBeInTheDocument();
    expect(screen.getByText("5 resp.")).toBeInTheDocument();
    expect(screen.getAllByText("1 resp.").length).toBe(2);
  });

  it("não inventa 0 quando só há notas neutras com amostra suficiente", () => {
    mockUseConsultantNps.mockReturnValue({
      data: [
        { program_indication: 7, consultant_id: "gabryella" },
        { program_indication: 8, consultant_id: "gabryella" },
        { program_indication: 8, consultant_id: "gabryella" },
      ],
      isLoading: false,
    });
    renderWithProviders(<ConsultantNps />);
    expect(screen.queryByText("0")).not.toBeInTheDocument();
    expect(screen.getByText("Sem dados suficientes para o NPS")).toBeInTheDocument();
  });
});
