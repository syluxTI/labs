import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/**
 * Inbox do Vanguard: o chat é da equipe. "Todas"/"Não lidas" mostram a
 * conversa de qualquer empresa (a RPC vanguard_chat_inbox devolve uma linha
 * por empresa); o "Inbox" fica com a carteira + onde fui marcado no chat.
 */

const LINHAS = [
  {
    company_id: "minha",
    company_name: "Assisemcasa",
    company_logo: null,
    chat_recipient_user_id: "u-joao",
    last_content: "fiz o pilar 1 e não salvou",
    last_attachment_path: null,
    last_attachment_type: null,
    last_sender_type: "client",
    last_created_at: "2026-10-29T11:33:00Z",
    unread_count: 1,
  },
  {
    company_id: "outra",
    company_name: "Termax",
    company_logo: null,
    chat_recipient_user_id: null,
    last_content: null,
    last_attachment_path: "x/audio.webm",
    last_attachment_type: "audio/webm",
    last_sender_type: "client",
    last_created_at: "2026-10-30T09:00:00Z",
    unread_count: 2,
  },
  {
    company_id: "lida",
    company_name: "Sarkis",
    company_logo: null,
    chat_recipient_user_id: null,
    last_content: "Bom dia!",
    last_attachment_path: null,
    last_attachment_type: null,
    last_sender_type: "staff",
    last_created_at: "2026-10-20T10:00:00Z",
    unread_count: 0,
  },
];

function query(rows: unknown[]) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "not", "in", "order"]) q[m] = () => q;
  q.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(res);
  return q;
}

const rpc = vi.fn(async () => ({ data: LINHAS, error: null }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...(args as [])),
    from: (table: string) =>
      query(table === "company_team_members" ? [{ company_id: "minha" }] : []),
  },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ user: { id: "u-anderson" } }),
}));

import { useInboxConversations, type InboxFilter } from "../useInboxConversations";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

async function abrir(filter: InboxFilter) {
  const hook = renderHook(() => useInboxConversations(filter, ""), { wrapper });
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  await waitFor(() => expect(hook.result.current.filterCounts.mine).toBe(1));
  return hook.result.current;
}

describe("useInboxConversations (Vanguard)", () => {
  it('"Todas" traz a conversa de qualquer empresa, da mais recente para a mais antiga', async () => {
    const r = await abrir("all");
    expect(rpc).toHaveBeenCalledWith("vanguard_chat_inbox");
    expect(r.conversations.map((c) => c.company_name)).toEqual(["Termax", "Assisemcasa", "Sarkis"]);
    expect(r.conversations[0].last_message).toBe("[Audio]");
  });

  it('"Inbox" fica com a minha carteira; o badge de "Todas" conta a equipe toda', async () => {
    const r = await abrir("mine");
    expect(r.conversations.map((c) => c.company_id)).toEqual(["minha"]);
    expect(r.filterCounts).toMatchObject({ mine: 1, all: 2, unread: 2, concluded: 0 });
  });

  it('"Não lidas" mostra as de qualquer empresa com mensagem do cliente sem resposta', async () => {
    const r = await abrir("unread");
    expect(r.conversations.map((c) => c.company_id)).toEqual(["outra", "minha"]);
  });
});
