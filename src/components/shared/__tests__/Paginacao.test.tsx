import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Paginacao } from "@/components/shared/Paginacao";

/**
 * O assunto aqui é a JANELA: quais números aparecem, qual deles é a pílula e
 * para onde cada controle leva. A regra pedida é "a atual + as seguintes, 5 ao
 * todo", com uma exceção: no fim da lista a janela recua para não esvaziar à
 * direita.
 */

/** Os números na ordem em que aparecem (a pílula é um <span>, não um botão). */
const numeros = () =>
  Array.from(screen.getByRole("navigation").children)
    .map((el) => el.textContent?.trim() ?? "")
    .filter((t) => /^\d+$/.test(t));

describe("Paginacao", () => {
  it("não aparece quando há uma página só", () => {
    const { container } = render(<Paginacao page={1} pageCount={1} onPageChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("na página 1 mostra 1 a 5, sem reticência à esquerda", () => {
    render(<Paginacao page={1} pageCount={12} onPageChange={() => {}} />);
    expect(numeros()).toEqual(["1", "2", "3", "4", "5"]);
    expect(screen.getByText("1")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByLabelText("Páginas anteriores")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Próximas páginas")).toBeInTheDocument();
    expect(screen.getByLabelText("Página anterior")).toBeDisabled();
  });

  it("no meio da lista a janela começa na página atual", () => {
    render(<Paginacao page={3} pageCount={12} onPageChange={() => {}} />);
    expect(numeros()).toEqual(["3", "4", "5", "6", "7"]);
    expect(screen.getByText("3")).toHaveAttribute("aria-current", "page");
    expect(screen.getByLabelText("Páginas anteriores")).toBeInTheDocument();
  });

  it("no fim da lista a janela recua para continuar com 5 números", () => {
    render(<Paginacao page={11} pageCount={12} onPageChange={() => {}} />);
    expect(numeros()).toEqual(["8", "9", "10", "11", "12"]);
    expect(screen.getByText("11")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByLabelText("Próximas páginas")).not.toBeInTheDocument();
  });

  it("com menos páginas que a janela, mostra só as que existem", () => {
    render(<Paginacao page={2} pageCount={3} onPageChange={() => {}} />);
    expect(numeros()).toEqual(["1", "2", "3"]);
  });

  it("a última página desabilita o avanço", () => {
    render(<Paginacao page={12} pageCount={12} onPageChange={() => {}} />);
    expect(screen.getByLabelText("Próxima página")).toBeDisabled();
  });

  it("clicar num número vai para ele; a reticência salta uma janela", () => {
    const onPageChange = vi.fn();
    render(<Paginacao page={6} pageCount={30} onPageChange={onPageChange} />);

    fireEvent.click(screen.getByLabelText("Página 8"));
    expect(onPageChange).toHaveBeenLastCalledWith(8);

    fireEvent.click(screen.getByLabelText("Páginas anteriores"));
    expect(onPageChange).toHaveBeenLastCalledWith(1); // 6 − 5

    fireEvent.click(screen.getByLabelText("Próximas páginas"));
    expect(onPageChange).toHaveBeenLastCalledWith(11); // logo depois da janela

    fireEvent.click(screen.getByLabelText("Página anterior"));
    expect(onPageChange).toHaveBeenLastCalledWith(5);
  });
});
