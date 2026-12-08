import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  SkeletonCards,
  SkeletonChat,
  SkeletonFields,
  SkeletonLines,
  SkeletonRows,
} from "@/components/shared/Skeletons";

/**
 * O que importa num skeleton não é o visual (isso é Tailwind), é o contrato que
 * o resto do app usa: a CONTAGEM pedida aparece, o leitor de tela recebe um
 * aviso de carregamento, e `className` consegue sobrescrever a grade — é assim
 * que telas de grade fixa (ex.: Hub › Liberar acesso, sempre 2 colunas) reusam
 * o componente.
 */

const bars = (container: HTMLElement) => container.querySelectorAll(".animate-pulse");

describe("Skeletons", () => {
  it("anuncia o carregamento para o leitor de tela", () => {
    render(<SkeletonRows rows={2} />);
    expect(screen.getByRole("status", { name: "Carregando" })).toBeInTheDocument();
  });

  it("aceita um rótulo próprio", () => {
    render(<SkeletonChat bubbles={2} label="Carregando mensagens" />);
    expect(screen.getByRole("status", { name: "Carregando mensagens" })).toBeInTheDocument();
  });

  it("respeita a contagem pedida em cada composição", () => {
    const rows = render(<SkeletonRows rows={5} />);
    expect(bars(rows.container)).toHaveLength(5);

    const lines = render(<SkeletonLines lines={3} />);
    expect(bars(lines.container)).toHaveLength(3);

    const cards = render(<SkeletonCards count={6} />);
    expect(bars(cards.container)).toHaveLength(6);

    const chat = render(<SkeletonChat bubbles={4} />);
    expect(bars(chat.container)).toHaveLength(4);

    // Campo = rótulo + controle, dois ossos por campo.
    const fields = render(<SkeletonFields fields={3} />);
    expect(bars(fields.container)).toHaveLength(6);
  });

  it("deixa o className sobrescrever a grade de cards", () => {
    const { getByRole } = render(<SkeletonCards count={2} columns={3} className="grid-cols-2" />);
    const box = getByRole("status");
    expect(box.className).toContain("grid-cols-2");
    // Um grid-cols-* no className descarta o preset: sem isso, o sm:grid-cols-2
    // continuaria valendo e a grade não seria fixa.
    expect(box.className).not.toContain("sm:grid-cols-2");
  });

  it("encurta a última linha de texto, para parecer parágrafo", () => {
    const { container } = render(<SkeletonLines lines={3} />);
    const all = Array.from(bars(container));
    expect(all.slice(0, -1).every((el) => el.className.includes("w-full"))).toBe(true);
    expect(all[all.length - 1].className).toContain("w-2/3");
  });
});
