import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BarraDeAbas } from "../BarraDeAbas";

const ABAS = [
  { id: "a", rotulo: "Visão geral" },
  { id: "b", rotulo: "Papéis" },
  { id: "c", rotulo: "Lançar o dia", ferramenta: true },
] as const;

type Id = (typeof ABAS)[number]["id"];

function simularTrilho(el: HTMLElement, { largura, conteudo, inicio = 0 }: { largura: number; conteudo: number; inicio?: number }) {
  Object.defineProperty(el, "clientWidth", { configurable: true, value: largura });
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: conteudo });
  el.scrollLeft = inicio;
  el.scrollBy = vi.fn((opts: ScrollToOptions) => {
    el.scrollLeft = Math.max(0, Math.min(conteudo - largura, el.scrollLeft + (opts.left ?? 0)));
    fireEvent.scroll(el);
  }) as never;
  el.scrollTo = vi.fn() as never;
  fireEvent.scroll(el);
}

function seta(nome: string) {
  return screen.getByLabelText(nome);
}

describe("BarraDeAbas", () => {
  it("quando tudo cabe, não mostra seta nenhuma", () => {
    render(<BarraDeAbas<Id> abas={[...ABAS]} ativa="a" onMudar={() => {}} rotulo="Seções" />);
    simularTrilho(screen.getByRole("tablist"), { largura: 800, conteudo: 500 });
    expect(seta("Abas anteriores")).toHaveAttribute("aria-hidden", "true");
    expect(seta("Próximas abas")).toHaveAttribute("aria-hidden", "true");
  });

  it("mostra a seta do lado em que ainda há abas escondidas e rola ao clicar", () => {
    render(<BarraDeAbas<Id> abas={[...ABAS]} ativa="a" onMudar={() => {}} rotulo="Seções" />);
    const trilho = screen.getByRole("tablist");
    simularTrilho(trilho, { largura: 300, conteudo: 900 });
    expect(seta("Abas anteriores")).toHaveAttribute("aria-hidden", "true");
    expect(seta("Próximas abas")).toHaveAttribute("aria-hidden", "false");

    fireEvent.click(seta("Próximas abas"));
    expect(trilho.scrollBy).toHaveBeenCalledWith({ left: 180, behavior: "smooth" });
    expect(seta("Abas anteriores")).toHaveAttribute("aria-hidden", "false");

    fireEvent.click(seta("Próximas abas"));
    fireEvent.click(seta("Próximas abas"));
    fireEvent.click(seta("Próximas abas"));
    expect(seta("Próximas abas")).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(seta("Abas anteriores"));
    expect(trilho.scrollBy).toHaveBeenLastCalledWith({ left: -180, behavior: "smooth" });
  });

  it("marca a aba ativa, separa as ferramentas e avisa a troca", () => {
    const onMudar = vi.fn();
    render(<BarraDeAbas<Id> abas={[...ABAS]} ativa="b" onMudar={onMudar} rotulo="Seções" />);
    expect(screen.getByRole("tab", { name: "Papéis" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Visão geral" })).toHaveAttribute("aria-selected", "false");
    fireEvent.click(screen.getByRole("tab", { name: "Lançar o dia" }));
    expect(onMudar).toHaveBeenCalledWith("c");
  });
});
