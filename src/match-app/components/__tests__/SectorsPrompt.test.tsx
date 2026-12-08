import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

// Setor da empresa + setores de interesse: o editor (cadastro guiado e Editar
// perfil) e o aviso que pede isso a quem já tinha perfil.

const { state, save, saveProdutos } = vi.hoisted(() => ({
  state: {
    isMobile: false,
    profile: { id: "p1", industry_id: null as string | null } as { id: string; industry_id: string | null } | null,
    mine: [] as string[] | undefined,
    produtos: { categories: [] as string[], keywords: [] as string[] } as
      | { categories: string[]; keywords: string[] }
      | undefined,
  },
  save: vi.fn(),
  saveProdutos: vi.fn(),
}));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => state.isMobile }));
vi.mock("@/hooks/match/useMatchProfiles", () => ({
  useMyMatchProfile: () => ({ data: state.profile, isLoading: false }),
}));
vi.mock("@/hooks/match/useMatchCatalog", () => ({
  useMatchIndustriesCatalog: () => ({
    isLoading: false,
    data: [
      { id: "tec", name: "Tecnologia" },
      { id: "ali", name: "Alimentação e bebidas" },
      { id: "sau", name: "Saúde" },
    ],
  }),
}));
vi.mock("@/match-app/hooks/useSetores", () => ({
  MAX_INTEREST_SECTORS: 2,
  useMyInterestSectors: () => ({ data: state.mine, isLoading: state.mine === undefined }),
  useSaveSetores: () => ({ mutateAsync: save, isPending: false }),
}));
vi.mock("@/match-app/hooks/useProdutosDeInteresse", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/match-app/hooks/useProdutosDeInteresse")>()),
  MAX_INTEREST_KEYWORDS: 3,
  useMyProductInterests: () => ({ data: state.produtos, isLoading: state.produtos === undefined }),
  useSaveProductInterests: () => ({ mutateAsync: saveProdutos, isPending: false }),
}));

import { SectorsSection } from "@/match-app/screens/profile/sections";
import { PRODUCTS_PROMPT_SEEN_KEY, SECTORS_PROMPT_SNOOZE_KEY, SectorsPrompt } from "../SectorsPrompt";

beforeEach(() => {
  state.isMobile = false;
  state.profile = { id: "p1", industry_id: null };
  state.mine = [];
  state.produtos = { categories: [], keywords: [] };
  save.mockReset().mockResolvedValue(undefined);
  saveProdutos.mockReset().mockResolvedValue(undefined);
  window.localStorage.clear();
});

