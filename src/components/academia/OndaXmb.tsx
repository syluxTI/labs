import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  FITAS,
  SEM_EMPURRAO,
  alturaDaFita,
  avancarEmpurrao,
  deveAnimar,
  empurrao,
  tempoReduzido,
  type Empurrao,
  type Fita,
} from "@/lib/academia/onda-xmb";

/**
 * A onda do XMB, no rodapé do cartão da disciplina.
 *
 * Canvas e não SVG: são seis fitas translúcidas se sobrepondo, e o brilho
 * leitoso vem de compor uma sobre a outra (`lighter`). Em SVG isso seria
 * dezenas de nós recalculados por quadro, com a composição por conta do
 * navegador.
 *
 * ⚠️ ESTE É O PRIMEIRO LAÇO CONTÍNUO DE `requestAnimationFrame` DO
 * REPOSITÓRIO — antes dele, `cancelAnimationFrame` não aparecia em lugar
 * nenhum de `src/`. Então o ciclo de vida aqui é o padrão que os próximos vão
 * copiar, e ele para em quatro situações: componente desmontado, cartão fora
 * da tela, aba escondida e `prefers-reduced-motion`. Um laço que continua
 * quando ninguém está vendo não aparece na tela; aparece na bateria.
 */

/**
 * Quantos pontos por fita.
 *
 * Subiu de 90 para 140 com a diagonal: a fita agora atravessa a faixa inteira
 * na vertical, e com poucos pontos a linha inclinada aparece facetada.
 */
const PONTOS = 140;

/**
 * Até onde ACIMA da faixa o cursor ainda é sentido, em px.
 *
 * A faixa tem 48px e fica no rodapé da banda; sem esta janela o efeito só
 * existiria com o ponteiro exatamente sobre ela, o que é pontaria demais para
 * uma reação de passagem. Acima disso mora o título, e ali a força já é zero.
 */
const ALCANCE_VERTICAL = 40;

