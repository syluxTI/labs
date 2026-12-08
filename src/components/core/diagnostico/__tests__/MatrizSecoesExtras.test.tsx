/**
 * O §A5 com o argumento: cada card do impacto fecha com o texto que explica
 * por que aquele pilar entrou (ou não) no ciclo, e Receita pausado ganha um
 * card próprio mesmo sem score calculado.
 */
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { ImpactoBreakdown } from "@/components/core/diagnostico/MatrizSecoesExtras";
import { SinteseEstrategica } from "@/components/core/diagnostico/SinteseEstrategica";
import type { PilarJustificativa } from "@/lib/core/matriz-justificativa";

const impacto = {
  operacao: {
    total: 17,
    components: {
      impacto_receita: 4,
      impacto_entrega: 5,
      dependencia_dono: 4,
      efeito_dominio: 4,
    },
  },
  gestao: null,
  pessoas: null,
  receita: null,
} as never;

const just = (
  over: Partial<PilarJustificativa> = {},
): PilarJustificativa => ({
  pilar: "operacao",
  papel: "principal",
  titulo: "Por que Operação é o pilar principal",
  texto: "Maior nota em cap. de entrega (5/5) — não entrega sem o dono.",
  candidatoProximoCiclo: false,
  ...over,
});

describe("ImpactoBreakdown — justificativa", () => {
  it("renders the argument at the end of the pilar card", () => {
    render(
      <ImpactoBreakdown impacto={impacto} justificativas={{ operacao: just() }} />,
    );

    expect(
      screen.getByText(/Por que Operação é o pilar principal/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/não entrega sem o dono/),
    ).toBeInTheDocument();
  });

  it("renders the scores alone when there is no analysis yet", () => {
    render(<ImpactoBreakdown impacto={impacto} />);

    expect(screen.getByText("17")).toBeInTheDocument();
    expect(screen.queryByText(/Por que Operação/)).not.toBeInTheDocument();
  });

  it("appends the next-cycle note only for a flagged candidate", () => {
    const { rerender } = render(
      <ImpactoBreakdown
        impacto={impacto}
        justificativas={{ operacao: just({ candidatoProximoCiclo: true }) }}
        proximoCiclo={2}
      />,
    );
    expect(screen.getByText(/Candidato ao Ciclo 2/)).toBeInTheDocument();

    rerender(
      <ImpactoBreakdown impacto={impacto} justificativas={{ operacao: just() }} />,
    );
    expect(screen.queryByText(/Candidato ao Ciclo/)).not.toBeInTheDocument();
  });

  it("gives a paused pilar its own card even with no computed impacto", () => {
    render(
      <ImpactoBreakdown
        impacto={impacto}
        justificativas={{
          receita: just({
            pilar: "receita",
            papel: "pausado",
            titulo: "Por que Receita está pausado",
            texto: "Sintoma de entrega inconsistente, não problema comercial.",
          }),
        }}
      />,
    );

    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(
      screen.getByText(/Sintoma de entrega inconsistente/),
    ).toBeInTheDocument();
  });

  it("warns when the text predates the last matriz recompute", () => {
    render(
      <ImpactoBreakdown
        impacto={impacto}
        justificativas={{ operacao: just() }}
        desatualizada
      />,
    );

    expect(
      screen.getByText(/anterior à última alteração da matriz/i),
    ).toBeInTheDocument();
  });
});

describe("SinteseEstrategica", () => {
  it("renders the three columns", () => {
    render(
      <SinteseEstrategica
        sintese={{
          dadosRevelam: "Opera no limite do dono.",
          coreVaiAtacar: "Operação e Gestão.",
          mudaComoConsequencia: "Pessoas ganha clareza.",
        }}
      />,
    );

    expect(screen.getByText("O que os dados revelam")).toBeInTheDocument();
    expect(screen.getByText("O que o CORE vai atacar")).toBeInTheDocument();
    expect(
      screen.getByText("O que muda como consequência"),
    ).toBeInTheDocument();
    expect(screen.getByText("Opera no limite do dono.")).toBeInTheDocument();
  });

  it("renders nothing when there is no síntese", () => {
    const { container } = render(<SinteseEstrategica sintese={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
