import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface Retangulo {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface AreaPrincipalContexto {
  registrar: (elemento: HTMLElement | null) => void;
  elemento: HTMLElement | null;
}

const Contexto = createContext<AreaPrincipalContexto | null>(null);

export function AreaPrincipalProvider({ children }: { children: ReactNode }) {
  const [elemento, setElemento] = useState<HTMLElement | null>(null);
  const registrar = useCallback((alvo: HTMLElement | null) => setElemento(alvo), []);

  return (
    <Contexto.Provider value={{ registrar, elemento }}>{children}</Contexto.Provider>
  );
}

export function useRegistrarAreaPrincipal() {
  return useContext(Contexto)?.registrar ?? (() => {});
}

export function useAreaPrincipal() {
  return useContext(Contexto)?.elemento ?? null;
}

export function medir(elemento: HTMLElement | null): Retangulo | null {
  if (!elemento) return null;
  const caixa = elemento.getBoundingClientRect();
  if (caixa.width === 0 || caixa.height === 0) return null;
  return { top: caixa.top, left: caixa.left, width: caixa.width, height: caixa.height };
}

export function useRetanguloDaArea(): Retangulo | null {
  const elemento = useAreaPrincipal();
  const [retangulo, setRetangulo] = useState<Retangulo | null>(() => medir(elemento));

  useEffect(() => {
    if (!elemento) {
      setRetangulo(null);
      return;
    }

    const atualizar = () =>
      setRetangulo((anterior) => {
        const novo = medir(elemento);
        if (!novo || !anterior) return novo;
        const igual =
          novo.top === anterior.top &&
          novo.left === anterior.left &&
          novo.width === anterior.width &&
          novo.height === anterior.height;
        return igual ? anterior : novo;
      });
    atualizar();

    const observador = new ResizeObserver(atualizar);
    observador.observe(elemento);
    window.addEventListener("resize", atualizar);
    window.addEventListener("scroll", atualizar, true);

    return () => {
      observador.disconnect();
      window.removeEventListener("resize", atualizar);
      window.removeEventListener("scroll", atualizar, true);
    };
  }, [elemento]);

  return retangulo;
}
