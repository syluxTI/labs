import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CartaoEntregavel } from "@/components/academia/CartaoEntregavel";
import { ENTREGAVEIS, entregavelPorId, type Entregavel } from "@/data/academia/entregaveis";

function buscar(id: string): Entregavel {
  const achado = entregavelPorId(id);
  if (!achado) throw new Error(`entregável ${id} não existe em ENTREGAVEIS`);
  return achado;
}

const COM_PAGINA = buscar("plano-estrategico");
const SEM_CONTEUDO = buscar("diagnostico-final");

const PLAYBOOK = buscar("playbook-comercial");
const SO_ANEXOS: Entregavel = {
  ...PLAYBOOK,
  id: "so-anexos",
  pagina: undefined,
  componente: undefined,
};

describe("CartaoEntregavel", () => {
  it("abre o entregável com página e entrega o retângulo de origem", () => {
    const onAbrir = vi.fn();
    render(<CartaoEntregavel entregavel={COM_PAGINA} indice={0} onAbrir={onAbrir} />);

    const botao = screen.getByRole("button", {
      name: `${COM_PAGINA.titulo}: abrir e preencher`,
    });
    expect(screen.getByText("Abrir e preencher")).toBeInTheDocument();

    fireEvent.click(botao);

    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(onAbrir.mock.calls[0][0]).toBe(COM_PAGINA);

    const origem = onAbrir.mock.calls[0][1];
    for (const chave of ["top", "left", "width", "height"] as const) {
      expect(origem).toHaveProperty(chave);
      expect(typeof origem[chave]).toBe("number");
    }
  });

  it("o botão Abrir link expande na própria página em vez de navegar para fora", () => {
    const onAbrir = vi.fn();
    render(<CartaoEntregavel entregavel={COM_PAGINA} indice={0} onAbrir={onAbrir} />);

    const botao = screen.getByRole("button", {
      name: `${COM_PAGINA.titulo}: abrir link aqui mesmo`,
    });
    expect(botao).toHaveTextContent("Abrir link");
    expect(botao).not.toHaveAttribute("href");
    expect(botao).not.toHaveAttribute("target");
    expect(screen.queryByRole("link")).toBeNull();

    fireEvent.click(botao);

    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(onAbrir.mock.calls[0][0]).toBe(COM_PAGINA);
  });

  it("não deixa abrir quando está bloqueado e mostra o cadeado", () => {
    const onAbrir = vi.fn();
    const { container } = render(
      <CartaoEntregavel entregavel={COM_PAGINA} indice={0} onAbrir={onAbrir} bloqueado />,
    );

    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.queryByRole("button", { name: `${COM_PAGINA.titulo}: abrir e preencher` }),
    ).toBeNull();
    expect(screen.getByText("Bloqueado")).toBeInTheDocument();
    expect(container.querySelector("svg.lucide-lock")).not.toBeNull();
    expect(onAbrir).not.toHaveBeenCalled();
  });

  it("lista um link de download por anexo quando o entregável só tem arquivos", () => {
    const onAbrir = vi.fn();
    render(<CartaoEntregavel entregavel={SO_ANEXOS} indice={1} onAbrir={onAbrir} />);

    const anexos = SO_ANEXOS.anexos ?? [];
    expect(anexos.length).toBeGreaterThan(0);

    for (const anexo of anexos) {
      const link = screen.getByRole("link", { name: new RegExp(anexo.rotulo) });
      expect(link).toHaveAttribute("href", anexo.arquivo);
      expect(link).toHaveAttribute("download");
    }
    expect(screen.getAllByRole("link")).toHaveLength(anexos.length);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Baixar o modelo")).toBeInTheDocument();
  });

  it("mostra Em breve quando não há página nem anexos", () => {
    const onAbrir = vi.fn();
    render(<CartaoEntregavel entregavel={SEM_CONTEUDO} indice={2} onAbrir={onAbrir} />);

    expect(SEM_CONTEUDO.pagina).toBeUndefined();
    expect(SEM_CONTEUDO.anexos).toBeUndefined();
    expect(screen.getByText("Em breve")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(onAbrir).not.toHaveBeenCalled();
  });

  it("não tem mais o entregável plano-de-acao no catálogo", () => {
    expect(ENTREGAVEIS.map((e) => e.id)).not.toContain("plano-de-acao");
  });

  it("o Playbook Comercial abre o painel de indicadores no lugar da planilha", () => {
    expect(PLAYBOOK.componente).toBe("indicadores-comerciais");
    expect(PLAYBOOK.anexos?.map((a) => a.formato)).toEqual(["docx"]);

    const onAbrir = vi.fn();
    render(<CartaoEntregavel entregavel={PLAYBOOK} indice={0} onAbrir={onAbrir} />);

    fireEvent.click(
      screen.getByRole("button", { name: `${PLAYBOOK.titulo}: abrir link aqui mesmo` }),
    );
    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Abrir e preencher")).toBeInTheDocument();
  });
});
