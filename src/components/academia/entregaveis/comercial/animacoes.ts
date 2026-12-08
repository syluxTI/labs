import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type Gsap = (typeof import("gsap"))["gsap"];
type Anime = typeof import("animejs");

let pedidoGsap: Promise<Gsap> | null = null;
let pedidoAnime: Promise<Anime> | null = null;

export function carregarGsap(): Promise<Gsap> {
  if (!pedidoGsap) pedidoGsap = import("gsap").then((m) => m.gsap);
  return pedidoGsap;
}

export function carregarAnime(): Promise<Anime> {
  if (!pedidoAnime) pedidoAnime = import("animejs");
  return pedidoAnime;
}

export function semMovimento() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
      gsap.set(pendentes, { opacity: 0, y: 28 });

      observador = new IntersectionObserver(
        (entradas) => {
          for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            observador?.unobserve(entrada.target);
            gsap.to(entrada.target, { opacity: 1, y: 0, duration: 0.8, ease: "expo.out" });
          }
        },
        { root: raiz.current, rootMargin: "0px 0px -8% 0px", threshold: 0.04 },
      );
      for (const alvo of pendentes) observador.observe(alvo);
    });

    return () => {
      vivo = false;
      observador?.disconnect();
    };
  }, [pronto, raiz]);
}

export function usePulsoDosCalculos(raiz: RefObject<HTMLElement>, valores: Record<string, number>) {
  const anterior = useRef<Record<string, number> | null>(null);

  useEffect(() => {
    const antes = anterior.current;
    anterior.current = valores;
    if (!antes || !raiz.current || semMovimento()) return;

    const mudaram = new Set(
      Object.keys(valores).filter((id) => antes[id] !== undefined && antes[id] !== valores[id]),
    );
    if (!mudaram.size) return;

    const alvos: Element[] = [];
    for (const celula of raiz.current.querySelectorAll<HTMLElement>("[data-calc]")) {
      if (mudaram.has(celula.dataset.calc)) alvos.push(celula);
    }
    if (!alvos.length) return;

    let vivo = true;
    carregarGsap().then((gsap) => {
      if (!vivo) return;
      gsap.fromTo(
        alvos,
        { "--cx-flash": 1 },
        { "--cx-flash": 0, duration: 1.2, ease: "power2.out", overwrite: true },
      );
    });
    return () => {
      vivo = false;
    };
  }, [valores, raiz]);
}

export function useEntradaDasLinhas(ref: RefObject<HTMLElement>, gatilho: string) {
  useEffect(() => {
    if (!ref.current || semMovimento()) return;
    const linhas = ref.current.querySelectorAll("[data-linha]");
    if (!linhas.length) return;

    let vivo = true;
    carregarAnime().then(({ animate, stagger }) => {
      if (!vivo) return;
      animate(linhas, {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: 520,
        ease: "outExpo",
        delay: stagger(14),
      });
    });

    return () => {
      vivo = false;
    };
  }, [gatilho, ref]);
}

export function useContagem(valor: number, formata: (v: number) => string) {
  const ref = useRef<HTMLSpanElement>(null);
  const anterior = useRef<number | null>(null);

  useEffect(() => {
    const alvo = ref.current;
    if (!alvo) return;
    const antes = anterior.current;
    anterior.current = valor;

    if (antes === null || antes === valor || semMovimento() || !Number.isFinite(valor)) {
      alvo.textContent = formata(valor);
      return;
    }

    let vivo = true;
    const corrente = { v: antes };
    carregarAnime().then(({ animate }) => {
      if (!vivo) {
        alvo.textContent = formata(valor);
        return;
      }
      animate(corrente, {
        v: valor,
        duration: 760,
        ease: "outExpo",
        onUpdate: () => {
          if (ref.current) ref.current.textContent = formata(corrente.v);
        },
        onComplete: () => {
          if (ref.current) ref.current.textContent = formata(valor);
        },
      });
    });

    return () => {
      vivo = false;
    };
  }, [valor, formata]);

  return ref;
}

