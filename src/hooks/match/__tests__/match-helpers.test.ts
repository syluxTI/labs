import { describe, expect, it, vi } from "vitest";
import { IN_CHUNK_SIZE, selectInChunks } from "../match-helpers";

// Listas grandes num `.in()` estouram o limite de URL do gateway (414), e o
// Descobrir/catálogo ficavam vazios. A busca é quebrada em lotes.

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

describe("selectInChunks", () => {
  it("quebra em lotes de IN_CHUNK_SIZE e junta as linhas na ordem dos lotes", async () => {
    const query = vi.fn(async (chunk: string[]) => ({ data: chunk.map((id) => ({ id })), error: null }));
    const all = ids(IN_CHUNK_SIZE * 2 + 7);

    const rows = await selectInChunks(all, query);

    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls.map(([c]) => c.length)).toEqual([IN_CHUNK_SIZE, IN_CHUNK_SIZE, 7]);
    expect(rows.map((r) => r.id)).toEqual(all);
  });

  it("lista vazia não consulta nada", async () => {
    const query = vi.fn();
    expect(await selectInChunks([], query)).toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it("erro em qualquer lote é propagado", async () => {
    const boom = new Error("falhou");
    const query = vi.fn(async (chunk: string[]) =>
      chunk[0] === `id-${IN_CHUNK_SIZE}` ? { data: null, error: boom } : { data: [], error: null },
    );
    await expect(selectInChunks(ids(IN_CHUNK_SIZE + 1), query)).rejects.toBe(boom);
  });
});