export function OndaXmb({
  /** `false` desenha um quadro só e para — para os cartões que não são o atual. */
  animar = true,
  className,
}: {
  animar?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visivelRef = useRef(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // O jsdom não tem canvas de verdade: `getContext` devolve `null`. Sem esta
    // guarda, qualquer teste que renderize a trilha quebraria aqui.
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const semMovimento =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let quadro = 0;
    let vivo = true;
    let inicio: number | null = null;
    let anterior: number | null = null;

    // O ponteiro em coordenada de TELA. A conversão para coordenada do canvas
    // acontece uma vez por quadro, não por evento: `pointermove` dispara a
    // ~120Hz, e um `getBoundingClientRect()` a cada um força layout.
    let ponteiro: { x: number; y: number } | null = null;
    // Guarda ONDE o empurrão está, não só a força: sem o `x`, o desenho perde
    // a referência no quadro em que o cursor sai e a onda volta de um golpe.
    let recuo: Empurrao = SEM_EMPURRAO;

    const dimensionar = () => {
      // `devicePixelRatio` senão a fita fica serrilhada em tela retina. O teto
      // de 2 evita pintar 9x a área num monitor 3x sem ganho visível.
      const escala = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = canvas.getBoundingClientRect();
      if (width === 0 || height === 0) return false;
      canvas.width = Math.round(width * escala);
      canvas.height = Math.round(height * escala);
      return true;
    };

    const desenharFita = (
      fita: Fita,
      t: number,
      L: number,
      A: number,
      empurraoAtual: Empurrao,
    ) => {
      const espessura = fita.espessura * A;
      const alturaEm = (x: number) =>
        alturaDaFita(x, t, fita, empurrao(x, empurraoAtual.x, empurraoAtual.forca)) * A;

      ctx.beginPath();
      for (let i = 0; i <= PONTOS; i++) {
        const x = i / PONTOS;
        const y = alturaEm(x);
        if (i === 0) ctx.moveTo(x * L, y);
        else ctx.lineTo(x * L, y);
      }
      // Volta pelo lado de baixo, fechando a fita numa forma preenchível.
      for (let i = PONTOS; i >= 0; i--) {
        const x = i / PONTOS;
        ctx.lineTo(x * L, alturaEm(x) + espessura);
      }
      ctx.closePath();

      // Degradê ao longo da LARGURA, e não da altura.
      //
      // Antes ele ia do topo à base da faixa, o que fazia sentido com fitas
      // horizontais e grossas: as de cima saíam opacas e as de baixo quase
      // sumiam. Com a diagonal cada fita cruza a faixa inteira na vertical, e
      // esse degradê apagaria justamente a metade final dela. Na horizontal, o
      // véu acompanha o traçado: entra suave, ganha corpo, sai suave.
      const grad = ctx.createLinearGradient(0, 0, L, 0);
      grad.addColorStop(0, `rgba(255,255,255,${fita.opacidade * 0.25})`);
      grad.addColorStop(0.5, `rgba(255,255,255,${fita.opacidade})`);
      grad.addColorStop(1, `rgba(255,255,255,${fita.opacidade * 0.25})`);
      ctx.fillStyle = grad;
      ctx.fill();
    };

    /**
     * Onde o cursor está, em fração da largura, e com que força.
     *
     * Devolve `null` quando ele está longe. A força cai com a distância
     * VERTICAL: dentro da faixa é cheia, subindo em direção ao título vai a
     * zero — assim o efeito é da onda, não da banda inteira.
     */
    const cursorDoQuadro = (): number | null => {
      if (!ponteiro) return null;
      const r = canvas.getBoundingClientRect();
      if (r.width === 0) return null;

      const dentroX = ponteiro.x >= r.left && ponteiro.x <= r.right;
      if (!dentroX) return null;

      const acima = r.top - ponteiro.y;
      const abaixo = ponteiro.y - r.bottom;
      const distancia = Math.max(acima, abaixo, 0);
      if (distancia > ALCANCE_VERTICAL) return null;

      return (ponteiro.x - r.left) / r.width;
    };

    const pintar = (t: number, empurraoAtual: Empurrao) => {
      const L = canvas.width;
      const A = canvas.height;
      ctx.clearRect(0, 0, L, A);
      // `lighter` acumula onde as fitas se cruzam — é ali que nasce o brilho
      // leitoso do XMB. Com `source-over` os cruzamentos ficariam chapados.
      ctx.globalCompositeOperation = "lighter";
      for (const fita of FITAS) desenharFita(fita, t, L, A, empurraoAtual);
      ctx.globalCompositeOperation = "source-over";
    };

    const passo = (agora: number) => {
      if (!vivo) return;

      const rodar = deveAnimar({
        semMovimento,
        visivel: visivelRef.current,
        abaOculta: document.hidden,
      });

      if (rodar && animar) {
        if (inicio === null) inicio = agora;
        const dt = anterior === null ? 0 : (agora - anterior) / 1000;

        // O empurrão morre suave, no lugar onde estava — ver `avancarEmpurrao`.
        recuo = avancarEmpurrao(recuo, cursorDoQuadro(), dt);

        pintar(tempoReduzido((agora - inicio) / 1000), recuo);
      }
      anterior = agora;
      quadro = requestAnimationFrame(passo);
    };

    if (!dimensionar()) return;

    // Quem não anima — cartão que não é o atual, ou movimento reduzido —
    // recebe UM quadro. A imagem fica; só o movimento sai.
    if (!animar || semMovimento) {
      pintar(0, SEM_EMPURRAO);
      return;
    }

    quadro = requestAnimationFrame(passo);

    // Fora da tela o laço não desenha. O `IntersectionObserver` mockado do
    // `src/test/setup.ts` nunca dispara, então o padrão em teste é `true` — o
    // valor inicial do ref.
    const observer = new IntersectionObserver(
      ([entrada]) => {
        visivelRef.current = entrada.isIntersecting;
        // Voltar à tela recomeça a contagem, senão a onda salta o tempo em que
        // esteve parada.
        if (entrada.isIntersecting) inicio = null;
      },
      { threshold: 0 },
    );
    observer.observe(canvas);

    const aoTrocarAba = () => {
      if (!document.hidden) inicio = null;
    };
    document.addEventListener("visibilitychange", aoTrocarAba);

    const aoRedimensionar = () => {
      if (dimensionar()) inicio = null;
    };
    window.addEventListener("resize", aoRedimensionar);

    /**
     * O ponteiro é ouvido na JANELA, não no canvas: ele e a camada são
     * `pointer-events-none` de propósito, para não roubarem o clique do botão
     * da disciplina.
     *
     * Só `mouse`: no celular não há passar por cima, e reagir ao `pointermove`
     * de um toque faria a onda pular durante a rolagem.
     *
     * O ouvinte só GUARDA a posição — quem lê geometria é o quadro.
     */
    const aoMover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      ponteiro = { x: e.clientX, y: e.clientY };
    };
    const aoSair = () => {
      ponteiro = null;
    };
    window.addEventListener("pointermove", aoMover, { passive: true });
    document.addEventListener("pointerleave", aoSair);

    return () => {
      vivo = false;
      cancelAnimationFrame(quadro);
      observer.disconnect();
      document.removeEventListener("visibilitychange", aoTrocarAba);
      window.removeEventListener("resize", aoRedimensionar);
      window.removeEventListener("pointermove", aoMover);
      document.removeEventListener("pointerleave", aoSair);
    };
  }, [animar]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-testid="onda-xmb"
      className={cn("pointer-events-none block h-full w-full", className)}
    />
  );
}
