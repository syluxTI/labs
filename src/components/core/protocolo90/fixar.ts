import { useEffect, useRef, useState, type CSSProperties } from "react";

interface Caixa {
  left: number;
  width: number;
  altura: number;
}

function usarMedida(topo: number | null) {
  const ancora = useRef<HTMLDivElement>(null);
  const [caixa, setCaixa] = useState<Caixa | null>(null);

  useEffect(() => {
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      const no = ancora.current;
      if (!no) return;
      const r = no.getBoundingClientRect();
      const filho = no.firstElementChild as HTMLElement | null;
      const altura = filho?.offsetHeight ?? 0;
      const fixar = topo == null ? r.width > 0 && altura > 0 : r.top < topo && r.width > 0 && altura > 0;
      if (fixar) {
        setCaixa((a) => (a && a.left === r.left && a.width === r.width && a.altura === altura ? a : { left: r.left, width: r.width, altura }));
      } else {
        setCaixa((a) => (a == null ? a : null));
      }
    };
    const agendar = () => {
      if (!quadro) quadro = requestAnimationFrame(medir);
    };
    medir();
    document.addEventListener("scroll", agendar, { capture: true, passive: true });
    window.addEventListener("resize", agendar);
    const observador = new ResizeObserver(agendar);
    if (ancora.current) observador.observe(ancora.current);
    return () => {
      document.removeEventListener("scroll", agendar, true);
      window.removeEventListener("resize", agendar);
      observador.disconnect();
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [topo]);

  return { ancora, caixa };
}

export function useFixaNoTopo(topo: number) {
  const { ancora, caixa } = usarMedida(topo);
  const estilo: CSSProperties | undefined = caixa
    ? { position: "fixed", top: topo, left: caixa.left, width: caixa.width }
    : undefined;
  return { ancora, estilo, reserva: caixa?.altura };
}

export function useFixaEmbaixo() {
  const { ancora, caixa } = usarMedida(null);
  const estilo: CSSProperties | undefined = caixa
    ? { position: "fixed", bottom: 0, left: caixa.left, width: caixa.width }
    : undefined;
  return { ancora, estilo, reserva: caixa?.altura };
}
