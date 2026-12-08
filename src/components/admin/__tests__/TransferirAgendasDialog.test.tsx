import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderWithProviders } from "@/test/utils";

/**
 * Transferir agendas: prévia com o conflito de cada reunião, execução com os
 * ids da prévia e tirar do rodízio — no CORE só quando não sobrou reunião
 * futura com a pessoa (desativar esconderia as que ficaram).
 */

const { state } = vi.hoisted(() => ({
  state: {
    previa: [] as unknown[],
    execucao: null as unknown,
    chamadas: [] as Array<Record<string, unknown>>,
    updates: [] as Array<Record<string, unknown>>,
  },
}));

vi.mock("@/integrations/supabase/invoke", () => ({
  invokeEdgeFunction: vi.fn(async (_name: string, body: Record<string, unknown>) => {
    state.chamadas.push(body);
    return body.dry_run
      ? { data: { success: true, reunioes: state.previa }, error: null }
      : { data: state.execucao, error: null };
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      update: (payload: Record<string, unknown>) => ({
        eq: () => {
          state.updates.push(payload);
          return Promise.resolve({ error: null });
        },
      }),
    }),
  },
}));

// Destinos: consultores, CS e admins — a conta da gestão é admin e tem nome
// de perfil que não a identifica, por isso a opção mostra o e-mail.
vi.mock("@/hooks/useTransferirAgendas", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useTransferirAgendas")>()),
  useDestinosTransferencia: () => ({
    data: [
      { id: "consultoria", full_name: "Daniel Juswiak", email: "consultoria@brl.com.br", papel: "admin" },
      { id: "marcia", full_name: "Marcia Barreira", email: "marcia@brl.com.br", papel: "consultant" },
      { id: "rafael", full_name: "Rafael Pereira", email: "rafael@brl.com.br", papel: "consultant" },
    ],
  }),
}));

// Radix Select não abre no jsdom; um <select> nativo testa a mesma escolha.
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }: { value?: string; onValueChange: (v: string) => void; children: ReactNode }) => (
    <select aria-label="Para quem" value={value ?? ""} onChange={(e) => onValueChange(e.target.value)}>
      <option value="" />
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}));

import { TransferirAgendasDialog } from "../TransferirAgendasDialog";

const vanguard = {
  produto: "vanguard", id: "s1", data: "2026-10-22", inicio: "10:00:00", fim: "11:00:00",
  titulo: "Devolutiva", empresa: "Empresa A", conflito: null,
};
const core = {
  produto: "core", id: "m1", data: "2026-10-23", inicio: "14:00:00", fim: "15:00:00",
  titulo: "Reunião quinzenal", empresa: "Empresa B",
  conflito: "já tem reunião do CORE das 14:00 às 15:00",
};
const academia = {
  produto: "academia", id: "a1", data: "2026-11-26", inicio: "09:30:00", fim: "10:30:00",
  titulo: "Devolutiva do diagnóstico — MY SHOP", empresa: "MY SHOP", conflito: null,
};

function abrir() {
  renderWithProviders(
    <TransferirAgendasDialog open onOpenChange={() => {}} from={{ id: "rafael", name: "Rafael Pereira" }} />,
  );
  fireEvent.change(screen.getByLabelText("Para quem"), { target: { value: "marcia" } });
}

