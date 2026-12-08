import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CardAjuda } from "../CardAjuda";
import { AJUDA_CARDS, type AjudaCardId } from "@/lib/core/ajuda-cards";

describe("CardAjuda", () => {
  it("renderiza o ícone com aria-label e abre o popup no clique", () => {
    render(<CardAjuda id="decisao_estrategica" />);
    const trigger = screen.getByRole("button", {
      name: /O que é Decisão estratégica/,
    });
    fireEvent.click(trigger);
    expect(screen.getByText("O que é")).toBeInTheDocument();
    expect(screen.getByText("Para que serve")).toBeInTheDocument();
    expect(
      screen.getByText(AJUDA_CARDS.decisao_estrategica.oQueE),
    ).toBeInTheDocument();
  });

  it("card-gate diz que precisa ser concluído para o cliente avançar, e de quem depende", () => {
    render(<CardAjuda id="decisao_estrategica" />);
    fireEvent.click(screen.getByRole("button"));
    expect(
      screen.getByText("Precisa ser concluído para o cliente avançar de fase"),
    ).toBeInTheDocument();
    expect(screen.getByText("Depende do consultor")).toBeInTheDocument();
  });

  it("card não-gate mostra 'Não bloqueia o avanço de fase'", () => {
    render(<CardAjuda id="publicar_priorizacao" />);
    fireEvent.click(screen.getByRole("button"));
    expect(
      screen.getByText("Não bloqueia o avanço de fase"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(AJUDA_CARDS.publicar_priorizacao.avanco.detalhe),
    ).toBeInTheDocument();
  });

  it("pré-requisito mostra o badge intermediário — nem gate, nem livre", () => {
    render(<CardAjuda id="hipoteses_gargalo" />);
    fireEvent.click(screen.getByRole("button"));
    expect(
      screen.getByText("Precisa ser concluído para o cliente avançar (pré-requisito)"),
    ).toBeInTheDocument();
  });
});

describe("catálogo AJUDA_CARDS", () => {
  it("toda entrada tem os quatro textos preenchidos", () => {
    for (const id of Object.keys(AJUDA_CARDS) as AjudaCardId[]) {
      const a = AJUDA_CARDS[id];
      expect(a.titulo.length, `${id}.titulo`).toBeGreaterThan(3);
      expect(a.oQueE.length, `${id}.oQueE`).toBeGreaterThan(20);
      expect(a.paraQueServe.length, `${id}.paraQueServe`).toBeGreaterThan(20);
      expect(a.avanco.detalhe.length, `${id}.detalhe`).toBeGreaterThan(20);
    }
  });

  it("os gates do catálogo espelham core.fase_complete", () => {
    const ids = Object.keys(AJUDA_CARDS) as AjudaCardId[];
    // Priorização: mapa_decisao assinado. Arquitetura: plano_16_semanas
    // assinado. Execução Guiada (com o Controle): conclusão marcada pelo
    // consultor (cycles.execucao_concluida_at). Consolidação: relatorio_final
    // aprovado. Se o gate do banco mudar, atualize catálogo + este teste.
    expect(ids.filter((id) => AJUDA_CARDS[id].avanco.tipo === "gate")).toEqual([
      "decisao_estrategica",
      "plano_16_semanas",
      "concluir_execucao",
      "relatorio_final",
    ]);
    expect(
      ids.filter((id) => AJUDA_CARDS[id].avanco.tipo === "pre_requisito"),
    ).toEqual(["hipoteses_gargalo"]);
  });
});
