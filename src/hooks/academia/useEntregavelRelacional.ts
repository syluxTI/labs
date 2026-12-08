import { useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ENTREGAVEIS_KEY, entregaveisRpc, rpcsDoEntregavel } from "./entregaveisDb";

export interface PonteRelacional {
  disponivel: boolean;
  ler: () => Promise<unknown>;
  salvar: (estado: unknown) => Promise<void>;
}

export function useEntregavelRelacional(entregavelId: string): PonteRelacional {
  const qc = useQueryClient();
  const rpcs = rpcsDoEntregavel(entregavelId);
  const emVoo = useRef<Promise<void> | null>(null);

  const ler = useCallback(async () => {
    if (!rpcs) throw new Error("Entregável sem armazenamento relacional");
    const { data, error } = await entregaveisRpc(rpcs.ler);
    if (error) throw new Error(error.message);
    return data ?? null;
  }, [rpcs]);

  const salvar = useCallback(
    async (estado: unknown) => {
      if (!rpcs) throw new Error("Entregável sem armazenamento relacional");
      const anterior = emVoo.current;
      const atual = (async () => {
        if (anterior) {
          await anterior.catch(() => undefined);
        }
        const { error } = await entregaveisRpc(rpcs.salvar, { p: estado });
        if (error) throw new Error(error.message);
        qc.invalidateQueries({ queryKey: [ENTREGAVEIS_KEY, entregavelId] });
      })();
      emVoo.current = atual.catch(() => undefined) as Promise<void>;
      await atual;
    },
    [entregavelId, qc, rpcs],
  );

  return { disponivel: Boolean(rpcs), ler, salvar };
}
