import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AbaDaBarra<T extends string> {
  id: T;
  rotulo: string;
  ferramenta?: boolean;
}

export function BarraDeAbas<T extends string>({
  abas,
  ativa,
  onMudar,
  rotulo,
  className,
  style,
}: {
  abas: Array<AbaDaBarra<T>>;
  ativa: T;
  onMudar: (id: T) => void;
  rotulo: string;
  className?: string;
  style?: CSSProperties;
}) {
  const trilho = useRef<HTMLDivElement>(null);
  const [sobra, setSobra] = useState({ esquerda: false, direita: false });

  const medir = useCallback(() => {
    const el = trilho.current;
    if (!el) return;
    const esquerda = el.scrollLeft > 2;
    const direita = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setSobra((s) => (s.esquerda === esquerda && s.direita === direita ? s : { esquerda, direita }));
  }, []);

  useEffect(() => {
    medir();
    const el = trilho.current;
    if (!el) return;
    el.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => {
      el.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
      observador.disconnect();
    };
  }, [medir]);

  useEffect(() => {
    const el = trilho.current;
    const alvo = el?.querySelector<HTMLElement>(`[role="tab"][data-aba="${ativa}"]`);
    if (!el || !alvo || el.clientWidth === 0 || el.scrollWidth <= el.clientWidth) return;
    const inicio = alvo.offsetLeft - 40;
    const fim = alvo.offsetLeft + alvo.offsetWidth + 40;
    if (inicio < el.scrollLeft) el.scrollTo({ left: Math.max(0, inicio), behavior: "smooth" });
    else if (fim > el.scrollLeft + el.clientWidth) el.scrollTo({ left: fim - el.clientWidth, behavior: "smooth" });
  }, [ativa]);

  function rolar(sentido: -1 | 1) {
    const el = trilho.current;
    if (!el) return;
    el.scrollBy({ left: sentido * Math.max(160, el.clientWidth * 0.6), behavior: "smooth" });
  }

  const seta = "absolute top-0 z-10 flex h-full w-9 items-center justify-center text-muted-foreground transition-opacity hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <nav aria-label={rotulo} className={cn("relative border-b border-border bg-background/95 backdrop-blur", className)} style={style}>
      <button
        type="button"
        aria-label="Abas anteriores"
        onClick={() => rolar(-1)}
        aria-hidden={!sobra.esquerda}
        tabIndex={sobra.esquerda ? 0 : -1}
        className={cn(seta, sobra.esquerda ? "opacity-100" : "pointer-events-none opacity-0", "left-0 bg-gradient-to-r from-background via-background/95 to-transparent")}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </button>
      <div ref={trilho} role="tablist" className="flex gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {abas.map((a, i) => {
          const estaAtiva = ativa === a.id;
          const separador = a.ferramenta && !abas[i - 1]?.ferramenta;
          return (
            <span key={a.id} className="flex shrink-0 items-stretch">
              {separador ? <span aria-hidden className="mx-1.5 my-2.5 w-px bg-border" /> : null}
              <button
                type="button"
                role="tab"
                data-aba={a.id}
                aria-selected={estaAtiva}
                onClick={() => onMudar(a.id)}
                className={cn(
                  "whitespace-nowrap border-b-[3px] px-3 pb-2.5 pt-3 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  estaAtiva ? "border-core-brand text-core-brand-ink" : "border-transparent hover:text-foreground",
                  !estaAtiva && (a.ferramenta ? "text-foreground" : "text-muted-foreground"),
                )}
              >
                {a.rotulo}
              </button>
            </span>
          );
        })}
      </div>
      <button
        type="button"
        aria-label="Próximas abas"
        onClick={() => rolar(1)}
        aria-hidden={!sobra.direita}
        tabIndex={sobra.direita ? 0 : -1}
        className={cn(seta, sobra.direita ? "opacity-100" : "pointer-events-none opacity-0", "right-0 bg-gradient-to-l from-background via-background/95 to-transparent")}
      >
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </nav>
  );
}