describe("TransferirAgendasDialog", () => {
  beforeEach(() => {
    state.previa = [vanguard, core];
    state.chamadas = [];
    state.updates = [];
  });

  it("oferece consultores e admins com o e-mail, menos a própria pessoa", () => {
    renderWithProviders(
      <TransferirAgendasDialog open onOpenChange={() => {}} from={{ id: "rafael", name: "Rafael Pereira" }} />,
    );
    const opcoes = [...(screen.getByLabelText("Para quem") as HTMLSelectElement).options]
      .map((o) => o.text)
      .filter(Boolean);
    expect(opcoes).toEqual([
      "Daniel Juswiak · consultoria@brl.com.br (admin)",
      "Marcia Barreira · marcia@brl.com.br",
    ]);
  });

  it("transfere para a conta admin da gestão", async () => {
    state.previa = [vanguard];
    state.execucao = {
      success: true,
      resumo: { transferidas: 1, mantidas: 0, erros: 0 },
      reunioes: [{ ...vanguard, status: "transferida" }],
    };
    renderWithProviders(
      <TransferirAgendasDialog open onOpenChange={() => {}} from={{ id: "rafael", name: "Rafael Pereira" }} />,
    );
    fireEvent.change(screen.getByLabelText("Para quem"), { target: { value: "consultoria" } });
    fireEvent.click(await screen.findByRole("button", { name: "Transferir 1 reunião(ões)" }));
    await waitFor(() =>
      expect(state.chamadas[1]).toEqual({
        from_user_id: "rafael",
        to_user_id: "consultoria",
        dry_run: false,
        ids: ["s1"],
      }),
    );
  });

  it("lista a reunião da Academia com a etiqueta do produto e a inclui na execução", async () => {
    state.previa = [academia];
    state.execucao = {
      success: true,
      resumo: { transferidas: 1, mantidas: 0, erros: 0 },
      reunioes: [{ ...academia, status: "transferida" }],
    };
    abrir();
    expect(await screen.findByText("Academia")).toBeInTheDocument();
    expect(screen.getByText(/Devolutiva do diagnóstico — MY SHOP/)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Transferir 1 reunião(ões)" }));
    await waitFor(() =>
      expect(state.chamadas[1]).toEqual({
        from_user_id: "rafael",
        to_user_id: "marcia",
        dry_run: false,
        ids: ["a1"],
      }),
    );
  });

  it("prévia mostra quantas passam e por que a com conflito fica", async () => {
    abrir();
    expect(await screen.findByText(/passam para/)).toHaveTextContent(
      "1 de 2 reunião(ões) passam para Marcia Barreira. 1 conflita(m) com a agenda de Marcia Barreira",
    );
    expect(screen.getByText(/Fica com Rafael Pereira: já tem reunião do CORE das 14:00 às 15:00/)).toBeInTheDocument();
    expect(state.chamadas[0]).toEqual({ from_user_id: "rafael", to_user_id: "marcia", dry_run: true });
  });

  it("executa com os ids da prévia; sobrou reunião no CORE → sai só do rodízio do Vanguard", async () => {
    state.execucao = {
      success: true,
      resumo: { transferidas: 1, mantidas: 1, erros: 0 },
      reunioes: [{ ...vanguard, status: "transferida" }, { ...core, status: "mantida" }],
    };
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Transferir 1 reunião(ões)" }));

    expect(await screen.findByText(/1 transferida\(s\) · 1 ficaram por conflito/)).toBeInTheDocument();
    expect(state.chamadas[1]).toEqual({
      from_user_id: "rafael",
      to_user_id: "marcia",
      dry_run: false,
      ids: ["s1", "m1"],
    });
    expect(state.updates).toEqual([{ is_active: false }]);
    expect(screen.getByText(/No CORE continua ativo\(a\) até as reuniões que ficaram serem resolvidas/)).toBeInTheDocument();
  });

  it("tudo transferido → sai do rodízio do Vanguard e do CORE", async () => {
    state.previa = [vanguard];
    state.execucao = {
      success: true,
      resumo: { transferidas: 1, mantidas: 0, erros: 0 },
      reunioes: [{ ...vanguard, status: "transferida" }],
    };
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Transferir 1 reunião(ões)" }));
    await waitFor(() => expect(state.updates).toEqual([{ is_active: false, is_active_core: false }]));
  });

  it("sem marcar 'tirar do rodízio', não mexe no perfil", async () => {
    state.previa = [vanguard];
    state.execucao = {
      success: true,
      resumo: { transferidas: 1, mantidas: 0, erros: 0 },
      reunioes: [{ ...vanguard, status: "transferida" }],
    };
    abrir();
    fireEvent.click(screen.getByLabelText(/Tirar Rafael Pereira do rodízio/));
    fireEvent.click(await screen.findByRole("button", { name: "Transferir 1 reunião(ões)" }));
    expect(await screen.findByText(/1 transferida\(s\)/)).toBeInTheDocument();
    expect(state.updates).toEqual([]);
  });
});
