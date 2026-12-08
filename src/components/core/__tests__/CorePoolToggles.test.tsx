import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

// Mock encadeado do coreClient: from().select().eq().maybeSingle() devolve a
// linha de roster configurada por tabela; from().upsert() registra a escrita.
const { state } = vi.hoisted(() => ({
  state: {
    rows: {} as Record<string, { active: boolean } | null>,
    upserts: [] as Array<{ table: string; payload: unknown }>,
  },
}));

vi.mock("@/integrations/supabase/core-client", () => ({
  coreClient: {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({ data: state.rows[table] ?? null, error: null }),
        }),
      }),
      upsert: (payload: unknown) => {
        state.upserts.push({ table, payload });
        return Promise.resolve({ error: null });
      },
    }),
  },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { CorePoolToggles } from "../CorePoolToggles";

const STAFF_ID = "283c9d56-5176-42c6-9b81-30fd3bb40c32";

describe("CorePoolToggles", () => {
  beforeEach(() => {
    state.rows = {};
    state.upserts = [];
  });

  it("não renderiza nada sem is_active_core", () => {
    // Sem ativação no CORE nenhuma RPC de disponibilidade considera a pessoa,
    // então um switch aqui prometeria um efeito que não existe.
    const { container } = renderWithProviders(
      <CorePoolToggles staffId={STAFF_ID} isActiveCore={false} googleCalendarConnected />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("mostra as duas listas como independentes", async () => {
    state.rows = { cs_pool: { active: true }, diagnostico_pool: { active: false } };

    renderWithProviders(
      <CorePoolToggles staffId={STAFF_ID} isActiveCore googleCalendarConnected />,
    );

    const dono = await screen.findByRole("switch", { name: /Entrevista do dono/i });
    const diagnostico = await screen.findByRole("switch", {
      name: /Apresentação do Diagnóstico/i,
    });
    await waitFor(() => expect(dono).toBeChecked());
    expect(diagnostico).not.toBeChecked();
  });

  it("escreve na tabela da própria lista, sem tocar na outra", async () => {
    state.rows = { cs_pool: { active: true }, diagnostico_pool: { active: false } };

    renderWithProviders(
      <CorePoolToggles staffId={STAFF_ID} isActiveCore googleCalendarConnected />,
    );

    const diagnostico = await screen.findByRole("switch", {
      name: /Apresentação do Diagnóstico/i,
    });
    await waitFor(() => expect(diagnostico).not.toBeDisabled());
    fireEvent.click(diagnostico);

    await waitFor(() => expect(state.upserts).toHaveLength(1));
    expect(state.upserts[0]).toEqual({
      table: "diagnostico_pool",
      payload: { user_id: STAFF_ID, active: true },
    });
  });

  it("avisa quando o Google Calendar não está conectado", async () => {
    // A lista ligada sem Calendar oferece ZERO horário, e "nenhum horário" é
    // indistinguível de "agenda cheia" na tela do cliente — por isso o aviso.
    renderWithProviders(
      <CorePoolToggles staffId={STAFF_ID} isActiveCore googleCalendarConnected={false} />,
    );
    expect(
      await screen.findByText(/não oferece nenhum horário mesmo com as listas ligadas/i),
    ).toBeInTheDocument();
  });

  it("diz que entrevista de líder não é lista", async () => {
    renderWithProviders(
      <CorePoolToggles staffId={STAFF_ID} isActiveCore googleCalendarConnected />,
    );
    expect(await screen.findByText(/Entrevista de líder/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Entrevista de líder/i }),
    ).not.toBeInTheDocument();
  });
});