describe("SectorsSection", () => {
  it("salva o setor e os setores de interesse escolhidos", async () => {
    const onDone = vi.fn();
    renderWithProviders(<SectorsSection onDone={onDone} />);
    const salvar = screen.getByRole("button", { name: "Salvar" });
    expect(salvar).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Setor da sua empresa/), { target: { value: "ali" } });
    fireEvent.click(screen.getByRole("button", { name: "Tecnologia" }));
    fireEvent.click(screen.getByRole("button", { name: "Saúde" }));
    expect(screen.getByRole("button", { name: "Tecnologia" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(salvar);
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith({ industryId: "ali", interests: ["tec", "sau"] });
    // Produto de interesse é opcional: salva as listas vazias.
    expect(saveProdutos).toHaveBeenCalledWith({ profileId: "p1", categories: [], keywords: [] });
  });

  it("salva as categorias e as palavras-chave de produto", async () => {
    state.profile = { id: "p1", industry_id: "tec" };
    state.mine = ["sau"];
    const onDone = vi.fn();
    renderWithProviders(<SectorsSection onDone={onDone} />);

    fireEvent.click(screen.getByRole("button", { name: "Categoria Alimentação e Bebidas" }));
    const campo = screen.getByLabelText(/Palavras-chave/);
    fireEvent.change(campo, { target: { value: "  Energia   Solar " } });
    fireEvent.keyDown(campo, { key: "Enter" });
    // Mesma palavra com outra grafia não entra de novo.
    fireEvent.change(campo, { target: { value: "energia solar" } });
    fireEvent.click(screen.getByRole("button", { name: /Adicionar/ }));
    fireEvent.change(campo, { target: { value: "Páprica" } });
    fireEvent.click(screen.getByRole("button", { name: /Adicionar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remover Páprica" }));

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(saveProdutos).toHaveBeenCalledWith({
      profileId: "p1",
      categories: ["Alimentação e Bebidas"],
      keywords: ["Energia Solar"],
    });
  });

  it("respeita o limite de palavras-chave e recusa as curtas demais", () => {
    renderWithProviders(<SectorsSection onDone={() => {}} />);
    const campo = screen.getByLabelText(/Palavras-chave/);
    fireEvent.change(campo, { target: { value: "x" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(screen.queryByRole("list", { name: "Palavras-chave escolhidas" })).not.toBeInTheDocument();
    for (const p of ["um", "dois", "tres"]) {
      fireEvent.change(campo, { target: { value: p } });
      fireEvent.keyDown(campo, { key: "Enter" });
    }
    // Limite (3 no teste): o botão trava.
    fireEvent.change(campo, { target: { value: "quatro" } });
    expect(screen.getByRole("button", { name: /Adicionar/ })).toBeDisabled();
  });

  it("respeita o limite de setores de interesse", () => {
    renderWithProviders(<SectorsSection onDone={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Tecnologia" }));
    fireEvent.click(screen.getByRole("button", { name: "Saúde" }));
    // Limite (2 no teste): os não marcados ficam travados; desmarcar libera.
    expect(screen.getByRole("button", { name: "Alimentação e bebidas" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Saúde" }));
    expect(screen.getByRole("button", { name: "Alimentação e bebidas" })).toBeEnabled();
  });

  it("abre com o que a empresa já tinha escolhido", () => {
    state.profile = { id: "p1", industry_id: "tec" };
    state.mine = ["sau"];
    renderWithProviders(<SectorsSection onDone={() => {}} />);
    expect(screen.getByLabelText(/Setor da sua empresa/)).toHaveValue("tec");
    expect(screen.getByRole("button", { name: "Saúde" })).toHaveAttribute("aria-pressed", "true");
  });

  it("abre com os produtos de interesse que a empresa já tinha", () => {
    state.produtos = { categories: ["Consultoria"], keywords: ["páprica"] };
    renderWithProviders(<SectorsSection onDone={() => {}} />);
    expect(screen.getByRole("button", { name: "Categoria Consultoria" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Remover páprica" })).toBeInTheDocument();
  });
});

describe("SectorsPrompt", () => {
  const TITLE = "Com quem sua empresa quer fazer negócio?";

  it("pede setor e interesses a quem ainda não tem", () => {
    renderWithProviders(<SectorsPrompt />, { initialEntries: ["/descobrir"] });
    expect(screen.getByRole("dialog", { name: TITLE })).toBeInTheDocument();
  });

  it("não aparece para quem já tem setor, interesses e produtos de interesse", () => {
    state.profile = { id: "p1", industry_id: "tec" };
    state.mine = ["sau"];
    state.produtos = { categories: ["Consultoria"], keywords: [] };
    renderWithProviders(<SectorsPrompt />, { initialEntries: ["/descobrir"] });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("quem já tem setores vê a novidade dos produtos uma vez só", () => {
    state.profile = { id: "p1", industry_id: "tec" };
    state.mine = ["sau"];
    const { unmount } = renderWithProviders(<SectorsPrompt />, { initialEntries: ["/descobrir"] });
    expect(screen.getByRole("dialog", { name: "Que produtos sua empresa procura?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(PRODUCTS_PROMPT_SEEN_KEY)).toBe("1");
    unmount();
    renderWithProviders(<SectorsPrompt />, { initialEntries: ["/descobrir"] });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("não aparece sem perfil nem no cadastro guiado", () => {
    state.profile = null;
    const { unmount } = renderWithProviders(<SectorsPrompt />, { initialEntries: ["/descobrir"] });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmount();
    state.profile = { id: "p1", industry_id: null };
    renderWithProviders(<SectorsPrompt />, { initialEntries: ["/bem-vindo"] });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Agora não fecha e adia neste aparelho", () => {
    const { unmount } = renderWithProviders(<SectorsPrompt />, { initialEntries: ["/descobrir"] });
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(Number(window.localStorage.getItem(SECTORS_PROMPT_SNOOZE_KEY))).toBeGreaterThan(Date.now());
    unmount();
    renderWithProviders(<SectorsPrompt />, { initialEntries: ["/descobrir"] });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
