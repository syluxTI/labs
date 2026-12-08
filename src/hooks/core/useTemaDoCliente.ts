/**
 * Estado do tema da visão do cliente. O `CoreLayout` cria o controle com
 * `useTemaPersistido` (aplica as classes no shell e no `<html>`) e o expõe
 * pelo `TemaDoClienteContext`; o seletor da barra lateral lê de lá.
 *
 * Fora da visão do cliente não há provider: `useTemaDoCliente()` devolve
 * null e o seletor nem aparece.
 */
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  salvarTema,
  temaInicial,
  type TemaDoCliente,
} from "@/lib/core/tema-do-cliente";

export interface ControleDoTema {
  tema: TemaDoCliente;
  setTema: (tema: TemaDoCliente) => void;
}

export const TemaDoClienteContext = createContext<ControleDoTema | null>(null);

export function useTemaPersistido(): ControleDoTema {
  const [tema, setEstado] = useState<TemaDoCliente>(() => temaInicial());
  const setTema = useCallback((novo: TemaDoCliente) => {
    setEstado(novo);
    salvarTema(novo);
  }, []);
  return useMemo(() => ({ tema, setTema }), [tema, setTema]);
}

export function useTemaDoCliente(): ControleDoTema | null {
  return useContext(TemaDoClienteContext);
}
