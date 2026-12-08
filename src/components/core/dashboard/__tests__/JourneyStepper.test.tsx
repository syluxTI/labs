import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { JourneyStepper } from "../JourneyStepper";
import { estadosDasFases } from "@/lib/core/journey";

const renderStepper = () =>
  render(<JourneyStepper phaseStates={estadosDasFases("execucao_guiada")} />);

describe("JourneyStepper — 6 fases, Controle dentro da Execução Guiada", () => {
  it("mostra 6 fases e não tem passo próprio de Controle", () => {
    renderStepper();
    expect(screen.queryByText("Controle")).toBeNull();
    expect(screen.getByText("Consolidação")).toBeInTheDocument();
  });

  it("a trilha é leitura — nenhum passo redireciona", () => {
    renderStepper();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("continua havendo uma só fase atual: a Execução Guiada", () => {
    renderStepper();
    expect(screen.getAllByText("Você está aqui")).toHaveLength(1);
    const trilha = screen.getByRole("navigation", {
      name: "Jornada do ciclo CORE",
    });
    const atuais = trilha.querySelectorAll('[aria-current="step"]');
    expect(atuais).toHaveLength(1);
    expect(atuais[0]).toHaveTextContent("Execução Guiada");
  });
});
