import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type Gsap = (typeof import("gsap"))["gsap"];

let pedido: Promise<Gsap> | null = null;

export function carregarGsap(): Promise<Gsap> {
  if (!pedido) pedido = import("gsap").then((m) => m.gsap);
  return pedido;
}

export function semMovimento() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function mesmoValor(a: number, b: number) {
  if (Number.isNaN(a) && Number.isNaN(b)) return true;
  return a === b;
}

export function usePulsoDosCalculos(raiz: RefObject<HTMLElement>, valores: Record<string, number>) {
  const anterior = useRef<Record<string, number> | null>(null);

  useEffect(() => {
    const antes = anterior.current;
    anterior.current = valores;
    if (!antes || !raiz.current || semMovimento()) return;

    const mudaram = Object.keys(valores).filter((id) => !mesmoValor(antes[id], valores[id]));
    if (!mudaram.length) return;

    const procurados = new Set(mudaram);
    const alvos: Element[] = [];
    for (const celula of raiz.current.querySelectorAll<HTMLElement>("[data-calc]")) {
      if (procurados.has(celula.dataset.calc)) alvos.push(celula);
    }
    if (!alvos.length) return;

    let vivo = true;
    carregarGsap().then((gsap) => {
      if (!vivo) return;
      gsap.fromTo(
        alvos,
        { "--df-flash": 1 },
        { "--df-flash": 0, duration: 1.1, ease: "power2.out", overwrite: true },
      );
    });
    return () => {
      vivo = false;
    };
  }, [valores, raiz]);
}

export function realcaConta(raiz: HTMLElement | null, conta: string) {
  if (!raiz || semMovimento()) return;
  const linhas = raiz.querySelectorAll(`[data-conta="${conta}"]`);
  if (!linhas.length) return;
  carregarGsap().then((gsap) => {
    gsap.fromTo(
      linhas,
      { "--df-eco": 1 },
      { "--df-eco": 0, duration: 1.4, ease: "power1.out", overwrite: true },
    );
  });
}

export function useRevelarSecoes(raiz: RefObject<HTMLElement>, pronto: boolean) {
  useLayoutEffect(() => {
    if (!pronto || !raiz.current || semMovimento() || typeof IntersectionObserver !== "function") {
      return;
    }
    const alvos = Array.from(raiz.current.querySelectorAll<HTMLElement>("[data-revelar]"));
    if (!alvos.length) return;

    let vivo = true;
    let observador: IntersectionObserver | null = null;

    carregarGsap().then((gsap) => {
      if (!vivo || !raiz.current) return;
      const pendentes = alvos.filter((alvo) => alvo.getBoundingClientRect().top > 0);
      if (!pendentes.length) return;
      gsap.set(pendentes, { opacity: 0, y: 26 });

      observador = new IntersectionObserver(
        (entradas) => {
          for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            observador?.unobserve(entrada.target);
            gsap.to(entrada.target, { opacity: 1, y: 0, duration: 0.72, ease: "expo.out" });
          }
        },
        { root: raiz.current, rootMargin: "0px 0px -10% 0px", threshold: 0.04 },
      );
      for (const alvo of pendentes) observador.observe(alvo);
    });

    return () => {
      vivo = false;
      observador?.disconnect();
    };
  }, [pronto, raiz]);
}

export function useAurora(ref: RefObject<HTMLElement>, pronto: boolean) {
  useEffect(() => {
    if (!pronto || !ref.current || semMovimento()) return;
    const manchas = ref.current.querySelectorAll<HTMLElement>("[data-mancha]");
    if (!manchas.length) return;

    let vivo = true;
    let linha: { kill: () => void } | null = null;

    carregarGsap().then((gsap) => {
      if (!vivo) return;
      const tl = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: "sine.inOut" } });
      tl.to(manchas[0], { xPercent: 14, yPercent: -10, scale: 1.16, duration: 11 }, 0);
      if (manchas[1]) tl.to(manchas[1], { xPercent: -12, yPercent: 9, scale: 0.88, duration: 13 }, 0);
      if (manchas[2]) tl.to(manchas[2], { xPercent: 8, yPercent: 12, scale: 1.1, duration: 9 }, 0);
      linha = tl;
    });

    return () => {
      vivo = false;
      linha?.kill();
    };
  }, [pronto, ref]);
}

export function useEntradaDasLinhas(ref: RefObject<HTMLElement>, gatilho: string) {
  useEffect(() => {
    if (!ref.current || semMovimento()) return;
    const linhas = ref.current.querySelectorAll("[data-lancamento]");
    if (!linhas.length) return;

    let vivo = true;
    carregarGsap().then((gsap) => {
      if (!vivo) return;
      gsap.fromTo(
        linhas,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.34, ease: "power2.out", stagger: 0.012, overwrite: true },
      );
    });

    return () => {
      vivo = false;
    };
  }, [gatilho, ref]);
}

export function useAlturaDoPalco(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const alvo = ref.current;
    if (!alvo) return;
    const medir = () => alvo.style.setProperty("--df-altura", `${alvo.clientHeight}px`);
    medir();
    if (typeof ResizeObserver !== "function") return;
    const observador = new ResizeObserver(medir);
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [ref]);
}
